import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/frontend',
  use: {
    baseURL: 'http://127.0.0.1:5189',
    launchOptions: process.env.CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
      : {},
  },
  webServer: {
    env: { VITE_API_URL: '', VITE_PORT: '5189' },
    command: 'bun run --cwd client dev --host 127.0.0.1 --port 5189 --strictPort',
    url: 'http://127.0.0.1:5189',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
