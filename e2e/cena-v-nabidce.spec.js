// Cenový blok nabídky: se slevou přeškrtnutá původní cena a vedle ní cena po slevě, pod tím záloha a doplatek.
// Z přílohy e-mailu (PDF z obrázků stran) se uloží strany, ať jde vzhled zkontrolovat očima.
import { test, expect } from "@playwright/test";
import fs from "fs";
import { pripravit, otevrit, hlidat } from "./prostredi.js";
import { vychoziKalkulace } from "../src/fvePresets.js";

const bezMezer = (t) => t.replace(/\s/g, " ");
const akce = { zpusob: "kcS", hodnota: "25000", popisek: "Vánoční sleva", akceText: "Platí při podpisu do konce roku.", platiDo: "2026-12-31" };
const PRIPADY = {
  akce: { sleva: akce },
  sleva: { sleva: { zpusob: "kcS", hodnota: "10000", popisek: "Sleva pro sousedy" }, nahled: { platnost: "14" } },
  prosla: { sleva: { ...akce, platiDo: "2020-01-31" } },
  bez: {},
  dotace: { sleva: akce, fve: { dotaceOn: true, svcDotace: 1 } },
};
for (const [jm, p] of Object.entries(PRIPADY)) test(`cena v nabídce: ${jm}`, async ({ context, page }, info) => {
  test.setTimeout(120000);
  const { db, log } = await pripravit(context);
  const chyby = hlidat(page);
  const ted = new Date().toISOString();
  db.customers.push({ id: 4, name: "Pavel Ukázkový", email: "pavel@example.test", phone: "600 123 456", tag: "Aktivní", address: "Lipová 12, 779 00 Testov", archived: false, created_at: ted });
  db.quotes.push({ id: 77, name: "FVE Ukázka", cislo: "N-FVE-2026-0077", customer_id: 4, status: "Návrh", type: "FVE", verze: 1, created_at: ted, updated_at: ted,
    data: { fve: { ...vychoziKalkulace("FVE"), ...p.fve, nahled: { zalohaPct: 50, zalohaKdy: "po podpisu smlouvy", ...p.nahled } }, interni: { radky: [] }, zakaznik: { sekce: [], ...(p.sleva ? { sleva: p.sleva } : {}) } } });
  page.on("dialog", (d) => d.accept());
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Nacenění");
  await page.getByText("FVE Ukázka").first().click();
  await page.getByRole("tab", { name: /Nabídka/ }).click();
  const box = page.locator(".nb-cenabox");
  const t = bezMezer(await box.innerText());
  const puvodni = box.locator(".nb-cb-puvodni");
  if (jm === "bez") { await expect(puvodni).toHaveCount(0); expect(t).not.toContain("Ušetříte"); expect(t).not.toContain("po slevě"); expect(t).toContain("288 000 Kč"); }
  else {
    await expect(puvodni).toHaveCSS("text-decoration-line", "line-through");
    // přeškrtnutá a nová cena jsou vedle sebe na jednom řádku
    const [a, b] = [await puvodni.boundingBox(), await box.locator(".nb-cb-cena").first().boundingBox()];
    expect(b.x).toBeGreaterThan(a.x + a.width);
    expect(Math.abs((a.y + a.height / 2) - (b.y + b.height / 2))).toBeLessThan(14);
    expect(t).toContain("po slevě s DPH");
  }
  if (jm === "akce") for (const x of ["288 000 Kč", "263 000 Kč", "Ušetříte 25 000 Kč", "131 500 Kč", "po podpisu smlouvy"]) expect(t).toContain(x);
  if (jm === "sleva") { expect(t).toContain("278 000 Kč"); expect(t).toMatch(/Sleva pro sousedy do \d+\. \d+\. \d{4}/); }
  await expect(page.getByText(/Sleva platí do už prošlo/)).toHaveCount(jm === "prosla" ? 1 : 0);
  if (jm === "dotace") expect(t).toContain("po dotaci");
  if (jm === "akce") expect(t).toContain("Vánoční sleva do 31. 12. 2026");
  // první strana: úspora v nadpisu, fotka, výzva s telefonem; žádné „co jste nám řekli“
  await expect(page.locator(".nb-titul")).toContainText(/Ušetřete zhruba \d+\s000\sKč ročně za elektřinu/);
  await expect(page.locator(".nb-celo-foto img")).toHaveAttribute("src", /sikma-strecha/);
  await expect(page.locator(".nb-ozvete")).toContainText("Líbí se Vám návrh?");
  await expect(page.locator(".nb-duvera > div")).toHaveCount(3);
  await expect(page.locator(".nb-duvera")).toContainText("Střídač 10 let, baterie 10 let, výkon panelů 25 let.");
  await expect(page.locator(".nb-kroky")).toHaveCount(1);
  await expect(page.locator(".nb-coresi")).toHaveCount(0);
  await expect(page.locator(".nb-obsah")).not.toContainText("()");
  await box.scrollIntoViewIfNeeded();
  await box.screenshot({ path: info.outputPath("cena.png") });
  if (jm === "akce") {
    await page.getByRole("button", { name: "Vytvořit e-mail s přílohami" }).click();
    await expect(page.getByText("E-mail je v Poště v Rozepsaných")).toBeVisible({ timeout: 60000 });
    const pdf = log.soubory.find((s) => /Nabidka|abidka/.test(s.cesta) || s.telo?.includes?.("%PDF"))?.telo;
    const strany = []; let i = 0;
    while (pdf && (i = pdf.indexOf(new Uint8Array([0xff, 0xd8, 0xff]), i)) >= 0) { const k = pdf.indexOf("endstream", i); strany.push(pdf.subarray(i, k)); i = k; }
    expect(strany.length).toBeGreaterThan(1);
    strany.slice(0, 2).forEach((s, n) => fs.writeFileSync(info.outputPath(`strana${n + 1}.jpg`), s));
  }
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});
