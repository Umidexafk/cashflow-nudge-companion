import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  CheckCircle2,
  Mail,
  MessageSquare,
  Pause,
  Play,
  Square,
  SkipForward,
  Pencil,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import type { Database } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { StatusChip } from "@/components/status-chip";
import { messagesQuery } from "@/lib/queries";
import { SCHEDULE } from "@/lib/rules";
import { money } from "@/lib/format";
import { controlInvoice, reviewMessage } from "@/lib/invoice-controls";
import { reopenInvoice } from "@/lib/invoice-actions";
import { actionError } from "@/lib/action-feedback";

type Invoice = Database["public"]["Tables"]["invoices"]["Row"];
interface Props {
  invoice: Invoice | null;
  onClose: () => void;
  onPay: (id: string) => void;
  onReply: (id: string) => void;
}

/** One invoice, its contacts, message history and available next step.
 * @param props - drawer properties
 * @param props.invoice - selected invoice
 * @param props.onClose - close drawer
 * @param props.onPay - open payment confirmation
 * @param props.onReply - open reply entry
 * @returns invoice drawer
 */
export function InvoiceDetail({ invoice, onClose, onPay, onReply }: Props): React.JSX.Element {
  const { data: messages = [] } = useQuery(messagesQuery);
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState("");
  const [stopConfirm, setStopConfirm] = useState(false);
  const control = useMutation({
    mutationFn: (v: { id: string; action: "pause" | "stop" | "resume" | "confirm" | "skip" }) =>
      controlInvoice(v.id, v.action),
    onSuccess: async (_r, v) => {
      await qc.invalidateQueries();
      setStopConfirm(false);
      toast.success(
        v.action === "confirm"
          ? "Confirmed still unpaid"
          : `Invoice ${v.action === "skip" ? "step skipped" : v.action === "resume" ? "resumed" : v.action === "pause" ? "paused" : "stopped"}`,
      );
    },
    onError: (e, v) => {
      actionError(e, () => {
        control.mutate(v);
      });
    },
  });
  const reopen = useMutation({
    mutationFn: (i: Invoice) => reopenInvoice(i),
    onSuccess: async () => {
      await qc.invalidateQueries();
      toast.success("Invoice reopened; sent steps preserved");
    },
    onError: (e, v) => {
      actionError(e, () => {
        reopen.mutate(v);
      });
    },
  });
  const edit = useMutation({
    mutationFn: (v: { id: string; body: string }) => reviewMessage(v.id, "edit", v.body, false),
    onSuccess: async () => {
      await qc.invalidateQueries();
      setEditing(false);
      toast.success("Draft updated; ready for approval");
    },
    onError: (e, v) => {
      actionError(e, () => {
        edit.mutate(v);
      });
    },
  });
  const history = messages
    .filter((m) => m.invoice_id === invoice?.id)
    .toSorted((a, b) => a.created_at.localeCompare(b.created_at));
  const draft = history.findLast((m) => ["pending_approval", "approved"].includes(m.status));
  const blocked = invoice === null || !["open", "promised"].includes(invoice.status);
  const busy = control.isPending || reopen.isPending || edit.isPending;
  return (
    <Sheet
      open={invoice !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          setEditing(false);
          setStopConfirm(false);
        }
      }}
    >
      <SheetContent side="right" className="w-full overflow-y-auto bg-card sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="pr-8 font-display text-2xl">{invoice?.invoice_number}</SheetTitle>
          <SheetDescription>{invoice?.customer_name}</SheetDescription>
        </SheetHeader>
        {invoice !== null && (
          <div className="mt-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-display text-3xl font-bold">
                {money(
                  invoice.status === "paid"
                    ? (invoice.original_amount ?? invoice.amount)
                    : invoice.amount,
                  invoice.currency,
                )}
              </p>
              <StatusChip status={invoice.status} />
            </div>
            <dl className="grid grid-cols-2 gap-4 border-y py-4 text-sm">
              <div>
                <dt className="text-muted-foreground">Due date</dt>
                <dd className="font-medium">{invoice.due_date}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Promised date</dt>
                <dd className="font-medium">{invoice.promised_date ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Received</dt>
                <dd className="font-medium">{money(invoice.amount_received, invoice.currency)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Last unpaid check</dt>
                <dd className="font-medium">
                  {invoice.confirmed_unpaid_at?.slice(0, 10) ?? "Not confirmed"}
                </dd>
              </div>
            </dl>
            <section>
              <h2 className="font-semibold">Contacts</h2>
              <dl className="mt-3 space-y-2 text-sm">
                {[
                  ["Contact", invoice.contact_name],
                  ["Client email", invoice.contact_email],
                  ["Accounts payable email", invoice.ap_email],
                  ["Phone", invoice.contact_phone],
                  ["PO number", invoice.po_number],
                ].map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[1fr_1.2fr] gap-3">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="break-words">{value ?? "Not provided"}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="border-t pt-5">
              <h2 className="flex items-center gap-2 font-semibold">
                <CalendarClock className="size-4 text-primary" />
                Upcoming steps
              </h2>
              <ol className="mt-3 space-y-3">
                {SCHEDULE.map((day, index) => {
                  const date = new Date(`${invoice.due_date}T00:00:00Z`);
                  date.setUTCDate(date.getUTCDate() + day);
                  const done = index < invoice.reminders_sent;
                  return (
                    <li key={day} className="flex items-center gap-3 text-sm">
                      {done ? (
                        <CheckCircle2 className="size-4 shrink-0 text-primary" />
                      ) : (
                        <CalendarClock className="size-4 shrink-0 text-muted-foreground" />
                      )}
                      <span className="flex-1">
                        {day < 0 ? "Before due" : day === 0 ? "Due date" : `Day ${day}`}
                        <span className="block text-xs text-muted-foreground">
                          {date.toLocaleDateString()} ·{" "}
                          {done
                            ? "Completed or skipped"
                            : invoice.status === "paid" || invoice.status === "stopped"
                              ? "Cancelled"
                              : blocked
                                ? "Paused"
                                : "Not yet sent"}
                        </span>
                      </span>
                      {index === invoice.reminders_sent && !blocked && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Skip next step"
                          title="Skip next step"
                          disabled={busy}
                          onClick={() => {
                            control.mutate({ id: invoice.id, action: "skip" });
                          }}
                        >
                          <SkipForward />
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ol>
              {draft !== undefined && !blocked && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setEditing(!editing);
                      setBody(draft.body);
                    }}
                  >
                    <Pencil />
                    Edit next note
                  </Button>
                  <Button asChild variant="outline">
                    <Link to="/approvals">
                      <Mail />
                      Review note
                    </Link>
                  </Button>
                </div>
              )}
              {!blocked && (
                <div className="mt-3">
                  <Button
                    disabled
                    variant="outline"
                    title="Email delivery needs a verified sender domain"
                  >
                    <Send />
                    Send now · email not connected
                  </Button>
                </div>
              )}
              {editing && draft !== undefined && (
                <div className="mt-3 space-y-3">
                  <Textarea
                    aria-label="Edit reminder"
                    value={body}
                    onChange={(e) => {
                      setBody(e.target.value);
                    }}
                    rows={5}
                  />
                  <Button
                    disabled={busy || body.trim() === ""}
                    onClick={() => {
                      edit.mutate({ id: draft.id, body });
                    }}
                  >
                    {edit.isPending ? "Saving…" : "Save draft"}
                  </Button>
                </div>
              )}
            </section>
            <section className="border-t pt-5">
              <h2 className="font-semibold">Timeline</h2>
              <ol className="mt-3 space-y-5">
                {history.map((m) => (
                  <li key={m.id} className="border-l-2 pl-4">
                    <p className="flex items-center gap-2 text-sm font-medium">
                      {m.direction === "inbound" ? (
                        <MessageSquare className="size-4 text-info" />
                      ) : (
                        <Mail className="size-4 text-primary" />
                      )}
                      {m.direction === "inbound" ? "Client reply" : (m.subject ?? "Reminder")}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {new Date(m.sent_at ?? m.created_at).toLocaleString()} ·{" "}
                      {m.status.replaceAll("_", " ")}
                    </p>
                    <p className="mt-2 whitespace-pre-line break-words text-sm">{m.body}</p>
                  </li>
                ))}
                {history.length === 0 && (
                  <li className="text-sm text-muted-foreground">No messages yet.</li>
                )}
              </ol>
              {invoice.notes !== null && (
                <p className="mt-4 whitespace-pre-line break-words rounded-lg bg-muted p-3 text-sm">
                  {invoice.notes}
                </p>
              )}
            </section>
            <div className="sticky bottom-0 flex flex-wrap gap-2 border-t bg-card py-4">
              {invoice.status === "paid" ? (
                <Button
                  disabled={busy}
                  onClick={() => {
                    reopen.mutate(invoice);
                  }}
                >
                  <Play />
                  {reopen.isPending ? "Reopening…" : "Reopen"}
                </Button>
              ) : (
                <>
                  <Button
                    disabled={busy}
                    onClick={() => {
                      onPay(invoice.id);
                    }}
                  >
                    <CheckCircle2 />
                    Mark paid
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      onReply(invoice.id);
                    }}
                  >
                    <MessageSquare />
                    Log reply
                  </Button>
                  {["paused", "stopped"].includes(invoice.status) ? (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        control.mutate({ id: invoice.id, action: "resume" });
                      }}
                    >
                      <Play />
                      Resume
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        control.mutate({ id: invoice.id, action: "pause" });
                      }}
                    >
                      <Pause />
                      Pause
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    disabled={busy || invoice.status === "stopped"}
                    onClick={() => {
                      setStopConfirm(true);
                    }}
                  >
                    <Square />
                    Stop
                  </Button>
                  {invoice.status === "possibly_paid" && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        control.mutate({ id: invoice.id, action: "confirm" });
                      }}
                    >
                      Confirm still unpaid
                    </Button>
                  )}
                </>
              )}
            </div>
            {stopConfirm && (
              <div className="rounded-lg border border-destructive bg-danger-surface p-4 text-sm">
                <p>Stop following up on this invoice? All waiting notes will be cancelled.</p>
                <div className="mt-3 flex gap-2">
                  <Button
                    variant="destructive"
                    disabled={busy}
                    onClick={() => {
                      control.mutate({ id: invoice.id, action: "stop" });
                    }}
                  >
                    {control.isPending ? "Stopping…" : "Confirm stop"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setStopConfirm(false);
                    }}
                  >
                    Keep following up
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
