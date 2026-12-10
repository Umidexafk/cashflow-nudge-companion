import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
const questions = [
  {
    question: "Does it send emails for me?",
    answer:
      "You approve every note. Direct email delivery needs a verified sender domain; until then, copy the approved note into your own email.",
  },
  {
    question: "Do I need QuickBooks or Xero?",
    answer: "No. Upload a CSV or Excel export, paste spreadsheet rows, or add an invoice by hand.",
  },
  {
    question: "What if a client already paid?",
    answer:
      "Check your records before approving each note. A payment reply pauses follow-ups. Only you can confirm a payment and mark the invoice paid.",
  },
  {
    question: "Is this debt collection?",
    answer:
      "PaidUp helps with reminders about your own invoices, in your name. Check the rules that apply in your area.",
  },
  {
    question: "Where does my data go?",
    answer:
      "Your invoices are stored in Supabase with account-specific access. Reply text you submit for classification is processed by an AI service.",
  },
  {
    question: "Can I stop any time?",
    answer:
      "Yes. Pause an invoice or stop following up. Paid invoices stay closed unless you explicitly reopen them.",
  },
];
/** Plain-English answers with keyboard-accessible disclosure controls.
 * @returns public FAQ
 */
export function PublicFaq(): React.JSX.Element {
  return (
    <Accordion type="single" collapsible>
      {questions.map((q, index) => (
        <AccordionItem key={q.question} value={`faq-${index}`}>
          <AccordionTrigger className="text-left text-base">{q.question}</AccordionTrigger>
          <AccordionContent className="max-w-2xl text-base leading-7 text-muted-foreground">
            {q.answer}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
