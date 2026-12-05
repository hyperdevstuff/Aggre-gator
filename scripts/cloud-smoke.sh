#!/usr/bin/env bash
set -euo pipefail

PORT=${PORT:-3000} bun --no-env-file - <<'JS'
const origin = `http://localhost:${process.env.PORT}`;

async function request(path, contentType, headers = {}) {
  const response = await fetch(`${origin}${path}`, {
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  const actual = response.headers.get("content-type") ?? "";
  if (response.status !== 200 || !actual.includes(contentType)) {
    throw new Error(`${path}: wanted HTTP 200 ${contentType}, got ${response.status} ${actual}`);
  }
  return response;
}

const health = await request("/health", "application/json");
if ((await health.json()).status !== "ok") throw new Error("/health is not OK");
console.log("/health: 200 JSON (ok)");

const document = await request("/explore", "text/html", {
  Accept: "text/html",
  "Sec-Fetch-Mode": "navigate",
});
const html = await document.text();
const entry = html.match(/src="(\/assets\/[^"/]+\.js)"/);
if (!html.includes('id="root"') || !entry) throw new Error("Explore did not return the built SPA");
await (await request(entry[1], "javascript")).arrayBuffer();
console.log("/explore: 200 HTML (SPA and same-origin JavaScript)");

const explore = "/u/explore";
const json = await request(explore, "application/json", {
  Accept: "application/json",
  "Sec-Fetch-Mode": "same-origin",
});
const { data, facets, pagination } = await json.json();
if (!Array.isArray(data) || !Array.isArray(facets) || !pagination) {
  throw new Error("Explore returned an unexpected JSON shape");
}
console.log(`${explore}: 200 JSON (${data.length} collections on this page)`);
JS
