// Nezaplacená záloha: před montáží se aplikace zeptá, jde to vědomě potvrdit.
import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";

const iso = (n) => new Date(Date.now() + n * 864e5).toISOString();
const otazka = "Záloha ještě není zaplacená";

async function priprav(context, page, navic = {}) {
  const { db } = await pripravit(context);
  const vzor = db.zakazky_prubeh[1];
  db.zakazky_prubeh = [{ ...vzor, id: 970, nazev: "FVE záloha", typ: "FVE", faze: "priprava", contract_id: 1, customer_id: 1, faze_od: iso(-1), created_at: iso(-20), preskocene: [], potrebne: [],
    oddeleni: { bo: { faze: "zaloha", od: iso(-1) }, re: { faze: "priprava", od: iso(-1) } }, hotove_ukoly: { "priprava.vydan": true, "priprava.lide": true }, ...navic }];
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Průběh zakázek");
  await page.getByText("FVE záloha").first().click();
  await page.getByRole("button", { name: /Realizace/ }).filter({ hasText: /Příprava/ }).first().click().catch(() => {});
  return { db, chyby };
}
const re = (db) => db.zakazky_prubeh[0].oddeleni.re.faze;
const dal = async (page) => {
  await page.getByRole("button", { name: /Hotovo → Montáž/ }).first().click();
  const pres = page.getByRole("button", { name: "Posunout dál i tak" }); // upozornění z dřívějších kroků
  await pres.waitFor({ timeout: 3000 }).then(() => pres.click(), () => {});
};

test("nezaplacená záloha: zeptá se, zrušení nechá zakázku na místě, potvrzení ji pustí", async ({ context, page }) => {
  const { db, chyby } = await priprav(context, page);
  await dal(page);
  await expect(page.getByText(otazka)).toBeVisible();
  await page.getByRole("button", { name: "Zrušit" }).last().click();
  expect(re(db)).toBe("priprava");
  await dal(page);
  await page.getByRole("button", { name: "Pustit realizaci i tak" }).click();
  await expect.poll(() => re(db)).toBe("montaz");
  expect(db.zakazky_poznamky.some((p) => /bez zaplacené zálohy/.test(p.text))).toBe(true);
  expect(chyby).toEqual([]);
});

for (const [nazev, navic] of [
  ["zaplacená záloha", { hotove_ukoly: { "priprava.vydan": true, "priprava.lide": true, "zaloha.zaplacena": true } }],
  ["přeskočená záloha", { preskocene: ["zaloha"] }],
]) test(`${nazev}: na zálohu se neptá`, async ({ context, page }) => {
  const { db, chyby } = await priprav(context, page, navic);
  await dal(page);
  await expect.poll(() => re(db)).toBe("montaz");
  await expect(page.getByText(otazka)).toHaveCount(0);
  expect(chyby).toEqual([]);
});
