import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import Papa from "papaparse";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { classifyReply } from "@/lib/agent.functions";
import { invoicesQuery, logAction } from "@/lib/queries";
import { daysOverdue, mapCsvRow } from "@/lib/rules";
import type { CsvInvoice } from "@/lib/rules";
import { money, statusLabel } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/invoices")({
  head: () => ({ meta: [{ title: "Invoices — PaidUp" }, { name: "description", content: "Upload and manage unpaid invoices." }, { property: "og:title", content: "Invoices — PaidUp" }, { property: "og:description", content: "Unpaid invoices." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Invoices,
});

const SAMPLE = "invoice_number,customer_name,contact_name,contact_email,ap_email,po_number,contact_phone,amount,currency,due_date\nINV-1001,Acme Ltd,Jane Doe,jane@acme.com,ap@acme.com,PO-1042,+15551234567,1200,USD,2026-11-01\n";

function Invoices(): React.JSX.Element {
  const { data: invoices = [] } = useQuery(invoicesQuery);
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const classify = useServerFn(classifyReply);

  const upload = (file: File): void => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        void (async () => {
          const rows: Array<CsvInvoice> = [];
          const errors: Array<string> = [];
          for (const r of res.data) {
            const m = mapCsvRow(r);
            if (m.ok) {
              rows.push(m.invoice);
            } else {
              errors.push(m.error);
            }
          }
          if (rows.length > 0) {
            const { error } = await supabase.from("invoices").insert(rows);
            if (error !== null) {
              toast.error("Upload failed. Please check the file.");
              return;
            }
            await logAction("imported_invoices", `Imported ${rows.length} invoices from ${file.name}`);
          }
          toast.success(`Imported ${rows.length} invoices${errors.length > 0 ? `, skipped ${errors.length} rows` : ""}`);
          void qc.invalidateQueries();
        })();
      },
    });
  };

  const markPaid = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from("invoices").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", id);
      await logAction("marked_paid", "Invoice marked paid by you", id);
    },
    onSuccess: async () => { await qc.invalidateQueries(); },
  });

  const reply = useMutation({
    mutationFn: (v: { invoiceId: string; text: string }) => classify({ data: v }),
    onSuccess: (r) => {
      toast.success(`Sorted as "${r.category.replaceAll("_", " ")}": ${r.summary}`);
      setReplyFor(null);
      setReplyText("");
      void qc.invalidateQueries();
    },
    onError: () => toast.error("Couldn't read that reply. Please try again."),
  });

  const today = new Date();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold">Invoices</h1>
          <p className="text-muted-foreground">Upload a CSV with AP email and PO number if you have them. Replies pause the follow-up schedule.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`} download="paidup-sample.csv">Sample CSV</a>
          </Button>
          <Button onClick={() => { fileRef.current?.click(); }}><Upload />Upload CSV</Button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" data-testid="csv-input" onChange={(e) => {
            const f = e.target.files?.[0];
            if (f !== undefined) {
              upload(f);
            }
            e.target.value = "";
          }} />
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-muted-foreground">
            <tr>{["Invoice", "Customer", "Amount", "Due", "Status", "Reminders", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {invoices.map((i) => {
              const d = daysOverdue(i.due_date, today);
              return (
                <tr key={i.id} className="border-t align-top">
                  <td className="px-4 py-3 font-medium">{i.invoice_number}{i.po_number !== null && <div className="text-xs font-normal text-muted-foreground">PO {i.po_number}</div>}</td>
                  <td className="px-4 py-3">{i.customer_name}<div className="text-xs text-muted-foreground">{i.contact_email ?? "no contact email"}</div><div className="text-xs text-muted-foreground">AP: {i.ap_email ?? "not provided"}</div>{i.notes !== null && <div className="mt-1 whitespace-pre-line text-xs text-muted-foreground">{i.notes}</div>}</td>
                  <td className="px-4 py-3">{money(i.amount, i.currency)}</td>
                  <td className="px-4 py-3">{i.due_date}{d > 0 && i.status !== "paid" && <div className="text-xs text-destructive">{d} days late</div>}</td>
                  <td className="px-4 py-3"><span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold">{statusLabel(i.status)}</span>{i.promised_date !== null && <div className="text-xs text-muted-foreground">by {i.promised_date}</div>}</td>
                  <td className="px-4 py-3">{i.reminders_sent}</td>
                  <td className="px-4 py-3">
                    {i.status !== "paid" && (
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => { setReplyFor(i.id); }}>Log reply</Button>
                        <Button size="sm" variant="ghost" onClick={() => { markPaid.mutate(i.id); }}>Mark paid</Button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {invoices.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">No invoices yet. Upload a CSV to begin.</td></tr>}
          </tbody>
        </table>
      </div>
      <Dialog open={replyFor !== null} onOpenChange={(o) => { if (!o) { setReplyFor(null); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Paste the customer's reply</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">The agent sorts it into paid, dispute, need more time or wrong person, and updates the invoice.</p>
          <Textarea rows={6} value={replyText} onChange={(e) => { setReplyText(e.target.value); }} placeholder="Hi, we'll pay this by the 20th…" />
          <Button disabled={reply.isPending || replyText.trim() === "" || replyFor === null} onClick={() => { if (replyFor !== null) { reply.mutate({ invoiceId: replyFor, text: replyText }); } }}>
            {reply.isPending ? "Reading…" : "Sort reply"}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
