import { expect, test, type Page } from "@playwright/test";

const profilePath = "/u/curator?page=2";
const timestamp = "2026-12-01T00:00:00.000Z";

function sessionFor(id: string) {
  return {
    session: {
      id: `session-${id}`, userId: id, token: `token-${id}`,
      createdAt: timestamp, updatedAt: timestamp, expiresAt: "2099-01-01T00:00:00.000Z",
    },
    user: {
      id, name: id, username: id, email: `${id}@example.com`, emailVerified: true,
      createdAt: timestamp, updatedAt: timestamp, image: null,
    },
  };
}

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
}

/** Drive the production SPA through its public routes with controlled API timing. */
async function apiFixture(page: Page, signedIn = true) {
  const state = {
    session: signedIn ? sessionFor("reader") : null,
    following: {} as Record<string, boolean>,
    profileError: 0,
    statusError: false,
    mutationError: false,
    sessionError: false,
    sessionGate: undefined as Promise<void> | undefined,
    statusGate: undefined as Promise<void> | undefined,
    mutationGate: undefined as Promise<void> | undefined,
    statusRequests: 0,
    sessionRequests: 0,
    mutationRequests: 0,
    signupCallback: "",
  };
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.isNavigationRequest()) return route.continue();
    const { pathname } = new URL(request.url());
    const json = (body: unknown, status = 200) => route.fulfill({
      status, contentType: "application/json", body: JSON.stringify(body),
    });
    if (pathname === "/api/auth/get-session") {
      state.sessionRequests++;
      await state.sessionGate;
      return state.sessionError ? json({ message: "Session unavailable" }, 503) : json(state.session);
    }
    if (pathname === "/api/auth/sign-in/email" || pathname === "/api/auth/sign-up/email") {
      const body = request.postDataJSON();
      state.signupCallback = body.callbackURL ?? "";
      state.session = sessionFor("reader");
      return json({ token: "demo-token", user: state.session.user, redirect: false });
    }
    const status = pathname.match(/^\/user\/([^/]+)\/follow-status$/);
    if (status) {
      state.statusRequests++;
      await state.statusGate;
      return state.statusError
        ? json({ error: "Status unavailable" }, 503)
        : json({ following: !!state.following[`${state.session?.user.id}:${status[1]}`] });
    }
    const mutation = pathname.match(/^\/user\/([^/]+)\/follow$/);
    if (mutation) {
      state.mutationRequests++;
      await state.mutationGate;
      if (state.mutationError) return json({ error: "Update unavailable" }, 503);
      const following = request.method() === "POST";
      state.following[`${state.session?.user.id}:${mutation[1]}`] = following;
      return json({ following });
    }
    if (pathname.startsWith("/u/")) {
      if (state.profileError) return json({ error: "Profile unavailable" }, state.profileError);
      const username = pathname.split("/")[2];
      return json({
        profile: {
          id: username, username, name: username, bio: null, avatar: null,
          joinedAt: timestamp, stats: { publicCollections: 0, publicBookmarks: 0 },
        },
        collections: { data: [], pagination: { page: 2, limit: 24, total: 0, totalPages: 1 } },
      });
    }
    if (pathname === "/collections" || pathname === "/tags") return json([]);
    if (pathname === "/bookmarks") return json({ data: [], pagination: { page: 1, totalPages: 1, total: 0 } });
    return route.continue();
  });
  return state;
}

async function refreshSession(page: Page) {
  // Better Auth's cross-tab session update signal avoids focus-refetch throttling.
  await page.evaluate(() => window.dispatchEvent(new StorageEvent("storage", {
    key: "better-auth.message",
    newValue: JSON.stringify({ event: "session", data: { trigger: "updateUser" } }),
  })));
}

test("follow, reload and unfollow use API state and guard pending clicks", async ({ page }) => {
  const api = await apiFixture(page);
  await page.goto(profilePath);
  const follow = page.getByRole("button", { name: "Follow", exact: true });
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  const pending = deferred();
  api.mutationGate = pending.promise;
  await follow.click();
  const updating = page.getByRole("button", { name: "Following…", exact: true });
  await expect(updating).toBeDisabled();
  await expect(page.getByRole("status")).toContainText("Updating follow status");
  await updating.dispatchEvent("click");
  expect(api.mutationRequests).toBe(1);
  pending.release();
  await expect(page.getByRole("button", { name: "Following", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await page.getByRole("button", { name: "Following", exact: true }).click();
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(follow).toBeVisible();
  expect(api.following["reader:curator"]).toBe(false);
});

for (const initiallyFollowing of [false, true]) {
  test(`failed ${initiallyFollowing ? "unfollow" : "follow"} preserves focus, known state and update error through a failed refresh`, async ({ page }) => {
    const api = await apiFixture(page);
    api.following["reader:curator"] = initiallyFollowing;
    await page.goto(profilePath);
    const control = page.getByRole("button", { name: initiallyFollowing ? "Following" : "Follow", exact: true });
    await expect(control).toBeVisible();
    const originalNode = await control.elementHandle();
    const statusRequests = api.statusRequests;
    const pending = deferred();
    api.mutationError = true;
    api.statusError = true;
    api.statusGate = pending.promise;
    await control.click();
    const updateError = page.getByRole("alert").filter({ hasText: "Could not update follow status" });
    await expect(updateError).toBeVisible();
    await expect(control).toBeFocused();
    await expect.poll(() => api.statusRequests).toBeGreaterThan(statusRequests);
    expect(await originalNode?.evaluate((node) => node.isConnected)).toBe(true);
    await expect(control).toHaveAttribute("aria-pressed", String(initiallyFollowing));
    pending.release();
    await expect(page.getByRole("alert").filter({ hasText: "Could not refresh follow status" })).toBeVisible();
    await expect(updateError).toBeVisible();
    await expect(control).toBeFocused();
    api.statusError = false;
    api.mutationError = false;
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(control).toBeEnabled();
    await control.click();
    await expect(page.getByRole("button", { name: initiallyFollowing ? "Follow" : "Following", exact: true })).toBeVisible();
    await expect(updateError).toHaveCount(0);
  });
}

test("background session checks preserve the focused control and its mutation error", async ({ page }) => {
  const api = await apiFixture(page);
  await page.goto(profilePath);
  const control = page.getByRole("button", { name: "Follow", exact: true });
  api.mutationError = true;
  await control.click();
  await expect(page.getByRole("alert")).toContainText("Could not update follow status");
  await expect(control).toBeEnabled();
  await control.focus();
  const originalNode = await control.elementHandle();
  const statusRequests = api.statusRequests;
  const sessionRequests = api.sessionRequests;
  const pending = deferred();
  api.sessionGate = pending.promise;
  await refreshSession(page);
  await expect.poll(() => api.sessionRequests).toBeGreaterThan(sessionRequests);
  await expect(control).toBeFocused();
  await expect(control).toHaveAttribute("aria-busy", "true");
  await control.dispatchEvent("click");
  expect(api.mutationRequests).toBe(1);
  await expect(page.getByRole("alert")).toContainText("Could not update follow status");
  expect(await originalNode?.evaluate((node) => node.isConnected)).toBe(true);
  expect(api.statusRequests).toBe(statusRequests);
  pending.release();
  await expect(control).toHaveAttribute("aria-busy", "false");
  await expect(control).toBeFocused();
  expect(api.statusRequests).toBe(statusRequests);
  api.sessionError = true;
  await refreshSession(page);
  await expect(page.getByRole("alert").filter({ hasText: "Could not check your session" })).toBeVisible();
  await expect(control).toBeFocused();
  await expect(page.getByRole("alert").filter({ hasText: "Could not update follow status" })).toBeVisible();
  api.sessionError = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(control).toBeEnabled();
  expect(api.statusRequests).toBe(statusRequests);
});

test("initial session loading blocks, but background checks preserve the focused sign-in link", async ({ page }) => {
  const api = await apiFixture(page, false);
  const initial = deferred();
  api.sessionGate = initial.promise;
  await page.goto(profilePath);
  await expect(page.getByRole("status")).toContainText("Checking your session");
  initial.release();
  const link = page.getByRole("link", { name: "Log in to follow" });
  await expect(link).toBeVisible();
  await link.focus();
  const originalNode = await link.elementHandle();
  const requests = api.sessionRequests;
  const pending = deferred();
  api.sessionGate = pending.promise;
  await refreshSession(page);
  await expect.poll(() => api.sessionRequests).toBeGreaterThan(requests);
  await expect(link).toBeFocused();
  expect(await originalNode?.evaluate((node) => node.isConnected)).toBe(true);
  pending.release();
  await expect(link).toBeFocused();
  expect(api.statusRequests).toBe(0);
});

test("session changes isolate viewer state and hide the control for self-view", async ({ page }) => {
  const api = await apiFixture(page);
  api.following["reader:curator"] = true;
  await page.goto(profilePath);
  await expect(page.getByRole("button", { name: "Following", exact: true })).toBeVisible();
  api.session = sessionFor("another_reader");
  await refreshSession(page);
  await expect(page.getByRole("button", { name: "Follow", exact: true })).toHaveAttribute("aria-pressed", "false");
  api.session = sessionFor("curator");
  await refreshSession(page);
  await expect(page.getByRole("button", { name: /^Follow/ })).toHaveCount(0);
  api.session = null;
  await refreshSession(page);
  await expect(page.getByRole("link", { name: "Log in to follow" })).toBeVisible();
});

test("initial session and status failures have accessible retry controls", async ({ page }) => {
  const api = await apiFixture(page);
  api.sessionError = true;
  await page.goto(profilePath);
  await expect(page.getByRole("alert")).toContainText("Could not check your session");
  api.sessionError = false;
  api.statusError = true;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Could not check follow status");
  api.statusError = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("button", { name: "Follow", exact: true })).toBeVisible();
});

test("profile 404 differs from a retryable request failure", async ({ page }) => {
  const api = await apiFixture(page);
  api.profileError = 404;
  await page.goto(profilePath);
  await expect(page.getByRole("heading", { name: "Profile not found" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  api.profileError = 503;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Could not load profile" })).toBeVisible();
  api.profileError = 0;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "curator", exact: true })).toBeVisible();
});

for (const signup of [false, true]) {
  test(`signed-out ${signup ? "signup via login" : "login"} returns to the curator and pagination`, async ({ page }) => {
    const api = await apiFixture(page, false);
    await page.goto(profilePath);
    await page.getByRole("link", { name: "Log in to follow" }).click();
    if (signup) {
      await page.getByRole("link", { name: "Sign up", exact: true }).click();
      expect(new URL(page.url()).searchParams.get("redirect")).toBe(profilePath);
      // The reverse link must preserve the same path as well.
      await page.getByRole("link", { name: "Log in", exact: true }).click();
      expect(new URL(page.url()).searchParams.get("redirect")).toBe(profilePath);
      await page.getByRole("link", { name: "Sign up", exact: true }).click();
      await page.getByLabel("Name", { exact: true }).fill("Reader");
      await page.getByLabel("Confirm Password", { exact: true }).fill("Disposable123!");
    }
    await page.getByLabel("Email", { exact: true }).fill("reader@example.com");
    await page.getByLabel("Password", { exact: true }).fill("Disposable123!");
    await page.getByRole("button", { name: signup ? "Sign up" : "Login", exact: true }).click();
    await expect(page).toHaveURL(profilePath);
    await expect(page.getByRole("button", { name: "Follow", exact: true })).toBeVisible();
    if (signup) expect(api.signupCallback).toBe(profilePath);
  });
}

for (const route of ["login", "signup"]) {
  test(`${route} rejects a return path that normalizes to another origin`, async ({ page, baseURL }) => {
    await apiFixture(page);
    await page.goto(`/${route}?redirect=${encodeURIComponent("/a/..//outside.example")}`);
    await expect(page).toHaveURL(/\/dashboard/);
    expect(new URL(page.url()).origin).toBe(baseURL);
  });
}
