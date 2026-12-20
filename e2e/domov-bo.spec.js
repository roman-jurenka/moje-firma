import { test, expect } from "@playwright/test";
import { pripravit, hlidat, necitelne } from "./prostredi.js";

// Úvodní obrazovka back office: co udělat dnes, složky, přechod do back office.
const den = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const iso = (n) => new Date(Date.now() + n * 864e5).toISOString();
const ZAKAZKY = [
  // [název, fáze, termín back office (dní) nebo null]
  ["BO Zpožděná", "zaloha", -4],
  ["BO Brzká", "distributor", 2],
  ["BO Klidná", "material", null],
];

const priprav = async (context, page) => {
  const { db } = await pripravit(context);
  const vzor = db.zakazky_prubeh[0], zak = db.customers[0];
  db.deals = [];
  db.zakazky_poznamky = [];
  db.zakazky_prubeh = ZAKAZKY.map(([nazev, faze, termin], i) => {
    db.customers.push({ ...zak, id: 700 + i, name: `Zákazník ${i}`, company: "" });
    return { ...vzor, id: 700 + i, customer_id: 700 + i, nazev, typ: "FVE", faze, stav: "otevrena", contract_id: null, quote_id: null, created_at: iso(-30), faze_od: iso(-5),
      oddeleni: { bo: { faze, od: iso(-5), ...(termin === null ? {} : { termin: den(termin) }) } } };
  });
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await page.getByRole("radiogroup", { name: "Úvodní obrazovka" }).getByRole("radio", { name: "🗂️ Back office" }).click();
  return chyby;
};

test("úvodní obrazovka back office: co udělat dnes a složky", async ({ context, page }, info) => {
  const chyby = await priprav(context, page);
  await expect(page.getByText("Co udělat dnes")).toBeVisible();
  await expect(page.locator(".po-kpi-b")).toHaveCount(4);
  await expect(page.locator(".po-kpi-b", { hasText: "Ve zpoždění" }).locator(".po-kpi-n")).toHaveText("1");
  await expect(page.locator(".po-kpi-b", { hasText: "Termín do 3 dnů" }).locator(".po-kpi-n")).toHaveText("1");
  await expect(page.locator(".po-pas").first()).toHaveText(/Ve zpoždění \(1\)/);
  const radky = page.locator(".po-dr");
  await expect(radky.first()).toContainText("BO Zpožděná");
  await expect(radky.first()).toContainText("4 dny po termínu");
  await expect(page.locator(".po-dr", { hasText: "BO Brzká" })).toContainText(`do ${Number(den(2).slice(8))}. ${Number(den(2).slice(5, 7))}.`);
  await page.screenshot({ path: info.outputPath("domov-bo.png"), fullPage: true });

  // klik na řádek rozbalí úkoly
  await radky.first().click();
  await expect(page.locator(".po-det")).toBeVisible();

  // klik na složku otevře back office v té složce
  await page.getByRole("button", { name: "Otevřít složku Distribuce" }).click();
  await expect(page.getByRole("heading", { name: "🗂️ Back office" })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Distribuce/ })).toHaveAttribute("aria-selected", "true");
  expect(chyby).toEqual([]);
});

test("úvodní obrazovka back office na mobilu a iPadu", async ({ context, page }, info) => {
  await priprav(context, page);
  await expect(page.getByText("Co udělat dnes")).toBeVisible();
  for (const [w, h] of [[390, 844], [768, 1024], [1366, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `šířka ${w}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath(`domov-bo-${w}.png`), fullPage: true });
  }
  expect(await necitelne(page)).toEqual([]);
});
