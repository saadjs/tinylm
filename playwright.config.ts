import { resolve } from "node:path"
import { tmpdir } from "node:os"
import { mkdirSync } from "node:fs"
import { defineConfig, devices } from "@playwright/test"

const testHome = resolve(tmpdir(), "tinylm-firefox")
if (process.platform === "darwin")
  mkdirSync(testHome, { mode: 0o700, recursive: true })
const url = "http://127.0.0.1:4319"
export default defineConfig({
  testDir: "./browser",
  testMatch: "**/app.pw.ts",
  workers: 1,
  timeout: 35000,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: url,
    reducedMotion: "reduce",
    viewport: { width: 1280, height: 820 },
    actionTimeout: 5000,
  },
  projects: [
    {
      name: "iphone",
      testMatch: "**/mobile.pw.ts",
      use: { ...devices["iPhone 13 Mini"], browserName: "webkit" },
    },
    {
      name: "pixel",
      testMatch: "**/mobile.pw.ts",
      use: { ...devices["Pixel 7"], browserName: "chromium" },
    },
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
    {
      name: "firefox",
      use: {
        browserName: "firefox",
        launchOptions:
          process.platform === "darwin"
            ? {
                env: {
                  ...process.env,
                  HOME: testHome,
                  CFFIXED_USER_HOME: testHome,
                },
              }
            : {},
      },
    },
  ],
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --strictPort --port 4319",
    url,
    timeout: 20000,
  },
})
