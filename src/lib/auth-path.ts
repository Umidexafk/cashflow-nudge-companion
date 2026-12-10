const APP_PATHS = [
  "/dashboard",
  "/invoices",
  "/approvals",
  "/digest",
  "/late-payers",
  "/activity",
  "/settings",
] as const;
export type AppPath = (typeof APP_PATHS)[number];

/** Only allow known same-origin app destinations after sign-in.
 * @param path - requested destination
 * @returns safe app path
 */
export function safeReturnPath(path: string): AppPath {
  return APP_PATHS.find((item) => item === path) ?? "/dashboard";
}
