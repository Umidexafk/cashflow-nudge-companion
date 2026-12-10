import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  FileUp,
  MailCheck,
  MessageSquareReply,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { ReplyDemo } from "@/components/reply-demo";
import { PublicFaq } from "@/components/public-faq";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PaidUp — Invoice follow-up without the awkward chasing" },
      {
        name: "description",
        content:
          "PaidUp drafts short, human invoice reminders, pauses when customers reply and keeps you in control of every follow-up.",
      },
      { property: "og:title", content: "PaidUp — Invoice follow-up without the awkward chasing" },
      {
        property: "og:description",
        content:
          "Less chasing. Less mental load. A simple follow-up rhythm that stops when your customer replies.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const steps = [
  {
    icon: FileUp,
    title: "Bring your unpaid invoices",
    text: "Upload a CSV with the invoice, accounts-payable email, PO number and due date. No integration needed.",
  },
  {
    icon: MailCheck,
    title: "Approve a short, human note",
    text: "PaidUp drafts two or three lines in your tone. Check it is still unpaid, then send it from your own email.",
  },
  {
    icon: MessageSquareReply,
    title: "A reply stops the chase",
    text: "Paste the reply. PaidUp spots a payment promise, dispute or wrong contact and pauses the schedule.",
  },
];

const schedule = [
  ["3 days before", "A friendly heads-up"],
  ["Due date", "A simple payment nudge"],
  ["Day 7", "A polite follow-up"],
  ["Day 14", "The final reminder"],
  ["After that", "Time for you to call"],
];

function Home(): React.JSX.Element {
  const { session, loading } = useAuth();
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 mx-auto flex max-w-6xl items-center justify-between gap-3 bg-background px-6 py-4">
        <span className="font-display text-2xl font-bold text-primary">PaidUp</span>
        <nav className="flex flex-wrap items-center justify-end gap-3">
          <a
            href="#how-it-works"
            className="hidden text-sm font-medium text-muted-foreground hover:text-foreground sm:block"
          >
            How it works
          </a>
          <a
            href="#faq"
            className="hidden text-sm font-medium text-muted-foreground hover:text-foreground sm:block"
          >
            FAQ
          </a>
          <Link
            to="/pricing"
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Pricing
          </Link>
          <Button asChild variant="outline" size="sm">
            <Link to={session === null ? "/auth" : "/dashboard"}>
              {loading ? "…" : session === null ? "Sign in" : "Dashboard"}
            </Link>
          </Button>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-6 pb-24 pt-12 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <div>
          <p className="animate-fade-up mb-4 inline-block rounded-full bg-accent px-3 py-1 text-xs font-semibold uppercase tracking-wide text-accent-foreground">
            Follow-up, without the follow-up dread
          </p>
          <h1
            style={{ animationDelay: "80ms" }}
            className="animate-fade-up font-display text-5xl font-bold leading-[1.05] tracking-tight text-foreground md:text-6xl"
          >
            Get paid faster, <span className="text-primary">without the chasing.</span>
          </h1>
          <p
            style={{ animationDelay: "160ms" }}
            className="animate-fade-up mt-6 max-w-xl text-lg text-muted-foreground"
          >
            PaidUp writes the follow-up notes in your name, reads the replies, and tells you when to
            pick up the phone. You approve every note.
          </p>
          <div
            style={{ animationDelay: "240ms" }}
            className="animate-fade-up mt-8 flex flex-wrap gap-3"
          >
            <Button asChild size="lg">
              <Link to={session === null ? "/auth" : "/invoices"}>
                {session === null ? "Join the pilot" : "Your invoices"} <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/pricing">See pricing</Link>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            You approve every note. You send from your own email.
          </p>
        </div>
        <div style={{ animationDelay: "200ms" }} className="animate-fade-up">
          <div className="animate-float-soft rounded-2xl border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Next up</p>
                <p className="mt-1 font-display text-xl font-bold">Northwind · INV-1042</p>
              </div>
              <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
                Ready to review
              </span>
            </div>
            <div className="mt-6 rounded-xl bg-muted p-5 text-sm leading-6">
              <p className="font-medium">Invoice INV-1042</p>
              <p className="mt-3 text-muted-foreground">
                Hi Sam, a quick nudge on INV-1042 for $2,400, due December 2. Could you let me know
                when payment is scheduled?
              </p>
              <p className="mt-3 text-muted-foreground">Thanks, Alex</p>
            </div>
            <div className="mt-4 flex items-center gap-2 text-sm">
              <CheckCircle2 className="size-5 text-primary" />
              Confirmed still unpaid before sending
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-24 border-y bg-card py-20">
        <div className="mx-auto max-w-6xl px-6">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">
            A calmer collections routine
          </p>
          <h2 className="mt-3 max-w-2xl font-display text-3xl font-bold md:text-4xl">
            The work gets followed up. The relationship stays human.
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <div
                key={s.title}
                style={{ animationDelay: `${i * 100}ms` }}
                className="animate-fade-up lift rounded-xl border bg-background p-6"
              >
                <s.icon className="size-8 text-primary" />
                <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-12 px-6 py-24 lg:grid-cols-2 lg:items-start">
        <div>
          <CalendarClock className="size-8 text-primary" />
          <h2 className="mt-4 font-display text-3xl font-bold md:text-4xl">
            A clear rhythm. No daily decisions.
          </h2>
          <p className="mt-4 max-w-lg leading-7 text-muted-foreground">
            PaidUp knows when the next note is due and when it is better for you to pick up the
            phone. Four reminders, then a handoff — never an endless automated sequence.
          </p>
        </div>
        <ol className="rounded-2xl border bg-card p-6">
          {schedule.map(([when, what], i) => (
            <li key={when} className="flex items-center gap-4 border-b py-4 last:border-0">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-bold">
                {i + 1}
              </span>
              <div>
                <p className="font-semibold">{when}</p>
                <p className="text-sm text-muted-foreground">{what}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-16">
        <p className="text-sm font-semibold text-primary">A reply changes the plan</p>
        <h2 className="mt-3 font-display text-3xl font-bold">The conversation comes first.</h2>
        <div className="mt-8">
          <ReplyDemo />
        </div>
      </section>
      <section className="bg-sidebar py-24 text-sidebar-foreground">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <MessageSquareReply className="size-8 text-sidebar-primary" />
            <h2 className="mt-4 font-display text-3xl font-bold md:text-4xl">
              “I’ll pay Friday” means Friday.
            </h2>
            <p className="mt-4 max-w-lg leading-7 opacity-80">
              Paste the customer’s reply into PaidUp. It sets a check date and pauses the reminders,
              resuming only if that date passes. Paid, disputed and wrong-contact invoices leave the
              sequence.
            </p>
          </div>
          <div className="rounded-2xl bg-sidebar-accent p-6">
            <p className="text-sm opacity-70">Customer reply</p>
            <p className="mt-2 rounded-lg bg-background p-4 text-foreground">
              Sorry for the delay — we’ll pay this Friday.
            </p>
            <div className="my-4 flex justify-center">
              <ArrowRight className="rotate-90 text-sidebar-primary" />
            </div>
            <div className="rounded-lg border border-sidebar-border p-4">
              <p className="font-semibold text-sidebar-primary">Reminders paused until Friday</p>
              <p className="mt-1 text-sm opacity-75">
                PaidUp will check again only if the promise passes.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-24">
        <div className="grid gap-10 md:grid-cols-2">
          <div>
            <ShieldCheck className="size-8 text-primary" />
            <h2 className="mt-3 font-display text-3xl font-bold">
              Built to avoid the worst mistake
            </h2>
            <p className="mt-3 leading-7 text-muted-foreground">
              Chasing someone who already paid. Before every reminder, you confirm the invoice is
              still unpaid. Every approval and status change is logged.
            </p>
          </div>
          <ul className="space-y-4">
            {[
              "Still-unpaid confirmation before every message",
              "Accounts-payable email and PO number included",
              "No reminders after a customer replies",
              "You send from your own email — no delivery setup",
              "Full activity log and approval history",
            ].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <Check className="size-5 shrink-0 text-primary" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-4xl scroll-mt-24 px-6 py-20">
        <h2 className="mb-8 font-display text-3xl font-bold">A few good questions</h2>
        <PublicFaq />
      </section>
      <section className="border-y py-16">
        <div className="mx-auto max-w-6xl px-6">
          <p className="text-sm font-semibold text-primary">Pilot pricing</p>
          <h2 className="mt-3 font-display text-3xl font-bold">Free while we're in pilot</h2>
          <p className="mt-4 text-muted-foreground">A calmer routine for your unpaid invoices.</p>
          <Button asChild className="mt-6">
            <Link to={session === null ? "/auth" : "/dashboard"}>
              {session === null ? "Join the pilot" : "Open dashboard"}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
      <section className="border-t bg-card">
        <div className="mx-auto max-w-3xl px-6 py-20 text-center">
          <Phone className="mx-auto size-8 text-primary" />
          <h2 className="mt-4 font-display text-3xl font-bold">
            Take the awkward follow-up off today’s list.
          </h2>
          <p className="mt-3 text-muted-foreground">
            Start with your next CSV export. Your first reminder can be ready in minutes.
          </p>
          <Button asChild size="lg" className="mt-6">
            <Link to={session === null ? "/auth" : "/invoices"}>
              Upload your invoices <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
      <footer className="flex flex-wrap items-center justify-center gap-6 border-t px-6 py-8 text-sm text-muted-foreground">
        <span>© PaidUp</span>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/contact">Contact</Link>
      </footer>
    </div>
  );
}
