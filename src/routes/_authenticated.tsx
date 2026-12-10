import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  CalendarCheck,
  FileText,
  TrendingDown,
  Inbox,
  LayoutDashboard,
  LogOut,
  Settings,
  ChevronDown,
  Menu,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { AppDataStatus } from "@/components/app-data-status";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { actionError } from "@/lib/action-feedback";
import { safeReturnPath } from "@/lib/auth-path";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error !== null || data.user === null) {
      throw redirect({ to: "/auth", search: { redirect: safeReturnPath(location.pathname) } });
    }
  },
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
  const { session } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const title = nav.find((n) => n.to === location.pathname)?.label ?? "PaidUp";
  const signOut = useMutation({
    mutationFn: async () => {
      await qc.cancelQueries();
      qc.clear();
      const { error } = await supabase.auth.signOut();
      if (error !== null) {
        throw new Error(error.message);
      }
    },
    onSuccess: async () => {
      toast.success("Signed out");
      await navigate({ to: "/auth", search: { redirect: "/dashboard" }, replace: true });
    },
    onError: (error) => {
      actionError(error, () => {
        signOut.mutate();
      });
    },
  });
  return (
    <div className="min-h-screen bg-background md:pl-60">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-sidebar px-4 py-8 text-sidebar-foreground md:flex">
        <Link to="/" className="mb-10 px-3 font-display text-2xl font-bold text-sidebar-primary">
          PaidUp<span className="text-sidebar-foreground">.</span>
        </Link>
        <nav aria-label="Main navigation" className="space-y-2">
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className="flex min-h-11 items-center gap-3 rounded-lg border-l-2 border-transparent px-3 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent"
              activeProps={{
                className:
                  "border-sidebar-primary bg-sidebar-accent font-semibold text-sidebar-primary",
              }}
            >
              <n.icon className="size-4" />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-sidebar-border pt-5">
          <p className="flex items-center gap-2 px-3 text-xs text-sidebar-foreground/80">
            <ShieldCheck className="size-4 text-sidebar-primary" />
            You stay in control
          </p>
        </div>
      </aside>
      <header className="sticky top-0 z-20 flex h-20 items-center justify-between gap-4 border-b bg-card px-4 sm:px-8">
        <div className="flex items-center gap-3">
          <Link to="/" className="font-display text-xl font-bold text-primary md:hidden">
            PaidUp.
          </Link>
          <span className="hidden text-sm font-semibold text-muted-foreground sm:block">
            {title}
          </span>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="max-w-60" aria-label="Account menu">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
                {(session?.user.email ?? "A").slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden truncate text-sm sm:block">
                {session?.user.email ?? "Your account"}
              </span>
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="break-words">
              {session?.user.email ?? "Your account"}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/settings">
                <Settings className="mr-2 size-4" />
                Agent rules
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={signOut.isPending}
              onSelect={() => {
                signOut.mutate();
              }}
            >
              <LogOut className="mr-2 size-4" />
              {signOut.isPending ? "Signing out…" : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      <main className="app-main mx-auto min-w-0 max-w-7xl px-4 py-6 pb-28 sm:px-8 md:py-8 md:pb-10">
        <AppDataStatus>
          <Outlet />
        </AppDataStatus>
      </main>
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {nav.slice(0, 3).map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs text-muted-foreground"
            activeProps={{ className: "text-primary font-semibold bg-secondary" }}
          >
            <n.icon className="size-5" />
            {n.label}
          </Link>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="h-16 flex-col gap-1 rounded-none text-xs"
              aria-label="More pages"
            >
              <Menu className="size-5" />
              More
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top">
            {nav.slice(3).map((n) => (
              <DropdownMenuItem key={n.to} asChild>
                <Link to={n.to}>
                  <n.icon className="mr-2 size-4" />
                  {n.label}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    </div>
  );
}
