import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy — PaidUp" },
      { name: "description", content: "How PaidUp handles your invoice data." },
      { property: "og:title", content: "Privacy — PaidUp" },
      { property: "og:description", content: "How PaidUp handles your invoice data." },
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
      <h1 className="mt-12 font-display text-3xl font-bold">Privacy</h1>
      <p className="mt-6 text-base leading-8 text-muted-foreground">
        PaidUp stores your invoices in Supabase with access restricted to your account. Reply text
        submitted for classification is processed by an AI service. This is a pilot privacy notice;
        the full policy and retention details are being prepared.
      </p>
      <Button asChild variant="outline" className="mt-8">
        <Link to="/">Back to PaidUp</Link>
      </Button>
    </div>
  );
}
