import { useRef, useState } from "react";
import Papa from "papaparse";
import { read, utils } from "xlsx";
import type { WorkBook } from "xlsx";
import { ClipboardPaste, FileSpreadsheet, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { logAction } from "@/lib/queries";
import { mapCsvRow, planReupload, recordsFromGrid } from "@/lib/rules";
import type { CsvInvoice, ExistingInvoice, ReuploadPlan } from "@/lib/rules";
import { money } from "@/lib/format";

const EMPTY_FORM = { invoice_number: "", customer_name: "", contact_name: "", contact_email: "", ap_email: "", po_number: "", amount: "", due_date: "" };

/**
 * Upload (CSV or Excel), paste, or hand-enter invoices, with a smart re-upload review.
 * @param props - component props
 * @param props.existing - saved invoices
 * @param props.onDone - refresh callback
 * @returns the import controls
 */
export function InvoiceImport({ existing, onDone }: { existing: Array<ExistingInvoice>; onDone: () => void }): React.JSX.Element {
  const fileRef = useRef<HTMLInputElement>(null);
  const [book, setBook] = useState<{ wb: WorkBook; name: string } | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [review, setReview] = useState<{ plan: ReuploadPlan; source: string; accept: Set<string> } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleGrid = (grid: Array<Array<string>>, source: string): void => {
    const { records, header } = recordsFromGrid(grid);
    const rows: Array<CsvInvoice> = [];
    const errors: Array<string> = [];
    for (const r of records) {
      const m = mapCsvRow(r);
      if (m.ok) {
        rows.push(m.invoice);
      } else {
        errors.push(m.error);
      }
    }
    if (rows.length === 0) {
      const cols = header.filter((h) => h !== "").join(", ");
      toast.error(`No usable invoices found in ${source}.`, {
        description: `Columns we saw: ${cols === "" ? "none" : cols}. We need an invoice number, customer, amount and due date.${errors.length > 0 ? ` First problem: ${errors[0] ?? ""}.` : ""}`,
        duration: 15_000,
      });
      return;
    }
    if (errors.length > 0) {
      toast.message(`${errors.length} rows skipped`, { description: errors.slice(0, 3).join("; "), duration: 10_000 });
    }
    const uniqueNumbers = new Set(rows.map((r) => r.invoice_number.trim().toLowerCase()));
    if (uniqueNumbers.size < rows.length) {
      toast.warning(`${rows.length} rows, but only ${uniqueNumbers.size} different invoice number${uniqueNumbers.size === 1 ? "" : "s"}`, {
        description: "Rows with the same invoice number count as one invoice (for example line items). Give each invoice its own number to import them separately.",
        duration: 15_000,
      });
    }
    const plan = planReupload(existing, rows);
    setReview({ plan, source, accept: new Set(plan.changed.map((c) => c.id)) });
  };

  const onFile = async (file: File): Promise<void> => {
    if (/\.xlsx?$/iu.test(file.name)) {
      const wb = read(await file.arrayBuffer(), { cellDates: false });
      if (wb.SheetNames.length === 1) {
        pickSheet(wb, wb.SheetNames[0] ?? "", file.name);
      } else {
        setBook({ wb, name: file.name });
      }
      return;
    }
    Papa.parse<Array<string>>(file, { header: false, skipEmptyLines: true, complete: (res) => { handleGrid(res.data, file.name); } });
  };

  const pickSheet = (wb: WorkBook, sheet: string, name: string): void => {
    const ws = wb.Sheets[sheet];
    setBook(null);
    if (ws === undefined) {
      return;
    }
    handleGrid(utils.sheet_to_json<Array<string>>(ws, { header: 1, raw: false, defval: "", dateNF: "yyyy-mm-dd" }), `${name} (${sheet})`);
  };

  const onPaste = (): void => {
    const res = Papa.parse<Array<string>>(pasteText.trim(), { header: false, skipEmptyLines: true });
    setPasteOpen(false);
    setPasteText("");
    handleGrid(res.data, "pasted rows");
  };

  const onManual = (): void => {
    const m = mapCsvRow(form);
    if (!m.ok) {
      toast.error(m.error);
      return;
    }
    if (existing.some((e) => e.invoice_number.trim().toLowerCase() === m.invoice.invoice_number.toLowerCase())) {
      toast.error("That invoice number already exists.");
      return;
    }
    void (async () => {
      const { error } = await supabase.from("invoices").insert(m.invoice);
      if (error !== null) {
        toast.error("Couldn't add the invoice.");
        return;
      }
      await logAction("added_invoice", `Added invoice ${m.invoice.invoice_number} by hand`);
      toast.success("Invoice added");
      setForm(EMPTY_FORM);
      setFormOpen(false);
      onDone();
    })();
  };

  const apply = async (): Promise<void> => {
    if (review === null) {
      return;
    }
    const { plan, source, accept } = review;
    setBusy(true);
    try {
      if (plan.added.length > 0) {
        const { error } = await supabase.from("invoices").insert(plan.added);
        if (error !== null) {
          throw new Error("add");
        }
      }
      const accepted = plan.changed.filter((c) => accept.has(c.id));
      await Promise.all(accepted.map(async (c) => {
        const current = existing.find((i) => i.id === c.id);
        const received = current?.amount_received ?? 0;
        const { error } = await supabase.from("invoices").update({ amount: Math.max(0, c.incoming.amount - received), original_amount: c.incoming.amount, due_date: c.incoming.due_date }).eq("id", c.id).neq("status", "paid");
        if (error !== null) { throw new Error("Could not update invoice"); }
        const parts = [c.amountFrom === null ? null : `amount ${c.amountFrom} → ${c.incoming.amount}`, c.dueFrom === null ? null : `due ${c.dueFrom} → ${c.incoming.due_date}`].filter((p) => p !== null);
        await logAction("updated_from_upload", `${c.invoice_number}: ${parts.join(", ")} (approved by you)`, c.id);
      }));
      if (plan.missing.length > 0) {
        await supabase.from("invoices").update({ status: "possibly_paid" }).in("id", plan.missing.map((m) => m.id)).neq("status", "paid");
        await Promise.all(plan.missing.map((m) => logAction("possibly_paid", `${m.invoice_number} missing from ${source}: marked "possibly paid, please confirm" and reminders paused`, m.id)));
      }
      await logAction("imported_invoices", `Imported ${source}: ${plan.added.length} new, ${accepted.length} updated, ${plan.missing.length} possibly paid, ${plan.unchanged} unchanged`);
      toast.success("Upload applied");
      setReview(null);
      onDone();
    } catch {
      toast.error("Couldn't apply the upload. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const field = (key: keyof typeof EMPTY_FORM, label: string, type = "text"): React.JSX.Element => (
    <div className="space-y-1.5">
      <Label htmlFor={`f-${key}`}>{label}</Label>
      <Input id={`f-${key}`} type={type} value={form[key]} onChange={(e) => { setForm({ ...form, [key]: e.target.value }); }} />
    </div>
  );

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => { setFormOpen(true); }}><Plus />Add one</Button>
        <Button variant="outline" onClick={() => { setPasteOpen(true); }}><ClipboardPaste />Paste rows</Button>
        <Button onClick={() => { fileRef.current?.click(); }}><Upload />Upload CSV or Excel</Button>
        <input ref={fileRef} type="file" accept=".csv,text/csv,.xlsx,.xls" className="hidden" data-testid="csv-input" onChange={(e) => {
          const f = e.target.files?.[0];
          if (f !== undefined) {
            void onFile(f);
          }
          e.target.value = "";
        }} />
      </div>

      <Dialog open={book !== null} onOpenChange={(o) => { if (!o) { setBook(null); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Which sheet has your invoices?</DialogTitle></DialogHeader>
          <div className="grid gap-2">
            {book?.wb.SheetNames.map((s) => (
              <Button key={s} variant="outline" className="justify-start" onClick={() => { pickSheet(book.wb, s, book.name); }}><FileSpreadsheet />{s}</Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={pasteOpen} onOpenChange={setPasteOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Paste from your spreadsheet</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Select the rows in Excel or Google Sheets, including the header row, copy, and paste here.</p>
          <Textarea rows={8} value={pasteText} onChange={(e) => { setPasteText(e.target.value); }} placeholder={"Invoice\tCustomer\tAmount\tDue date\nINV-1001\tAcme Ltd\t1200\t2026-11-01"} />
          <Button disabled={pasteText.trim() === ""} onClick={onPaste}>Check rows</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add an invoice</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {field("invoice_number", "Invoice number")}
            {field("customer_name", "Customer")}
            {field("amount", "Amount", "number")}
            {field("due_date", "Due date", "date")}
            {field("contact_name", "Contact name")}
            {field("contact_email", "Contact email", "email")}
            {field("ap_email", "Accounts payable email", "email")}
            {field("po_number", "PO number")}
          </div>
          <Button onClick={onManual}>Add invoice</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={review !== null} onOpenChange={(o) => { if (!o && !busy) { setReview(null); } }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Review this upload</DialogTitle></DialogHeader>
          {review !== null && (
            <div className="space-y-4 text-sm">
              <p><b>{review.plan.added.length}</b> new invoices will be added. <b>{review.plan.unchanged}</b> are unchanged.</p>
              {review.plan.changed.length > 0 && (
                <div>
                  <p className="font-semibold">Changed — tick the ones to update</p>
                  <ul className="mt-2 space-y-2">
                    {review.plan.changed.map((c) => (
                      <li key={c.id}>
                        <label className="flex items-start gap-2">
                          <input type="checkbox" className="mt-1" checked={review.accept.has(c.id)} onChange={(e) => {
                            const next = new Set(review.accept);
                            if (e.target.checked) {
                              next.add(c.id);
                            } else {
                              next.delete(c.id);
                            }
                            setReview({ ...review, accept: next });
                          }} />
                          <span><b>{c.invoice_number}</b>{c.amountFrom === null ? "" : ` · amount ${money(c.amountFrom)} → ${money(c.incoming.amount)}`}{c.dueFrom === null ? "" : ` · due ${c.dueFrom} → ${c.incoming.due_date}`}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {review.plan.missing.length > 0 && (
                <div className="rounded-lg bg-warning/15 p-3">
                  <p className="font-semibold">Missing from this file ({review.plan.missing.length})</p>
                  <p className="text-muted-foreground">These will be marked "Possibly paid, please confirm" and their reminders paused. Nothing is marked paid automatically.</p>
                  <p className="mt-1">{review.plan.missing.map((m) => m.invoice_number).join(", ")}</p>
                </div>
              )}
              <Button disabled={busy} onClick={() => { void apply(); }}>{busy ? "Applying…" : "Apply upload"}</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
