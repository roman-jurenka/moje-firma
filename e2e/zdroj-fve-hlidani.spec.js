import { test, expect } from "@playwright/test";
import { pripravit, otevrit } from "./prostredi.js";
test("leady: poptávka ze stránky FVE hlídání má svůj štítek zdroje", async ({ context, page }, info) => {
  await page.setViewportSize({ width: 1800, height: 900 }); // sloupec Kampaň je vidět jen na širokém displeji
  const { db } = await pripravit(context);
  Object.assign(db.zakazky_prubeh[0], { zdroj: "fve_hlidani", kampan: "Formulář webu" });
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Leady a zakázky");
  await expect(page.locator('span[title="FVE hlídání · Formulář webu"]:visible').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath("zdroj.png"), fullPage: true });
});
