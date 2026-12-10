import { toast } from "sonner";

/** Keep failed actions visible and offer an explicit retry.
 * @param error - failed action
 * @param retry - repeat the same action
 */
export function actionError(error: Error, retry: () => void): void {
  toast.error(error.message, { duration: 10_000, action: { label: "Retry", onClick: retry } });
}
