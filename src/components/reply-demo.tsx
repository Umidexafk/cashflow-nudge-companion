import { useState } from "react";
import { CalendarClock, ShieldCheck, UserRound, CirclePause } from "lucide-react";
import { Button } from "@/components/ui/button";

const replies = [
  {
    text: "I'll pay Friday",
    category: "Payment promised",
    action: "Reminders pause until Friday.",
    owner: "Check the payment after the promised date.",
    icon: CalendarClock,
  },
  {
    text: "Already paid last week",
    category: "Possibly paid",
    action: "The follow-up stops for a payment check.",
    owner: "Confirm the money arrived before marking paid.",
    icon: ShieldCheck,
  },
  {
    text: "Wrong person, send to accounts",
    category: "Wrong contact",
    action: "Reminders pause. No note goes to the wrong person.",
    owner: "Update the accounts payable contact.",
    icon: UserRound,
  },
  {
    text: "This amount is wrong",
    category: "Dispute",
    action: "Reminders pause for you to review the invoice.",
    owner: "Resolve the question with your client.",
    icon: CirclePause,
  },
];

/** Sample reply interaction stays entirely in the browser.
 * @returns local sample reply demonstration
 */
export function ReplyDemo(): React.JSX.Element {
  const [selected, setSelected] = useState(0);
  const reply = replies[selected] ?? replies[0];
  if (reply === undefined) {
    return <></>;
  }
  const Icon = reply.icon;
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {replies.map((r, index) => (
          <Button
            key={r.text}
            variant={selected === index ? "default" : "outline"}
            aria-pressed={selected === index}
            className="h-auto min-h-11 whitespace-normal text-left"
            onClick={() => {
              setSelected(index);
            }}
          >
            {r.text}
          </Button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 border-y py-6 sm:grid-cols-3" aria-live="polite">
        <div>
          <p className="text-xs font-semibold uppercase text-muted-foreground">Category</p>
          <p className="mt-2 flex items-center gap-2 font-semibold">
            <Icon className="size-5 text-primary" />
            {reply.category}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-muted-foreground">What happens</p>
          <p className="mt-2 text-sm">{reply.action}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-muted-foreground">Your next step</p>
          <p className="mt-2 text-sm">{reply.owner}</p>
        </div>
      </div>
    </div>
  );
}
