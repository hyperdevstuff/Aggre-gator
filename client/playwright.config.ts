import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  workers: 2,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: "http://localhost:5195",
    headless: true,
    trace: "retain-on-failure",
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    },
  },
  webServer: {
    command: "bun run preview --host 127.0.0.1 --port 5195 --strictPort",
    url: "http://localhost:5195",
  },
});
