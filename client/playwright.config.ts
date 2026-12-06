import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: "http://localhost:5195",
    headless: true,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    },
  },
  webServer: {
    command: "bun run dev --host 127.0.0.1 --port 5195",
    url: "http://localhost:5195",
    env: { VITE_API_URL: "http://localhost:3035" },
  },
});
