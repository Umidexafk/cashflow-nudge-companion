import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { messagesQuery, logAction } from "@/lib/queries";
import { recipientFor } from "@/lib/rules";

export const Route = createFileRoute("/_authenticated/approvals")({
  head: () => ({ meta: [{ title: "Approvals — PaidUp" }, { name: "description", content: "Confirm invoices are unpaid and approve reminders before you send them." }, { property: "og:title", content: "Approvals — PaidUp" }, { property: "og:description", content: "Confirm unpaid invoices and approve reminders." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Approvals,
});

function Approvals(): React.JSX.Element {
  const { data: messages = [] } = useQuery(messagesQuery);
  const qc = useQueryClient();
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const pending = messages.filter((m) => m.status === "pending_approval" && m.invoices !== null && m.invoices.status !== "paid");
  const ready = messages.filter((m) => m.status === "approved" && m.invoices !== null && m.invoices.status !== "paid");

  const toggleConfirmed = (id: string, checked: boolean): void => {
    setConfirmed((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  const act = useMutation({
    mutationFn: async (v: { id: string; invoiceId: string; status: "approved" | "rejected" | "sent" }) => {
      const { data: invoice } = await supabase.from("invoices").select("status").eq("id", v.invoiceId).single();
      if (invoice === null || invoice.status === "paid") { throw new Error("This invoice is paid; no reminder can be sent."); }
      if (v.status !== "rejected") {
        const { error } = await supabase.from("invoices").update({ confirmed_unpaid_at: new Date().toISOString() }).eq("id", v.invoiceId);
        if (error !== null) {
          throw new Error(error.message);
        }
      }
      const { error } = await supabase.from("messages").update({ status: v.status }).eq("id", v.id);
      if (error !== null) {
        throw new Error(error.message);
      }
      if (v.status === "sent") {
        const { data: inv } = await supabase.from("invoices").select("reminders_sent").eq("id", v.invoiceId).single();
        await supabase.from("invoices").update({ reminders_sent: (inv?.reminders_sent ?? 0) + 1, last_reminded_at: new Date().toISOString() }).eq("id", v.invoiceId);
      }
      await logAction(`message_${v.status}`, `Reminder ${v.status} by you${v.status === "rejected" ? "" : " after confirming the invoice is still unpaid"}`, v.invoiceId);
    },
    onSuccess: async (_result, v) => {
      toggleConfirmed(v.id, false);
      await qc.invalidateQueries();
    },
    onError: () => toast.error("Couldn't update that reminder. Please try again."),
  });

  const Card = ({ m, mode }: { m: (typeof messages)[number]; mode: "pending" | "ready" }): React.JSX.Element => {
    const invoice = m.invoices;
    const isConfirmed = confirmed.has(m.id);
    const recipient = invoice === null ? null : recipientFor(invoice);
    return (
      <div className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-semibold">{invoice?.customer_name} · {invoice?.invoice_number}</span>
          {m.risk_reason !== null && <span className="rounded-full bg-warning/25 px-2.5 py-0.5 text-xs font-semibold">{m.risk_reason}</span>}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">To {recipient ?? "no email on file"}{invoice !== null && invoice.po_number !== null && invoice.po_number !== "" ? ` · PO ${invoice.po_number}` : ""}</p>
        <p className="mt-3 font-medium">{m.subject}</p>
        <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{m.body}</p>
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border bg-muted p-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={isConfirmed} onChange={(e) => { toggleConfirmed(m.id, e.target.checked); }} />
          <span><span className="font-medium">I checked my records — this invoice is still unpaid.</span><span className="mt-0.5 block text-xs text-muted-foreground">Required before you approve, copy or mark this reminder as sent.</span></span>
        </label>
        <div className="mt-4 flex flex-wrap gap-2">
          {mode === "pending" ? (
            <>
              <Button size="sm" disabled={!isConfirmed || act.isPending} onClick={() => { act.mutate({ id: m.id, invoiceId: m.invoice_id, status: "approved" }); }}>Approve</Button>
              <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => { act.mutate({ id: m.id, invoiceId: m.invoice_id, status: "rejected" }); }}>Reject</Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="outline" disabled={!isConfirmed} onClick={() => { void navigator.clipboard.writeText(`${m.subject ?? ""}\n\n${m.body}`); toast.success("Copied — paste it into your own email"); }}>Copy for my email</Button>
              <Button size="sm" disabled={!isConfirmed || act.isPending} onClick={() => { act.mutate({ id: m.id, invoiceId: m.invoice_id, status: "sent" }); }}>Mark as sent</Button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-4xl font-bold">Approvals</h1>
        <p className="text-muted-foreground">Check the invoice, approve the note, then send it from your own email.</p>
      </div>
      <section className="space-y-3">
        <h2 className="font-semibold">Waiting for approval ({pending.length})</h2>
        {pending.map((m) => <Card key={m.id} m={m} mode="pending" />)}
        {pending.length === 0 && <p className="text-sm text-muted-foreground">Nothing to approve. Run the agent from the dashboard.</p>}
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Approved, ready for your email ({ready.length})</h2>
        <p className="text-sm text-muted-foreground">Confirm it is still unpaid again if time has passed, then copy the note into your email.</p>
        {ready.map((m) => <Card key={m.id} m={m} mode="ready" />)}
      </section>
    </div>
  );
}
