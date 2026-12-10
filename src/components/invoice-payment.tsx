import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { messagesQuery } from "@/lib/queries";
import { markPaidWarning } from "@/lib/rules";
import { payInvoice, undoInvoicePaid } from "@/lib/invoice-actions";
import type { PaidInvoiceInput } from "@/lib/invoice-actions";
import { actionError } from "@/lib/action-feedback";
import { money } from "@/lib/format";

export interface InvoicePaymentProps {
  invoice: PaidInvoiceInput | null;
  onClose: () => void;
}

/**
 * Shared full/partial payment confirmation for invoice and call-result flows.
 * @param props - invoice and close handler
 * @param props.invoice - invoice being paid
 * @param props.onClose - closes the dialog
 * @returns payment dialog
 */
export function InvoicePayment({ invoice, onClose }: InvoicePaymentProps): React.JSX.Element {
  const [received, setReceived] = useState("");
  const { data: messages = [] } = useQuery(messagesQuery);
  const qc = useQueryClient();
  const inbound = messages.find((m) => m.invoice_id === invoice?.id && m.direction === "inbound");
  const outbound = messages.find(
    (m) => m.invoice_id === invoice?.id && m.direction === "outbound" && m.status === "sent",
  );
  const unanswered =
    inbound !== undefined && (outbound === undefined || inbound.created_at > outbound.created_at);
  const warning = invoice === null ? null : markPaidWarning(invoice, unanswered);
  const undo = useMutation({
    mutationFn: (inv: PaidInvoiceInput) => undoInvoicePaid(inv),
    onSuccess: async () => {
      await qc.invalidateQueries();
      toast.success("Payment undone");
    },
    onError: (error, inv) => {
      actionError(error, () => {
        undo.mutate(inv);
      });
    },
  });
  const payment = useMutation({
    mutationFn: (v: { inv: PaidInvoiceInput; amount: number | null }) =>
      payInvoice(v.inv, v.amount),
    onSuccess: async (result, v) => {
      onClose();
      setReceived("");
      await qc.invalidateQueries();
      const full = v.amount === null || v.amount === v.inv.amount;
      if (full) {
        toast.success(`${v.inv.invoice_number} marked paid`, {
          description: `${result.cancelledCount} queued messages cancelled.`,
          duration: Math.max(0, result.expiresAt - Date.now()),
          action: {
            label: "Undo",
            onClick: () => {
              if (Date.now() > result.expiresAt) {
                toast.error("Undo expired. Use Reopen instead.");
                return;
              }
              undo.mutate(v.inv);
            },
          },
        });
      } else {
        toast.success(`Payment saved. ${money(v.inv.amount - (v.amount ?? 0))} still owed.`);
      }
    },
    onError: (e, v) => {
      actionError(e, () => {
        payment.mutate(v);
      });
    },
  });
  return (
    <Dialog
      open={invoice !== null}
      onOpenChange={(open) => {
        if (!open) {
          setReceived("");
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Payment for {invoice?.invoice_number}</DialogTitle>
        </DialogHeader>
        {warning !== null && (
          <p className="rounded-md border border-warning bg-warning/15 p-3 text-sm">
            {warning} Confirm the money has arrived before continuing.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          Balance: {money(invoice?.amount ?? 0)}. Paying in full stops all queued reminders and
          keeps the invoice in history.
        </p>
        <Button
          disabled={payment.isPending || invoice === null}
          onClick={() => {
            if (invoice !== null) {
              payment.mutate({ inv: invoice, amount: null });
            }
          }}
        >
          {payment.isPending
            ? "Saving payment…"
            : warning === null
              ? "Paid in full"
              : "Yes, paid in full"}
        </Button>
        <div className="border-t pt-4">
          <label htmlFor="payment-received" className="text-sm font-medium">
            Partial payment received
          </label>
          <div className="mt-2 flex gap-2">
            <Input
              id="payment-received"
              type="number"
              min="0.01"
              max={invoice?.amount}
              step="0.01"
              placeholder="Amount received"
              value={received}
              onChange={(e) => {
                setReceived(e.target.value);
              }}
            />
            <Button
              variant="outline"
              disabled={
                payment.isPending ||
                invoice === null ||
                !Number.isFinite(Number(received)) ||
                Number(received) <= 0 ||
                Number(received) > (invoice?.amount ?? 0)
              }
              onClick={() => {
                if (invoice !== null) {
                  payment.mutate({ inv: invoice, amount: Number(received) });
                }
              }}
            >
              {payment.isPending ? "Saving…" : "Save payment"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
