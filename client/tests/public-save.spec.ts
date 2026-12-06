import { test, expect, type Page } from "@playwright/test";

const api = "http://localhost:3035";
const originalUrl = "https://example.com/Original?keep=Yes&utm_source=curator#section";
const bookmark = { id: "bookmark", url: originalUrl, title: "Public article", tags: [] };
const session = {
  user: { id: "reader", name: "Reader", email: "reader@example.net", emailVerified: true },
  session: { id: "session", userId: "reader", token: "token", expiresAt: "2099-01-01T00:00:00Z" },
};
const collection = { id: "curator-folder", name: "Public list" };
const destinations = [{ id: "reader-folder", name: "Reader ideas", isSystem: false, bookmarkCount: 0 }];

async function publicPage(page: Page, signedIn: boolean) {
  await page.route(api + "/api/auth/get-session**", route => route.fulfill({ json: signedIn ? session : null }));
  for (const endpoint of ["/share/code", "/u/alice/reading"]) {
    await page.route(api + endpoint + "?**", route => route.fulfill({
      json: {
        collection, owner: { name: "Alice" }, sharedBy: "Alice", nestedCollections: [],
        bookmarks: { data: [bookmark], pagination: { page: 2, totalPages: 2, total: 25 } },
      },
    }));
  }
  await page.route(api + "/collections", route => route.fulfill({ json: destinations }));
}

async function openSave(page: Page, path: string) {
  await page.goto(path);
  const link = page.locator("article a").first();
  await expect(link).toHaveAttribute("href", originalUrl);
  await expect(link).toHaveAttribute("target", "_blank");
  await link.focus();
  await page.keyboard.press("Tab");
  const trigger = page.locator("article").getByRole("button");
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return { dialog, trigger };
}

for (const path of ["/u/alice/reading?page=2", "/share/code?page=2"]) {
  test(path + " preserves return through sign-up and login links", async ({ page }) => {
    await publicPage(page, false);
    await page.goto(path);
    await page.getByRole("link", { name: "Sign in to save Public article" }).click();
    await page.getByRole("link", { name: "Sign up", exact: true }).click();
    expect(new URL(page.url()).searchParams.get("redirect")).toBe(path);
    await page.getByRole("link", { name: "Log in", exact: true }).click();
    expect(new URL(page.url()).searchParams.get("redirect")).toBe(path);
    await page.getByRole("link", { name: "Sign up", exact: true }).click();
    await page.route(api + "/api/auth/sign-up/email", async route => {
      expect(route.request().postDataJSON().callbackURL).toBe(path);
      await page.unroute(api + "/api/auth/get-session**");
      await page.route(api + "/api/auth/get-session**", read => read.fulfill({ json: session }));
      await route.fulfill({ json: { user: session.user, token: "token" } });
    });
    await page.getByLabel("Name", { exact: true }).fill("Reader");
    await page.getByLabel("Email", { exact: true }).fill("reader@example.net");
    await page.getByLabel("Password", { exact: true }).fill("demo-password");
    await page.getByLabel("Confirm Password", { exact: true }).fill("demo-password");
    await page.getByRole("button", { name: "Sign up", exact: true }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("button", { name: "Save Public article" })).toBeVisible();
  });

  test(path + " saves once with keyboard selection and restores focus", async ({ page }) => {
    await publicPage(page, true);
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    const posts: unknown[] = [];
    await page.route(api + "/bookmarks", async route => {
      posts.push(route.request().postDataJSON());
      await pending;
      await route.fulfill({ json: bookmark });
    });
    const { dialog, trigger } = await openSave(page, path);
    const picker = dialog.getByRole("combobox");
    await picker.press("Enter");
    await page.getByRole("option", { name: "Reader ideas" }).click();
    await dialog.getByRole("button", { name: "Save bookmark" }).press("Enter");
    await expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await dialog.locator("form").evaluate((form: HTMLFormElement) => {
      form.requestSubmit();
      form.requestSubmit();
    });
    release();
    await expect(dialog).toBeHidden();
    expect(posts).toEqual([{ url: originalUrl, collectionIds: ["reader-folder"] }]);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-disabled", "true");
    await trigger.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(path);
  });

  test(path + " reports duplicates and recovers from failures using Unsorted", async ({ page }) => {
    await publicPage(page, true);
    let attempts = 0;
    await page.route(api + "/bookmarks", async route => {
      expect(route.request().postDataJSON()).toEqual({ url: originalUrl });
      attempts += 1;
      if (attempts === 1) return route.fulfill({ status: 503, json: { message: "Unavailable" } });
      if (attempts === 2) return route.fulfill({ status: 409, json: { message: "Already saved" } });
      await route.fulfill({ json: bookmark });
    });
    const { dialog } = await openSave(page, path);
    await dialog.getByRole("button", { name: "Save bookmark" }).click();
    await expect(dialog.getByRole("alert")).toContainText("Please try again");
    await dialog.getByRole("button", { name: "Save bookmark" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("You already saved this link.");
    await expect(dialog.getByRole("button", { name: "Save bookmark" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Close", exact: true }).first().click();
    await page.getByRole("button", { name: "Save Public article" }).click();
    await page.getByRole("button", { name: "Save bookmark" }).click();
    await expect(dialog).toBeHidden();
    expect(attempts).toBe(3);
  });
}

test("collection fetch retry cannot repeat while fetching", async ({ page }) => {
  await publicPage(page, true);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let recovering = false;
  await page.route(api + "/collections", async route => {
    if (!recovering) return route.fulfill({ status: 503, json: { message: "Unavailable" } });
    await pending;
    await route.fulfill({ json: destinations });
  });
  const { dialog } = await openSave(page, "/share/code?page=2");
  const retry = dialog.getByRole("button", { name: "Retry loading collections" });
  await expect(retry).toBeVisible({ timeout: 15000 });
  recovering = true;
  await retry.click();
  await expect(retry.and(page.locator(":enabled"))).toHaveCount(0);
  release();
  await expect(retry).toBeHidden();
  await dialog.getByRole("combobox").click();
  await expect(page.getByRole("option", { name: "Reader ideas" })).toBeVisible();
});

test("sign-up Google callback rejects external redirects", async ({ page }) => {
  await publicPage(page, false);
  await page.goto("/signup?redirect=" + encodeURIComponent("//example.org"));
  await page.route(api + "/api/auth/sign-in/social", route => {
    expect(route.request().postDataJSON().callbackURL).toBe("http://localhost:5195/dashboard");
    return route.fulfill({ status: 400, json: { message: "Provider unavailable" } });
  });
  await page.getByRole("button", { name: "Sign up with Google" }).click();
  await expect(page.getByText("Provider unavailable", { exact: true })).toBeVisible();
});


test("signed-in sign-up guard preserves the collection page and fragment", async ({ page }) => {
  await publicPage(page, true);
  const destination = "/share/code?page=2#bookmark";
  await page.goto("/signup?redirect=" + encodeURIComponent(destination));
  await expect(page).toHaveURL(destination);
});

test("email sign-up sanitizes an external callback and auth links", async ({ page }) => {
  await publicPage(page, false);
  await page.goto("/signup?redirect=" + encodeURIComponent("https://example.org"));
  const login = page.getByRole("link", { name: "Log in", exact: true });
  expect(new URL(await login.getAttribute("href") ?? "", page.url()).searchParams.get("redirect")).toBe("/dashboard");
  await page.route(api + "/api/auth/sign-up/email", route => {
    expect(route.request().postDataJSON().callbackURL).toBe("/dashboard");
    return route.fulfill({ status: 400, json: { message: "Demo account refused" } });
  });
  await page.getByLabel("Name", { exact: true }).fill("Reader");
  await page.getByLabel("Email", { exact: true }).fill("reader@example.net");
  await page.getByLabel("Password", { exact: true }).fill("demo-password");
  await page.getByLabel("Confirm Password", { exact: true }).fill("demo-password");
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await expect(page.getByText("Demo account refused", { exact: true })).toBeVisible();
});
