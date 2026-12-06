import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { invoicesQuery } from "@/lib/queries";
import { latePayers } from "@/lib/rules";

export const Route = createFileRoute("/_authenticated/late-payers")({
  head: () => ({ meta: [{ title: "Late payers — PaidUp" }, { name: "description", content: "Which clients pay late, and what to change." }] }),
  component: LatePayers,
});

function LatePayers(): React.JSX.Element {
  const { data: invoices = [] } = useQuery(invoicesQuery);
  const rows = latePayers(invoices, new Date());
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold">Chronic late payers</h1>
        <p className="text-muted-foreground">Repeat lateness is a terms problem, not a reminder problem.</p>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left text-muted-foreground"><th className="p-3">Client</th><th className="p-3">Invoices</th><th className="p-3">Avg days late</th><th className="p-3">Avg days to pay</th><th className="p-3">Open overdue</th><th className="p-3">Suggestion</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.customer} className="border-b last:border-0">
                <td className="p-3 font-semibold">{r.customer}</td><td className="p-3">{r.invoices}</td>
                <td className="p-3">{r.avgDaysLate ?? "—"}</td><td className="p-3">{r.avgDaysToPay ?? "—"}</td>
                <td className="p-3">{r.openOverdue}</td><td className="p-3">{r.suggestion}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="p-5 text-muted-foreground">Upload invoices, including paid ones with a payment date, to see this report.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
