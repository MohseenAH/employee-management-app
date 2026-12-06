import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:5174",
    viewport: { width: 1440, height: 1000 },
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node scripts/sandbox.js --api-only",
      cwd: "../server",
      url: "http://127.0.0.1:5001/ready",
      timeout: 240000,
      reuseExistingServer: false,
    },
    {
      command: "npm run preview:e2e",
      url: "http://127.0.0.1:5174",
      env: { VITE_API_BASE_URL: "http://127.0.0.1:5001/api" },
      reuseExistingServer: false,
    },
  ],
});
