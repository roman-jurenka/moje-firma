// Další střecha v kalkulaci FVE: vlastní panely a konstrukce, započítané v ceně, výkonu, nabídce i předávaných podkladech.
import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";
import { specifikaceZNabidky } from "../src/dokumentyZakazky.js";
import { polozkyZNabidky } from "../src/materialZakazky.js";
import { radkyPorovnani } from "../src/porovnaniNabidek.js";

const cislo = (t) => Number(t.replace(/[^\d]/g, ""));

test("Přidat další střechu: panely a konstrukce se počítají a uloží", async ({ context, page }) => {
  const { db, log } = await pripravit(context);
  const chyby = hlidat(page);
  const ted = new Date().toISOString();
  db.customers.push({ id: 4, name: "Pavel Ukázkový", company: "", email: "pavel@example.test", phone: "600 123 456", tag: "Aktivní", address: "Lipová 12, 779 00 Testov", archived: false, created_at: ted });
  db.zakazky_prubeh.push({ id: 4, nazev: "FVE Pavel Ukázkový", faze: "poptavka", contract_id: null, customer_id: 4, typ: "FVE", hodnota: 0, faze_od: ted, stav: "otevrena", hotove_ukoly: {}, preskocene: [], potrebne: [], vlastnik_obchod: "Testovací Admin", created_at: ted, updated_at: ted, misto_adresa: "Lipová 12, 779 00 Testov", udaje: {}, dokumenty: [], quote_id: null, zdroj: "web" });
  page.on("dialog", (d) => d.accept());
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Leady a zakázky");
  await page.getByText("Ukázkový").first().click();
  await page.getByRole("button", { name: "Nacenit (nová nabídka)" }).click();

  const naklad = page.getByText("Náklad celkem").locator("b");
  await expect(page.getByTestId("vypocet-panel")).toContainText("6,86 kWp");
  const pred = cislo(await naklad.innerText());

  await page.getByRole("button", { name: "+ Přidat další střechu" }).click();
  await page.getByLabel("Název 2. střechy").fill("garáž");
  await page.getByLabel("Množství – Panely – garáž").fill("6");
  // konstrukce jde s počtem panelů
  await expect(page.getByLabel("Množství – Konstrukce – garáž")).toHaveValue("6");
  await expect(page.getByTestId("strechy-celkem")).toContainText("20 panelů · 9,8 kWp");
  // 6 × (AIKO 490 Wp 1 500 Kč + Šikmá střecha 700 Kč)
  await expect.poll(async () => cislo(await naklad.innerText())).toBe(pred + 6 * 2200);
  await page.screenshot({ path: test.info().outputPath("strecha.png"), fullPage: true });

  await page.getByRole("button", { name: /Uložit/ }).first().click();
  await expect.poll(() => db.quotes.find((q) => q.customer_id === 4)?.data?.fve?.dalsiStrechy?.[0]?.panel?.qty).toBe("6");
  const q = db.quotes.find((x) => x.customer_id === 4);
  expect(specifikaceZNabidky(q.data)).toContain("20 ks: Fotovoltaické panely AIKO 490 Wp");
  expect(specifikaceZNabidky(q.data)).toContain("20 ks: Konstrukce");
  expect(polozkyZNabidky(q).find((r) => r.nazev === "AIKO 490 Wp").ks).toBe(20);
  expect(radkyPorovnani([q])[0][1]).toEqual(["9,8 kWp"]);

  // nabídka pro zákazníka má obě střechy
  await page.locator(".fk-listy button", { hasText: "Nabídka" }).click();
  await expect(page.getByText("Fotovoltaické panely – garáž").first()).toBeVisible();
  await page.locator(".fk-listy button", { hasText: "Konfigurátor" }).click();

  await page.getByRole("button", { name: "Odebrat střechu" }).click();
  await expect.poll(async () => cislo(await naklad.innerText())).toBe(pred);
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});

test("Specifikace: různé panely na dvou střechách jsou vypsané zvlášť", () => {
  const fve = { panel: { name: "AIKO 490 Wp", qty: 14 }, konstrukce: { name: "Šikmá střecha", qty: 14 }, dalsiStrechy: [{ id: "a", panel: { name: "Canadian Solar 455 Wp", qty: "4" }, konstrukce: { name: "Rovná střecha - do 4°", qty: "4" } }] };
  const t = specifikaceZNabidky({ fve });
  expect(t).toContain("14 ks: Fotovoltaické panely AIKO 490 Wp");
  expect(t).toContain("4 ks: Fotovoltaické panely Canadian Solar 455 Wp");
  expect(t).toContain("18 ks: Konstrukce");
});
