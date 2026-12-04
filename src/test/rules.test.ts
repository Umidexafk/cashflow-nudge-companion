import { describe, expect, it } from "vitest";
import { mapCsvRow, reminderBlocker, riskReason, statusForReply } from "@/lib/rules";
import type { AgentRules, InvoiceForRules } from "@/lib/rules";

const rules: AgentRules = { first_reminder_days: 1, repeat_every_days: 7, max_reminders: 4, require_approval: false, handoff_amount: 5000 };
const inv: InvoiceForRules = { status: "open", due_date: "2026-11-01", amount: 1000, reminders_sent: 0, last_reminded_at: null, promised_date: null, contact_email: "a@b.co" };
const today = new Date("2026-12-03T12:00:00Z");

describe("agent rules", () => {
  it("reminds an overdue open invoice", () => {
    expect(reminderBlocker(inv, rules, today)).toBeNull();
  });
  it("stops after the reminder limit", () => {
    expect(reminderBlocker({ ...inv, reminders_sent: 4 }, rules, today)).toMatch(/limit/u);
  });
  it("waits between reminders", () => {
    expect(reminderBlocker({ ...inv, last_reminded_at: "2026-12-01T00:00:00Z" }, rules, today)).toMatch(/recently/u);
  });
  it("never reminds paid or disputed invoices", () => {
    expect(reminderBlocker({ ...inv, status: "paid" }, rules, today)).not.toBeNull();
    expect(reminderBlocker({ ...inv, status: "disputed" }, rules, today)).not.toBeNull();
  });
  it("respects a payment promise", () => {
    expect(reminderBlocker({ ...inv, status: "promised", promised_date: "2026-12-20" }, rules, today)).toMatch(/promised/u);
  });
  it("sends large invoices for approval", () => {
    expect(riskReason({ ...inv, amount: 6000 }, rules)).toBe("large invoice");
    expect(riskReason(inv, rules)).toBeNull();
    expect(riskReason(inv, { ...rules, require_approval: true })).not.toBeNull();
  });
  it("maps reply categories to statuses", () => {
    expect(statusForReply("paid", "open")).toBe("paid");
    expect(statusForReply("dispute", "open")).toBe("disputed");
    expect(statusForReply("need_more_time", "open")).toBe("promised");
    expect(statusForReply("wrong_person", "open")).toBe("wrong_contact");
  });
  it("reads common CSV headers", () => {
    const r = mapCsvRow({ "Invoice #": "INV-1", Customer: "Acme", Email: "x@acme.co", Balance: "$1,200.50", "Due Date": "2026-11-15" });
    expect(r).toMatchObject({ ok: true, invoice: { invoice_number: "INV-1", amount: 1200.5, due_date: "2026-11-15" } });
    expect(mapCsvRow({ Invoice: "X", Customer: "A", Amount: "0", Due: "2026-01-01" }).ok).toBe(false);
  });
});
