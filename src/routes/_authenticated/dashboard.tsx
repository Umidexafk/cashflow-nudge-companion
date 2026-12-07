import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { runAgent } from "@/lib/agent.functions";
import { invoicesQuery, messagesQuery, settingsQuery } from "@/lib/queries";
import { paidWithin14Days, callDue, callScript, daysOverdue, needsUnpaidCheck } from "@/lib/rules";
import { money } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — PaidUp" }, { name: "description", content: "Your collections, unpaid checks and calls at a glance." }, { property: "og:title", content: "Dashboard — PaidUp" }, { property: "og:description", content: "Collections overview and follow-up checks." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Dashboard,
});

function Dashboard(): React.JSX.Element {
  const { data: invoices = [] } = useQuery(invoicesQuery);
  const { data: messages = [] } = useQuery(messagesQuery);
  const { data: settings } = useQuery(settingsQuery);
  const qc = useQueryClient();
  const run = useServerFn(runAgent);
  const agent = useMutation({
    mutationFn: () => run(),
    onSuccess: (r) => {
      toast.success(`Agent drafted ${r.drafted} reminder(s), skipped ${r.skipped}.`);
      void qc.invalidateQueries();
    },
    onError: () => toast.error("The agent couldn't run. Please try again."),
  });

  const today = new Date();
  const overdue = invoices.filter((i) => i.status !== "paid" && daysOverdue(i.due_date, today) > 0);
  const calls = invoices.filter((i) => callDue(i, today));
  const unpaidChecks = invoices.filter((i) => (i.status === "open" || i.status === "promised") && needsUnpaidCheck(i.confirmed_unpaid_at, today));
  const stats = [
    { label: "Overdue total", value: money(overdue.reduce((s, i) => s + i.amount, 0)), sub: `${overdue.length} invoices` },
    { label: "Cash recovered", value: money(invoices.reduce((s, i) => s + (i.status === "paid" && i.amount_received === 0 ? i.amount : i.amount_received), 0)), sub: "paid in full or in part" },
    { label: "Reminders sent", value: String(messages.filter((m) => m.direction === "outbound" && m.status === "sent").length), sub: `${messages.filter((m) => m.status === "pending_approval" && m.invoices !== null && m.invoices.status !== "paid").length} awaiting approval` },
    { label: "Paid after reminder", value: String(paidWithin14Days(invoices, messages)), sub: "paid within 14 days of a reminder" },
    { label: "Replies", value: String(messages.filter((m) => m.direction === "inbound").length), sub: "sorted by the agent" },
    { label: "Disputes", value: String(invoices.filter((i) => i.status === "disputed").length), sub: "need a human" },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">Where your cash stands today.</p>
        </div>
        <Button onClick={() => { agent.mutate(); }} disabled={agent.isPending || invoices.length === 0}>
          <Bot />{agent.isPending ? "Agent working…" : "Run agent now"}
        </Button>
      </div>
      {invoices.length === 0 && (
        <div className="rounded-xl border border-dashed bg-card p-8 text-center">
          <p className="font-semibold">No invoices yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Upload a CSV of unpaid invoices to get started.</p>
          <Button asChild className="mt-4"><Link to="/invoices">Upload invoices</Link></Button>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((s, i) => (
          <div key={s.label} style={{ animationDelay: `${i * 60}ms` }} className={`animate-fade-up lift rounded-xl border p-5 ${i === 1 ? "bg-primary text-primary-foreground" : "bg-card"}`}>
            <p className="text-sm opacity-80">{s.label}</p>
            <p className="mt-1 font-display text-3xl font-bold">{s.value}</p>
            <p className="mt-1 text-xs opacity-70">{s.sub}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-xl border bg-card p-5">
        <div className="min-w-0">
          <h2 className="font-semibold">Monday digest</h2>
          <p className="text-sm text-muted-foreground">Your weekly routine: what's overdue, who to call, and what needs you.</p>
        </div>
        <Button asChild size="sm"><Link to="/digest">Open digest</Link></Button>
      </div>
      {unpaidChecks.length > 0 && (
        <div className="rounded-xl border bg-warning/15 p-5">
          <h2 className="font-semibold">Still-unpaid checks ({unpaidChecks.length})</h2>
          <p className="mt-1 text-sm text-muted-foreground">Check your accounting records before approving these customers' next reminders. Nothing can be copied or sent without your confirmation.</p>
          <Button asChild size="sm" className="mt-3"><Link to="/approvals">Review reminders</Link></Button>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border bg-card">
          <h2 className="border-b px-5 py-3 font-semibold">Most overdue</h2>
          <ul>
            {overdue.slice(0, 6).map((i) => (
              <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b px-5 py-3 text-sm last:border-0">
                <span className="truncate"><span className="font-medium">{i.customer_name}</span> · {i.invoice_number}</span>
                <span className="text-right">{money(i.amount, i.currency)} · <span className="text-destructive">{daysOverdue(i.due_date, today)}d</span></span>
              </li>
            ))}
            {overdue.length === 0 && <li className="px-5 py-4 text-sm text-muted-foreground">Nothing overdue.</li>}
          </ul>
        </div>
        <div className="rounded-xl border bg-card">
          <h2 className="flex items-center gap-2 border-b px-5 py-3 font-semibold"><Phone className="size-4 text-primary" />Time to call</h2>
          <ul>
            {calls.slice(0, 4).map((i) => (
              <li key={i.id} className="border-b px-5 py-4 text-sm last:border-0">
                <p className="font-medium">{i.customer_name} · {i.invoice_number}</p>
                <p className="mt-1 text-muted-foreground">{callScript(i, settings?.owner_name ?? "")}</p>
              </li>
            ))}
            {calls.length === 0 && <li className="px-5 py-4 text-sm text-muted-foreground">No calls due. The agent hands invoices over after the day-14 reminder.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
