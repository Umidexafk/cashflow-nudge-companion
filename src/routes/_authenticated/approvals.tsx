import type { Database } from "@/integrations/supabase/types";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, X, Copy, Inbox, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { StatusChip } from "@/components/status-chip";
import { messagesQuery } from "@/lib/queries";
import { recipientFor } from "@/lib/rules";
import { money } from "@/lib/format";
import { reviewMessage } from "@/lib/invoice-controls";
import { actionError } from "@/lib/action-feedback";

export const Route = createFileRoute("/_authenticated/approvals")({
  head: () => ({
    meta: [
      { title: "Approvals — PaidUp" },
      {
        name: "description",
        content: "Review and edit reminder notes after checking invoices are still unpaid.",
      },
      { property: "og:title", content: "Approvals — PaidUp" },
      {
        property: "og:description",
        content: "Review and edit reminder notes after checking invoices are still unpaid.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Approvals,
});

type Message = Database["public"]["Tables"]["messages"]["Row"] & {
  invoices: Pick<
    Database["public"]["Tables"]["invoices"]["Row"],
    | "invoice_number"
    | "customer_name"
    | "contact_email"
    | "ap_email"
    | "po_number"
    | "amount"
    | "currency"
    | "status"
  > | null;
};

function DraftCard({ message }: { message: Message }): React.JSX.Element {
  const [body, setBody] = useState(message.body);
  const [confirmed, setConfirmed] = useState(false);
  const qc = useQueryClient();
  const invoice = message.invoices;
  const act = useMutation({
    mutationFn: (action: "approved" | "rejected" | "sent") =>
      reviewMessage(message.id, action, body, confirmed),
    onSuccess: async (_r, action) => {
      setConfirmed(false);
      await qc.invalidateQueries();
      toast.success(action === "sent" ? "Recorded as sent by you" : `Note ${action}`);
    },
    onError: (e, v) => {
      actionError(e, () => {
        act.mutate(v);
      });
    },
  });
  const copy = useMutation({
    mutationFn: () => navigator.clipboard.writeText(`${message.subject ?? ""}\n\n${body}`),
    onSuccess: () => {
      toast.success("Copied — send from your own email");
    },
    onError: (e) => {
      actionError(e, () => {
        copy.mutate();
      });
    },
  });
  const pending = message.status === "pending_approval";
  return (
    <article className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold">{invoice?.customer_name}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {invoice?.invoice_number} · {money(invoice?.amount ?? 0, invoice?.currency ?? "USD")}
            {invoice?.po_number === null ? "" : ` · PO ${invoice?.po_number ?? ""}`}
          </p>
        </div>
        <StatusChip status={invoice?.status ?? "open"} />
      </div>
      <p className="mt-3 break-words text-xs text-muted-foreground">
        To {invoice === null ? "No email on file" : (recipientFor(invoice) ?? "No email on file")}
      </p>
      {message.risk_reason !== null && (
        <p className="mt-3 rounded-lg bg-warning-surface px-3 py-2 text-xs text-warning">
          {message.risk_reason}
        </p>
      )}
      <p className="mt-4 text-sm font-semibold">{message.subject}</p>
      <Textarea
        aria-label={`Message for ${invoice?.invoice_number ?? "invoice"}`}
        className="mt-2 min-h-36 bg-background"
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
        }}
        disabled={act.isPending}
      />
      <label className="mt-4 flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1 size-4 shrink-0 accent-primary"
          checked={confirmed}
          onChange={(e) => {
            setConfirmed(e.target.checked);
          }}
          disabled={act.isPending}
        />
        <span>I checked my records — this invoice is still unpaid.</span>
      </label>
      <div className="mt-5 flex flex-wrap gap-2">
        {pending ? (
          <>
            <Button
              disabled={!confirmed || act.isPending || body.trim() === ""}
              onClick={() => {
                act.mutate("approved");
              }}
            >
              <Check />
              {act.isPending ? "Updating…" : "Approve"}
            </Button>
            <Button
              variant="outline"
              disabled={act.isPending}
              onClick={() => {
                act.mutate("rejected");
              }}
            >
              <X />
              Reject
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="outline"
              disabled={!confirmed || copy.isPending}
              onClick={() => {
                copy.mutate();
              }}
            >
              <Copy />
              {copy.isPending ? "Copying…" : "Copy for my email"}
            </Button>
            <Button
              disabled={!confirmed || act.isPending || body.trim() === ""}
              onClick={() => {
                act.mutate("sent");
              }}
            >
              <Check />
              {act.isPending ? "Updating…" : "I sent this email"}
            </Button>
          </>
        )}
      </div>
    </article>
  );
}

function Approvals(): React.JSX.Element {
  const { data: messages = [] } = useQuery(messagesQuery);
  const available = messages.filter(
    (m) => m.invoices !== null && ["open", "promised"].includes(m.invoices.status),
  );
  const pending = available.filter((m) => m.status === "pending_approval");
  const ready = available.filter((m) => m.status === "approved");
  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="font-display font-bold">Approvals</h1>
        <p className="text-muted-foreground">
          Check the invoice. Make the note yours. Then approve.
        </p>
      </div>
      <section className="space-y-4">
        <h2 className="text-xl font-bold">
          Waiting for approval{" "}
          <span className="ml-2 rounded-full bg-secondary px-2.5 py-1 text-sm text-primary">
            {pending.length}
          </span>
        </h2>
        {pending.map((m) => (
          <DraftCard key={`${m.id}-${m.status}`} message={m} />
        ))}
        {pending.length === 0 && (
          <div className="rounded-xl border bg-card p-8 text-center">
            <Inbox className="mx-auto size-8 text-primary" />
            <h3 className="mt-3 font-semibold">Nothing waiting for you</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Draft the next notes from your dashboard.
            </p>
            <Button asChild variant="outline" className="mt-4">
              <Link to="/dashboard">
                Go to dashboard <ArrowRight />
              </Link>
            </Button>
          </div>
        )}
      </section>
      {ready.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold">Approved notes ({ready.length})</h2>
          <p className="text-sm text-muted-foreground">
            Email delivery is not connected. Send from your own email, then record it here.
          </p>
          {ready.map((m) => (
            <DraftCard key={`${m.id}-${m.status}`} message={m} />
          ))}
        </section>
      )}
    </div>
  );
}
