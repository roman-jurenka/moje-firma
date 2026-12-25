import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";

// Datum plnění (DUZP) u faktury: výchozí = vystavení, jiné se uloží a ukáže se upozornění na DPH období.
test("faktura: datum plnění se uloží, upozorní na jiný měsíc a u zálohy není", async ({ context, page }, info) => {
  const { db, log } = await pripravit(context);
  db.invoices[1].issued = "2027-01-03"; db.invoices[1].due = "2027-01-17";
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Fakturace");
  await page.locator("[title='Další akce s fakturou 202699002'], [aria-label='Další akce s fakturou 202699002']").first().click();
  await page.getByRole("button", { name: /Upravit/ }).filter({ visible: true }).first().click();
  const pole = page.getByLabel("Datum plnění (DUZP)");
  await expect(pole).toHaveValue("2027-01-03");
  await pole.fill("2026-12-30");
  await expect(page.getByText("patří do období 12/2026")).toBeVisible();
  await page.getByText("patří do období 12/2026").scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("duzp-pocitac.png") });
  await page.setViewportSize({ width: 375, height: 812 });
  await pole.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("duzp-mobil.png") });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByLabel("Zálohová faktura").check();
  await expect(pole).toHaveCount(0);
  await page.getByLabel("Zálohová faktura").uncheck();
  await page.getByRole("button", { name: /Uložit/ }).last().click();
  await expect.poll(() => db.invoices[1].duzp).toBe("2026-12-30");
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});
