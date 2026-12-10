export type Tone = "friendly" | "firm" | "formal";

export interface AgentRules {
  require_approval: boolean;
  handoff_amount: number;
}

export interface InvoiceForRules {
  status: string;
  due_date: string;
  amount: number;
  reminders_sent: number;
  last_reminded_at: string | null;
  promised_date: string | null;
  contact_email: string | null;
  ap_email: string | null;
}

const DAY = 86_400_000;

/** Reminder schedule in days relative to the due date: 3 days before, due day, day 7, day 14. */
export const SCHEDULE = [-3, 0, 7, 14] as const;

/** The owner takes over with a call after the final day-14 reminder. */
export const CALL_AFTER_DAYS_OVERDUE = 14;

/** Days after which the owner must re-confirm an invoice is still unpaid. */
export const UNPAID_CHECK_DAYS = 7;

/** Check date set when a customer replies without giving a date. */
export const DEFAULT_PAUSE_DAYS = 7;

export function daysOverdue(dueDate: string, today: Date): number {
  const due = new Date(`${dueDate.slice(0, 10)}T00:00:00Z`).getTime();
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.floor((t - due) / DAY);
}

/**
 * Who the reminder goes to: accounts payable first, then the contact.
 * @param inv - the invoice
 * @returns the email, or null
 */
export function recipientFor(
  inv: Pick<InvoiceForRules, "ap_email" | "contact_email">,
): string | null {
  for (const e of [inv.ap_email, inv.contact_email]) {
    if (e !== null && e.trim() !== "") {
      return e.trim();
    }
  }
  return null;
}

/**
 * Why the agent should not remind now.
 * @param inv - the invoice
 * @param today - current date
 * @returns a reason, or null when a reminder is due
 */
export function reminderBlocker(inv: InvoiceForRules, today: Date): string | null {
  if (inv.status !== "open" && inv.status !== "promised") {
    return `status is ${inv.status}`;
  }
  if (recipientFor(inv) === null) {
    return "no email to send to";
  }
  if (inv.promised_date !== null && daysOverdue(inv.promised_date, today) <= 0) {
    return "paused — customer replied, waiting for the check date";
  }
  const step = SCHEDULE[inv.reminders_sent];
  if (step === undefined) {
    return "schedule finished — time to call";
  }
  if (daysOverdue(inv.due_date, today) < step) {
    return "not time yet";
  }
  if (
    inv.last_reminded_at !== null &&
    today.getTime() - new Date(inv.last_reminded_at).getTime() < DAY
  ) {
    return "reminded recently";
  }
  return null;
}

/**
 * Whether the owner should phone this customer now.
 * @param inv - the invoice
 * @param today - current date
 * @returns true inside the call window
 */
export function callDue(inv: InvoiceForRules, today: Date): boolean {
  if (inv.status !== "open" && inv.status !== "promised") {
    return false;
  }
  if (inv.promised_date !== null && daysOverdue(inv.promised_date, today) <= 0) {
    return false;
  }
  const d = daysOverdue(inv.due_date, today);
  return d > CALL_AFTER_DAYS_OVERDUE;
}

/**
 * Whether the owner must confirm the invoice is still unpaid before more messages.
 * @param confirmedAt - last confirmation time
 * @param today - current date
 * @returns true when never confirmed or confirmed over a week ago
 */
export function needsUnpaidCheck(confirmedAt: string | null, today: Date): boolean {
  if (confirmedAt === null) {
    return true;
  }
  return today.getTime() - new Date(confirmedAt).getTime() >= UNPAID_CHECK_DAYS * DAY;
}

/**
 * Date to check back after a reply pauses the sequence.
 * @param category - reply category
 * @param promised - date the customer promised, if any
 * @param today - current date
 * @returns YYYY-MM-DD check date, or null when the invoice leaves the sequence
 */
export function checkDateForReply(
  category: ReplyCategory,
  promised: string | null,
  today: Date,
): string | null {
  if (category === "paid" || category === "dispute" || category === "wrong_person") {
    return null;
  }
  if (promised !== null && daysOverdue(promised, today) < 0) {
    return promised;
  }
  return new Date(today.getTime() + DEFAULT_PAUSE_DAYS * DAY).toISOString().slice(0, 10);
}

/**
 * Why a drafted message needs human approval.
 * @param inv - the invoice
 * @param rules - the agent rules
 * @returns a reason, or null when it can go out
 */
export function riskReason(inv: InvoiceForRules, rules: AgentRules): string | null {
  if (rules.require_approval) {
    return "approval required for all messages";
  }
  if (inv.amount >= rules.handoff_amount) {
    return "large invoice";
  }
  if (inv.reminders_sent + 1 >= SCHEDULE.length) {
    return "final reminder";
  }
  return null;
}

/**
 * Short phone script for the owner.
 * @param inv - invoice details
 * @param owner - owner's name
 * @returns the script
 */
export function callScript(
  inv: {
    customer_name: string;
    contact_name: string | null;
    invoice_number: string;
    amount: string | number;
    due_date: string;
  },
  owner: string,
): string {
  const who = inv.contact_name ?? "there";
  const me = owner === "" ? "me" : owner;
  return `Hi ${who}, it's ${me}. Quick call about invoice ${inv.invoice_number} for ${inv.amount}, due ${inv.due_date}. Has it reached the right person? Is anything holding it up? Can we agree on a payment date today?`;
}

export interface PayerInvoice {
  customer_name: string;
  status: string;
  due_date: string;
  paid_at: string | null;
  issued_date?: string | null;
  amount?: number;
}

export interface LatePayer {
  customer: string;
  invoices: number;
  paidInvoices: number;
  latePayments: number;
  avgDaysLate: number | null;
  avgDaysToPay: number | null;
  openOverdue: number;
  unpaidTotal: number;
  requiresTermsReview: boolean;
  suggestion: string;
}

/**
 * Suggestion for a customer's terms based on how late they pay.
 * @param avgDaysLate - average days paid after the due date
 * @returns the suggestion
 */
export function termsSuggestion(avgDaysLate: number): string {
  if (avgDaysLate >= 30) {
    return "Pause new work until they're paid up";
  }
  if (avgDaysLate >= 14) {
    return "Ask for a deposit before new work";
  }
  if (avgDaysLate >= 7) {
    return "Add a late fee to your terms";
  }
  return "Pays on time — no change needed";
}

/**
 * Per-customer payment lateness, worst first.
 * @param invoices - all invoices
 * @param today - current date
 * @returns customers with average days late
 */
export function latePayers(invoices: Array<PayerInvoice>, today: Date): Array<LatePayer> {
  const by = new Map<string, Array<PayerInvoice>>();
  for (const i of invoices) {
    by.set(i.customer_name, [...(by.get(i.customer_name) ?? []), i]);
  }
  const out: Array<LatePayer> = [];
  for (const [customer, list] of by) {
    const paid = list.filter(
      (i) =>
        i.status === "paid" && i.paid_at !== null && Number.isFinite(new Date(i.paid_at).getTime()),
    );
    const late = paid.map((i) => Math.max(0, daysOverdue(i.due_date, new Date(i.paid_at ?? ""))));
    const durations = paid.flatMap((i) => {
      if (i.issued_date === undefined || i.issued_date === null) {
        return [];
      }
      const days = daysOverdue(i.issued_date, new Date(i.paid_at ?? ""));
      return Number.isFinite(days) && days >= 0 ? [days] : [];
    });
    const avg =
      late.length === 0
        ? null
        : Math.round((late.reduce((s, d) => s + d, 0) / late.length) * 10) / 10;
    const avgDaysToPay =
      durations.length === 0
        ? null
        : Math.round(durations.reduce((s, d) => s + d, 0) / durations.length);
    const openOverdue = list.filter(
      (i) => i.status !== "paid" && daysOverdue(i.due_date, today) > 0,
    ).length;
    out.push({
      customer,
      invoices: list.length,
      paidInvoices: paid.length,
      latePayments: late.filter((d) => d > 0).length,
      avgDaysLate: avg,
      avgDaysToPay,
      openOverdue,
      requiresTermsReview: avg !== null && avg > 14,
      unpaidTotal: list.filter((i) => i.status !== "paid").reduce((s, i) => s + (i.amount ?? 0), 0),
      suggestion: avg === null ? "Payment history needed" : termsSuggestion(avg),
    });
  }
  return out.toSorted((a, b) => (b.avgDaysLate ?? -1) - (a.avgDaysLate ?? -1));
}

/**
 * Start of the current Monday-to-Sunday reporting week in UTC.
 * @param today - current date
 * @returns the Monday
 */
export function mondayOfWeek(today: Date): Date {
  const monday = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday;
}

/**
 * Enforce approval and a new unpaid confirmation on each message action.
 * @param status - message status
 * @param confirmed - owner confirmed unpaid
 * @param invoice - the invoice
 * @param today - current date
 * @returns a reason, or null
 */
export function approvalBlocker(
  status: string,
  confirmed: boolean,
  invoice: InvoiceForRules,
  today: Date,
): string | null {
  if (!confirmed) {
    return "Confirm this invoice is still unpaid.";
  }
  if (status !== "pending_approval" && status !== "approved") {
    return "This reminder is no longer awaiting approval.";
  }
  return reminderBlocker(invoice, today);
}

export type ReplyCategory = "paid" | "dispute" | "need_more_time" | "wrong_person" | "other";

const REPLY_STATUS = {
  paid: "possibly_paid",
  dispute: "disputed",
  need_more_time: "promised",
  wrong_person: "wrong_contact",
} as const;

/**
 * Invoice status the agent sets after sorting a reply.
 * @param category - the reply category
 * @param current - the invoice's current status
 * @returns the new status
 */
export function statusForReply(category: ReplyCategory, current: string): string {
  if (current === "paid" || current === "stopped") {
    return current;
  }
  return category === "other" ? "promised" : REPLY_STATUS[category];
}

export interface CsvInvoice {
  invoice_number: string;
  customer_name: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  ap_email: string | null;
  po_number: string | null;
  amount: number;
  currency: string;
  due_date: string;
  issued_date: string | null;
  paid_at: string | null;
  status: "open" | "paid" | "possibly_paid";
}

const ALIASES: Record<keyof CsvInvoice, Array<string>> = {
  invoice_number: [
    "invoice_number",
    "invoice",
    "invoice no",
    "invoice #",
    "invoice num",
    "invoice id",
    "invoice ref",
    "number",
    "num",
    "no",
    "inv",
    "inv no",
    "doc number",
    "document number",
    "reference",
    "ref",
    "bill number",
    "bill no",
  ],
  customer_name: [
    "customer_name",
    "customer",
    "customer name",
    "client",
    "client name",
    "company",
    "company name",
    "name",
    "bill to",
    "billed to",
    "account",
    "account name",
    "debtor",
    "party",
    "buyer",
  ],
  contact_name: ["contact_name", "contact", "contact person", "attention", "attn"],
  contact_email: [
    "contact_email",
    "email",
    "e-mail",
    "email address",
    "customer email",
    "client email",
  ],
  contact_phone: ["contact_phone", "phone", "mobile", "phone number", "telephone", "tel", "cell"],
  ap_email: [
    "ap_email",
    "accounts payable email",
    "accounts_payable_email",
    "billing email",
    "billing_email",
    "ap email",
  ],
  po_number: ["po_number", "po", "po #", "po number", "purchase order", "po no"],
  amount: [
    "amount",
    "balance",
    "amount_due",
    "amount due",
    "open balance",
    "balance due",
    "outstanding",
    "outstanding amount",
    "total",
    "total due",
    "total amount",
    "invoice amount",
    "invoice total",
    "grand total",
    "due",
    "value",
    "unpaid",
    "amount outstanding",
  ],
  currency: ["currency", "curr", "ccy"],
  due_date: [
    "due_date",
    "due date",
    "duedate",
    "date due",
    "payment due",
    "payment due date",
    "due on",
    "due by",
    "expiry date",
  ],
  issued_date: [
    "issued_date",
    "invoice_date",
    "invoice date",
    "issue date",
    "date issued",
    "date",
    "txn date",
    "transaction date",
    "created",
  ],
  paid_at: ["paid_at", "paid_date", "paid date", "payment date", "date paid"],
  status: ["status", "state", "payment status"],
};

function normKey(k: string): string {
  return k.toLowerCase().replaceAll(/[^a-z0-9]/gu, "");
}

function pick(row: Record<string, string>, key: keyof CsvInvoice): string {
  const norm: Record<string, string> = {};
  for (const [k, v] of Object.entries(row)) {
    norm[normKey(k)] = v;
  }
  for (const alias of ALIASES[key]) {
    const v = norm[normKey(alias)];
    if (v !== undefined && v.trim() !== "") {
      return v.trim();
    }
  }
  return "";
}

function headerScore(cells: Array<string>): number {
  const keys = new Set(cells.map((c) => normKey(c)));
  const fields: Array<keyof CsvInvoice> = ["invoice_number", "customer_name", "amount", "due_date"];
  return fields.filter((f) => ALIASES[f].some((a) => keys.has(normKey(a)))).length;
}

/**
 * Turn a raw sheet (rows of cells) into records, finding the header row even below title lines.
 * @param grid - rows of cell text
 * @returns records keyed by header, and the header found
 */
export interface SheetRecords {
  records: Array<Record<string, string>>;
  header: Array<string>;
}

export function recordsFromGrid(grid: Array<Array<string>>): SheetRecords {
  let best = 0;
  let bestScore = -1;
  for (let i = 0; i < Math.min(grid.length, 15); i++) {
    const score = headerScore(grid[i] ?? []);
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  const header = (grid[best] ?? []).map((h) => h.trim());
  const records = grid
    .slice(best + 1)
    .flatMap((r) =>
      r.some((c) => c.trim() !== "")
        ? [Object.fromEntries(header.map((h, i) => [h === "" ? `col${i}` : h, r[i] ?? ""]))]
        : [],
    );
  return { records, header } satisfies SheetRecords;
}

/**
 * Parse a date from a spreadsheet cell, accepting YYYY-MM-DD, MM/DD/YYYY and DD/MM/YYYY (when the day is over 12).
 * @param raw - cell text
 * @returns the date, invalid when unreadable
 */
export function parseCellDate(raw: string): Date {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/u.exec(raw.trim());
  if (m !== null) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    const [month, day] = a > 12 ? [b, a] : [a, b];
    return new Date(Date.UTC(y, month - 1, day));
  }
  if (/^\d{4}-\d{2}-\d{2}$/u.test(raw.trim())) {
    return new Date(`${raw.trim()}T00:00:00Z`);
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? d
    : new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export type CsvRowResult = { ok: true; invoice: CsvInvoice } | { ok: false; error: string };

/**
 * Maps a CSV row to an invoice.
 * @param row - the raw CSV row keyed by header
 * @returns the invoice, or an error message
 */
export function mapCsvRow(row: Record<string, string>): CsvRowResult {
  const number = pick(row, "invoice_number");
  const customer = pick(row, "customer_name");
  const amount = Number(pick(row, "amount").replaceAll(/[^0-9.-]/gu, ""));
  const dueRaw = pick(row, "due_date");
  const due = parseCellDate(dueRaw);
  if (number === "" || customer === "") {
    return { ok: false, error: "missing invoice number or customer" };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: `invoice ${number}: invalid amount` };
  }
  if (dueRaw === "" || Number.isNaN(due.getTime())) {
    return { ok: false, error: `invoice ${number}: invalid due date` };
  }
  const opt = (k: keyof CsvInvoice): string | null => {
    const v = pick(row, k);
    return v === "" ? null : v;
  };
  const issuedRaw = opt("issued_date");
  const paidRaw = opt("paid_at");
  const issued = issuedRaw === null ? null : parseCellDate(issuedRaw);
  const paid = paidRaw === null ? null : parseCellDate(paidRaw);
  if (
    (issued !== null && Number.isNaN(issued.getTime())) ||
    (paid !== null && Number.isNaN(paid.getTime()))
  ) {
    return { ok: false, error: `invoice ${number}: invalid issue or payment date` };
  }
  if (issued !== null && (issued > due || (paid !== null && paid < issued))) {
    return { ok: false, error: `invoice ${number}: issue date must precede due and payment dates` };
  }
  const invoice: CsvInvoice = {
    invoice_number: number,
    customer_name: customer,
    contact_name: opt("contact_name"),
    contact_email: opt("contact_email"),
    contact_phone: opt("contact_phone"),
    ap_email: opt("ap_email"),
    po_number: opt("po_number"),
    amount,
    currency: (opt("currency") ?? "USD").toUpperCase(),
    due_date: due.toISOString().slice(0, 10),
    issued_date: issued === null ? null : issued.toISOString().slice(0, 10),
    paid_at: null,
    status: paid !== null || opt("status")?.toLowerCase() === "paid" ? "possibly_paid" : "open",
  };
  return { ok: true, invoice };
}

export interface DigestInvoice {
  id: string;
  status: string;
  due_date: string;
  amount: number;
  paid_at: string | null;
  promised_date: string | null;
  created_at: string;
}

/**
 * Whether an invoice was overdue and unpaid at a given moment.
 * @param inv - the invoice
 * @param at - the moment to check
 * @returns true when overdue then
 */
export function overdueAt(inv: DigestInvoice, at: Date): boolean {
  if (new Date(inv.created_at) > at) {
    return false;
  }
  const paidBefore = inv.paid_at !== null && new Date(inv.paid_at) <= at;
  const closed = inv.status !== "paid" && inv.status !== "open" && inv.status !== "promised";
  return (
    !paidBefore &&
    !closed &&
    !(inv.status === "paid" && inv.paid_at === null) &&
    daysOverdue(inv.due_date, at) > 0
  );
}

export interface OverdueSummary {
  total: number;
  count: number;
  buckets: { d1to7: number; d8to14: number; d15plus: number };
}

/**
 * Overdue totals and aging buckets (1-7, 8-14, 15+ days) at a moment.
 * @param invoices - all invoices
 * @param at - the moment to check
 * @returns the summary
 */
export function overdueSummary(invoices: Array<DigestInvoice>, at: Date): OverdueSummary {
  const list = invoices.filter((i) => overdueAt(i, at));
  const buckets = { d1to7: 0, d8to14: 0, d15plus: 0 };
  for (const i of list) {
    const d = daysOverdue(i.due_date, at);
    if (d <= 7) {
      buckets.d1to7 += i.amount;
    } else if (d <= 14) {
      buckets.d8to14 += i.amount;
    } else {
      buckets.d15plus += i.amount;
    }
  }
  return { total: list.reduce((s, i) => s + i.amount, 0), count: list.length, buckets };
}

/**
 * Invoices the owner should phone today: 14+ days overdue, or a promised date that passed unpaid. Largest first.
 * @param invoices - all invoices
 * @param today - current date
 * @returns invoices to call
 */
export function callTodayList<T extends DigestInvoice>(invoices: Array<T>, today: Date): Array<T> {
  return invoices
    .filter((i) => i.status === "open" || i.status === "promised")
    .filter((i) => {
      if (i.promised_date !== null) {
        return daysOverdue(i.promised_date, today) > 0;
      }
      return daysOverdue(i.due_date, today) >= CALL_AFTER_DAYS_OVERDUE;
    })
    .toSorted((a, b) => b.amount - a.amount);
}

export type CallOutcome = "promised" | "no_answer" | "paid" | "dispute";

export interface CallUpdate {
  status?: string;
  promised_date?: string;
  paid_at?: string;
}

/**
 * Invoice change after logging a call.
 * @param outcome - what happened on the call
 * @param promisedDate - YYYY-MM-DD date the client promised, for "promised"
 * @param now - current time
 * @returns the fields to update, or null when the outcome is invalid
 */
export function callResultUpdate(
  outcome: CallOutcome,
  promisedDate: string | null,
  now: Date,
): CallUpdate | null {
  if (outcome === "no_answer") {
    return {};
  }
  if (outcome === "paid") {
    return { status: "paid", paid_at: now.toISOString() };
  }
  if (outcome === "dispute") {
    return { status: "disputed" };
  }
  if (promisedDate === null || !/^\d{4}-\d{2}-\d{2}$/u.test(promisedDate)) {
    return null;
  }
  return { status: "promised", promised_date: promisedDate };
}

/**
 * Days since the last CSV upload.
 * @param uploadedAt - time of the last upload, or null
 * @param today - current date
 * @returns days, or null when never uploaded
 */
export function dataAgeDays(uploadedAt: string | null, today: Date): number | null {
  return uploadedAt === null ? null : daysOverdue(uploadedAt, today);
}

export interface ExistingInvoice {
  id: string;
  invoice_number: string;
  amount: number;
  due_date: string;
  status: string;
  original_amount?: number | null;
  amount_received?: number;
}

export interface InvoiceChange {
  id: string;
  invoice_number: string;
  incoming: CsvInvoice;
  amountFrom: number | null;
  dueFrom: string | null;
}

export interface ReuploadPlan {
  added: Array<CsvInvoice>;
  changed: Array<InvoiceChange>;
  missing: Array<ExistingInvoice>;
  unchanged: number;
}

/**
 * Compare a newer upload with saved invoices by invoice number.
 * New numbers are added, amount or due-date changes are listed for the owner to approve,
 * and open invoices missing from the file are flagged "possibly paid" (never marked paid).
 * @param existing - saved invoices
 * @param incoming - rows from the new file
 * @returns the plan
 */
export function planReupload(
  existing: Array<ExistingInvoice>,
  incoming: Array<CsvInvoice>,
): ReuploadPlan {
  const byNumber = new Map(existing.map((e) => [e.invoice_number.trim().toLowerCase(), e]));
  const seen = new Set<string>();
  const plan: ReuploadPlan = { added: [], changed: [], missing: [], unchanged: 0 };
  for (const row of incoming) {
    const key = row.invoice_number.trim().toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const old = byNumber.get(key);
    if (old === undefined) {
      plan.added.push(row);
      continue;
    }
    if (old.status === "paid") {
      // A paid invoice is only reopened by the owner clicking Reopen, never by an upload.
      plan.unchanged += 1;
      continue;
    }
    const baseAmount = old.original_amount ?? old.amount;
    const amountChanged = Math.abs(baseAmount - row.amount) >= 0.005;
    const dueChanged = old.due_date.slice(0, 10) !== row.due_date;
    if (amountChanged || dueChanged) {
      plan.changed.push({
        id: old.id,
        invoice_number: old.invoice_number,
        incoming: row,
        amountFrom: amountChanged ? baseAmount : null,
        dueFrom: dueChanged ? old.due_date : null,
      });
    } else {
      plan.unchanged += 1;
    }
  }
  plan.missing = existing.filter(
    (e) =>
      (e.status === "open" || e.status === "promised") &&
      !seen.has(e.invoice_number.trim().toLowerCase()),
  );
  return plan;
}

/**
 * Whether an invoice belongs in active views.
 * @param status - invoice status
 * @returns true for unpaid invoices
 */
export function isActiveInvoice(status: string): boolean {
  return status !== "paid" && status !== "stopped";
}

/** Messages still waiting to go out; these are cancelled when the invoice is paid. */
export const QUEUED_MESSAGE_STATUSES = [
  "pending_approval",
  "approved",
  "scheduled",
  "queued",
  "draft",
] as const;

/**
 * Why the owner must confirm before marking paid, or null when no confirmation is needed.
 * @param inv - the invoice
 * @param unansweredReply - an inbound reply that has not been followed by an outbound message
 * @returns the reason
 */
export function markPaidWarning(
  inv: { promised_date: string | null; status: string },
  unansweredReply: boolean,
): string | null {
  if (inv.promised_date !== null) {
    return `The client promised to pay by ${inv.promised_date}.`;
  }
  if (unansweredReply) {
    return "This invoice has a client reply you haven't answered yet.";
  }
  return null;
}

/**
 * Status to restore when a paid invoice is reopened. Reminders already sent are kept,
 * so the schedule continues from the next step instead of resending.
 * @param before - status saved when it was marked paid
 * @param promisedDate - promised date, if any
 * @param today - current date
 * @returns the status
 */
export function reopenStatus(
  before: string | null,
  promisedDate: string | null,
  today: Date,
): string {
  if (promisedDate !== null && daysOverdue(promisedDate, today) <= 0) {
    return "promised";
  }
  if (before === null || before === "paid" || before === "possibly_paid" || before === "promised") {
    return "open";
  }
  return before;
}

/**
 * Apply a partial payment. Full or larger payments close the invoice.
 * @param balance - current amount still owed
 * @param received - amount just received
 * @returns the new balance and whether it is fully paid, or null when received is not positive
 */
export function applyPayment(
  balance: number,
  received: number,
): { balance: number; fullyPaid: boolean } | null {
  if (!Number.isFinite(received) || received <= 0) {
    return null;
  }
  const left = Math.round((balance - received) * 100) / 100;
  return left <= 0 ? { balance: 0, fullyPaid: true } : { balance: left, fullyPaid: false };
}

/**
 * Count paid invoices settled within 14 days of an actual sent reminder.
 * @param invoices - preserved invoice history
 * @param messages - preserved message history
 * @returns number of invoices, counted once each
 */
export function paidWithin14Days(
  invoices: Array<{ id: string; status: string; paid_at: string | null }>,
  messages: Array<{
    invoice_id: string;
    direction: string;
    status: string;
    created_at: string;
    sent_at?: string | null;
  }>,
): number {
  return invoices.filter(
    (i) =>
      i.status === "paid" &&
      i.paid_at !== null &&
      messages.some((m) => {
        if (
          m.invoice_id !== i.id ||
          m.direction !== "outbound" ||
          m.status !== "sent" ||
          i.paid_at === null
        ) {
          return false;
        }
        const gap = new Date(i.paid_at).getTime() - new Date(m.sent_at ?? m.created_at).getTime();
        return gap >= 0 && gap <= 14 * 86_400_000;
      }),
  ).length;
}

/** Match recognized spreadsheet headers to invoice fields for editable import mapping.
 * @param header - spreadsheet column labels
 * @returns editable column mapping
 */
export function suggestColumnMapping(header: Array<string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(ALIASES).map(([field, aliases]) => [
      field,
      header.find((h) => aliases.some((alias) => normKey(alias) === normKey(h))) ?? "",
    ]),
  );
}

/** Apply the owner's selected columns without changing cell data.
 * @param records - spreadsheet rows
 * @param mapping - selected columns by field
 * @returns normalized invoice records
 */
export function mappedSheetRows(
  records: Array<Record<string, string>>,
  mapping: Record<string, string>,
): Array<Record<string, string>> {
  return records.map((record) =>
    Object.fromEntries(
      Object.entries(mapping)
        .filter(([, column]) => column !== "")
        .map(([field, column]) => [field, record[column] ?? ""]),
    ),
  );
}
