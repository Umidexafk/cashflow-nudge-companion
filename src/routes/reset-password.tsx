import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — PaidUp" },
      { name: "description", content: "Choose a new password for PaidUp." },
      { property: "og:title", content: "Set a new password — PaidUp" },
      { property: "og:description", content: "Choose a new password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword(): React.JSX.Element {
  const [password, setPassword] = useState("");
  const navigate = useNavigate();
  const submit = async (e: React.SyntheticEvent): Promise<void> => {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password });
    if (error !== null) {
      toast.error(error.message);
      return;
    }
    toast.success("Password updated");
    void navigate({ to: "/dashboard" });
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-sidebar px-4">
      <form onSubmit={(e) => { void submit(e); }} className="w-full max-w-sm space-y-4 rounded-2xl bg-card p-8">
        <h1 className="text-xl font-semibold">Set a new password</h1>
        <div className="space-y-1.5">
          <Label htmlFor="pw">New password</Label>
          <Input id="pw" type="password" minLength={8} required value={password} onChange={(e) => { setPassword(e.target.value); }} />
        </div>
        <Button type="submit" className="w-full">Save password</Button>
      </form>
    </div>
  );
}
