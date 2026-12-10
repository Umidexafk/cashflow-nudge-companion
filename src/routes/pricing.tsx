import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — PaidUp" },
      { name: "description", content: "PaidUp is free while we are in pilot." },
      { property: "og:title", content: "Pricing — PaidUp" },
      { property: "og:description", content: "Free while we are in pilot." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Pricing,
});

function Pricing(): React.JSX.Element {
  const { session } = useAuth();
  const plans = [
    {
      name: "Pilot",
      price: "Free while we're in pilot",
      text: "Upload your invoices, review notes and keep control of the follow-up.",
    },
  ];
  return (
    <div className="min-h-screen bg-background px-6 py-12">
      <div className="mx-auto max-w-3xl">
        <Link to="/" className="font-display text-2xl font-bold text-primary">
          PaidUp
        </Link>
        <h1 className="mt-10 font-display text-5xl font-bold">Simple pricing</h1>
        <div className="mt-10 grid gap-6 ">
          {plans.map((p) => (
            <div key={p.name} className="animate-fade-up lift rounded-2xl border bg-card p-8">
              <h2 className="text-lg font-semibold">{p.name}</h2>
              <p className="mt-2 font-display text-4xl font-bold text-primary">{p.price}</p>
              <p className="mt-4 text-muted-foreground">{p.text}</p>
              <Button asChild className="mt-6 w-full">
                <Link to={session === null ? "/auth" : "/dashboard"}>
                  {session === null ? "Join the pilot" : "Dashboard"}
                </Link>
              </Button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
