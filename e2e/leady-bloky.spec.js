import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat, necitelne } from "./prostredi.js";

// Bloky nad seznamem leadů: počty podle stavu, klik ukáže jen dané leady.
const den = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const iso = (n) => new Date(Date.now() + n * 864e5).toISOString();
// [jméno, fáze, termín (dní), nabídka: [cena bez DPH, vystaveno před dny, platnost dní] | null]
const LEADY = [
  ["Po Termínu", "poptavka", -3, null],
  ["Dnešní Krok", "obhlidka", 0, null],
  ["Připravená Nabídka", "nabidka", 5, [400000, 1, "30"]],
  ["Čeká Rozhodnutí", "jednani", 6, [300000, 10, "30"]],
  ["Brzy Vyprší", "jednani", 8, [200000, 25, "30"]],
  ["Už Vypršelo", "jednani", 9, [100000, 40, "30"]],
  ["Ke Smlouvě", "smlouva", 10, [500000, 5, "30"]],
];

const pripravLeady = async (context, page) => {
  const { db } = await pripravit(context);
  const vzor = db.zakazky_prubeh[0], zak = db.customers[0];
  db.deals = [];
  db.quotes = [];
  db.zakazky_poznamky = [];
  db.zakazky_prubeh = LEADY.map(([jmeno, faze, termin, nab], i) => {
    db.customers.push({ ...zak, id: 600 + i, name: jmeno, company: "" });
    if (nab) db.quotes.push({ id: 700 + i, name: jmeno, customer_id: 600 + i, status: "Odesláno", type: "ELK", vystaveno: den(-nab[1]), created_at: iso(-nab[1]),
      data: { zakaznik: { cilovaCena: nab[0], cenaSDph: nab[0] * 1.21, dph: 21, nahled: { platnost: nab[2] } } } });
    return { ...vzor, id: 600 + i, customer_id: 600 + i, nazev: `ELK ${i}`, typ: "ELK", faze, contract_id: null, quote_id: nab ? 700 + i : null, created_at: iso(-20), faze_od: iso(-2), dalsi_krok: "Ozvat se", dalsi_krok_termin: den(termin) };
  });
  // vyhraná tento měsíc: už v back office, podpis zapsaný poznámkou dnes
  db.customers.push({ ...zak, id: 690, name: "Vyhraný Zákazník", company: "" });
  db.quotes.push({ id: 790, name: "Vyhraná", customer_id: 690, status: "Schváleno", type: "ELK", vystaveno: den(-15), created_at: iso(-15), data: { zakaznik: { cilovaCena: 250000, dph: 21 } } });
  db.zakazky_prubeh.push({ ...vzor, id: 690, customer_id: 690, nazev: "ELK vyhraná", typ: "ELK", faze: "zaloha", contract_id: null, quote_id: 790, created_at: iso(-30), faze_od: iso(0), dalsi_krok_termin: null });
  db.zakazky_poznamky.push({ id: 1, prubeh_id: 690, kdo: "Test", text: "smlouva podepsána — předat back office", system: false, datum: den(0), created_at: iso(0) });
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Leady a zakázky");
  await expect(page.locator(".po-kpi-b")).toHaveCount(6);
  return chyby;
};
const blok = (page, t) => page.locator(".po-kpi-b", { hasText: t });
const jmena = async (page) => (await page.locator(".po-ob.po-r b:first-of-type").allTextContents()).filter((t) => !/\d/.test(t));

test("bloky leadů: počty a klik ukáže jen dané leady", async ({ context, page }, info) => {
  const chyby = await pripravLeady(context, page);
  await expect(blok(page, "Nové")).toContainText("1");
  await expect(blok(page, "Nové")).toContainText("nejdéle čeká 20 dní");
  await expect(blok(page, "Další krok dnes")).toContainText("2");
  await expect(blok(page, "Další krok dnes")).toContainText("z toho 1 po termínu");
  await expect(blok(page, "Rozpracované")).toContainText("3");
  await expect(blok(page, "Rozpracované")).toContainText("400 000 Kč v nabídkách");
  await expect(blok(page, "Odeslané")).toContainText("4");
  await expect(blok(page, "Odeslané")).toContainText("1 100 000 Kč čeká na rozhodnutí");
  await expect(blok(page, "Vyprší do 7 dní")).toContainText("2");
  await expect(blok(page, "Vyprší do 7 dní")).toContainText("1 už vypršelo");
  await expect(blok(page, "Vyhrané")).toContainText("1");
  await expect(blok(page, "Vyhrané")).toContainText("250 000 Kč objem");
  await page.screenshot({ path: info.outputPath("leady-bloky.png"), fullPage: true });

  await blok(page, "Nové").click();
  expect(await jmena(page)).toEqual(["Po Termínu"]);
  await blok(page, "Další krok dnes").click();
  await expect(blok(page, "Další krok dnes")).toHaveAttribute("aria-pressed", "true");
  expect((await jmena(page)).sort()).toEqual(["Dnešní Krok", "Po Termínu"]);
  await blok(page, "Rozpracované").click();
  expect((await jmena(page)).sort()).toEqual(["Dnešní Krok", "Po Termínu", "Připravená Nabídka"]);
  await blok(page, "Odeslané").click();
  expect((await jmena(page)).sort()).toEqual(["Brzy Vyprší", "Ke Smlouvě", "Už Vypršelo", "Čeká Rozhodnutí"].sort());
  await blok(page, "Vyprší do 7 dní").click();
  expect((await jmena(page)).sort()).toEqual(["Brzy Vyprší", "Už Vypršelo"]);
  await blok(page, "Vyhrané").click();
  await expect(page.getByText("Vyhraný Zákazník").first()).toBeVisible();
  await expect(page.locator(".po-ob.po-r")).toHaveCount(0);
  // druhý klik na aktivní blok vrátí všechny rozjednané
  await blok(page, "Vyhrané").click();
  await expect(page.locator(".po-ob.po-r")).toHaveCount(LEADY.length);
  expect(chyby).toEqual([]);
});

test("bloky leadů na iPadu a mobilu", async ({ context, page }, info) => {
  await pripravLeady(context, page);
  for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1366, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `šířka ${w}`).toBeLessThanOrEqual(1);
    expect(await page.locator(".po-kpi-b").evaluateAll((b) => b.filter((x) => x.scrollWidth > x.clientWidth + 2).length), `šířka ${w}`).toBe(0);
    await page.locator(".po-kpi").screenshot({ path: info.outputPath(`bloky-${w}.png`) });
  }
  expect(await necitelne(page)).toEqual([]);
});
