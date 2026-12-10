import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact — PaidUp" },
      { name: "description", content: "Contact information for the PaidUp pilot." },
      { property: "og:title", content: "Contact — PaidUp" },
      { property: "og:description", content: "Contact information for the PaidUp pilot." },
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
      <h1 className="mt-12 font-display text-3xl font-bold">Contact</h1>
      <p className="mt-6 text-base leading-8 text-muted-foreground">
        PaidUp is in pilot. A public contact address has not been published yet.
      </p>
      <Button asChild variant="outline" className="mt-8">
        <Link to="/">Back to PaidUp</Link>
      </Button>
    </div>
  );
}
