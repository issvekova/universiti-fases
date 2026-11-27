import { defineConfig, devices } from "@playwright/test";
import { scryptSync } from "node:crypto";
const salt = "a".repeat(32);
const hash = `scrypt:${salt}:${scryptSync("OwnerFixture-123!", salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("hex")}`;
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:3010",
    trace: "retain-on-failure",
    channel: process.env.PLAYWRIGHT_CHANNEL || "msedge",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: {
    command: "npm run start -- --port 3010",
    url: "http://127.0.0.1:3010",
    reuseExistingServer: process.env.PLAYWRIGHT_REUSE === 'true',
    env: {
      DATABASE_URL: "",
      ALLOW_LOCAL_DATABASE: "true",
      LOCAL_DATABASE_DIR: `.data/e2e-${Date.now()}`,
      ADMIN_PASSWORD_HASH: hash,
      SEED_DEMO_DATA: "true",
      SITE_URL: "http://127.0.0.1:3010",
      TRUST_PROXY: "false",
    },
    timeout: 120000,
  },
});
