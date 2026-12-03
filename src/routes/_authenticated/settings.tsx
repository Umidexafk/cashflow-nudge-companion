import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { settingsQuery, logAction } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Agent rules — PaidUp" }, { name: "description", content: "Control when and how the agent reminds." }, { property: "og:title", content: "Agent rules — PaidUp" }, { property: "og:description", content: "Agent rules." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Settings,
});

const defaults = { company_name: "My company", tone: "friendly", first_reminder_days: 1, repeat_every_days: 7, max_reminders: 4, require_approval: true, handoff_amount: 5000 };

function Settings(): React.JSX.Element {
  const { data } = useQuery(settingsQuery);
  const qc = useQueryClient();
  const [form, setForm] = useState(defaults);
  useEffect(() => {
    if (data !== undefined && data !== null) {
      setForm({ ...data, handoff_amount: Number(data.handoff_amount) });
    }
  }, [data]);

  const save = async (): Promise<void> => {
    const { data: u } = await supabase.auth.getUser();
    if (u.user === null) {
      return;
    }
    const { error } = await supabase.from("agent_settings").upsert({ ...form, user_id: u.user.id, updated_at: new Date().toISOString() });
    if (error !== null) {
      toast.error("Couldn't save rules.");
      return;
    }
    await logAction("updated_rules", "Agent rules updated");
    toast.success("Rules saved");
    void qc.invalidateQueries();
  };

  const num = (k: "first_reminder_days" | "repeat_every_days" | "max_reminders" | "handoff_amount", label: string, hint: string): React.JSX.Element => (
    <div className="space-y-1.5">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} type="number" min={0} value={form[k]} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })} />
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold">Agent rules</h1>
        <p className="text-muted-foreground">When to remind, what tone to use, when to stop and when to hand over.</p>
      </div>
      <div className="space-y-5 rounded-xl border bg-card p-6">
        <div className="space-y-1.5">
          <Label htmlFor="company">Your company name</Label>
          <Input id="company" value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Tone</Label>
          <div className="flex gap-2">
            {["friendly", "firm", "formal"].map((t) => (
              <Button key={t} type="button" size="sm" variant={form.tone === t ? "default" : "outline"} onClick={() => setForm({ ...form, tone: t })} className="capitalize">{t}</Button>
            ))}
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {num("first_reminder_days", "First reminder after (days late)", "How many days past due before the first reminder.")}
          {num("repeat_every_days", "Repeat every (days)", "Gap between reminders.")}
          {num("max_reminders", "Stop after (reminders)", "Then the invoice goes to a human.")}
          {num("handoff_amount", "Needs approval from amount", "Invoices this big always need your OK.")}
        </div>
        <div className="flex items-center justify-between rounded-lg bg-muted p-4">
          <div>
            <p className="font-medium">Approve every message</p>
            <p className="text-xs text-muted-foreground">Recommended while you get started.</p>
          </div>
          <Switch checked={form.require_approval} onCheckedChange={(v) => setForm({ ...form, require_approval: v })} />
        </div>
        <Button onClick={() => void save()}>Save rules</Button>
      </div>
    </div>
  );
}
