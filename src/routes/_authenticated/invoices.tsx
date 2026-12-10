import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/status-chip";
import { InvoiceDetail } from "@/components/invoice-detail";
import { actionError } from "@/lib/action-feedback";
import { controlInvoice } from "@/lib/invoice-controls";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { classifyReply } from "@/lib/agent.functions";
import { invoicesQuery } from "@/lib/queries";
import { InvoicePayment } from "@/components/invoice-payment";
import { reopenInvoice } from "@/lib/invoice-actions";
import type { PaidInvoiceInput } from "@/lib/invoice-actions";
import { daysOverdue, isActiveInvoice } from "@/lib/rules";
import { InvoiceImport } from "@/components/invoice-import";
import { money, statusLabel } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/invoices")({
  head: () => ({
    meta: [
      { title: "Invoices — PaidUp" },
      { name: "description", content: "Upload and manage unpaid invoices." },
      { property: "og:title", content: "Invoices — PaidUp" },
      { property: "og:description", content: "Unpaid invoices." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Invoices,
});

const SAMPLE =
  "invoice_number,customer_name,contact_name,contact_email,ap_email,po_number,contact_phone,amount,currency,due_date\nINV-1001,Acme Ltd,Jane Doe,jane@acme.com,ap@acme.com,PO-1042,+15551234567,1200,USD,2026-11-01\n";

type Tab = "active" | "paid" | "all";
const TABS: Array<{ value: Tab; label: string }> = [
  { value: "active", label: "Active" },
  { value: "paid", label: "Paid" },
  { value: "all", label: "All" },
];

function Invoices(): React.JSX.Element {
  const { data: invoices = [] } = useQuery(invoicesQuery);
  const [tab, setTab] = useState<Tab>("active");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const qc = useQueryClient();
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const classify = useServerFn(classifyReply);

  const refresh = async (): Promise<void> => {
    await qc.invalidateQueries();
  };

  const reopen = useMutation({
    mutationFn: (inv: PaidInvoiceInput) => reopenInvoice(inv),
    onSuccess: async () => {
      await refresh();
      toast.success("Invoice reopened");
    },
    onError: (e, v) => {
      actionError(e, () => {
        reopen.mutate(v);
      });
    },
  });
  const payingInv = invoices.find((i) => i.id === paying) ?? null;
  const shown = invoices.filter(
    (i) =>
      (tab === "all" ? true : tab === "paid" ? i.status === "paid" : isActiveInvoice(i.status)) &&
      (status === "all" || i.status === status) &&
      `${i.invoice_number} ${i.customer_name} ${i.po_number ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );

  const stillUnpaid = useMutation({
    mutationFn: (id: string) => controlInvoice(id, "confirm"),
    onSuccess: async () => {
      await qc.invalidateQueries();
      toast.success("Confirmed still unpaid");
    },
    onError: (e, v) => {
      actionError(e, () => {
        stillUnpaid.mutate(v);
      });
    },
  });

  const reply = useMutation({
    mutationFn: (v: { invoiceId: string; text: string }) => classify({ data: v }),
    onSuccess: (r) => {
      toast.success(
        `Sorted as "${r.category.replaceAll("_", " ")}": ${r.summary}${r.category === "paid" ? " Check the payment, then mark paid." : ""}`,
      );
      setReplyFor(null);
      setReplyText("");
      void qc.invalidateQueries();
    },
    onError: (e, v) => {
      actionError(e, () => {
        reply.mutate(v);
      });
    },
  });

  const today = new Date();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold">Invoices</h1>
          <p className="text-muted-foreground">
            Your invoices, contacts and follow-ups in one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <a
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`}
              download="paidup-sample.csv"
            >
              Sample CSV
            </a>
          </Button>
          <InvoiceImport
            existing={invoices}
            onDone={() => {
              void qc.invalidateQueries();
            }}
          />
        </div>
      </div>
      <div role="tablist" className="inline-flex rounded-lg border bg-card p-1">
        {TABS.map((t) => (
          <Button
            key={t.value}
            type="button"
            variant="ghost"
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => {
              setTab(t.value);
            }}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${tab === t.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t.label}{" "}
            <span className="opacity-70">
              {
                invoices.filter((i) =>
                  t.value === "all"
                    ? true
                    : t.value === "paid"
                      ? i.status === "paid"
                      : isActiveInvoice(i.status),
                ).length
              }
            </span>
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground" />
          <Input
            className="pl-10"
            aria-label="Search invoices"
            placeholder="Search invoice, client or PO number"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
          />
        </div>
        <select
          aria-label="Filter by status"
          className="rounded-lg border bg-card px-3 text-sm"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
          }}
        >
          <option value="all">All statuses</option>
          {Array.from(new Set(invoices.map((i) => i.status))).map((value) => (
            <option key={value} value={value}>
              {statusLabel(value)}
            </option>
          ))}
        </select>
      </div>
      <div className="hidden overflow-x-auto rounded-xl border bg-card lg:block">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-muted-foreground">
            <tr>
              {["Invoice", "Customer", "Amount", "Due", "Status", "Reminders", ""].map((h) => (
                <th key={h} className="px-4 py-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((i) => {
              const d = daysOverdue(i.due_date, today);
              return (
                <tr
                  key={i.id}
                  className="cursor-pointer border-t align-top hover:bg-muted"
                  onClick={() => {
                    setSelected(i.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setSelected(i.id);
                    }
                  }}
                  tabIndex={0}
                  aria-label={`Open ${i.invoice_number}`}
                >
                  <td className="px-4 py-3 font-medium">
                    {i.invoice_number}
                    {i.po_number !== null && (
                      <div className="text-xs font-normal text-muted-foreground">
                        PO {i.po_number}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {i.customer_name}
                    <div className="text-xs text-muted-foreground">
                      {i.contact_email ?? "no contact email"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      AP: {i.ap_email ?? "not provided"}
                    </div>
                    {i.notes !== null && (
                      <div className="mt-1 whitespace-pre-line text-xs text-muted-foreground">
                        {i.notes}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {money(
                      i.status === "paid" ? (i.original_amount ?? i.amount) : i.amount,
                      i.currency,
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {i.due_date}
                    {d > 0 && i.status !== "paid" && (
                      <div className="text-xs text-destructive">{d} days late</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusChip status={i.status} />
                    {i.status === "paid" && i.paid_at !== null && (
                      <div className="text-xs text-muted-foreground">
                        Paid {i.paid_at.slice(0, 10)}
                        {i.paid_by_label !== null && (
                          <span className="block max-w-48 break-words">by {i.paid_by_label}</span>
                        )}
                      </div>
                    )}
                    {i.amount_received > 0 && i.status !== "paid" && (
                      <div className="text-xs text-muted-foreground">
                        {money(i.amount_received, i.currency)} received
                      </div>
                    )}
                    {i.promised_date !== null && (
                      <div className="text-xs text-muted-foreground">by {i.promised_date}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">{i.reminders_sent}</td>
                  <td
                    className="px-4 py-3"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                  >
                    {i.status === "paid" && (
                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={reopen.isPending}
                          onClick={() => {
                            reopen.mutate(i);
                          }}
                        >
                          Reopen
                        </Button>
                      </div>
                    )}
                    {i.status !== "paid" && (
                      <div className="flex justify-end gap-2">
                        {i.status === "possibly_paid" && (
                          <Button
                            size="sm"
                            onClick={() => {
                              stillUnpaid.mutate(i.id);
                            }}
                          >
                            Still unpaid
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setReplyFor(i.id);
                          }}
                        >
                          Log reply
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setPaying(i.id);
                          }}
                        >
                          Mark paid
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                  {invoices.length === 0
                    ? "No invoices yet. Upload a CSV to begin."
                    : tab === "paid"
                      ? "No paid invoices yet."
                      : "Nothing to chase right now."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 lg:hidden">
        {shown.map((i) => (
          <Button
            key={i.id}
            variant="outline"
            className="h-auto w-full flex-col items-stretch gap-3 whitespace-normal rounded-xl bg-card p-4 text-left"
            onClick={() => {
              setSelected(i.id);
            }}
          >
            <span className="flex items-start justify-between gap-3">
              <span>
                <b className="block">{i.customer_name}</b>
                <span className="text-xs text-muted-foreground">{i.invoice_number}</span>
              </span>
              <b>
                {money(
                  i.status === "paid" ? (i.original_amount ?? i.amount) : i.amount,
                  i.currency,
                )}
              </b>
            </span>
            <span className="flex flex-wrap items-center justify-between gap-2">
              <StatusChip status={i.status} />
              <span className="text-xs text-muted-foreground">Due {i.due_date}</span>
            </span>
          </Button>
        ))}
        {shown.length === 0 && (
          <div className="rounded-xl border bg-card p-6">
            <p className="text-sm text-muted-foreground">
              {invoices.length === 0
                ? "No invoices yet. Add or upload your first invoice."
                : "No invoices match these filters."}
            </p>
            {invoices.length > 0 && (
              <Button
                variant="outline"
                className="mt-3"
                onClick={() => {
                  setSearch("");
                  setStatus("all");
                  setTab("all");
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
        )}
      </div>
      <InvoiceDetail
        invoice={invoices.find((i) => i.id === selected) ?? null}
        onClose={() => {
          setSelected(null);
        }}
        onPay={setPaying}
        onReply={setReplyFor}
      />
      <InvoicePayment
        invoice={payingInv}
        onClose={() => {
          setPaying(null);
        }}
      />
      <Dialog
        open={replyFor !== null}
        onOpenChange={(o) => {
          if (!o) {
            setReplyFor(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Paste the customer's reply</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            The agent sorts it into paid, dispute, need more time or wrong person, and updates the
            invoice.
          </p>
          <Textarea
            aria-label="Customer reply"
            rows={6}
            value={replyText}
            onChange={(e) => {
              setReplyText(e.target.value);
            }}
            placeholder="Hi, we'll pay this by the 20th…"
          />
          <Button
            disabled={reply.isPending || replyText.trim() === "" || replyFor === null}
            onClick={() => {
              if (replyFor !== null) {
                reply.mutate({ invoiceId: replyFor, text: replyText });
              }
            }}
          >
            {reply.isPending ? "Reading…" : "Sort reply"}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
