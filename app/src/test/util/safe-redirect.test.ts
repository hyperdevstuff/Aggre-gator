import { describe, expect, test } from "bun:test";
import { safeLoginRedirect as safeRedirect } from "../../../../client/src/lib/login-redirect";

describe("same-site authentication return paths", () => {
  test("preserves a profile path, pagination, and hash", () => {
    expect(safeRedirect("/u/alice?page=2#collections")).toBe(
      "/u/alice?page=2#collections",
    );
  });

  test("rejects external URLs and paths that normalize to network URLs", () => {
    for (const value of [
      undefined,
      "",
      "https://outside.example/u/alice",
      "//outside.example/u/alice",
      "/\\outside.example/u/alice",
      "javascript:alert(1)",
      "/\noutside.example",
      "/a/..//outside.example/u/alice",
      "/a/%2e%2e//outside.example/u/alice",
    ]) {
      expect(safeRedirect(value)).toBe("/dashboard");
    }
  });
});
