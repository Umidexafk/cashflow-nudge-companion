import { describe, expect, it } from "vitest";
import {
  suggestColumnMapping,
  mappedSheetRows,
  paidWithin14Days,
  isActiveInvoice,
  applyPayment,
  markPaidWarning,
  reopenStatus,
  approvalBlocker,
  parseCellDate,
  recordsFromGrid,
  planReupload,
  callDue,
  callResultUpdate,
  callTodayList,
  overdueAt,
  overdueSummary,
  checkDateForReply,
  latePayers,
  mapCsvRow,
  mondayOfWeek,
  needsUnpaidCheck,
  recipientFor,
  reminderBlocker,
  riskReason,
  statusForReply,
  termsSuggestion,
} from "@/lib/rules";
import type { AgentRules, CsvInvoice, InvoiceForRules } from "@/lib/rules";

const rules: AgentRules = { require_approval: false, handoff_amount: 5000 };
const today = new Date("2026-12-03T12:00:00Z");
const inv: InvoiceForRules = {
  status: "open",
  due_date: "2026-12-06",
  amount: 1000,
  reminders_sent: 0,
  last_reminded_at: null,
  promised_date: null,
  contact_email: "a@b.co",
  ap_email: null,
};

describe("reminder schedule", () => {
  it("sends the first reminder 3 days before the due date", () => {
    expect(reminderBlocker(inv, today)).toBeNull();
    expect(reminderBlocker({ ...inv, due_date: "2026-12-07" }, today)).toMatch(/not time/u);
  });
  it("sends the second on the due date, then day 7 and day 14", () => {
    expect(reminderBlocker({ ...inv, reminders_sent: 1, due_date: "2026-12-04" }, today)).toMatch(
      /not time/u,
    );
    expect(
      reminderBlocker({ ...inv, reminders_sent: 1, due_date: "2026-12-03" }, today),
    ).toBeNull();
    expect(reminderBlocker({ ...inv, reminders_sent: 2, due_date: "2026-11-27" }, today)).toMatch(
      /not time/u,
    );
    expect(
      reminderBlocker({ ...inv, reminders_sent: 2, due_date: "2026-11-26" }, today),
    ).toBeNull();
    expect(
      reminderBlocker({ ...inv, reminders_sent: 3, due_date: "2026-11-19" }, today),
    ).toBeNull();
  });
  it("stops after four reminders and says to call", () => {
    expect(reminderBlocker({ ...inv, reminders_sent: 4, due_date: "2026-10-01" }, today)).toMatch(
      /call/u,
    );
  });
  it("never reminds paid or disputed invoices", () => {
    expect(reminderBlocker({ ...inv, status: "paid" }, today)).not.toBeNull();
    expect(reminderBlocker({ ...inv, status: "disputed" }, today)).not.toBeNull();
  });
  it("pauses until the check date, then resumes", () => {
    expect(
      reminderBlocker({ ...inv, status: "promised", promised_date: "2026-12-04" }, today),
    ).toMatch(/paused/u);
    expect(
      reminderBlocker({ ...inv, status: "promised", promised_date: "2026-12-03" }, today),
    ).toMatch(/paused/u);
    expect(
      reminderBlocker({ ...inv, status: "promised", promised_date: "2026-12-02" }, today),
    ).toBeNull();
  });
});

describe("replies", () => {
  it("uses the promised date as the check date", () => {
    expect(checkDateForReply("need_more_time", "2026-12-11", today)).toBe("2026-12-11");
  });
  it("checks back in 7 days when no date is given", () => {
    expect(checkDateForReply("other", null, today)).toBe("2026-12-10");
  });
  it("takes paid, disputed and wrong-person invoices out of the sequence", () => {
    expect(checkDateForReply("paid", null, today)).toBeNull();
    expect(statusForReply("paid", "open")).toBe("possibly_paid");
    expect(statusForReply("dispute", "open")).toBe("disputed");
    expect(statusForReply("need_more_time", "open")).toBe("promised");
    expect(statusForReply("wrong_person", "open")).toBe("wrong_contact");
  });
});

describe("safety checks", () => {
  it("sends to accounts payable before the project contact", () => {
    expect(recipientFor({ ap_email: "ap@b.co", contact_email: "a@b.co" })).toBe("ap@b.co");
    expect(recipientFor({ ap_email: null, contact_email: "a@b.co" })).toBe("a@b.co");
  });
  it("asks to re-confirm unpaid after a week", () => {
    expect(needsUnpaidCheck(null, today)).toBe(true);
    expect(needsUnpaidCheck("2026-11-30T12:00:00Z", today)).toBe(false);
    expect(needsUnpaidCheck("2026-11-26T12:00:00Z", today)).toBe(true);
  });
  it("says to call only after the day-14 reminder", () => {
    expect(callDue({ ...inv, due_date: "2026-11-26" }, today)).toBe(false);
    expect(callDue({ ...inv, due_date: "2026-11-19" }, today)).toBe(false);
    expect(callDue({ ...inv, due_date: "2026-11-18" }, today)).toBe(true);
    expect(callDue({ ...inv, due_date: "2026-10-01" }, today)).toBe(true);
  });
  it("sends large invoices for approval", () => {
    expect(riskReason({ ...inv, amount: 6000 }, rules)).toBe("large invoice");
    expect(riskReason(inv, rules)).toBeNull();
    expect(riskReason(inv, { ...rules, require_approval: true })).not.toBeNull();
  });
});

describe("late payers", () => {
  it("calculates days-to-pay from issue date to actual payment, not import date", () => {
    const result = latePayers(
      [
        {
          customer_name: "Acme",
          status: "paid",
          issued_date: "2026-10-01",
          due_date: "2026-10-31",
          paid_at: "2026-11-10",
        },
        {
          customer_name: "Acme",
          status: "paid",
          issued_date: "2026-11-01",
          due_date: "2026-11-15",
          paid_at: "2026-11-21",
        },
        { customer_name: "Acme", status: "open", due_date: "2026-09-01", paid_at: null },
      ],
      today,
    );
    expect(result[0]).toMatchObject({
      avgDaysToPay: 30,
      avgDaysLate: 8,
      paidInvoices: 2,
      latePayments: 2,
      openOverdue: 1,
    });
  });
  it("does not invent payment times for unpaid invoices or missing history", () => {
    expect(
      latePayers(
        [{ customer_name: "New", status: "open", due_date: "2026-01-01", paid_at: null }],
        today,
      )[0],
    ).toMatchObject({ avgDaysLate: null, avgDaysToPay: null, paidInvoices: 0 });
  });
  it("averages days late per customer and suggests terms", () => {
    const r = latePayers(
      [
        {
          customer_name: "Slow",
          status: "paid",
          due_date: "2026-10-01",
          paid_at: "2026-11-10T00:00:00Z",
        },
        {
          customer_name: "Slow",
          status: "paid",
          due_date: "2026-11-01",
          paid_at: "2026-11-21T00:00:00Z",
        },
        {
          customer_name: "Fast",
          status: "paid",
          due_date: "2026-11-01",
          paid_at: "2026-10-30T00:00:00Z",
        },
      ],
      today,
    );
    expect(r[0]).toMatchObject({ customer: "Slow", avgDaysLate: 30 });
    expect(r[1]).toMatchObject({ customer: "Fast", avgDaysLate: 0 });
  });
  it("maps lateness to deposit, late fee or pause", () => {
    expect(termsSuggestion(3)).toMatch(/on time/u);
    expect(termsSuggestion(7)).toMatch(/late fee/u);
    expect(termsSuggestion(14)).toMatch(/deposit/u);
    expect(termsSuggestion(30)).toMatch(/Pause/u);
  });
});

describe("CSV", () => {
  it("imports actual issue and payment dates for completed invoices", () => {
    expect(
      mapCsvRow({
        Invoice: "H-1",
        Customer: "Acme",
        Amount: "100",
        "Due Date": "2026-11-01",
        invoice_date: "2026-10-01",
        paid_date: "2026-11-10",
      }),
    ).toMatchObject({
      ok: true,
      invoice: { issued_date: "2026-10-01", paid_at: null, status: "possibly_paid" },
    });
  });
  it("reads common headers including AP email and PO", () => {
    const r = mapCsvRow({
      "Invoice #": "INV-1",
      Customer: "Acme",
      Email: "x@acme.co",
      "AP Email": "ap@acme.co",
      PO: "PO-9",
      Balance: "$1,200.50",
      "Due Date": "2026-11-15",
    });
    expect(r).toMatchObject({
      ok: true,
      invoice: {
        invoice_number: "INV-1",
        amount: 1200.5,
        due_date: "2026-11-15",
        ap_email: "ap@acme.co",
        po_number: "PO-9",
      },
    });
    expect(mapCsvRow({ Invoice: "X", Customer: "A", Amount: "0", Due: "2026-01-01" }).ok).toBe(
      false,
    );
  });
});

describe("Monday routine", () => {
  it("starts on Monday including Sunday and year boundaries", () => {
    expect(mondayOfWeek(new Date("2026-12-06T12:00:00Z")).toISOString()).toBe(
      "2026-11-30T00:00:00.000Z",
    );
    expect(mondayOfWeek(new Date("2026-12-07T09:00:00Z")).toISOString()).toBe(
      "2026-12-07T00:00:00.000Z",
    );
    expect(mondayOfWeek(new Date("2027-01-01T00:00:00Z")).toISOString()).toBe(
      "2026-12-28T00:00:00.000Z",
    );
  });
});

describe("approval-to-send safeguards", () => {
  it("requires a new unpaid confirmation for every reminder", () => {
    expect(approvalBlocker("pending_approval", false, inv, today)).not.toBeNull();
    expect(approvalBlocker("pending_approval", true, inv, today)).toBeNull();
  });
  it("blocks stale approvals after payment or a reply pause", () => {
    expect(approvalBlocker("approved", true, { ...inv, status: "paid" }, today)).not.toBeNull();
    expect(
      approvalBlocker("approved", true, { ...inv, promised_date: "2026-12-04" }, today),
    ).not.toBeNull();
    expect(approvalBlocker("sent", true, inv, today)).not.toBeNull();
  });
});

describe("weekly digest", () => {
  const base = {
    id: "1",
    status: "open",
    amount: 100,
    paid_at: null,
    promised_date: null,
    created_at: "2026-10-01T00:00:00Z",
  };
  const now = new Date("2026-12-07T09:00:00Z");
  it("buckets overdue amounts by 1-7, 8-14 and 15+ days", () => {
    const s = overdueSummary(
      [
        { ...base, due_date: "2026-12-06" },
        { ...base, due_date: "2026-11-29", amount: 200 },
        { ...base, due_date: "2026-11-01", amount: 300 },
        { ...base, due_date: "2026-12-10" },
      ],
      now,
    );
    expect(s).toEqual({ total: 600, count: 3, buckets: { d1to7: 100, d8to14: 200, d15plus: 300 } });
  });
  it("counts an invoice paid after last Monday as overdue last Monday", () => {
    const lastMonday = new Date("2026-11-30T09:00:00Z");
    const i = { ...base, status: "paid", paid_at: "2026-12-03T00:00:00Z", due_date: "2026-11-20" };
    expect(overdueAt(i, lastMonday)).toBe(true);
    expect(overdueAt(i, now)).toBe(false);
  });
  it("calls 14+ days overdue and broken promises, largest first", () => {
    const list = callTodayList(
      [
        { ...base, id: "a", due_date: "2026-11-23" },
        { ...base, id: "b", due_date: "2026-11-24" },
        {
          ...base,
          id: "c",
          status: "promised",
          promised_date: "2026-12-05",
          due_date: "2026-12-01",
          amount: 900,
        },
        {
          ...base,
          id: "d",
          status: "promised",
          promised_date: "2026-12-09",
          due_date: "2026-11-01",
        },
      ],
      now,
    );
    expect(list.map((i) => i.id)).toEqual(["c", "a"]);
  });
  it("maps call results to invoice changes", () => {
    expect(callResultUpdate("promised", "2026-12-12", now)).toEqual({
      status: "promised",
      promised_date: "2026-12-12",
    });
    expect(callResultUpdate("promised", null, now)).toBeNull();
    expect(callResultUpdate("no_answer", null, now)).toEqual({});
    expect(callResultUpdate("paid", null, now)).toEqual({
      status: "paid",
      paid_at: now.toISOString(),
    });
    expect(callResultUpdate("dispute", null, now)).toEqual({ status: "disputed" });
  });
});

function row(n: string, amount: number, due: string): CsvInvoice {
  return {
    invoice_number: n,
    customer_name: "Acme",
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    ap_email: null,
    po_number: null,
    amount,
    currency: "USD",
    due_date: due,
    issued_date: null,
    paid_at: null,
    status: "open",
  };
}

describe("smart re-upload", () => {
  const saved = [
    { id: "1", invoice_number: "INV-1", amount: 100, due_date: "2026-12-01", status: "open" },
    { id: "2", invoice_number: "INV-2", amount: 200, due_date: "2026-12-01", status: "open" },
    { id: "3", invoice_number: "INV-3", amount: 300, due_date: "2026-12-01", status: "promised" },
    { id: "4", invoice_number: "INV-4", amount: 400, due_date: "2026-12-01", status: "paid" },
  ];
  it("adds new numbers, lists changes, and flags missing open invoices without marking them paid", () => {
    const plan = planReupload(saved, [
      row("inv-1", 100, "2026-12-01"),
      row("INV-2", 250, "2026-12-01"),
      row("INV-9", 50, "2026-12-20"),
    ]);
    expect(plan.added.map((r) => r.invoice_number)).toEqual(["INV-9"]);
    expect(plan.changed).toHaveLength(1);
    expect(plan.changed[0]?.amountFrom).toBe(200);
    expect(plan.changed[0]?.dueFrom).toBeNull();
    expect(plan.missing.map((m) => m.id)).toEqual(["3"]);
    expect(plan.unchanged).toBe(1);
  });
  it("lists a due-date change", () => {
    const plan = planReupload(saved, [row("INV-1", 100, "2026-12-15")]);
    expect(plan.changed[0]?.dueFrom).toBe("2026-12-01");
  });
  it("does not remind possibly-paid invoices", () => {
    expect(reminderBlocker({ ...inv, status: "possibly_paid" }, today)).not.toBeNull();
  });
});

describe("reading messy spreadsheets", () => {
  it("finds the header row below title lines and reads common column names", () => {
    const { records } = recordsFromGrid([
      ["Acme Books — A/R Aging"],
      [""],
      ["Invoice No.", "Client Name", "Open Balance", "Date Due"],
      ["INV-7", "Beta LLC", "$1,250.00", "15/11/2026"],
    ]);
    const m = mapCsvRow(records[0] ?? {});
    expect(m.ok).toBe(true);
    if (m.ok) {
      expect(m.invoice).toMatchObject({
        invoice_number: "INV-7",
        customer_name: "Beta LLC",
        amount: 1250,
        due_date: "2026-11-15",
      });
    }
  });
  it("reads US-style dates", () => {
    expect(parseCellDate("11/05/2026").toISOString().slice(0, 10)).toBe("2026-11-05");
  });
});

describe("marking paid", () => {
  const paymentToday = new Date("2026-12-07T10:00:00Z");

  it("a re-upload never reopens or changes a paid invoice", () => {
    const plan = planReupload(
      [{ id: "p", invoice_number: "INV-P", amount: 500, due_date: "2026-11-01", status: "paid" }],
      [row("INV-P", 900, "2026-12-01")],
    );
    expect(plan.changed).toHaveLength(0);
    expect(plan.missing).toHaveLength(0);
    expect(plan.added).toHaveLength(0);
  });
  it("compares a partly paid invoice against its original amount", () => {
    const plan = planReupload(
      [
        {
          id: "x",
          invoice_number: "INV-X",
          amount: 300,
          original_amount: 1000,
          due_date: "2026-12-01",
          status: "open",
        },
      ],
      [row("INV-X", 1000, "2026-12-01")],
    );
    expect(plan.changed).toHaveLength(0);
  });
  it("asks for confirmation when a promise or unanswered reply exists", () => {
    expect(
      markPaidWarning({ promised_date: "2026-12-12", status: "promised" }, false),
    ).not.toBeNull();
    expect(markPaidWarning({ promised_date: null, status: "open" }, true)).not.toBeNull();
    expect(markPaidWarning({ promised_date: null, status: "open" }, false)).toBeNull();
  });
  it("partial payment lowers the balance and keeps chasing the rest", () => {
    expect(applyPayment(1000, 400)).toEqual({ balance: 600, fullyPaid: false });
    expect(applyPayment(1000, 1000)).toEqual({ balance: 0, fullyPaid: true });
    expect(applyPayment(1000, 0)).toBeNull();
  });
  it("reopen restores the right status", () => {
    expect(reopenStatus("disputed", null, paymentToday)).toBe("disputed");
    expect(reopenStatus("promised", "2026-12-20", paymentToday)).toBe("promised");
    expect(reopenStatus("promised", "2026-12-01", paymentToday)).toBe("open");
    expect(reopenStatus(null, null, paymentToday)).toBe("open");
  });
});

describe("paid history stays accurate", () => {
  it("paid invoices are excluded from every active view without losing history", () => {
    expect(isActiveInvoice("paid")).toBe(false);
    expect(isActiveInvoice("promised")).toBe(true);
    const invoice = {
      id: "p",
      status: "paid",
      amount: 900,
      due_date: "2026-10-01",
      paid_at: "2026-11-10",
      created_at: "2026-09-01",
      promised_date: "2026-10-10",
    };
    expect(overdueSummary([invoice], new Date("2026-12-01")).total).toBe(0);
    expect(callTodayList([invoice], new Date("2026-12-01"))).toHaveLength(0);
  });
  it("suggestions start above 14 average days late, using paid history only", () => {
    const history = [
      {
        customer_name: "A",
        status: "paid",
        due_date: "2026-11-01",
        paid_at: "2026-11-15",
        amount: 1000,
      },
      { customer_name: "A", status: "open", due_date: "2026-01-01", paid_at: null, amount: 300 },
    ];
    expect(latePayers(history, today)[0]).toMatchObject({
      avgDaysLate: 14,
      requiresTermsReview: false,
      unpaidTotal: 300,
      invoices: 2,
    });
    expect(
      latePayers(
        [
          {
            ...history[0],
            customer_name: "A",
            status: "paid",
            due_date: "2026-11-01",
            paid_at: "2026-11-16",
          },
        ],
        today,
      )[0],
    ).toMatchObject({ avgDaysLate: 15, requiresTermsReview: true });
  });
  it("counts an invoice once when paid within 14 days of a sent reminder, not a draft", () => {
    const paid = [{ id: "p", status: "paid", paid_at: "2026-12-15T00:00:00Z" }];
    const sent = {
      invoice_id: "p",
      direction: "outbound",
      status: "sent",
      created_at: "2026-11-01T00:00:00Z",
      sent_at: "2026-12-01T00:00:00Z",
    };
    expect(paidWithin14Days(paid, [sent, sent])).toBe(1);
    expect(paidWithin14Days(paid, [{ ...sent, sent_at: "2026-11-30T00:00:00Z" }])).toBe(0);
    expect(paidWithin14Days(paid, [{ ...sent, status: "cancelled - paid" }])).toBe(0);
    expect(paidWithin14Days([{ ...paid[0], id: "p", status: "open", paid_at: null }], [sent])).toBe(
      0,
    );
  });
});

describe("audit safety and column mapping", () => {
  it("a reported payment never marks an invoice paid automatically", () => {
    expect(statusForReply("paid", "open")).toBe("possibly_paid");
    expect(
      mapCsvRow({
        Invoice: "P-1",
        Customer: "Acme",
        Amount: "100",
        "Due Date": "2026-12-01",
        status: "paid",
      }),
    ).toMatchObject({ ok: true, invoice: { status: "possibly_paid", paid_at: null } });
  });
  it("replies cannot reopen stopped or paid invoices", () => {
    expect(statusForReply("need_more_time", "stopped")).toBe("stopped");
    expect(statusForReply("dispute", "paid")).toBe("paid");
  });
  it("stopped invoices are removed from active views and reminders", () => {
    expect(isActiveInvoice("stopped")).toBe(false);
    expect(reminderBlocker({ ...inv, status: "stopped" }, today)).toBe("status is stopped");
  });
  it("manual matching imports every distinct invoice row", () => {
    const mapping = suggestColumnMapping(["Invoice No.", "Client", "Balance", "Due Date"]);
    expect(mapping["invoice_number"]).toBe("Invoice No.");
    const records = mappedSheetRows(
      [
        { Code: "A-1", Company: "Acme", Value: "100", Deadline: "2026-12-01" },
        { Code: "A-2", Company: "Acme", Value: "200", Deadline: "2026-12-02" },
      ],
      { invoice_number: "Code", customer_name: "Company", amount: "Value", due_date: "Deadline" },
    );
    const results = records.map((record) => mapCsvRow(record));
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ ok: true, invoice: { invoice_number: "A-1", amount: 100 } });
    expect(results[1]).toMatchObject({ ok: true, invoice: { invoice_number: "A-2", amount: 200 } });
  });
});

describe("unknown reply pause", () => {
  it("pauses an unclassified reply for seven days rather than continuing immediately", () => {
    expect(statusForReply("other", "open")).toBe("promised");
    expect(checkDateForReply("other", null, new Date("2026-12-07T12:00:00Z"))).toBe("2026-12-14");
  });
});
