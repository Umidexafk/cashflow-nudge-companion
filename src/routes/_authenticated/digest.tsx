import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { actionsQuery, invoicesQuery, settingsQuery } from "@/lib/queries";
import { callDue, callScript, daysOverdue, mondayOfWeek } from "@/lib/rules";

export const Route = createFileRoute("/_authenticated/digest")({
  head: () => ({ meta: [{ title: "Monday digest — PaidUp" }, { name: "description", content: "Your weekly follow-up routine." }] }),
  component: Digest,
});

function Digest(): React.JSX.Element {
  const { data: invoices = [] } = useQuery(invoicesQuery);
  const { data: actions = [] } = useQuery(actionsQuery);
  const { data: settings } = useQuery(settingsQuery);
  const today = new Date();
  const monday = mondayOfWeek(today);
  const open = invoices.filter((i) => i.status === "open" || i.status === "promised");
  const overdue = open.filter((i) => daysOverdue(i.due_date, today) > 0);
  const total = overdue.reduce((s, i) => s + i.amount, 0);
  const calls = open.filter((i) => callDue(i, today));
  const week = actions.filter((a) => new Date(a.created_at) >= monday);
  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-4xl font-bold">Monday digest</h1>
        <p className="text-muted-foreground">Week of {monday.toISOString().slice(0, 10)}. Upload this week's unpaid invoices, then work through this list.</p>
      </div>
      <section className="rounded-xl border bg-card p-5">
        <h2 className="font-display text-xl font-bold">Overdue: {overdue.length} invoices · {total.toLocaleString()}</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {overdue.map((i) => <li key={i.id}>{i.invoice_number} — {i.customer_name} — {i.amount.toLocaleString()} {i.currency} — {daysOverdue(i.due_date, today)} days late</li>)}
          {overdue.length === 0 && <li className="text-muted-foreground">Nothing overdue.</li>}
        </ul>
      </section>
      <section className="rounded-xl border bg-card p-5">
        <h2 className="font-display text-xl font-bold">Call today ({calls.length})</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {calls.map((i) => <li key={i.id}><b>{i.customer_name}</b>{i.contact_phone === null ? "" : ` · ${i.contact_phone}`}<p className="text-muted-foreground">{callScript(i, settings?.owner_name ?? "")}</p></li>)}
          {calls.length === 0 && <li className="text-muted-foreground">No calls needed.</li>}
        </ul>
      </section>
      <section className="rounded-xl border bg-card p-5">
        <h2 className="font-display text-xl font-bold">What happened this week ({week.length})</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {week.map((a) => <li key={a.id}>{a.details ?? a.action}</li>)}
          {week.length === 0 && <li className="text-muted-foreground">No activity yet this week.</li>}
        </ul>
      </section>
    </div>
  );
}
