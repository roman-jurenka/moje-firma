import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat, necitelne } from "./prostredi.js";

// Seznam leadů: nejdřív největší zpoždění, pak dnešek, zbytek podle data příchodu.
const den = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const LEADY = [
  // [jméno, přišel (dní), termín (dní nebo null)]
  ["Starý Bez Termínu", -40, null], ["Malé Zpoždění", -3, -1], ["Nový Dnešní", 0, 4], ["Velké Zpoždění", -20, -12], ["Na Dnešek", -5, 0], ["Včerejší Lead", -1, 2],
];
const PORADI = ["Velké Zpoždění", "Malé Zpoždění", "Na Dnešek", "Nový Dnešní", "Včerejší Lead", "Starý Bez Termínu"];

const otevriLeady = async (context, page) => {
  const { db } = await pripravit(context);
  const vzor = db.zakazky_prubeh[0], zak = db.customers[0];
  db.deals = []; // z otevřeného obchodu by si aplikace založila další lead
  db.zakazky_prubeh = LEADY.map(([jmeno, prisel, termin], i) => {
    db.customers.push({ ...zak, id: 500 + i, name: jmeno, company: "" });
    const vznik = new Date(Date.now() + prisel * 864e5).toISOString();
    return { ...vzor, id: 500 + i, customer_id: 500 + i, nazev: `FVE ${i}`, faze: "poptavka", contract_id: null, quote_id: null, created_at: vznik, faze_od: vznik, dalsi_krok: "Ozvat se", dalsi_krok_termin: termin == null ? null : den(termin) };
  });
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Leady a zakázky");
  await expect(page.locator(".po-ob.po-r")).toHaveCount(LEADY.length);
  return chyby;
};
const jmena = (page) => page.locator(".po-ob.po-r b:first-of-type").evaluateAll((x) => x.map((b) => b.textContent).filter((t) => / /.test(t)));

test("leady podle zpoždění a data příchodu", async ({ context, page }, info) => {
  const chyby = await otevriLeady(context, page);
  expect(await jmena(page)).toEqual(PORADI);
  await expect(page.locator(".po-pas")).toHaveText([/Ve zpoždění \(2\)/, /Na dnešek \(1\)/, /Ostatní \(3\)/]);
  const prvni = page.locator(".po-ob.po-r").first();
  await expect(prvni).toContainText("zpoždění 12 dní");
  await expect(prvni).toContainText("před 20 dny");
  await page.screenshot({ path: info.outputPath("leady-razeni.png"), fullPage: true });

  await page.getByLabel("Řadit").selectOption("prichod");
  expect(await jmena(page)).toEqual(["Nový Dnešní", "Včerejší Lead", "Malé Zpoždění", "Na Dnešek", "Velké Zpoždění", "Starý Bez Termínu"]);
  await expect(page.locator(".po-pas")).toHaveCount(0);
  await page.getByLabel("Řadit").selectOption("prichod_od");
  expect((await jmena(page))[0]).toBe("Starý Bez Termínu");
  expect(chyby).toEqual([]);
});

test("leady se vejdou na iPad i užší počítač", async ({ context, page }, info) => {
  await otevriLeady(context, page);
  for (const [w, h] of [[768, 1024], [1024, 768], [1180, 820], [1366, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `šířka ${w}`).toBeLessThanOrEqual(1);
    await expect(page.locator(".po-ob.po-r").first()).toContainText("před 20 dny");
    // text buňky nesmí přetéct do sousedního sloupce
    expect(await page.locator(".po-ob.po-r").first().evaluate((r) => [...r.children].filter((c) => c.offsetWidth && !c.classList.contains("po-ell") && c.scrollWidth > c.offsetWidth + 2).map((c) => c.textContent)), `šířka ${w}`).toEqual([]);
    await page.screenshot({ path: info.outputPath(`leady-${w}.png`) });
  }
  expect(await necitelne(page)).toEqual([]);
});
