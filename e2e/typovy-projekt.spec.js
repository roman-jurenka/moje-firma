import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { pripravit, otevrit, hlidat } from "./prostredi.js";
import { TYPOVE_PROJEKTY, hodnotyProjektu, doporucenyProjekt, vygenerovatProjektPdf, projektById } from "../src/typoveProjekty.js";
import { rozdelVyvody } from "../src/elektroCad/jpsFullBackup.js";
import { SABLONY } from "../src/elektroCad/sablony.js";
import { svgVykresu } from "../src/elektroCad/exporty.js";

// Typový projekt „full back-up (R-GW40)“: kreslí se značkami Elektro CADu, vymyšlená data.
const projekt = projektById("FVE hybrid — full back-up celého domu (R-GW40)");
const FIRMA = { name: "Test s.r.o.", ico: "00000000" };
const VARIANTY = {
  vychozi: {},
  plna: {
    string1: "18", string2: "14", mereni: "nepřímé", mtp: "100/5 A, tř. 0,5S, 5 VA", hl_jistic: "B100/3", baterie: "4× Triple Power T58", zakaznik: "Jan Vzorový", adresa: "Zkušební 1, Olomouc", cislo_zak: "26FVE001",
    nezalohovane: "FA1 40/3 CNC; FA2 25/3 Dílna; FA3 B16/3 Wallbox", zalohovane: "FA4 B32/3 Rozvaděč jídelna; FA5 C16/3 Zásuvková skříň; FA6 B16/3 Kotel; FA7 B16/1 Klimatizace; FA8 B16/1 Zásuvky; FA9 B10/1 Světla; FA10 B10/1 Vrata; FA11 B16/1 Lednice",
  },
};

test("výchozí hodnoty, doporučení a upozornění", () => {
  expect(TYPOVE_PROJEKTY).toContain(projekt);
  expect(doporucenyProjekt({ typ: "FVE", backup: "Rozvaděč FullBack - automatický ()" }).projekt).toBe(projekt);
  // k jinému panelu a střídači se katalogové hodnoty nevymýšlí
  const jiny = hodnotyProjektu(projekt, { panelTyp: "LONGI 540Wp", panelWp: 540, stridac: "Goodwe GW10K-ET", panelyKs: 15 });
  expect(jiny.p_uoc).toBe(""); expect(jiny.s_umax).toBe("");
  expect(projekt.kontrola(jiny).join(" ")).toContain("Uoc panelu");
  const h = hodnotyProjektu(projekt, {});
  expect(projekt.kontrola({ ...h, string1: "25" }).join(" ")).toContain("nad maximem střídače");
  expect(rozdelVyvody("FA1 B16/3 Velký kotel; FA2 Světla")).toEqual([{ ozn: "FA1", jisteni: "B16/3", nazev: "Velký kotel" }, { ozn: "FA2", jisteni: "", nazev: "Světla" }]);
  for (const id of ["fveFullBackup", "fveFullBackupDc"]) expect(SABLONY.find((s) => s.id === id).vytvor("Test").prvky.length).toBeGreaterThan(5);
});

for (const [nazev, zmeny] of Object.entries(VARIANTY)) {
  test(`výkres ${nazev}: dva listy, bez poznámek k ověření`, async ({ page }, info) => {
    const h = { ...hodnotyProjektu(projekt, {}), ...zmeny };
    const listy = projekt.listy(h, SABLONY[0].vytvor("Test"));
    expect(listy).toHaveLength(2);
    await page.setViewportSize({ width: 1900, height: 1344 });
    for (const [i, l] of listy.entries()) {
      const svg = svgVykresu(l, FIRMA);
      expect(svg).not.toMatch(/ověřit|připomínk|NaN|undefined/i);
      await page.setContent(`<style>body{margin:0}svg{width:1900px;height:auto}</style>${svg}`);
      await page.screenshot({ path: info.outputPath(`list${i + 1}.png`) });
    }
    const puvodni = globalThis.fetch;
    globalThis.fetch = async (u) => new Response(fs.readFileSync("public" + u));
    try {
      const pdf = await vygenerovatProjektPdf(projekt, h);
      expect(pdf.length).toBeGreaterThan(20000);
      fs.writeFileSync(info.outputPath("projekt.pdf"), pdf);
    } finally { globalThis.fetch = puvodni; }
  });
}

test("back office: vybrat, upravit a vygenerovat projekt", async ({ context, page }, info) => {
  const { db } = await pripravit(context);
  const vzor = db.zakazky_prubeh[0];
  db.customers.push({ ...db.customers[0], id: 970, name: "Projekt Zkušební", company: "" });
  db.contracts.push({ id: 971, customer_id: 970, name: "FVE projekt", status: "Probíhá", price: 300000, code: "26FVE098", type: "FVE" });
  db.zakazky_prubeh = [{ ...vzor, id: 970, customer_id: 970, nazev: "FVE projekt", typ: "FVE", faze: "dokumentace", stav: "otevrena", oddeleni: { bo: { faze: "dokumentace", od: new Date().toISOString() } }, contract_id: 971, quote_id: null, podklady: { projekt: { typovy: projekt.id } } }];
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Zakázky back office");
  await page.getByText("FVE projekt").first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath("backoffice.png"), fullPage: true });
  await expect(page.getByRole("radio", { name: /full back-up/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: /Upravit a vygenerovat projekt/ }).click();
  await expect(page.locator("iframe")).toHaveAttribute("src", /^blob:/, { timeout: 15000 });
  await expect(page.getByText("Zkontroluj (do výkresu se nepíše)")).toBeVisible();
  await page.getByLabel("Měření distributora").selectOption("nepřímé");
  await expect(page.getByText("U nepřímého měření doplň převodníky MTP.")).toBeVisible();
  await page.getByLabel(/^Převodníky MTP/).fill("100/5 A");
  await expect(page.getByText("U nepřímého měření doplň převodníky MTP.")).toHaveCount(0);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: info.outputPath("editor.png") });
  const stazeni = page.waitForEvent("download");
  await page.getByRole("button", { name: /Vygenerovat projekt/ }).last().click();
  expect((await stazeni).suggestedFilename()).toMatch(/JPS_FVE_full_backup.*\.pdf$/);
  expect(chyby).toEqual([]);
});

for (const p of TYPOVE_PROJEKTY.filter((x) => x.sablona)) {
  test(`předloha ${p.soubor}: sídlo firmy z Údajů firmy`, async ({ browserName }, info) => {
    expect(browserName).toBe("chromium");
    expect(p.firma).toBeTruthy();
    const puvodni = globalThis.fetch;
    globalThis.fetch = async (u) => new Response(fs.readFileSync("public" + u));
    try {
      fs.writeFileSync(info.outputPath("projekt.pdf"), await vygenerovatProjektPdf(p, { ...hodnotyProjektu(p, {}), zakaznik: "Jan Vzorový", adresa: "Zkušební 1, Olomouc" }));
    } finally { globalThis.fetch = puvodni; }
  });
}
