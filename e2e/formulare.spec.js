import { test, expect } from "@playwright/test";
import { pripravit, hlidat, otevrit } from "./prostredi.js";

const spustit = async (context, page, sekce, role) => {
  const { db, log } = await pripravit(context, role);
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ timeout: 30000 });
  await page.waitForTimeout(500);
  if (sekce) await otevrit(page, sekce);
  const hl = page.locator(".main-content");
  const tl = (name) => hl.getByRole("button", { name }).first().click();
  const pole = (popisek) => hl.getByText(popisek).last().locator("xpath=following::*[self::input or self::select or self::textarea][1]");
  return { db, log, chyby, hl, tl, pole, hotovo: () => { expect(log.chyby).toEqual([]); expect(chyby).toEqual([]); } };
};

for (const [opakovani, cil] of [["denne", "2026-12-11"], ["tydne", "2026-12-17"], ["mesicne", "2027-01-10"]])
  test(`opakující se úkol se založí na správný den: ${opakovani}`, async ({ context, page }) => {
    const { db, hotovo } = await spustit(context, page);
    Object.assign(db.tasks[0], { due: "2026-12-10", recurrence: opakovani });
    await page.reload(); await page.locator(".sidebar-nav").waitFor(); await page.waitForTimeout(500);
    await otevrit(page, "Úkoly");
    await page.locator(".main-content tr", { hasText: "Zkušební úkol" }).locator("input[type=checkbox]").nth(1).click();
    await expect.poll(() => db.tasks[1]?.due).toBe(cil);
    hotovo();
  });

test("rychlý úkol s datem se uloží na zadaný den", async ({ context, page }) => {
  const { db, hl, hotovo } = await spustit(context, page, "Úkoly");
  await hl.getByPlaceholder(/Rychlý úkol/).fill("Zavolat 10. 12. 2027");
  await hl.getByRole("button", { name: "Uložit", exact: true }).first().click();
  await expect.poll(() => db.tasks[1]?.due).toBe("2027-12-10");
  hotovo();
});

test("nabídka REA: cena podle pravidel firmy a uložení", async ({ context, page }) => {
  const { db, hl, tl, hotovo } = await spustit(context, page, "Nacenění");
  await tl(/Nová nabídka/); await tl(/REA/); await tl(/Firma A/);
  const cisla = hl.locator("input[type=number]:visible");
  const radek = (t) => hl.locator("tr", { hasText: t }).locator("input[type=number]").first();
  await expect(cisla.first()).toBeVisible();
  await radek("Střecha").fill("15"); await radek("Doprava").fill("100");
  await expect(hl).toContainText(/8.000/); // 2 000 střecha + 5 000 elektro + 1 000 doprava
  await hl.getByText("Název", { exact: false }).first().locator("xpath=following::input[1]").fill("Zkouška REA");
  await tl(/💾 Uložit/);
  await expect.poll(() => db.quotes.find((q) => q.name === "Zkouška REA")?.data?.zakaznik?.cenaKonecna?.bez).toBe(8000);
  hotovo();
});

test("sklad: nový produkt, hláška nezakryje Uložit", async ({ context, page }) => {
  const { db, hl, tl, pole, hotovo } = await spustit(context, page, "Sklad");
  await tl(/Přidat produkt/);
  await pole("Název").fill("Nový kabel");
  await pole("Cena nákupní").fill("abc");
  const uloz = hl.getByRole("button", { name: "Uložit", exact: true });
  await uloz.click();
  await expect(page.locator(".hlaska")).toBeVisible();
  await pole("Cena nákupní").fill("12,50");
  await uloz.click({ timeout: 1500 });
  await expect.poll(() => db.products.find((p) => p.name === "Nový kabel")?.price).toBe(12.5);
  hotovo();
});

test("faktura: ruční faktura se uloží se správným součtem", async ({ context, page }) => {
  const { db, hl, tl, pole, hotovo } = await spustit(context, page, "Fakturace");
  await tl(/[+] Nová faktura/); await tl(/Ručně/);
  await hl.locator("select", { hasText: "— vyberte —" }).first().selectOption({ label: "Zákazník Test1" });
  await tl("Položky a částka");
  const r = hl.locator("table", { hasText: "Cena/m.j." }).locator("tbody tr").first();
  await r.locator("input").nth(0).fill("Montáž");
  await r.locator("input").nth(1).fill("3");
  await r.locator("input").nth(2).fill("1000");
  await expect(hl).toContainText(/Celkem k úhradě: 3.630/);
  await tl("Vystavit fakturu");
  await expect.poll(() => db.invoices.length).toBe(3);
  expect(db.invoices[2]).toMatchObject({ customer_id: 1, tax: 630 });
  hotovo();
});

test("zaměstnanec: vidí své sekce a nic nespadne", async ({ context, page }) => {
  const { hotovo, hl } = await spustit(context, page, null, "employee");
  for (const s of ["Docházka", "Kalendář", "Kniha jízd", "Účtenky", "Fotky", "Podpisy", "Přehled"]) { await otevrit(page, s); await expect(hl).not.toBeEmpty(); }
  await expect(page.locator(".sidebar-nav").getByText("Fakturace", { exact: true })).toHaveCount(0);
  hotovo();
});
