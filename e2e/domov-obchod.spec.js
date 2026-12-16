import { test, expect } from "@playwright/test";
import { pripravit, hlidat, necitelne } from "./prostredi.js";

// Úvodní obrazovka: přepínač oblastí a „Co udělat dnes“ pro obchod.
const den = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const iso = (n) => new Date(Date.now() + n * 864e5).toISOString();
const LEADY = [
  // [jméno, fáze, termín (dní), přišel (dní), poznámka?]
  ["Velké Zpoždění", "jednani", -5, -30, true],
  ["Nový Lead", "poptavka", 2, -3, false],
  ["Dnešní Obhlídka", "obhlidka", 0, -10, true],
  ["Klidný Lead", "nabidka", 6, -8, true],
];

const priprav = async (context, page) => {
  const { db } = await pripravit(context);
  const vzor = db.zakazky_prubeh[0], zak = db.customers[0];
  db.deals = [];
  db.zakazky_poznamky = [];
  db.zakazky_prubeh = LEADY.map(([jmeno, faze, termin, prisel, pozn], i) => {
    db.customers.push({ ...zak, id: 800 + i, name: jmeno, company: "", phone: "777 000 00" + i });
    if (pozn) db.zakazky_poznamky.push({ id: 900 + i, prubeh_id: 800 + i, kdo: "Test", text: "volal jsem", system: false, datum: den(prisel + 1), created_at: iso(prisel + 1) });
    return { ...vzor, id: 800 + i, customer_id: 800 + i, nazev: `FVE ${i}`, faze, contract_id: null, quote_id: null, created_at: iso(prisel), faze_od: iso(prisel), dalsi_krok: "Ozvat se", dalsi_krok_termin: den(termin) };
  });
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  return chyby;
};

test("úvodní obrazovka: přepínání oblastí a co udělat dnes v obchodě", async ({ context, page }, info) => {
  const chyby = await priprav(context, page);
  const prep = page.getByRole("radiogroup", { name: "Úvodní obrazovka" });
  await expect(prep.getByRole("radio")).toHaveText(["🙋 Můj den", "💼 Obchod", "🗂️ Back office", "🛠️ Realizace", "🏢 Přehled firmy"]);
  await prep.getByRole("radio", { name: "💼 Obchod" }).click();
  await expect(page.getByText("Co udělat dnes")).toBeVisible();
  await expect(page.locator(".po-kpi-b")).toHaveCount(6);
  // skupiny podle naléhavosti, klidný lead tam není
  await expect(page.locator(".po-pas")).toHaveText([/Ve zpoždění \(1\)/, /Nové leady.*\(1\)/, /Na dnešek \(1\)/]);
  const radky = page.locator(".po-dr");
  await expect(radky).toHaveCount(3);
  await expect(radky.nth(0)).toContainText("Velké Zpoždění");
  await expect(radky.nth(0)).toContainText("5 dní po termínu");
  await expect(radky.nth(0).getByRole("link", { name: "📞 Zavolat" })).toHaveAttribute("href", "tel:777000000");
  await expect(radky.nth(1)).toContainText("NOVÝ");
  await expect(radky.nth(2).getByRole("button", { name: "Obhlídka hotová →" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("domov-obchod.png"), fullPage: true });

  // klik na řádek otevře lead, zpět vrátí domů
  await radky.nth(1).click();
  await expect(page.getByRole("button", { name: "← Zpět na seznam" })).toBeVisible();
  await page.getByRole("button", { name: "← Zpět na seznam" }).click();
  await expect(page.getByText("Co udělat dnes")).toBeVisible();

  // volba se pamatuje
  await page.reload();
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await expect(page.getByText("Co udělat dnes")).toBeVisible();

  // klik na blok otevře Leady jen s těmito leady
  await page.locator(".po-kpi-b", { hasText: "Nové" }).click();
  await expect(page.locator(".po-kpi-b", { hasText: "Nové" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".po-ob.po-r")).toHaveCount(1);
  expect(chyby).toEqual([]);
});

test("úvodní obrazovka obchodu na mobilu a iPadu", async ({ context, page }, info) => {
  await priprav(context, page);
  await page.getByRole("radio", { name: "💼 Obchod" }).click();
  await expect(page.getByText("Co udělat dnes")).toBeVisible();
  for (const [w, h] of [[390, 844], [768, 1024], [1366, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `šířka ${w}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath(`domov-${w}.png`), fullPage: true });
  }
  expect(await necitelne(page)).toEqual([]);
});
