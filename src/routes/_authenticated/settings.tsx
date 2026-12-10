import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CalendarDays, Save, User, SlidersHorizontal, ShieldCheck, Mail } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { settingsQuery, logAction } from "@/lib/queries";
import { actionError } from "@/lib/action-feedback";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Agent rules — PaidUp" },
      {
        name: "description",
        content: "Your sender identity, tone, approval rules and weekly digest preferences.",
      },
      { property: "og:title", content: "Agent rules — PaidUp" },
      {
        property: "og:description",
        content: "Your sender identity, tone, approval rules and weekly digest preferences.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Settings,
});

const defaults = {
  company_name: "My company",
  owner_name: "",
  sender_email: "",
  tone: "friendly",
  first_reminder_days: -3,
  repeat_every_days: 7,
  max_reminders: 4,
  require_approval: true,
  handoff_amount: 5000,
  digest_enabled: true,
  digest_day: 1,
  digest_hour: 8,
  timezone: "UTC",
};
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const schedule = [
  "3 days before the due date",
  "On the due date",
  "7 days after the due date",
  "14 days after the due date",
  "Then it is time for you to call",
];

function Settings(): React.JSX.Element {
  const { data } = useQuery(settingsQuery);
  const qc = useQueryClient();
  const [form, setForm] = useState(defaults);
  const [saved, setSaved] = useState(defaults);
  useEffect(() => {
    if (data === undefined || data === null) {
      return;
    }
    const next = {
      company_name: data.company_name,
      owner_name: data.owner_name,
      sender_email: data.sender_email,
      tone: data.tone,
      first_reminder_days: data.first_reminder_days,
      repeat_every_days: data.repeat_every_days,
      max_reminders: data.max_reminders,
      require_approval: data.require_approval,
      handoff_amount: data.handoff_amount,
      digest_enabled: data.digest_enabled,
      digest_day: data.digest_day,
      digest_hour: data.digest_hour,
      timezone: data.timezone,
    };
    setSaved(next);
    setForm(next);
  }, [data]);
  const dirty = JSON.stringify(saved) !== JSON.stringify(form);
  const save = useMutation({
    mutationFn: async () => {
      if (form.company_name.trim() === "" || form.owner_name.trim() === "") {
        throw new Error("Enter your name and company name");
      }
      if (!Number.isFinite(form.handoff_amount) || form.handoff_amount < 0) {
        throw new Error("Enter an approval amount of zero or more");
      }
      try {
        new Intl.DateTimeFormat("en", { timeZone: form.timezone }).format();
      } catch {
        throw new Error("Choose a valid timezone, such as Europe/London");
      }
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError !== null || auth.user === null) {
        throw new Error("Sign in again to save your rules");
      }
      const { error } = await supabase
        .from("agent_settings")
        .upsert({ ...form, user_id: auth.user.id, updated_at: new Date().toISOString() });
      if (error !== null) {
        throw new Error(error.message);
      }
      await logAction(
        "updated_rules",
        "You updated your sender identity, tone, approval and digest preferences.",
      );
    },
    onSuccess: async () => {
      setSaved(form);
      await qc.invalidateQueries();
      toast.success("Rules saved");
    },
    onError: (error) => {
      actionError(error, () => {
        save.mutate();
      });
    },
  });
  return (
    <form
      className="max-w-3xl space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        if (!save.isPending) {
          save.mutate();
        }
      }}
    >
      <div>
        <h1 className="font-display font-bold">Agent rules</h1>
        <p className="text-muted-foreground">A clear rhythm, with you in control.</p>
      </div>
      <fieldset className="space-y-5 border-t pt-5" disabled={save.isPending}>
        <legend className="flex items-center gap-2 pr-4 font-display text-xl font-bold">
          <User className="size-5 text-primary" />
          Sender
        </legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="company">Company name</Label>
            <Input
              id="company"
              required
              value={form.company_name}
              onChange={(e) => {
                setForm({ ...form, company_name: e.target.value });
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="owner">Sender name</Label>
            <Input
              id="owner"
              required
              value={form.owner_name}
              onChange={(e) => {
                setForm({ ...form, owner_name: e.target.value });
              }}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="sender_email">Sender email</Label>
          <Input
            id="sender_email"
            type="email"
            value={form.sender_email}
            onChange={(e) => {
              setForm({ ...form, sender_email: e.target.value });
            }}
          />
          <p className="text-xs text-muted-foreground">
            Email delivery needs a verified sender domain. Notes currently go from your own inbox.
          </p>
        </div>
      </fieldset>
      <fieldset disabled={save.isPending} className="border-t pt-5">
        <legend className="flex items-center gap-2 pr-4 font-display text-xl font-bold">
          <SlidersHorizontal className="size-5 text-primary" />
          Tone
        </legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {["friendly", "firm", "formal"].map((tone) => (
            <Button
              key={tone}
              type="button"
              variant={form.tone === tone ? "default" : "outline"}
              aria-pressed={form.tone === tone}
              onClick={() => {
                setForm({ ...form, tone });
              }}
              className="capitalize"
            >
              {tone}
            </Button>
          ))}
        </div>
      </fieldset>
      <section className="border-t pt-5">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <CalendarDays className="size-5 text-primary" />
          Schedule
        </h2>
        <ol className="mt-4 space-y-3">
          {schedule.map((step, index) => (
            <li key={step} className="flex items-center gap-3 text-sm">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
                {index < 4 ? index + 1 : "→"}
              </span>
              {step}
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-muted-foreground">
          Replies pause follow-ups. Completed steps are never sent again.
        </p>
      </section>
      <fieldset disabled={save.isPending} className="space-y-5 border-t pt-5">
        <legend className="flex items-center gap-2 pr-4 font-display text-xl font-bold">
          <ShieldCheck className="size-5 text-primary" />
          Approvals
        </legend>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label htmlFor="approval_switch">Approve every message</Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Still-unpaid confirmation is required for each note.
            </p>
          </div>
          <Switch
            id="approval_switch"
            checked={form.require_approval}
            onCheckedChange={(v) => {
              setForm({ ...form, require_approval: v });
            }}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="handoff_amount">Always review invoices above this amount</Label>
          <Input
            id="handoff_amount"
            type="number"
            min={0}
            required
            value={form.handoff_amount}
            onChange={(e) => {
              setForm({ ...form, handoff_amount: Number(e.target.value) });
            }}
          />
          <p className="text-xs text-muted-foreground">
            Notes still wait for your approval while email delivery is not connected.
          </p>
        </div>
      </fieldset>
      <fieldset disabled={save.isPending} className="space-y-5 border-t pt-5">
        <legend className="flex items-center gap-2 pr-4 font-display text-xl font-bold">
          <Mail className="size-5 text-primary" />
          Digest
        </legend>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label htmlFor="digest_switch">Weekly digest email</Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Schedule saved for when your sender domain is connected.
            </p>
          </div>
          <Switch
            id="digest_switch"
            checked={form.digest_enabled}
            onCheckedChange={(v) => {
              setForm({ ...form, digest_enabled: v });
            }}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="digest_day">Day</Label>
            <select
              id="digest_day"
              className="w-full rounded-lg border bg-card px-3 text-sm"
              disabled={!form.digest_enabled}
              value={form.digest_day}
              onChange={(e) => {
                setForm({ ...form, digest_day: Number(e.target.value) });
              }}
            >
              {DAYS.map((day, index) => (
                <option key={day} value={index}>
                  {day}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="digest_hour">Hour</Label>
            <select
              id="digest_hour"
              className="w-full rounded-lg border bg-card px-3 text-sm"
              disabled={!form.digest_enabled}
              value={form.digest_hour}
              onChange={(e) => {
                setForm({ ...form, digest_hour: Number(e.target.value) });
              }}
            >
              {Array.from({ length: 24 }, (_, hour) => (
                <option key={hour} value={hour}>{`${String(hour).padStart(2, "0")}:00`}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="timezone">Timezone</Label>
            <Input
              id="timezone"
              disabled={!form.digest_enabled}
              value={form.timezone}
              onChange={(e) => {
                setForm({ ...form, timezone: e.target.value });
              }}
            />
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-xs"
              disabled={!form.digest_enabled}
              onClick={() => {
                setForm({ ...form, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
              }}
            >
              Use my timezone
            </Button>
          </div>
        </div>
        <Button type="button" variant="outline" disabled title="Requires a verified sending domain">
          Send test digest · email not connected
        </Button>
      </fieldset>
      <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-sm md:bottom-4">
        <span
          className={`text-sm ${dirty ? "font-medium text-warning" : "text-muted-foreground"}`}
          role="status"
        >
          {dirty ? "Unsaved changes" : "All changes saved"}
        </span>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={!dirty || save.isPending}
            onClick={() => {
              setForm(saved);
            }}
          >
            Discard
          </Button>
          <Button type="submit" disabled={!dirty || save.isPending}>
            <Save />
            {save.isPending ? "Saving…" : "Save rules"}
          </Button>
        </div>
      </div>
    </form>
  );
}
