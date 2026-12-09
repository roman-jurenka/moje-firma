import { defineConfig } from "@playwright/test";

// npx playwright test — průchod appkou na vymyšlených datech (viz e2e/prostredi.js)
export default defineConfig({
  testDir: "./e2e",
  timeout: 120000,
  fullyParallel: true,
  workers: 4,
  reporter: "list",
  use: { baseURL: "http://localhost:5181", channel: "chrome", locale: "cs-CZ", timezoneId: "Europe/Prague", serviceWorkers: "block", screenshot: "only-on-failure", actionTimeout: 8000 },
  projects: [
    { name: "pocitac", use: { viewport: { width: 1280, height: 800 } } },
    { name: "mobil", testMatch: /sekce|hovor|leady/, use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } },
  ],
  webServer: { command: "npx vite --port 5181 --strictPort", url: "http://localhost:5181", reuseExistingServer: true },
});
