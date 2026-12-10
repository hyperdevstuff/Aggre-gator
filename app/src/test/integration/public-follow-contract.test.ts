import { afterAll, describe, expect, test } from "bun:test";
import { app } from "../../index";
import { cleanupTestUser, createTestUser, getSessionCookie } from "./setup";

const fixtures: string[] = [];

afterAll(async () => {
  for (const id of fixtures) await cleanupTestUser(id);
});

async function request(path: string, method = "GET", cookie?: string, body?: unknown) {
  const response = await app.handle(new Request(`http://localhost${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }));
  return { status: response.status, body: await response.json() };
}

async function account() {
  const account = await createTestUser();
  fixtures.push(account.user.id);
  const cookie = await getSessionCookie(account.email, account.password);
  const username = `follow_${Math.random().toString(36).slice(2, 12)}`;
  const updated = await request("/user/profile", "PATCH", cookie, { username });
  expect(updated.status).toBe(200);
  return { ...account, cookie, username };
}

describe("public profile follow contract", () => {
  test("resolves a public username to the existing ID follow endpoints without leaking private data", async () => {
    const owner = await account();
    const reader = await account();
    const otherReader = await account();
    const publicCollection = await request("/collections", "POST", owner.cookie, { name: "Public contract collection" });
    const privateCollection = await request("/collections", "POST", owner.cookie, { name: "Private contract collection" });
    expect(publicCollection.status).toBe(200);
    expect(privateCollection.status).toBe(200);
    const published = await request(`/collections/${publicCollection.body.id}`, "PATCH", owner.cookie, { visibility: "public" });
    expect(published.status).toBe(200);

    const result = await request(`/u/${owner.username.toUpperCase()}`);
    expect(result.status).toBe(200);
    expect(result.body.profile.id).toBe(owner.user.id);
    expect(Object.keys(result.body.profile).sort()).toEqual(["avatar", "bio", "id", "joinedAt", "name", "stats", "username"].sort());
    expect(JSON.stringify(result.body)).not.toContain(owner.email);
    expect(JSON.stringify(result.body)).not.toContain(privateCollection.body.id);
    expect(result.body.collections.data.map((item: { id: string }) => item.id)).toContain(publicCollection.body.id);

    const id = result.body.profile.id;
    const statusPath = `/user/${id}/follow-status`;
    const followPath = `/user/${id}/follow`;
    const assertState = async (path: string, method: string, cookie: string, following: boolean) => {
      const response = await request(path, method, cookie);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ following });
    };
    await assertState(statusPath, "GET", reader.cookie, false);
    await assertState(followPath, "POST", reader.cookie, true);
    await assertState(followPath, "POST", reader.cookie, true);
    await assertState(statusPath, "GET", reader.cookie, true);
    await assertState(statusPath, "GET", otherReader.cookie, false);
    await assertState(followPath, "DELETE", reader.cookie, false);
    await assertState(followPath, "DELETE", reader.cookie, false);
    await assertState(statusPath, "GET", reader.cookie, false);
    expect((await request(followPath, "POST", owner.cookie)).status).toBe(409);
    for (const [path, method] of [[statusPath, "GET"], [followPath, "POST"], [followPath, "DELETE"]]) {
      expect((await request(path, method)).status).toBe(401);
    }
    expect((await request(`/u/missing_${Math.random().toString(36).slice(2)}`)).status).toBe(404);
  });
});
