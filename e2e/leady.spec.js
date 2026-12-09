import { test, expect } from "@playwright/test";
import { pripravit, otevrit, necitelne } from "./prostredi.js";
test("leady: celé jméno a poslední kontakt", async ({ context, page }, info) => {
  const { db } = await pripravit(context);
  const z = db.zakazky_prubeh[0];
  const d = new Date(Date.now() - 10 * 864e5).toLocaleDateString("sv-SE");
  (db.zakazky_poznamky ||= []).push({ id: 9001, prubeh_id: z.id, text: "Volal jsem, ozve se po Novém roce", kdo: "Testovací Admin", datum: d, created_at: new Date(d).toISOString(), system: false });
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Leady a zakázky");
  await expect(page.getByText("Zákazník Test1").first()).toBeVisible();
  await expect(page.getByText("před 10 dny").first()).toBeVisible();
  expect(await necitelne(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath("leady.png"), fullPage: true });
});
