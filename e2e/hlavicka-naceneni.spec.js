// Horní část nacenění: jedna hlavička s Uložit, údaje pod tlačítkem, poznámky z leadu v konfigurátoru, cena jen v liště dole.
// „Jen baterie / rozšíření stávající FVE“ přepne na FVR a vynuluje novou elektrárnu.
import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";

test("Hlavička nacenění a přepnutí na jen baterii", async ({ context, page }) => {
  const { db, log } = await pripravit(context);
  const chyby = hlidat(page);
  const mobil = page.viewportSize().width < 769;
  const ted = new Date().toISOString();
  db.customers.push({ id: 4, name: "Pavel Ukázkový", company: "", email: "pavel@example.test", phone: "600 123 456", tag: "Aktivní", address: "Lipová 12, 779 00 Testov", archived: false, created_at: ted });
  db.zakazky_prubeh.push({ id: 4, nazev: "FVE Pavel Ukázkový", faze: "poptavka", contract_id: null, customer_id: 4, typ: "FVE", hodnota: 0, faze_od: ted, stav: "otevrena", hotove_ukoly: {}, preskocene: [], potrebne: [], vlastnik_obchod: "Testovací Admin", created_at: ted, updated_at: ted, misto_adresa: "Lipová 12, 779 00 Testov", udaje: {}, dokumenty: [], quote_id: null, zdroj: "web" });
  (db.zakazky_poznamky ||= []).push({ id: 9001, prubeh_id: 4, kdo: "Testovací Admin", text: "Poslat baterii 10 a 15 kWh", system: false, created_at: ted, datum: ted.slice(0, 10) });
  page.on("dialog", (d) => d.accept());
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Leady a zakázky");
  await page.getByText("Ukázkový").first().click();
  await page.getByRole("button", { name: "Nacenit (nová nabídka)" }).click();

  const hlava = page.locator(".nab-lista"), lista = page.locator(".fk-lista");
  await expect(hlava).toContainText("Pavel Ukázkový");
  await expect(hlava).toContainText("propojí se po uložení");
  const pozn = page.getByRole("region", { name: "Poznámky z leadu" });
  await expect(pozn).toContainText("Poslat baterii 10 a 15 kWh");
  // skladba nákladu je až na konci, pod provizí
  const y = async (l) => (await l.boundingBox()).y;
  expect(await y(page.getByText("Skladba nákladu"))).toBeGreaterThan(await y(page.getByText("Provize OZ a sleva")));
  await expect(page.getByText("Způsob nacenění")).toHaveCount(0);
  await expect(hlava).not.toContainText("Kč");
  await expect(lista).toContainText("Cena s DPH");

  // údaje jsou sbalené a jdou otevřít i přepsat
  await expect(page.getByLabel("Název nabídky")).toHaveCount(0);
  await page.getByRole("button", { name: "Údaje nabídky" }).click();
  await page.getByLabel("Název nabídky").fill("Baterie Ukázkový");
  await expect(hlava).toContainText("Baterie Ukázkový");
  await page.getByRole("button", { name: "Údaje nabídky" }).click();
  await page.waitForTimeout(6000); // zelená hláška po startu zmizí
  await page.screenshot({ path: test.info().outputPath("hlavicka.png") });

  // u zákazníka se přirážka ani zisk neukážou
  await page.getByRole("button", { name: "Režim U zákazníka" }).click();
  await expect(page.getByLabel("Přirážka", { exact: true })).toHaveCount(0);
  await expect(lista).not.toContainText("Zisk");
  await expect(pozn).toHaveCount(0);
  await page.getByRole("button", { name: "Režim U zákazníka" }).click();

  await page.getByLabel("Přirážka", { exact: true }).fill("30");
  await expect(lista).toContainText("musí schválit Roman");
  await page.getByLabel("Sestava", { exact: true }).selectOption("rozsireni");
  await expect(page.getByText("Rozšíření FVE:")).toBeVisible();
  await expect(page.getByLabel("Přirážka", { exact: true })).toHaveValue("30");
  await page.screenshot({ path: test.info().outputPath("baterie.png"), fullPage: true });

  await page.getByRole("button", { name: /Uložit/ }).first().click();
  await expect.poll(() => db.quotes.find((q) => q.customer_id === 4)?.type).toBe("FVR");
  const f = db.quotes.find((q) => q.customer_id === 4).data.fve;
  expect([Number(f.panel.qty), Number(f.stridac.qty), Number(f.baterie.qty), Number(f.bms.qty)]).toEqual([0, 0, 2, 1]);
  expect([f.mdElektro, f.mdStrecha, f.svcRevize, f.dotaceOn]).toEqual([0, 0, 0, false]);
  expect(f.baterie.name).toContain("Force H3");
  await expect(hlava).toContainText("propojeno s Obchodem");
  // i po otevření ze seznamu nabídek
  await page.getByRole("button", { name: "← Zpět na seznam" }).click();
  await page.getByText("Baterie Ukázkový").first().click();
  await expect(pozn).toContainText("Poslat baterii 10 a 15 kWh");
  if (!mobil) { await page.locator("#nab-zakaznik").scrollIntoViewIfNeeded(); await page.waitForTimeout(900); await expect(hlava.getByRole("button", { name: /Uložit/ })).toBeInViewport(); }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  expect(chyby).toEqual([]);
  void log;
});
