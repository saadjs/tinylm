import { defineConfig } from "@playwright/test"

export default defineConfig({
  testDir: "./browser",
  outputDir: "test-results/trainer",
  testMatch: "**/trainer.pw.ts",
  timeout: 60000,
  workers: 1,
  reporter: "list",
  use: {
    browserName: "chromium",
    reducedMotion: "reduce",
    actionTimeout: 7000,
  },
})
