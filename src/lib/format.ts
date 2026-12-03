export function money(value: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

export const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  paid: "Paid",
  disputed: "Dispute",
  promised: "Promised",
  wrong_contact: "Wrong person",
  handed_off: "With a human",
};
