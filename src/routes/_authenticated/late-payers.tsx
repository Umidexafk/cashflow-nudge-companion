import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { invoicesQuery } from "@/lib/queries";
import { latePayers } from "@/lib/rules";
import { money } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/late-payers")({
  head: () => ({
    meta: [
      { title: "Late payers — PaidUp" },
      {
        name: "description",
        content: "Client payment history, average payment times and unpaid balances.",
      },
      { property: "og:title", content: "Late payers — PaidUp" },
      {
        property: "og:description",
        content: "Client payment history, average payment times and unpaid balances.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LatePayers,
});

const SUGGESTIONS = ["Ask for a deposit", "Add a late fee", "Shorten payment terms"];

function LatePayers(): React.JSX.Element {
  const { data: invoices = [] } = useQuery(invoicesQuery);
  const rows = latePayers(invoices, new Date());
  const hasHistory = rows.some((r) => r.paidInvoices > 0);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold">Late payers</h1>
        <p className="text-muted-foreground">
          Repeat lateness is a terms problem, not a reminder problem. Figures use paid invoices
          only.
        </p>
      </div>
      {hasHistory && (
        <div className="space-y-3 lg:hidden">
          {rows.map((r) => (
            <article key={r.customer} className="rounded-xl border bg-card p-5">
              <h2 className="font-semibold">{r.customer}</h2>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                {[
                  ["Invoices", r.invoices],
                  ["Avg days to pay", r.avgDaysToPay ?? "—"],
                  ["Avg days overdue", r.avgDaysLate ?? "—"],
                  ["Unpaid total", money(r.unpaidTotal)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="mt-1 font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              {r.requiresTermsReview && (
                <p className="mt-4 rounded-lg bg-warning-surface p-3 text-sm text-warning">
                  {SUGGESTIONS.join(" · ")}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
      {hasHistory ? (
        <div className="hidden overflow-x-auto rounded-xl border bg-card lg:block">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-muted-foreground">
              <tr>
                {[
                  "Client",
                  "Invoices",
                  "Avg days to pay",
                  "Avg days overdue",
                  "Unpaid total",
                  "Suggestion",
                ].map((h) => (
                  <th key={h} className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const chronic = r.requiresTermsReview;
                return (
                  <tr key={r.customer} className="border-t align-top">
                    <td className="px-4 py-3 font-semibold">{r.customer}</td>
                    <td className="px-4 py-3">{r.invoices}</td>
                    <td className="px-4 py-3">{r.avgDaysToPay ?? "—"}</td>
                    <td className={`px-4 py-3 ${chronic ? "font-semibold text-destructive" : ""}`}>
                      {r.avgDaysLate ?? "—"}
                    </td>
                    <td className="px-4 py-3">{money(r.unpaidTotal)}</td>
                    <td className="px-4 py-3">
                      {chronic ? (
                        <ul className="space-y-0.5">
                          {SUGGESTIONS.map((s) => (
                            <li key={s}>• {s}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-muted-foreground">
                          {r.avgDaysLate === null ? "No paid history yet" : "No change needed"}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed bg-card p-10 text-center">
          <p className="font-display text-xl font-bold">No payment history yet</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Confirm actual payments to see your clients’ payment history.
          </p>
          <Button asChild variant="outline" className="mt-4">
            <Link to="/invoices">View invoices</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
