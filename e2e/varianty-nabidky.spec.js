// Víc variant nabídky v jednom e-mailu: PDF každé varianty v příloze a v textu vypsané rozdíly.
import { test, expect } from "@playwright/test";
import fs from "fs";
import PizZip from "pizzip";
import { pripravit, otevrit, hlidat } from "./prostredi.js";
import { vychoziKalkulace } from "../src/fvePresets.js";

const bezMezer = (t) => String(t).replace(/[^\S\n]/g, " ");

async function priprava(context, page, { typ = "FVE", dataA, dataB, stavB = "Návrh" }) {
  const { db, log } = await pripravit(context);
  const chyby = hlidat(page);
  const ted = new Date().toISOString();
  db.customers.push({ id: 4, name: "Pavel Ukázkový", email: "pavel@example.test", phone: "600 123 456", tag: "Aktivní", address: "Lipová 12, 779 00 Testov", archived: false, created_at: ted });
  const spolecne = { customer_id: 4, type: typ, created_at: ted, updated_at: ted, vystaveno: ted.slice(0, 10) };
  db.quotes.push({ id: 77, name: "Nabídka Ukázka", cislo: `N-${typ}-2026-0077`, status: "Návrh", verze: 1, data: dataA, ...spolecne },
    { id: 78, name: "Nabídka Ukázka – verze 2", cislo: `N-${typ}-2026-0077-V2`, status: stavB, verze: 2, verze_od: 77, data: dataB, ...spolecne });
  const dotazy = [];
  page.on("dialog", (d) => { dotazy.push(d.message()); d.accept(); });
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Nacenění");
  await page.getByText("Nabídka Ukázka", { exact: true }).first().click();
  return { db, log, chyby, dotazy };
}

const fveData = (fve = {}) => ({ fve: { ...vychoziKalkulace("FVE"), nahled: { zalohaPct: 50, zalohaKdy: "po podpisu smlouvy", platnost: "14" }, ...fve }, interni: { radky: [] }, zakaznik: { sekce: [] } });

test("elektrárna: e-mail se dvěma variantami vypíše rozdíly a přiloží obě PDF", async ({ context, page }) => {
  test.setTimeout(150000);
  const zaklad = vychoziKalkulace("FVE");
  const { db, log, chyby, dotazy } = await priprava(context, page, { dataA: fveData(), dataB: fveData({ baterie: { ...zaklad.baterie, qty: 3 } }) });
  await page.getByRole("tab", { name: /Nabídka/ }).click();
  const volba = page.getByRole("group", { name: "Varianty pro zákazníka" });
  await expect(volba.getByRole("checkbox", { name: /Varianta/ })).toHaveCount(2);
  await expect(volba.getByRole("checkbox", { name: /Varianta 2/ })).toBeChecked();
  await expect(volba).toContainText(/Varianta 2 · 324\s000\sKč/);
  await volba.screenshot({ path: test.info().outputPath("volba.png") });

  await page.getByRole("button", { name: "✉️ E-mail zákazníkovi" }).click();
  const pole = page.locator("textarea").filter({ hasText: "Dobrý den" });
  const text = bezMezer(await pole.inputValue());
  for (const x of ["ve 2 variantách", "**V čem se varianty liší:**", "• **Baterie:** varianta 1 – 2× ", "; varianta 2 – 3× ", "• **Cena včetně DPH:** varianta 1 – 288 000 Kč; varianta 2 – ", "Kč více)",
    "**Co mají varianty společné:**", "• Střídač: GW10K-ET G2", "Cenová nabídka č. N-FVE-2026-0077 – varianta 1 (PDF)", "Cenová nabídka č. N-FVE-2026-0077-V2 – varianta 2 (PDF)", "která varianta Vám vyhovuje"]) expect(text).toContain(x);
  expect(text.slice(text.indexOf("V čem se"), text.indexOf("Co mají"))).not.toContain("Střídač");

  // odškrtnutá varianta: obyčejný e-mail jen s otevřenou nabídkou
  await volba.getByRole("checkbox", { name: /Varianta 2/ }).uncheck();
  await expect(pole).not.toHaveValue(/variant/);
  await volba.getByRole("checkbox", { name: /Varianta 2/ }).check();
  await expect(pole).toHaveValue(/V čem se varianty liší/);
  await page.screenshot({ path: test.info().outputPath("varianty.png"), fullPage: true });

  await page.getByRole("button", { name: "Vytvořit e-mail s přílohami" }).click();
  await expect(page.getByText("nabídka ve variantách 1, 2, každá v PDF, porovnání variant")).toBeVisible({ timeout: 90000 });
  const koncept = db.posta_koncepty.at(-1);
  expect(koncept.predmet).toContain("nabídka FVE ve 2 variantách");
  expect(koncept.telo).toContain("V čem se varianty liší");
  expect(koncept.prilohy.slice(0, 3).map((p) => p.nazev)).toEqual(["Nabidka_N-FVE-2026-0077.pdf", "Nabidka_N-FVE-2026-0077-V2.pdf", "Porovnani_variant_N-FVE-2026-0077.pdf"]);
  expect(koncept.telo).toContain("• Porovnání variant vedle sebe (PDF)");
  fs.writeFileSync(test.info().outputPath("porovnani.pdf"), ((b) => b.subarray(b.indexOf("%PDF")))(log.soubory.find((s) => s.cesta.includes("Porovnani")).telo));

  // odeslání se zapíše u obou variant
  await page.getByRole("button", { name: "Označit jako odeslanou" }).click();
  await expect.poll(() => db.quotes.filter((q) => [77, 78].includes(q.id)).map((q) => q.status)).toEqual(["Odesláno", "Odesláno"]);
  expect(db.nabidky_odeslane.map((x) => x.quote_id).sort()).toEqual([77, 78]);
  expect(db.nabidky_odeslane.find((x) => x.quote_id === 78).html).toContain("N-FVE-2026-0077-V2");
  expect(dotazy.some((d) => d.includes("N-FVE-2026-0077, N-FVE-2026-0077-V2"))).toBe(true);
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});

test("zamítnutá varianta se sama neposílá", async ({ context, page }) => {
  await priprava(context, page, { dataA: fveData(), dataB: fveData(), stavB: "Zamítnuto" });
  await page.getByRole("tab", { name: /Nabídka/ }).click();
  await expect(page.getByRole("checkbox", { name: /Varianta 2/ })).not.toBeChecked();
  await page.getByRole("button", { name: "✉️ E-mail zákazníkovi" }).click();
  await expect(page.locator("textarea").filter({ hasText: "Dobrý den" })).not.toHaveValue(/variant/);
});

test("hromosvod: rozdíly mezi sekcemi v e-mailu podle šablony", async ({ context, page }) => {
  const data = (sekce) => ({ zpusob: "pevna", interni: { radky: [] }, zakaznik: { dph: 21, sekce } });
  const jimac = { id: "a", nazev: "Jímací soustava", popis: "", castka: 40000 }, uzem = { id: "b", nazev: "Uzemnění", popis: "", castka: 25000 };
  const { chyby } = await priprava(context, page, { typ: "HRM", dataA: data([jimac]), dataB: data([jimac, uzem]) });
  await page.getByRole("button", { name: /Náhled/ }).first().click();
  await page.getByRole("button", { name: "✉️ E-mail zákazníkovi" }).click();
  const text = bezMezer(await page.locator("textarea").filter({ hasText: "V čem se" }).inputValue());
  expect(text).toContain("• **Uzemnění:** varianta 1 – není součástí; varianta 2 – 25 000 Kč bez DPH");
  expect(chyby).toEqual([]);
});

test("porovnání variant má záhlaví a zápatí firmy v PDF i ve Wordu a jde z e-mailu vynechat", async ({ context, page }) => {
  const zaklad = vychoziKalkulace("FVE");
  const { chyby } = await priprava(context, page, { dataA: fveData(), dataB: fveData({ baterie: { ...zaklad.baterie, qty: 3 } }) });
  const okno = page.waitForEvent("popup");
  await page.getByRole("button", { name: "⬇ Porovnání PDF" }).click();
  const p = await okno;
  await expect(p.locator(".nb-list-cislo")).toHaveText("Strana 1 / 1");
  await expect(p.locator(".nb-list-hlavicka img")).toHaveAttribute("src", "nabidka/hlavicka.png");
  fs.writeFileSync(test.info().outputPath("porovnani.html"), await p.evaluate(() => document.documentElement.outerHTML));
  await expect(p.locator(".nb-list-paticka")).toContainText("Věry Pánkové 829/2");
  await expect(p.locator("tr.lisi").first()).toContainText("Baterie");
  await p.close();

  const stazeni = page.waitForEvent("download");
  await page.getByRole("button", { name: "⬇ Word" }).click();
  const d = await stazeni;
  expect(d.suggestedFilename()).toMatch(/^Porovnání variant N-FVE-2026-0077.*\.docx$/);
  await d.saveAs(test.info().outputPath("porovnani.docx"));
  const zip = new PizZip(fs.readFileSync(test.info().outputPath("porovnani.docx")));
  expect(zip.file("word/footer1.xml").asText()).toContain("Věry Pánkové 829/2");
  expect(zip.file("word/media/hlavicka.png").asUint8Array().length).toBeGreaterThan(10000);
  expect(zip.file("word/document.xml").asText()).toContain("Varianta 2");

  await page.getByRole("tab", { name: /Nabídka/ }).click();
  const prilozit = page.getByRole("checkbox", { name: "Přiložit porovnání variant" });
  await expect(prilozit).toBeChecked();
  await page.getByRole("button", { name: "✉️ E-mail zákazníkovi" }).click();
  const pole = page.locator("textarea").filter({ hasText: "Dobrý den" });
  await expect(pole).toHaveValue(/Porovnání variant vedle sebe/);
  await prilozit.uncheck();
  await expect(pole).toHaveValue(/V čem se varianty liší/);
  await expect(pole).not.toHaveValue(/Porovnání variant vedle sebe/);
  expect(chyby).toEqual([]);
});
