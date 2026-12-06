import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { settingsQuery, logAction } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Agent rules — PaidUp" }, { name: "description", content: "Control reminder tone, approvals and handoff limits." }, { property: "og:title", content: "Agent rules — PaidUp" }, { property: "og:description", content: "Reminder tone and approval rules." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Settings,
});

const defaults = { company_name: "My company", owner_name: "", sender_email: "", tone: "friendly", first_reminder_days: -3, repeat_every_days: 7, max_reminders: 4, require_approval: true, handoff_amount: 5000, digest_enabled: true, digest_day: 1, digest_hour: 8, timezone: "UTC" };
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const schedule = ["3 days before the due date", "On the due date", "7 days after the due date", "14 days after the due date", "Then it is time for you to call"];

function Settings(): React.JSX.Element {
  const { data } = useQuery(settingsQuery);
  const qc = useQueryClient();
  const [form, setForm] = useState(defaults);
  useEffect(() => {
    if (data !== undefined && data !== null) {
      setForm(data);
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

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold">Agent rules</h1>
        <p className="text-muted-foreground">A simple fixed follow-up rhythm, with you in control of every note.</p>
      </div>
      <div className="space-y-5 rounded-xl border bg-card p-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="company">Your company name</Label>
            <Input id="company" value={form.company_name} onChange={(e) => { setForm({ ...form, company_name: e.target.value }); }} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="owner">Your name for the sign-off</Label>
            <Input id="owner" value={form.owner_name} onChange={(e) => { setForm({ ...form, owner_name: e.target.value }); }} placeholder="Alex" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Tone</Label>
          <div className="flex gap-2">
            {["friendly", "firm", "formal"].map((t) => (
              <Button key={t} type="button" size="sm" variant={form.tone === t ? "default" : "outline"} onClick={() => { setForm({ ...form, tone: t }); }} className="capitalize">{t}</Button>
            ))}
          </div>
        </div>
        <div className="rounded-lg bg-muted p-4">
          <div className="flex items-center gap-2 font-medium"><CalendarDays className="size-4 text-primary" />Reminder schedule</div>
          <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
            {schedule.map((step, i) => <li key={step} className="flex gap-3"><span className="font-semibold text-foreground">{i < 4 ? `${i + 1}.` : "→"}</span>{step}</li>)}
          </ol>
          <p className="mt-3 text-xs text-muted-foreground">Any customer reply pauses this schedule. Reminders are short notes you approve and send yourself.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="handoff_amount">Needs approval from amount</Label>
          <Input id="handoff_amount" type="number" min={0} value={form.handoff_amount} onChange={(e) => { setForm({ ...form, handoff_amount: Number(e.target.value) }); }} />
          <p className="text-xs text-muted-foreground">Invoices this big always need your OK.</p>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg bg-muted p-4">
          <div>
            <p className="font-medium">Approve every message</p>
            <p className="text-xs text-muted-foreground">Recommended while you get started. You always confirm the invoice is still unpaid.</p>
          </div>
          <Switch checked={form.require_approval} onCheckedChange={(v) => { setForm({ ...form, require_approval: v }); }} />
        </div>
        <div className="space-y-3 rounded-lg bg-muted p-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-medium">Weekly digest email</p>
              <p className="text-xs text-muted-foreground">Sends once your email domain is set up. Until then, open the digest page any time.</p>
            </div>
            <Switch aria-label="Weekly digest email" checked={form.digest_enabled} onCheckedChange={(v) => { setForm({ ...form, digest_enabled: v }); }} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="digest_day">Day</Label>
              <select id="digest_day" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={form.digest_day} onChange={(e) => { setForm({ ...form, digest_day: Number(e.target.value) }); }}>
                {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="digest_hour">Hour</Label>
              <select id="digest_hour" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={form.digest_hour} onChange={(e) => { setForm({ ...form, digest_hour: Number(e.target.value) }); }}>
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{`${String(h).padStart(2, "0")}:00`}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="timezone">Timezone</Label>
              <Input id="timezone" value={form.timezone} onChange={(e) => { setForm({ ...form, timezone: e.target.value }); }} />
              <button type="button" className="text-xs text-primary underline" onClick={() => { setForm({ ...form, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }); }}>Use my timezone</button>
            </div>
          </div>
        </div>
        <Button onClick={() => { void save(); }}>Save rules</Button>
      </div>
    </div>
  );
}
