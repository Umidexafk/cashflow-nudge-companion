import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { actionsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/activity")({
  head: () => ({ meta: [{ title: "Activity log — PaidUp" }, { name: "description", content: "Every action the agent took." }, { property: "og:title", content: "Activity log — PaidUp" }, { property: "og:description", content: "Agent activity." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ActivityLog,
});

function ActivityLog(): React.JSX.Element {
  const { data: actions = [] } = useQuery(actionsQuery);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold">Activity log</h1>
        <p className="text-muted-foreground">Every action by the agent and by you.</p>
      </div>
      <ul className="rounded-xl border bg-card">
        {actions.map((a) => (
          <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-b px-5 py-3 text-sm last:border-0">
            <span className="min-w-0"><span className={`mr-2 rounded px-1.5 py-0.5 text-xs font-semibold ${a.actor === "agent" ? "bg-accent text-accent-foreground" : "bg-secondary"}`}>{a.actor}</span>{a.details ?? a.action}</span>
            <span className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString()}</span>
          </li>
        ))}
        {actions.length === 0 && <li className="px-5 py-6 text-sm text-muted-foreground">No activity yet.</li>}
      </ul>
    </div>
  );
}
