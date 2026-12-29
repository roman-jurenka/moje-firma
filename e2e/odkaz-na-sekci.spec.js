// Odkaz ?otevrit=<sekce> (z mapy firemních postupů) otevře rovnou tu sekci.
import { test, expect } from "@playwright/test";
import { pripravit, hlidat } from "./prostredi.js";

for (const [id, nadpis] of [["invoices", /Fakturace/], ["warehouse", /Sklad/], ["elektrocad", /CAD/]]) {
  test(`odkaz otevře sekci ${id}`, async ({ context, page }) => {
    await pripravit(context);
    const chyby = hlidat(page);
    await page.goto(`/?otevrit=${id}`);
    await expect(page.locator(".main-content")).toContainText(nadpis, { timeout: 30000 });
    expect(new URL(page.url()).search).toBe("");
    expect(chyby).toEqual([]);
  });
}

test("neznámá sekce v odkazu nechá úvodní stránku", async ({ context, page }) => {
  await pripravit(context);
  const chyby = hlidat(page);
  await page.goto("/?otevrit=nesmysl");
  await expect(page.locator(".main-content")).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(800);
  expect(chyby).toEqual([]);
});
