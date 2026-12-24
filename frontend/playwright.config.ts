import { defineConfig } from "@playwright/test";
import os from "node:os";
import path from "node:path";

const artifactDir = process.env.E2E_ARTIFACT_DIR ?? path.join(os.tmpdir(), "smart-event-management-playwright");
const realTurnstile = process.env.E2E_REAL_TURNSTILE === "1";

export default defineConfig({
  testDir: "./e2e",
  testIgnore: "**/phase6-live.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: realTurnstile ? 120_000 : 60_000,
  expect: { timeout: 10_000 },
  outputDir: path.join(artifactDir, "test-results"),
  reporter: [["list"], ["html", { outputFolder: path.join(artifactDir, "playwright-report"), open: "never" }]],
  use: {
    baseURL: process.env.E2E_FRONTEND_URL ?? "http://127.0.0.1:3001",
    channel: process.env.E2E_CHROME_CHANNEL ?? "chrome",
    actionTimeout: realTurnstile ? 60_000 : 10_000,
    navigationTimeout: 20_000,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
});
