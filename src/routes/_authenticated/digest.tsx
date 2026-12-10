import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  actionsQuery,
  invoicesQuery,
  logAction,
  messagesQuery,
  settingsQuery,
} from "@/lib/queries";
import { InvoicePayment } from "@/components/invoice-payment";
import { actionError } from "@/lib/action-feedback";
import {
  callResultUpdate,
  callScript,
  callTodayList,
  dataAgeDays,
  daysOverdue,
  mondayOfWeek,
  needsUnpaidCheck,
  overdueSummary,
} from "@/lib/rules";
import type { CallOutcome } from "@/lib/rules";
import { money } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/digest")({
  head: () => ({
    meta: [
      { title: "Monday digest — PaidUp" },
      {
        name: "description",
        content: "Your weekly overdue summary, call list and payment promises.",
      },
      { property: "og:title", content: "Monday digest — PaidUp" },
      {
        property: "og:description",
        content: "Your weekly overdue summary, call list and payment promises.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Digest,
});

const WEEK = 7 * 86_400_000;
const OUTCOMES: Array<{ value: CallOutcome; label: string }> = [
  { value: "promised", label: "Promised" },
  { value: "no_answer", label: "No answer" },
  { value: "paid", label: "Paid" },
  { value: "dispute", label: "Dispute" },
];

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section className="border-t py-5">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <div className="mt-3 text-sm">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <p className="text-muted-foreground">{children}</p>;
}

function Digest(): React.JSX.Element {
  const { data: invoices = [] } = useQuery(invoicesQuery);
  const { data: messages = [] } = useQuery(messagesQuery);
  const { data: actions = [] } = useQuery(actionsQuery);
  const { data: settings } = useQuery(settingsQuery);
  const qc = useQueryClient();
  const [paying, setPaying] = useState<string | null>(null);
  const [script, setScript] = useState<string | null>(null);
  const [logging, setLogging] = useState<string | null>(null);
  const [promised, setPromised] = useState("");

  const now = new Date();
  const weekAgo = new Date(now.getTime() - WEEK);
  const monday = mondayOfWeek(now);
  const lastMonday = new Date(monday.getTime() - WEEK);
  const lastUpload = actions.find((a) => a.action === "imported_invoices")?.created_at ?? null;
  const age = dataAgeDays(lastUpload, now);
  const current = overdueSummary(
    invoices.filter((i) => i.status !== "paid"),
    now,
  );
  const previous = overdueSummary(invoices, lastMonday);
  const change = current.total - previous.total;
  const calls = callTodayList(invoices, now);
  const recent = messages.filter((m) => new Date(m.created_at) >= weekAgo);
  const active = invoices.filter((i) => i.status === "open" || i.status === "promised");
  const unconfirmed = active.filter((i) => needsUnpaidCheck(i.confirmed_unpaid_at, now));
  const disputes = invoices.filter((i) => i.status === "disputed");
  const wrongPerson = invoices.filter((i) => i.status === "wrong_contact");
  const failed = messages.filter(
    (m) =>
      m.status === "failed" &&
      invoices.some((i) => i.id === m.invoice_id && ["open", "promised"].includes(i.status)),
  );
  const weekEnd = new Date(monday.getTime() + WEEK);
  const promisedThisWeek = active.filter(
    (i) =>
      i.promised_date !== null &&
      new Date(`${i.promised_date}T00:00:00Z`) >= monday &&
      new Date(`${i.promised_date}T00:00:00Z`) < weekEnd,
  );
  const top5 = invoices
    .filter((i) => ["open", "promised"].includes(i.status) && daysOverdue(i.due_date, now) > 0)
    .toSorted((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const logCall = useMutation({
    mutationFn: async ({ id, outcome }: { id: string; outcome: CallOutcome }) => {
      const update = callResultUpdate(
        outcome,
        outcome === "promised" ? promised : null,
        new Date(),
      );
      if (update === null) {
        throw new Error("Pick the date they promised.");
      }
      if (Object.keys(update).length > 0) {
        const { error } = await supabase.from("invoices").update(update).eq("id", id);
        if (error !== null) {
          throw new Error("Couldn't update the invoice.");
        }
      }
      const inv = invoices.find((i) => i.id === id);
      await logAction(
        "logged_call",
        `Call with ${inv?.customer_name ?? "client"} on ${inv?.invoice_number ?? ""}: ${outcome.replace("_", " ")}${outcome === "promised" ? ` for ${promised}` : ""}`,
        id,
      );
    },
    onSuccess: async () => {
      toast.success("Call logged");
      setLogging(null);
      setPromised("");
      await qc.invalidateQueries();
    },
    onError: (e, v) => {
      actionError(e, () => {
        logCall.mutate(v);
      });
    },
  });

  const confirmAll = useMutation({
    mutationFn: async () => {
      const at = new Date().toISOString();
      const { error } = await supabase
        .from("invoices")
        .update({ confirmed_unpaid_at: at })
        .in(
          "id",
          unconfirmed.map((i) => i.id),
        )
        .neq("status", "paid");
      if (error !== null) {
        throw new Error("Couldn't confirm the invoices.");
      }
      await Promise.all(
        unconfirmed.map((i) =>
          logAction("confirmed_unpaid", `You confirmed ${i.invoice_number} is still unpaid`, i.id),
        ),
      );
    },
    onSuccess: async () => {
      toast.success("All confirmed still unpaid");
      await qc.invalidateQueries();
    },
    onError: (e) => {
      actionError(e, () => {
        confirmAll.mutate();
      });
    },
  });

  if (invoices.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-4xl font-bold">
          Your week of {monday.toLocaleDateString()}
        </h1>
        <div className="rounded-xl border border-dashed bg-card p-8 text-center">
          <p className="font-semibold">A calm Monday starts with your invoices</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload this week's unpaid invoices and your digest fills itself in.
          </p>
          <Button asChild className="mt-4">
            <Link to="/invoices">Upload CSV</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <InvoicePayment
        invoice={invoices.find((i) => i.id === paying) ?? null}
        onClose={() => {
          setPaying(null);
        }}
      />
      <div>
        <h1 className="font-display text-4xl font-bold">
          Your week of {monday.toLocaleDateString()}
        </h1>
        <p className="text-muted-foreground">
          Last CSV upload:{" "}
          {lastUpload === null ? "never" : new Date(lastUpload).toLocaleDateString()}
        </p>
      </div>
      {(age === null || age > 7) && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-xl border border-warning bg-warning/15 p-4 text-sm">
          <p className="min-w-0">
            Your data is {age === null ? "of unknown age" : `${age} days old`}. Upload a fresh CSV
            so we don't chase invoices that are already paid.
          </p>
          <Button asChild size="sm">
            <Link to="/invoices">Upload</Link>
          </Button>
        </div>
      )}

      <Section title="Overdue summary">
        <div className="flex flex-wrap gap-8">
          <div>
            <p className="font-display text-3xl font-bold">{money(current.total)}</p>
            <p className="text-muted-foreground">{current.count} invoices</p>
          </div>
          <div>
            <p
              className={`font-display text-3xl font-bold ${change > 0 ? "text-destructive" : "text-primary"}`}
            >
              {change > 0 ? "+" : ""}
              {money(change)}
            </p>
            <p className="text-muted-foreground">vs last Monday</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ["1–7 days", current.buckets.d1to7],
            ["8–14 days", current.buckets.d8to14],
            ["15+ days", current.buckets.d15plus],
          ].map(([label, v]) => (
            <div key={label} className="rounded-lg bg-muted p-3">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="font-semibold">{money(Number(v))}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title={`Call today (${calls.length})`}>
        {calls.length === 0 ? (
          <Empty>Nobody needs a call today. Nice.</Empty>
        ) : (
          <ul className="divide-y">
            {calls.map((i) => (
              <li key={i.id} className="space-y-2 py-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                  <span className="min-w-0">
                    <b>{i.customer_name}</b> · {daysOverdue(i.due_date, now)} days overdue
                    {i.contact_phone === null ? "" : ` · ${i.contact_phone}`}
                  </span>
                  <span className="font-semibold">{money(i.amount)}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setScript(script === i.id ? null : i.id);
                    }}
                  >
                    Show 30-second call script
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setLogging(logging === i.id ? null : i.id);
                    }}
                  >
                    Log call result
                  </Button>
                </div>
                {script === i.id && (
                  <p className="rounded-lg bg-muted p-3">
                    {callScript(i, settings?.owner_name ?? "")}
                  </p>
                )}
                {logging === i.id && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-3">
                    <Input
                      type="date"
                      aria-label="Promised date"
                      value={promised}
                      onChange={(e) => {
                        setPromised(e.target.value);
                      }}
                      className="w-40"
                    />
                    {OUTCOMES.map((o) => (
                      <Button
                        key={o.value}
                        size="sm"
                        disabled={logCall.isPending}
                        onClick={() => {
                          if (o.value === "paid") {
                            setPaying(i.id);
                            setLogging(null);
                          } else {
                            logCall.mutate({ id: i.id, outcome: o.value });
                          }
                        }}
                      >
                        {o.label}
                      </Button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="What the agent did (last 7 days)">
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            [
              "Emails sent",
              recent.filter((m) => m.direction === "outbound" && m.status === "sent").length,
            ],
            [
              "Drafts waiting",
              messages.filter(
                (m) =>
                  m.status === "pending_approval" &&
                  invoices.some(
                    (i) => i.id === m.invoice_id && ["open", "promised"].includes(i.status),
                  ),
              ).length,
            ],
            ["Replies sorted", recent.filter((m) => m.direction === "inbound").length],
            [
              "Invoices paid",
              invoices.filter((i) => i.paid_at !== null && new Date(i.paid_at) >= weekAgo).length,
            ],
          ].map(([label, v]) => (
            <div key={label} className="rounded-lg bg-muted p-3">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="font-display text-2xl font-bold">{v}</p>
            </div>
          ))}
        </div>
        <Link to="/approvals" className="mt-3 inline-block text-primary underline">
          Review drafts
        </Link>
      </Section>

      <Section title="Needs your attention">
        {unconfirmed.length + disputes.length + wrongPerson.length + failed.length === 0 ? (
          <Empty>All clear — nothing needs you right now.</Empty>
        ) : (
          <div className="space-y-4">
            {unconfirmed.length > 0 && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="min-w-0 font-semibold">
                    {unconfirmed.length} invoices need a "still unpaid?" check
                  </p>
                  <Button
                    size="sm"
                    disabled={confirmAll.isPending}
                    onClick={() => {
                      confirmAll.mutate();
                    }}
                  >
                    {confirmAll.isPending ? "Confirming…" : "Confirm all still unpaid"}
                  </Button>
                </div>
                <p className="text-muted-foreground">
                  {unconfirmed.map((i) => i.invoice_number).join(", ")}
                </p>
              </div>
            )}
            {disputes.length > 0 && (
              <p>
                <b>Disputes:</b>{" "}
                {disputes.map((i) => `${i.customer_name} (${i.invoice_number})`).join(", ")}
              </p>
            )}
            {wrongPerson.length > 0 && (
              <p>
                <b>Wrong person:</b>{" "}
                {wrongPerson.map((i) => `${i.customer_name} (${i.invoice_number})`).join(", ")}
              </p>
            )}
            {failed.length > 0 && (
              <p>
                <b>Failed sends:</b> {failed.length}
              </p>
            )}
          </div>
        )}
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Promised this week">
          {promisedThisWeek.length === 0 ? (
            <Empty>No payment promises due this week.</Empty>
          ) : (
            <ul className="space-y-1">
              {promisedThisWeek.map((i) => (
                <li key={i.id}>
                  {i.promised_date} · {i.customer_name} · {money(i.amount)}
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Top 5 largest overdue">
          {top5.length === 0 ? (
            <Empty>Nothing overdue.</Empty>
          ) : (
            <ul className="space-y-1">
              {top5.map((i) => (
                <li key={i.id}>
                  {i.customer_name} · {i.invoice_number} · {money(i.amount)}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
