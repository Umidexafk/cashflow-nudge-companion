export function money(value: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

export const STATUS_LABEL = {
  open: "Active",
  paused: "Paused",
  stopped: "Stopped",
  scheduled: "Scheduled",
  paid: "Paid",
  disputed: "Dispute",
  promised: "Promised",
  wrong_contact: "Wrong person",
  handed_off: "With a human",
  possibly_paid: "Possibly paid, please confirm",
} satisfies Record<string, string>;

export function statusLabel(status: string): string {
  const entry = Object.entries(STATUS_LABEL).find(([key]) => key === status);
  return entry === undefined ? status : entry[1];
}
