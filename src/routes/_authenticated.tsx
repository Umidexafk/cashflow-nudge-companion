import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Activity, CalendarCheck, FileText, TrendingDown, Inbox, LayoutDashboard, LogOut, Settings } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: AppLayout,
});

const nav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/invoices", label: "Invoices", icon: FileText },
  { to: "/approvals", label: "Approvals", icon: Inbox },
  { to: "/digest", label: "Monday digest", icon: CalendarCheck },
  { to: "/late-payers", label: "Late payers", icon: TrendingDown },
  { to: "/activity", label: "Activity log", icon: Activity },
  { to: "/settings", label: "Agent rules", icon: Settings },
] as const;

function AppLayout(): React.JSX.Element {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && session === null) {
      void navigate({ to: "/auth" });
    }
  }, [loading, session, navigate]);

  if (loading || session === null) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Loading…</div>;
  }
  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <aside className="flex shrink-0 flex-col bg-sidebar p-4 text-sidebar-foreground md:w-60">
        <Link to="/" className="px-2 font-display text-2xl font-bold text-sidebar-primary">PaidUp</Link>
        <nav className="mt-6 flex gap-1 overflow-x-auto md:flex-col">
          {nav.map((n) => (
            <Link key={n.to} to={n.to} className="flex items-center gap-3 whitespace-nowrap rounded-md px-3 py-2 text-sm hover:bg-sidebar-accent" activeProps={{ className: "bg-sidebar-accent font-semibold" }}>
              <n.icon className="size-4" />{n.label}
            </Link>
          ))}
        </nav>
        <button type="button" onClick={() => { void supabase.auth.signOut(); }} className="mt-auto hidden items-center gap-3 rounded-md px-3 py-2 text-sm opacity-80 hover:bg-sidebar-accent md:flex">
          <LogOut className="size-4" />Sign out
        </button>
      </aside>
      <main className="min-w-0 flex-1 p-6 md:p-10"><Outlet /></main>
    </div>
  );
}
