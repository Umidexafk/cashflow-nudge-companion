import { toast } from "sonner";

/** Keep failed actions visible and offer an explicit retry. */
export function actionError(error: Error, retry: () => void): void {
  toast.error(error.message, { duration: 10000, action: { label: "Retry", onClick: retry } });
}
