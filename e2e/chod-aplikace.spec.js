// Chod aplikace: diagram cesty zakázky a propojení modulů.
import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat, necitelne } from "./prostredi.js";
import { FAZE, TYPY, pravidlo } from "../src/prubehFaze.js";
import { KROKY, UZLY, VAZBY } from "../src/chodAplikace.js";

const start = async (context, page, role) => {
  const { log } = await pripravit(context, role);
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  return { chyby, log };
};

test("každá fáze má popis a každá vazba vede mezi existujícími políčky", () => {
  for (const f of FAZE) expect(KROKY[f.id], f.id).toBeTruthy();
  const id = UZLY.map((u) => u.id);
  expect(new Set(id).size).toBe(id.length);
  for (const [a, b] of VAZBY) { expect(id).toContain(a); expect(id).toContain(b); }
  for (const u of id) expect(VAZBY.some((v) => v.includes(u)), u).toBe(true);
});

test("cesta zakázky: výběr kroku, typ, přehrání, otevření sekce", async ({ context, page }, info) => {
  const { chyby, log } = await start(context, page);
  await otevrit(page, "Diagram chodu");
  const detail = page.locator(".ch-detail");
  await expect(detail).toContainText("krok 1 z");
  await page.locator(".ch-krok", { hasText: "Montáž" }).click();
  await expect(detail.getByRole("heading", { name: "Montáž" })).toBeVisible();
  await expect(detail).toContainText("Teď v tomto kroku: 1 zakázka");
  await page.screenshot({ path: info.outputPath("cesta.png"), fullPage: true });
  for (const t of TYPY) {
    await page.locator(`.ch-volba[title="${t.label}"]`).click();
    await expect(page.locator(".ch-krok")).toHaveCount(FAZE.filter((f) => pravidlo(f, t.id) !== "-").length);
  }
  await page.locator(".ch-volba", { hasText: "Fotovoltaika" }).first().click();
  await page.getByRole("button", { name: "Přehrát celou cestu" }).click();
  await expect(detail).toContainText("krok 2 z", { timeout: 6000 });
  await page.getByRole("button", { name: "Zastavit" }).click();
  expect(await necitelne(page)).toEqual([]);
  await page.locator(".ch-krok", { hasText: "Nabídka" }).click();
  await detail.getByRole("button", { name: "Otevřít Nacenění" }).click();
  await expect(page.locator(".ch")).toHaveCount(0);
  expect(log.zapisy.filter((z) => z.tabulka.startsWith("zakazky"))).toEqual([]);
  expect(chyby).toEqual([]);
});

test("pravidla mezi kroky odpovídají kontrolám v Průběhu", async ({ context, page }, info) => {
  const { chyby } = await start(context, page);
  await otevrit(page, "Diagram chodu");
  const detail = page.locator(".ch-detail");
  await page.getByRole("button", { name: "Pravidla po kroku Obhlídka" }).click();
  await expect(detail.getByRole("heading", { name: "Obhlídka → Nabídka" })).toBeVisible();
  await expect(detail.locator(".ch-stop")).toContainText("Nemáš nahrané fotky z obhlídky.");
  await expect(detail.locator(".ch-stop")).toContainText("Chybí technické údaje");
  await expect(detail.locator(".ch-stop li")).toHaveCount(2); // jen kontroly tohoto kroku
  await page.screenshot({ path: info.outputPath("pravidla.png"), fullPage: true });
  await page.locator(".ch-prechod").first().click();
  await expect(detail.locator("h2")).toHaveText("Smlouva → Záloha a Příprava");
  await expect(detail).toContainText("přidělí jí číslo");
  await page.locator(".ch-prechod").nth(1).click();
  await expect(detail.locator("h2")).toHaveText("Předání → Připojení");
  await page.locator('.ch-volba[title^="HRM"]').click();
  await page.getByRole("button", { name: "Pravidla po kroku Obhlídka" }).click();
  await expect(detail.locator(".ch-stop li")).toHaveCount(1); // hromosvod nemá technické údaje
  // každá šipka u každého typu zakázky ukáže mezikroky a výjimky
  for (const t of TYPY) {
    await page.locator(`.ch-volba[title="${t.label}"]`).click();
    const sipky = page.locator(".ch-mezi, .ch-prechod");
    expect(await sipky.count()).toBe(await page.locator(".ch-krok").count());
    for (let i = 0; i < await sipky.count(); i++) {
      await sipky.nth(i).click();
      expect(await detail.locator("ol li").count()).toBeGreaterThan(0);
      await expect(detail.locator("h2")).not.toContainText("undefined");
    }
  }
  expect(await necitelne(page)).toEqual([]);
  expect(chyby).toEqual([]);
});

test("propojení aplikace: sousedi a čáry", async ({ context, page }, info) => {
  const { chyby } = await start(context, page);
  await otevrit(page, "Diagram chodu");
  await page.getByRole("button", { name: "Propojení aplikace" }).click();
  await expect(page.locator(".ch-sit svg > path")).toHaveCount(VAZBY.length);
  await page.screenshot({ path: info.outputPath("propojeni.png"), fullPage: true });
  await page.locator('[data-uzel="gps"]').click();
  await expect(page.locator(".ch-uzel.soused")).toHaveText(["Kniha jízd"]);
  await page.locator(".ch-vazba", { hasText: "Kniha jízd" }).click();
  await expect(page.locator(".ch-detail h2")).toHaveText("Kniha jízd");
  expect(await necitelne(page)).toEqual([]);
  expect(chyby).toEqual([]);
});

for (const [nazev, width, height] of [["mobil", 390, 844], ["iPad", 820, 1180]]) test(`diagram se vejde: ${nazev}`, async ({ context, page }, info) => {
  await page.setViewportSize({ width, height });
  const { chyby } = await start(context, page);
  await otevrit(page, "Diagram chodu");
  for (const p of ["Cesta zakázky", "Propojení aplikace"]) {
    await page.getByRole("button", { name: p }).click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: info.outputPath(`${nazev}-${p[0]}.png`), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
  expect(chyby).toEqual([]);
});

test("zaměstnanec bez Průběhu diagram v menu nemá", async ({ context, page }) => {
  await start(context, page, "employee");
  await expect(page.locator(".sidebar-nav").getByText("Diagram chodu")).toHaveCount(0);
});
