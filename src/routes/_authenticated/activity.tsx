import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Activity, Search, User, Sparkles } from "lucide-react";
import { actionsQuery } from "@/lib/queries";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/activity")({
  head: () => ({
    meta: [
      { title: "Activity log — PaidUp" },
      {
        name: "description",
        content: "A readable history of your invoice actions and agent follow-ups.",
      },
      { property: "og:title", content: "Activity log — PaidUp" },
      {
        property: "og:description",
        content: "A readable history of your invoice actions and agent follow-ups.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ActivityLog,
});

function ActivityLog(): React.JSX.Element {
  const { data: actions = [] } = useQuery(actionsQuery);
  const [search, setSearch] = useState("");
  const [actor, setActor] = useState("all");
  const [period, setPeriod] = useState("all");
  const filtered = actions.filter(
    (a) =>
      (actor === "all" || (actor === "agent" ? a.actor === "agent" : a.actor !== "agent")) &&
      (period === "all" ||
        Date.now() - new Date(a.created_at).getTime() < Number(period) * 86_400_000) &&
      `${a.details ?? ""} ${a.action}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold">Activity log</h1>
        <p className="text-muted-foreground">Every follow-up, reply and decision in one place.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
          <Input
            className="pl-10"
            aria-label="Search activity"
            placeholder="Search activity"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
          />
        </div>
        <select
          aria-label="Filter actor"
          className="rounded-lg border bg-card px-3 text-sm"
          value={actor}
          onChange={(e) => {
            setActor(e.target.value);
          }}
        >
          <option value="all">Everyone</option>
          <option value="you">You</option>
          <option value="agent">Agent</option>
        </select>
        <select
          aria-label="Filter activity period"
          className="rounded-lg border bg-card px-3 text-sm"
          value={period}
          onChange={(e) => {
            setPeriod(e.target.value);
          }}
        >
          <option value="all">All time</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>
      </div>
      <ul className="divide-y rounded-xl border bg-card">
        {filtered.map((a) => (
          <li key={a.id} className="flex items-start gap-3 px-5 py-4">
            <span className="rounded-full bg-secondary p-2 text-primary">
              {a.actor === "agent" ? <Sparkles className="size-4" /> : <User className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-primary">
                  {a.actor === "agent" ? "Agent" : "You"}
                </span>
                <time className="text-xs text-muted-foreground" dateTime={a.created_at}>
                  {new Date(a.created_at).toLocaleString()}
                </time>
              </div>
              <p className="mt-1 break-words text-sm">
                {a.details ??
                  `The ${a.actor === "agent" ? "agent" : "owner"} ${a.action.replaceAll("_", " ")}.`}
              </p>
            </div>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="p-8 text-center">
            <Activity className="mx-auto size-8 text-primary" />
            <p className="mt-3 font-semibold">
              {actions.length === 0 ? "A fresh start" : "No matching activity"}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {actions.length === 0
                ? "Your invoice actions will appear here."
                : "Try a different search or filter."}
            </p>
            {actions.length === 0 ? (
              <Button asChild variant="outline" className="mt-4">
                <Link to="/invoices">View invoices</Link>
              </Button>
            ) : (
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => {
                  setSearch("");
                  setActor("all");
                  setPeriod("all");
                }}
              >
                Clear filters
              </Button>
            )}
          </li>
        )}
      </ul>
    </div>
  );
}
