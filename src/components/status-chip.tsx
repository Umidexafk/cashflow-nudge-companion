import {
  CalendarClock,
  CheckCircle2,
  CircleDot,
  CirclePause,
  CircleStop,
  Clock3,
  TriangleAlert,
} from "lucide-react";
import { statusLabel } from "@/lib/format";

/** Invoice status with a readable label and a non-color indicator.
 * @param props - status properties
 * @param props.status - database invoice status
 * @returns accessible status chip
 */
export function StatusChip({ status }: { status: string }): React.JSX.Element {
  const Icon =
    status === "paid"
      ? CheckCircle2
      : status === "promised"
        ? CalendarClock
        : status === "paused"
          ? CirclePause
          : status === "stopped"
            ? CircleStop
            : status === "scheduled"
              ? Clock3
              : ["disputed", "wrong_contact", "possibly_paid", "handed_off"].includes(status)
                ? TriangleAlert
                : CircleDot;
  const tone =
    status === "paid"
      ? "bg-secondary text-primary"
      : status === "promised"
        ? "bg-info-surface text-info"
        : ["disputed", "wrong_contact", "possibly_paid", "handed_off"].includes(status)
          ? "bg-warning-surface text-warning"
          : "bg-muted text-muted-foreground";
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}
    >
      <Icon className="size-3.5 shrink-0" />
      <span>{statusLabel(status)}</span>
    </span>
  );
}
