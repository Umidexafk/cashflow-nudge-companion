import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms — PaidUp" },
      { name: "description", content: "PaidUp pilot terms and your responsibilities." },
      { property: "og:title", content: "Terms — PaidUp" },
      { property: "og:description", content: "PaidUp pilot terms and your responsibilities." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});
function Page(): React.JSX.Element {
  return (
    <div className="mx-auto min-h-screen max-w-3xl px-6 py-12">
      <Link to="/" className="font-display text-2xl font-bold text-primary">
        PaidUp
      </Link>
      <h1 className="mt-12 font-display text-3xl font-bold">Terms</h1>
      <p className="mt-6 text-base leading-8 text-muted-foreground">
        PaidUp helps you follow up on your own invoices. You are responsible for confirming
        payments, reviewing notes and following the rules in your area. PaidUp does not collect or
        hold client payments. Full pilot terms are being prepared.
      </p>
      <Button asChild variant="outline" className="mt-8">
        <Link to="/">Back to PaidUp</Link>
      </Button>
    </div>
  );
}
