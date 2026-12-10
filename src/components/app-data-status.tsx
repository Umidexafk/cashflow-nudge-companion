import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { invoicesQuery, messagesQuery, actionsQuery, settingsQuery } from "@/lib/queries";
import { Button } from "@/components/ui/button";

/** Shared initial load and honest errors instead of misleading empty pages.
 * @param props - content properties
 * @param props.children - current app page
 * @returns loading, error or current page
 */
export function AppDataStatus({ children }: { children: ReactNode }): React.JSX.Element {
  const invoices = useQuery(invoicesQuery);
  const messages = useQuery(messagesQuery);
  const actions = useQuery(actionsQuery);
  const settings = useQuery(settingsQuery);
  const qc = useQueryClient();
  const queries = [invoices, messages, actions, settings];
  const error = queries.find((q) => q.error !== null)?.error;
  if (error !== undefined && error !== null) {
    return (
      <div role="alert" className="rounded-xl border bg-card p-6">
        <AlertCircle className="size-6 text-destructive" />
        <h2 className="mt-3 text-xl font-bold">Your data could not load</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Check your connection and try again. Your saved invoices have not changed.
        </p>
        <Button
          className="mt-4"
          disabled={queries.some((q) => q.isFetching)}
          onClick={() => {
            void qc.invalidateQueries();
          }}
        >
          <RefreshCw />
          {queries.some((q) => q.isFetching) ? "Retrying…" : "Retry"}
        </Button>
      </div>
    );
  }
  if (queries.some((q) => q.isPending)) {
    return (
      <div role="status" aria-label="Loading your workspace" className="space-y-6">
        <div className="h-10 w-48 rounded-lg bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-36 rounded-xl border bg-card" />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">Loading your workspace…</p>
      </div>
    );
  }
  return <>{children}</>;
}
