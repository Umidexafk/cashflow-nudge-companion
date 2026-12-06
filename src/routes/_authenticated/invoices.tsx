import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { classifyReply } from "@/lib/agent.functions";
import { invoicesQuery, logAction, messagesQuery } from "@/lib/queries";
import { Input } from "@/components/ui/input";
import { markInvoicePaid, recordPartialPayment, reopenInvoice, undoInvoicePaid } from "@/lib/invoice-actions";
import type { PaidInvoiceInput } from "@/lib/invoice-actions";
import { daysOverdue, isActiveInvoice, markPaidWarning } from "@/lib/rules";
import { InvoiceImport } from "@/components/invoice-import";
import { money, statusLabel } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/invoices")({
  head: () => ({ meta: [{ title: "Invoices — PaidUp" }, { name: "description", content: "Upload and manage unpaid invoices." }, { property: "og:title", content: "Invoices — PaidUp" }, { property: "og:description", content: "Unpaid invoices." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Invoices,
});

const SAMPLE = "invoice_number,customer_name,contact_name,contact_email,ap_email,po_number,contact_phone,amount,currency,due_date\nINV-1001,Acme Ltd,Jane Doe,jane@acme.com,ap@acme.com,PO-1042,+15551234567,1200,USD,2026-11-01\n";

type Tab = "active" | "paid" | "all";
const TABS: Array<{ value: Tab; label: string }> = [{ value: "active", label: "Active" }, { value: "paid", label: "Paid" }, { value: "all", label: "All" }];

function Invoices(): React.JSX.Element {
  const { data: invoices = [] } = useQuery(invoicesQuery);
  const { data: messages = [] } = useQuery(messagesQuery);
  const [tab, setTab] = useState<Tab>("active");
  const [paying, setPaying] = useState<string | null>(null);
  const [partial, setPartial] = useState("");
  const qc = useQueryClient();
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const classify = useServerFn(classifyReply);

  const refresh = async (): Promise<void> => { await qc.invalidateQueries(); };

  const markPaid = useMutation({
    mutationFn: async (inv: PaidInvoiceInput) => ({ inv, result: await markInvoicePaid(inv, "by you") }),
    onSuccess: async ({ inv, result }) => {
      setPaying(null);
      await refresh();
      toast.success(`${inv.invoice_number} marked paid`, {
        description: `${result.cancelledIds.length} queued message${result.cancelledIds.length === 1 ? "" : "s"} cancelled.`,
        duration: 10_000,
        action: { label: "Undo", onClick: () => { void undoInvoicePaid(inv, result).then(refresh); } },
      });
    },
    onError: (e) => toast.error(e.message),
  });

  const partialPay = useMutation({
    mutationFn: async (v: { inv: PaidInvoiceInput; received: number }) => recordPartialPayment(v.inv, v.received),
    onSuccess: async (closed) => {
      setPaying(null);
      setPartial("");
      await refresh();
      toast.success(closed ? "Paid in full" : "Payment saved. Follow-ups continue for the rest.");
    },
    onError: (e) => toast.error(e.message),
  });

  const reopen = useMutation({
    mutationFn: async (v: { inv: PaidInvoiceInput; before: string | null }) => { await reopenInvoice(v.inv, v.before); },
    onSuccess: async () => { await refresh(); toast.success("Invoice reopened"); },
  });

  const hasUnansweredReply = (id: string): boolean => {
    const mine = messages.filter((m) => m.invoice_id === id);
    const lastIn = mine.find((m) => m.direction === "inbound");
    const lastOut = mine.find((m) => m.direction === "outbound" && m.status === "sent");
    return lastIn !== undefined && (lastOut === undefined || lastOut.created_at < lastIn.created_at);
  };
  const payingInv = invoices.find((i) => i.id === paying) ?? null;
  const payingWarning = payingInv === null ? null : markPaidWarning(payingInv, hasUnansweredReply(payingInv.id));
  const shown = invoices.filter((i) => (tab === "all" ? true : tab === "paid" ? i.status === "paid" : isActiveInvoice(i.status)));

  const stillUnpaid = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from("invoices").update({ status: "open", confirmed_unpaid_at: new Date().toISOString() }).eq("id", id);
      await logAction("confirmed_unpaid", "You confirmed this invoice is still unpaid; reminders resume", id);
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
          <p className="text-muted-foreground">Upload a CSV or Excel file, paste rows, or add one by hand. Re-upload a newer file any time — we match invoices by number. Replies pause the follow-up schedule.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`} download="paidup-sample.csv">Sample CSV</a>
          </Button>
          <InvoiceImport existing={invoices} onDone={() => { void qc.invalidateQueries(); }} />
        </div>
      </div>
      <div role="tablist" className="inline-flex rounded-lg border bg-card p-1">
        {TABS.map((t) => (
          <button key={t.value} type="button" role="tab" aria-selected={tab === t.value} onClick={() => { setTab(t.value); }} className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${tab === t.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            {t.label} <span className="opacity-70">{invoices.filter((i) => (t.value === "all" ? true : t.value === "paid" ? i.status === "paid" : isActiveInvoice(i.status))).length}</span>
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-muted-foreground">
            <tr>{["Invoice", "Customer", "Amount", "Due", "Status", "Reminders", ""].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {shown.map((i) => {
              const d = daysOverdue(i.due_date, today);
              return (
                <tr key={i.id} className="border-t align-top">
                  <td className="px-4 py-3 font-medium">{i.invoice_number}{i.po_number !== null && <div className="text-xs font-normal text-muted-foreground">PO {i.po_number}</div>}</td>
                  <td className="px-4 py-3">{i.customer_name}<div className="text-xs text-muted-foreground">{i.contact_email ?? "no contact email"}</div><div className="text-xs text-muted-foreground">AP: {i.ap_email ?? "not provided"}</div>{i.notes !== null && <div className="mt-1 whitespace-pre-line text-xs text-muted-foreground">{i.notes}</div>}</td>
                  <td className="px-4 py-3">{money(i.amount, i.currency)}</td>
                  <td className="px-4 py-3">{i.due_date}{d > 0 && i.status !== "paid" && <div className="text-xs text-destructive">{d} days late</div>}</td>
                  <td className="px-4 py-3"><span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold">{statusLabel(i.status)}</span>{i.status === "paid" && i.paid_at !== null && <div className="text-xs text-muted-foreground">Paid {i.paid_at.slice(0, 10)}</div>}{i.amount_received > 0 && i.status !== "paid" && <div className="text-xs text-muted-foreground">{money(i.amount_received, i.currency)} received</div>}{i.promised_date !== null && <div className="text-xs text-muted-foreground">by {i.promised_date}</div>}</td>
                  <td className="px-4 py-3">{i.reminders_sent}</td>
                  <td className="px-4 py-3">
                    {i.status === "paid" && <div className="flex justify-end"><Button size="sm" variant="outline" disabled={reopen.isPending} onClick={() => { reopen.mutate({ inv: i, before: i.status_before_paid }); }}>Reopen</Button></div>}
                    {i.status !== "paid" && (
                      <div className="flex justify-end gap-2">
                        {i.status === "possibly_paid" && <Button size="sm" onClick={() => { stillUnpaid.mutate(i.id); }}>Still unpaid</Button>}
                        <Button size="sm" variant="outline" onClick={() => { setReplyFor(i.id); }}>Log reply</Button>
                        <Button size="sm" variant="ghost" onClick={() => { setPaying(i.id); setPartial(""); }}>Mark paid</Button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {shown.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">{invoices.length === 0 ? "No invoices yet. Upload a CSV to begin." : tab === "paid" ? "No paid invoices yet." : "Nothing to chase right now."}</td></tr>}
          </tbody>
        </table>
      </div>
      <Dialog open={payingInv !== null} onOpenChange={(o) => { if (!o) { setPaying(null); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Mark {payingInv?.invoice_number} paid</DialogTitle></DialogHeader>
          {payingWarning !== null && <p className="rounded-md border border-warning bg-warning/15 p-3 text-sm">{payingWarning} Are you sure it's paid?</p>}
          <p className="text-sm text-muted-foreground">Balance: {payingInv === null ? "" : money(payingInv.amount, payingInv.currency)}. Queued reminders and drafts for this invoice will be cancelled.</p>
          <Button disabled={markPaid.isPending || payingInv === null} onClick={() => { if (payingInv !== null) { markPaid.mutate(payingInv); } }}>{payingWarning === null ? "Paid in full" : "Yes, paid in full"}</Button>
          <div className="border-t pt-4">
            <p className="text-sm font-medium">Got part of it?</p>
            <div className="mt-2 flex gap-2">
              <Input type="number" min="0" step="0.01" placeholder="Amount received" value={partial} onChange={(e) => { setPartial(e.target.value); }} aria-label="Amount received" />
              <Button variant="outline" disabled={partialPay.isPending || partial === "" || payingInv === null} onClick={() => { if (payingInv !== null) { partialPay.mutate({ inv: payingInv, received: Number(partial) }); } }}>Save payment</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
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
