import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, FileUp, Inbox, MailCheck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PaidUp — Get unpaid invoices paid, on autopilot" },
      { name: "description", content: "PaidUp's AI agent reads your unpaid invoices, sends polite reminders, sorts replies and marks invoices paid." },
      { property: "og:title", content: "PaidUp — Get unpaid invoices paid, on autopilot" },
      { property: "og:description", content: "An AI collections agent that brings in cash while you approve the risky stuff." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const steps = [
  { icon: FileUp, title: "Upload unpaid invoices", text: "Export a CSV from your accounting software. No integration needed on day one." },
  { icon: MailCheck, title: "The agent sends reminders", text: "Your tone, your timing, your limits. Risky messages wait for your approval." },
  { icon: Inbox, title: "Replies get sorted", text: "Paid, dispute, need more time, or wrong person — invoices update themselves." },
];

function Home(): React.JSX.Element {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <span className="font-display text-2xl font-bold text-primary">PaidUp</span>
        <nav className="flex items-center gap-3">
          <Link to="/pricing" className="text-sm font-medium text-muted-foreground hover:text-foreground">Pricing</Link>
          <Button asChild variant="outline" size="sm"><Link to="/auth">Sign in</Link></Button>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-6 pb-20 pt-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <div>
          <p className="animate-fade-up mb-4 inline-block rounded-full bg-accent px-3 py-1 text-xs font-semibold uppercase tracking-wide text-accent-foreground">AI collections agent</p>
          <h1 style={{ animationDelay: "80ms" }} className="animate-fade-up font-display tracking-tight text-5xl font-bold leading-[1.05] text-foreground md:text-6xl">
            Stop chasing invoices. <span className="text-primary">Start getting paid.</span>
          </h1>
          <p style={{ animationDelay: "160ms" }} className="animate-fade-up mt-6 max-w-xl text-lg text-muted-foreground">
            PaidUp reads your unpaid invoices, sends the right reminder at the right time, understands what customers reply, and keeps your books up to date.
          </p>
          <div style={{ animationDelay: "240ms" }} className="animate-fade-up mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg"><Link to="/auth">Start recovering cash <ArrowRight /></Link></Button>
            <Button asChild size="lg" variant="outline"><Link to="/pricing">See pricing</Link></Button>
          </div>
        </div>
        <div style={{ animationDelay: "200ms" }} className="animate-fade-up"><div className="animate-float-soft rounded-2xl border bg-card p-6 shadow-xl">
          <p className="text-sm text-muted-foreground">Cash recovered this month</p>
          <p className="font-display text-5xl font-bold text-primary">$48,210</p>
          <div className="mt-6 space-y-3">
            {[
              ["INV-1042 · Northwind", "Paid", "bg-accent text-accent-foreground"],
              ["INV-1039 · Globex", "Promised Dec 12", "bg-secondary text-secondary-foreground"],
              ["INV-1031 · Initech", "Dispute → you", "bg-destructive/15 text-destructive"],
            ].map(([a, b, c]) => (
              <div key={a} className="flex items-center justify-between rounded-lg bg-muted px-4 py-3 text-sm">
                <span className="font-medium">{a}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${c}`}>{b}</span>
              </div>
            ))}
          </div>
        </div></div>
      </section>

      <section className="bg-sidebar py-20 text-sidebar-foreground">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="font-display text-3xl font-bold">How it works</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <div key={s.title} style={{ animationDelay: `${i * 120}ms` }} className="animate-fade-up lift rounded-xl bg-sidebar-accent p-6">
                <s.icon className="size-8 text-sidebar-primary" />
                <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm opacity-80">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="grid gap-10 md:grid-cols-2">
          <div>
            <ShieldCheck className="size-8 text-primary" />
            <h2 className="mt-3 font-display text-3xl font-bold">You stay in control</h2>
            <p className="mt-3 text-muted-foreground">Every action the agent takes is logged. Set when it reminds, when it stops, and when it hands over to a human.</p>
          </div>
          <ul className="space-y-3">
            {["Approval queue for risky messages", "Never contacts paid or disputed invoices", "Reminder limits per invoice", "Full activity log"].map((t) => (
              <li key={t} className="flex items-center gap-3"><CheckCircle2 className="size-5 text-primary" />{t}</li>
            ))}
          </ul>
        </div>
      </section>
      <footer className="border-t py-8 text-center text-sm text-muted-foreground">© PaidUp</footer>
    </div>
  );
}
