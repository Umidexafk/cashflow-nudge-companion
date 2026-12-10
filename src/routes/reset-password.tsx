import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { actionError } from "@/lib/action-feedback";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — PaidUp" },
      { name: "description", content: "Choose a new password using your PaidUp recovery link." },
      { property: "og:title", content: "Set a new password — PaidUp" },
      {
        property: "og:description",
        content: "Choose a new password using your PaidUp recovery link.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword(): React.JSX.Element {
  const [password, setPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("type") === "recovery" || sessionStorage.getItem("paidup-recovery") === "true") {
      setReady(true);
    }
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setReady(true);
      }
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, []);
  const submit = async (e: React.SyntheticEvent): Promise<void> => {
    e.preventDefault();
    if (!ready || busy) {
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error !== null) {
        throw new Error(error.message);
      }
      sessionStorage.removeItem("paidup-recovery");
      toast.success("Password updated");
      await navigate({ to: "/dashboard", replace: true });
    } catch (error) {
      actionError(
        error instanceof Error ? error : new Error("Could not update your password"),
        () => {
          void submit(e);
        },
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-sidebar px-4">
      <form
        onSubmit={(e) => {
          void submit(e);
        }}
        className="w-full max-w-sm space-y-4 rounded-xl bg-card p-8"
      >
        <Link to="/" className="font-display text-2xl font-bold text-primary">
          PaidUp
        </Link>
        <h1 className="font-display text-xl font-bold">Set a new password</h1>
        {ready ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="pw">New password</Label>
              <Input
                id="pw"
                type="password"
                minLength={8}
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                }}
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Saving…" : "Save password"}
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Open the password reset link from your email. If it expired, request a fresh link.
            </p>
            <Button asChild variant="outline" className="w-full">
              <Link to="/auth">Back to sign in</Link>
            </Button>
          </>
        )}
      </form>
    </div>
  );
}
