import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Circle,
  FileText,
  Inbox,
  Phone,
  Sparkles,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { runAgent } from "@/lib/agent.functions";
import { invoicesQuery, messagesQuery, settingsQuery } from "@/lib/queries";
import { callTodayList, daysOverdue, overdueSummary } from "@/lib/rules";
import { money } from "@/lib/format";
import { actionError } from "@/lib/action-feedback";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — PaidUp" },
      { name: "description", content: "Your invoice follow-ups, payments and calls at a glance." },
      { property: "og:title", content: "Dashboard — PaidUp" },
      {
        property: "og:description",
        content: "Your invoice follow-ups, payments and calls at a glance.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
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
    onSuccess: async (r) => {
      await qc.invalidateQueries();
      toast.success(`${r.drafted} notes drafted, ${r.skipped} invoices skipped`);
    },
    onError: (e) => {
      actionError(e, () => {
        agent.mutate();
      });
    },
  });
  const today = new Date();
  const overdue = invoices
    .filter((i) => ["open", "promised"].includes(i.status) && daysOverdue(i.due_date, today) > 0)
    .toSorted((a, b) => daysOverdue(b.due_date, today) - daysOverdue(a.due_date, today));
  const calls = callTodayList(invoices, today);
  const drafts = messages.filter(
    (m) =>
      m.status === "pending_approval" &&
      m.invoices !== null &&
      ["open", "promised"].includes(m.invoices.status),
  ).length;
  const replies = invoices.filter((i) =>
    ["disputed", "wrong_contact", "possibly_paid", "handed_off"].includes(i.status),
  ).length;
  const checks = [
    {
      label: "Set your sender name and company",
      done:
        settings !== undefined &&
        settings !== null &&
        settings.owner_name.trim() !== "" &&
        settings.company_name !== "My company",
      to: "/settings",
    },
    { label: "Upload your invoices", done: invoices.length > 0, to: "/invoices" },
    {
      label: "Review your first draft",
      done: messages.some((m) => ["approved", "sent", "rejected"].includes(m.status)),
      to: "/approvals",
    },
  ] as const;
  const needs = [
    { label: "Drafts waiting for approval", value: drafts, to: "/approvals", icon: Inbox },
    { label: "Replies to review", value: replies, to: "/invoices", icon: MessageSquare },
    { label: "Calls due today", value: calls.length, to: "/digest", icon: Phone },
  ] as const;
  const stats = [
    {
      label: "Overdue total",
      value: money(overdueSummary(invoices, today).total),
      sub: `${overdue.length} invoices`,
      icon: FileText,
    },
    {
      label: "Marked paid",
      value: money(
        invoices.reduce(
          (s, i) =>
            s + (i.status === "paid" && i.amount_received === 0 ? i.amount : i.amount_received),
          0,
        ),
      ),
      sub: "Full and partial payments",
      icon: CheckCircle2,
    },
    {
      label: "Waiting for approval",
      value: String(drafts),
      sub: "Notes ready to review",
      icon: Inbox,
    },
    {
      label: "Replies needing you",
      value: String(replies),
      sub: "Check before following up",
      icon: MessageSquare,
    },
  ];
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Your collections workspace</p>
          <h1 className="font-display font-bold">Dashboard</h1>
        </div>
        <Button
          disabled={agent.isPending || invoices.length === 0}
          onClick={() => {
            agent.mutate();
          }}
        >
          <Sparkles />
          {agent.isPending ? "Drafting…" : "Run agent now"}
        </Button>
      </div>
      <section>
        <h2 className="mb-3 text-xl font-bold">Needs you</h2>
        <div className="divide-y rounded-xl border bg-card">
          {needs.map((n) => (
            <Link
              key={n.label}
              to={n.to}
              className="flex min-h-16 items-center gap-3 px-5 py-3 hover:bg-muted"
            >
              <n.icon className="size-5 text-primary" />
              <span className="flex-1 text-sm font-medium">{n.label}</span>
              <span className="flex size-7 items-center justify-center rounded-full bg-secondary text-sm font-semibold">
                {n.value}
              </span>
              <ArrowRight className="size-4 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </section>
      {!checks.every((c) => c.done) && (
        <section className="border-y py-5">
          <h2 className="text-lg font-bold">A good start</h2>
          <div className="mt-3 grid gap-2 lg:grid-cols-3">
            {checks.map((c) => (
              <Link key={c.label} to={c.to} className="flex min-h-11 items-center gap-2 text-sm">
                {c.done ? (
                  <CheckCircle2 className="size-5 shrink-0 text-primary" />
                ) : (
                  <Circle className="size-5 shrink-0 text-muted-foreground" />
                )}
                <span className={c.done ? "text-muted-foreground line-through" : "font-medium"}>
                  {c.label}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{s.label}</p>
              <s.icon className="size-4 text-primary" />
            </div>
            <p className="mt-3 break-words font-display text-3xl font-bold">{s.value}</p>
            <p className="mt-2 text-xs text-muted-foreground">{s.sub}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {[
          { title: "Most overdue", list: overdue.slice(0, 5), to: "/invoices" },
          { title: "Time to call", list: calls.slice(0, 5), to: "/digest" },
        ].map((section) => (
          <section key={section.title}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xl font-bold">{section.title}</h2>
              <Button asChild variant="link">
                <Link to={section.to}>
                  View all <ArrowRight />
                </Link>
              </Button>
            </div>
            <ul className="divide-y rounded-xl border bg-card">
              {section.list.map((i) => (
                <li key={i.id}>
                  <Link
                    to={section.to}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 text-sm hover:bg-muted"
                  >
                    <span className="min-w-0">
                      <b className="block break-words">{i.customer_name}</b>
                      <span className="text-xs text-muted-foreground">{i.invoice_number}</span>
                    </span>
                    <span className="text-right">
                      <b className="block">{money(i.amount, i.currency)}</b>
                      <span className="text-xs text-warning">
                        {daysOverdue(i.due_date, today)} days overdue
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
              {section.list.length === 0 && (
                <li className="p-6">
                  <p className="text-sm text-muted-foreground">
                    {invoices.length === 0 ? "Your invoice list is empty." : "All clear today."}
                  </p>
                  <Button asChild variant="outline" className="mt-3">
                    <Link to="/invoices">
                      {invoices.length === 0 ? "Upload invoices" : "View invoices"}
                    </Link>
                  </Button>
                </li>
              )}
            </ul>
          </section>
        ))}
      </div>
      <section className="flex flex-wrap items-center justify-between gap-4 border-y py-6">
        <div className="flex items-center gap-4">
          <span className="rounded-lg bg-accent p-3">
            <CalendarCheck className="size-6" />
          </span>
          <div>
            <h2 className="text-xl font-bold">Your Monday digest</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Overdue invoices, payment promises and your call list.
            </p>
          </div>
        </div>
        <Button asChild variant="outline">
          <Link to="/digest">
            Open digest <ArrowRight />
          </Link>
        </Button>
      </section>
    </div>
  );
}
