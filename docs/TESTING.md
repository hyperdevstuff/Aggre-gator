# Frontend browser tests

From the repository root, after `bun install`:

```bash
bunx playwright install chromium
bun run test:client
```

On Linux, Playwright may also need system libraries: `bunx playwright install --with-deps chromium` (as in CI). To use an existing Chromium instead, set `CHROMIUM_EXECUTABLE_PATH` to its executable path. The suite starts its own Vite server on port 5189 and mocks the dashboard API and image responses, so it needs neither PostgreSQL nor a running API. It exercises the actual `/dashboard` route, but does not test server integration.

The touch tests use Chromium's coarse-pointer emulation at 320 and 390 pixels. Chromium cannot emulate a fine primary pointer with an additional coarse pointer in this environment. A separate test audits the compiled `any-pointer: coarse` media rule and substitutes a matching condition in CSSOM to check its rendered effect; this is not a hardware emulation.
