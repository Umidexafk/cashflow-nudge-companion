import { z } from "zod";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { safeReturnPath } from "@/lib/auth-path";
import { actionError } from "@/lib/action-feedback";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GoogleG } from "@/components/google-g";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — PaidUp" },
      { name: "description", content: "Sign in to your PaidUp collections dashboard." },
      { property: "og:title", content: "Sign in — PaidUp" },
      { property: "og:description", content: "Sign in to PaidUp." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: z.object({
    redirect: z
      .string()
      .optional()
      .transform((value) => safeReturnPath(value ?? "")),
  }),
  component: AuthPage,
});

async function oauth(destination: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth?redirect=${encodeURIComponent(destination)}`,
    },
  });
  if (error !== null) {
    toast.error("Google sign-in is unavailable. Use email and password.");
  }
}

function AuthPage(): React.JSX.Element {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const { session } = useAuth();
  const navigate = useNavigate();
  const { redirect: destination } = Route.useSearch();

  useEffect(() => {
    if (session !== null) {
      void navigate({ to: destination, replace: true });
    }
  }, [session, navigate, destination]);

  const submit = async (e: React.SyntheticEvent): Promise<void> => {
    e.preventDefault();
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error !== null) {
          toast.error(error.message);
        }
      } else if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error === null) {
          toast.success("Check your email to confirm your account.");
        } else {
          toast.error(error.message);
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error === null) {
          toast.success("Password reset link sent.");
        } else {
          toast.error(error.message);
        }
      }
    } catch (error) {
      actionError(error instanceof Error ? error : new Error("Sign-in failed"), () => {
        void submit(e);
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-sidebar px-4">
      <div className="w-full max-w-sm rounded-2xl bg-card p-8 shadow-xl">
        <Link to="/" className="font-display text-2xl font-bold text-primary">
          PaidUp
        </Link>
        <h1 className="mt-4 text-xl font-semibold">
          {mode === "signin"
            ? "Welcome back"
            : mode === "signup"
              ? "Create your account"
              : "Reset your password"}
        </h1>
        <form
          onSubmit={(e) => {
            void submit(e);
          }}
          className="mt-6 space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
              }}
            />
          </div>
          {mode !== "forgot" && (
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                }}
              />
            </div>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Sign up"
                  : "Send reset link"}
          </Button>
        </form>
        {mode !== "forgot" && (
          <div className="mt-4 space-y-2">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void oauth(destination).finally(() => {
                  setBusy(false);
                });
              }}
            >
              <GoogleG />
              Continue with Google
            </Button>
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-between text-sm text-muted-foreground">
          <Button
            variant="link"
            size="sm"
            type="button"
            onClick={() => {
              setMode(mode === "signup" ? "signin" : "signup");
            }}
            className="hover:text-foreground"
          >
            {mode === "signup" ? "Have an account? Sign in" : "New here? Sign up"}
          </Button>
          {mode === "signin" && (
            <Button
              variant="link"
              size="sm"
              type="button"
              onClick={() => {
                setMode("forgot");
              }}
              className="hover:text-foreground"
            >
              Forgot password?
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
