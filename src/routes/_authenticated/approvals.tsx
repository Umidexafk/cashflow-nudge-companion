import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { messagesQuery, logAction } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/approvals")({
  head: () => ({ meta: [{ title: "Approvals — PaidUp" }, { name: "description", content: "Approve reminders before they go out." }, { property: "og:title", content: "Approvals — PaidUp" }, { property: "og:description", content: "Approval queue." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Approvals,
});

function Approvals(): React.JSX.Element {
  const { data: messages = [] } = useQuery(messagesQuery);
  const qc = useQueryClient();
  const pending = messages.filter((m) => m.status === "pending_approval");
  const ready = messages.filter((m) => m.status === "approved");

  const act = useMutation({
    mutationFn: async (v: { id: string; invoiceId: string; status: "approved" | "rejected" | "sent" }) => {
      await supabase.from("messages").update({ status: v.status }).eq("id", v.id);
      if (v.status === "sent") {
        const { data: inv } = await supabase.from("invoices").select("reminders_sent").eq("id", v.invoiceId).single();
        await supabase.from("invoices").update({ reminders_sent: (inv?.reminders_sent ?? 0) + 1, last_reminded_at: new Date().toISOString() }).eq("id", v.invoiceId);
      }
      await logAction(`message_${v.status}`, `Reminder ${v.status} by you`, v.invoiceId);
    },
    onSuccess: async () => { await qc.invalidateQueries(); },
  });

  const Card = ({ m, mode }: { m: (typeof messages)[number]; mode: "pending" | "ready" }): React.JSX.Element => (
    <div className="rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-semibold">{m.invoices?.customer_name} · {m.invoices?.invoice_number}</span>
        {m.risk_reason !== null && <span className="rounded-full bg-warning/25 px-2.5 py-0.5 text-xs font-semibold">{m.risk_reason}</span>}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">To {m.invoices?.contact_email}</p>
      <p className="mt-3 font-medium">{m.subject}</p>
      <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{m.body}</p>
      <div className="mt-4 flex gap-2">
        {mode === "pending" ? (
          <>
            <Button size="sm" onClick={() => { act.mutate({ id: m.id, invoiceId: m.invoice_id, status: "approved" }); }}>Approve</Button>
            <Button size="sm" variant="outline" onClick={() => { act.mutate({ id: m.id, invoiceId: m.invoice_id, status: "rejected" }); }}>Reject</Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(`${m.subject ?? ""}\n\n${m.body}`); toast.success("Copied"); }}>Copy</Button>
            <Button size="sm" onClick={() => { act.mutate({ id: m.id, invoiceId: m.invoice_id, status: "sent" }); }}>Mark as sent</Button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-4xl font-bold">Approvals</h1>
        <p className="text-muted-foreground">Risky messages wait here until you approve them.</p>
      </div>
      <section className="space-y-3">
        <h2 className="font-semibold">Waiting for approval ({pending.length})</h2>
        {pending.map((m) => <Card key={m.id} m={m} mode="pending" />)}
        {pending.length === 0 && <p className="text-sm text-muted-foreground">Nothing to approve. Run the agent from the dashboard.</p>}
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Approved, ready to send ({ready.length})</h2>
        <p className="text-sm text-muted-foreground">Automatic email sending switches on once your sender domain is set up.</p>
        {ready.map((m) => <Card key={m.id} m={m} mode="ready" />)}
      </section>
    </div>
  );
}
