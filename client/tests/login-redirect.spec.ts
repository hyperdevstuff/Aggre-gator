import { test, expect } from "@playwright/test";
import { safeLoginRedirect } from "../src/lib/login-redirect";

test("preserves collection paths, query parameters and fragments", () => {
  for (const path of ["/u/alice/reading?page=2#bookmark", "/share/code?page=3", "/dashboard"]) {
    expect(safeLoginRedirect(path)).toBe(path);
  }
});

test("rejects unsafe destinations and authentication loops", () => {
  const invalid = [
    undefined, "", "https://example.org", "//example.org", "/\\example.org",
    "/x/..//example.org", "/x/%2e%2e//example.org",
    "/login", "/LOGIN/", "/%6cogin?redirect=/share/code",
    "/signup", "/SIGNUP///", "/%73ignup#form", "/broken%xx",
    ...Array.from({ length: 32 }, (_, index) => "/share/" + String.fromCharCode(index)),
    "/share/" + String.fromCharCode(127),
  ];
  for (const path of invalid) {
    expect(safeLoginRedirect(path), JSON.stringify(path)).toBe("/dashboard");
  }
});
