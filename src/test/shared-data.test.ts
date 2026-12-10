import { describe, expect, it } from "vitest";
import { readAllPages } from "@/lib/queries";
import { safeReturnPath } from "@/lib/auth-path";

describe("shared data reads", () => {
  it("reads invoices beyond the first 1000 without losing any", async () => {
    const invoices = Array.from({ length: 1101 }, (_, id) => ({ id }));
    const result = await readAllPages((from, to) =>
      Promise.resolve({ data: invoices.slice(from, to + 1), error: null }),
    );
    expect(result).toHaveLength(1101);
    expect(result.at(-1)?.id).toBe(1100);
  });
  it("fails rather than reporting an empty list after a failed read", async () => {
    await expect(
      readAllPages(() => Promise.resolve({ data: null, error: { message: "Connection failed" } })),
    ).rejects.toThrow("Connection failed");
  });
});

describe("safe sign-in return", () => {
  it("returns to the blocked app page", () => {
    expect(safeReturnPath("/invoices")).toBe("/invoices");
    expect(safeReturnPath("/digest")).toBe("/digest");
  });
  it("rejects external redirects", () => {
    expect(safeReturnPath("https://example.org")).toBe("/dashboard");
    expect(safeReturnPath("//example.org")).toBe("/dashboard");
  });
});
