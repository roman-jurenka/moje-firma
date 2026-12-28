import fs from "node:fs";
import PizZip from "pizzip";
import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat, necitelne } from "./prostredi.js";

// Připomínky k zakázce: založení, návrh nové verze smlouvy, vrácení s komentářem, schválení a Word.
const PUVODNI = "Smluvní strany se dohodly, že odměna zhotovitele dle této smlouvy je splatná na základě faktury vystavené zhotovitelem do sedmi (7) dnů od předání Díla.";
const NOVE = "Odměna je splatná ve dvou částech:\na) 50 % z částky {cenaSDph} Kč v den dodání hlavních komponent\nb) zbytek po předání Díla";
const text = (zip) => zip.file("word/document.xml").asText().replace(/<w:br\/>/g, "\n").replace(/<[^>]+>/g, "");

const otevritKartu = async (context, page, role) => {
  const { db, log } = await pripravit(context, role);
  const z = db.zakazky_prubeh[0];
  Object.assign(z, { faze: "nabidka", nazev: "FVE připomínky", customer_id: 1, quote_id: null, contract_id: null, dokumenty: {}, hodnota: 200000 });
  db.zakazky_prubeh = [z];
  db.deals = [];
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Leady a zakázky");
  await page.locator(".po-ob.po-r", { hasText: "Test1" }).click();
  await page.getByRole("tab", { name: /Připomínky/ }).click();
  return { db, log, chyby, z };
};
// co v ostré databázi dělá trigger pripominky_zaznam_trg
const trigger = (db) => { for (const x of db.zakazky_pripominky_zaznamy || []) {
  const p = db.zakazky_pripominky.find((y) => y.id === x.pripominka_id);
  if (x._ok) continue; x._ok = true;
  if (x.druh === "verze") { x.cislo = 2; p.stav = "ke_schvaleni"; }
  if (x.druh === "komentar" && p.stav === "ke_schvaleni") p.stav = "vraceno";
} };
const znovu = async (page) => { await page.getByRole("tab", { name: "Přehled" }).click(); await page.getByRole("tab", { name: /Připomínky/ }).click(); };

test("připomínka ke smlouvě od založení po schválení", async ({ context, page }, info) => {
  const { db, log, chyby, z } = await otevritKartu(context, page, "admin");
  await page.getByRole("button", { name: "+ Nová připomínka" }).click();
  await page.getByLabel("Co chceš změnit").fill("50 % v den dodání hlavních komponent");
  await page.getByRole("button", { name: "Uložit připomínku" }).click();
  await expect(page.getByRole("tab", { name: "Připomínky (1)" })).toBeVisible();
  db.zakazky_pripominky[0].stav ??= "nova";
  await expect(page.getByRole("tab", { name: "Připomínky (1)" })).toBeVisible();
  expect(db.app_settings.find((x) => x.key === "smlouva_odstavce").value.FVE).toContain(PUVODNI);

  await page.getByRole("button", { name: "Upravit ručně" }).click();
  await page.getByLabel("Odstavec smlouvy").selectOption(PUVODNI);
  await page.getByLabel("Nové znění").fill(NOVE);
  await page.getByLabel("Co se změnilo").fill("Platba ve dvou částech");
  await page.getByRole("button", { name: "Uložit verzi" }).click();
  await expect(page.getByText("Co se změnilo: Platba ve dvou částech")).toBeVisible();
  trigger(db); await znovu(page);
  await expect(page.getByText("Verze 2", { exact: true })).toBeVisible();
  await expect(page.getByText("Ke schválení", { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("pripominky-pocitac.png"), fullPage: true });

  await page.getByRole("button", { name: "Zobrazit smlouvu v2" }).click();
  await expect(page.getByRole("dialog")).toContainText("v den dodání hlavních komponent");
  await expect(page.getByRole("dialog")).toHaveAttribute("aria-label", / v2\.docx$/);
  await page.screenshot({ path: info.outputPath("pripominky-nahled.png") });
  const [sta] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Stáhnout Word" }).click()]);
  fs.copyFileSync(await sta.path(), info.outputPath("smlouva.docx"));
  const t = text(new PizZip(fs.readFileSync(await sta.path())));
  expect(t).toContain("50 % z částky 242 000 Kč".replace(" 000", "\u00a0000"));
  expect(t).not.toContain("je splatná na základě faktury vystavené zhotovitelem do sedmi");
  expect(t).toContain("splatnost faktur vystavených zhotovitelem");
  await page.getByRole("button", { name: "Zavřít" }).click();

  await page.getByLabel("Tvůj komentář").fill("Doplň i rozvaděč");
  await page.getByRole("button", { name: "Vrátit k úpravě" }).click();
  await expect(page.getByText("Komentář", { exact: true })).toBeVisible();
  trigger(db); await znovu(page);
  await expect(page.getByText("Vráceno k úpravě")).toBeVisible();
  await expect(page.getByRole("button", { name: /Schválit/ })).toHaveCount(0);

  db.zakazky_pripominky[0].stav = "ke_schvaleni"; await znovu(page);
  await page.getByRole("button", { name: "✓ Schválit verzi 2" }).click();
  await expect(page.getByRole("button", { name: "Stáhnout schválenou smlouvu" })).toBeVisible();
  expect(db.zakazky_pripominky[0].stav).toBe("schvaleno");
  expect(z.dokumenty.smlouva_upravy).toMatchObject({ verze: 2, upravy: [{ puvodni: PUVODNI }] });
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});

test("připomínky na mobilu a bez práva schvalovat", async ({ context, page }, info) => {
  const { db, chyby } = await otevritKartu(context, page, "manager");
  db.zakazky_pripominky = [{ id: 1, prubeh_id: 1, typ: "smlouva", pozadavek: "50 % v den dodání", stav: "ke_schvaleni", zadal: "Testovací Admin", created_at: new Date().toISOString() }];
  db.zakazky_pripominky_zaznamy = [{ id: 1, pripominka_id: 1, druh: "verze", cislo: 2, autor: "Eiva", text: "Platba ve dvou částech", upravy: [{ puvodni: PUVODNI, nove: NOVE }], created_at: new Date().toISOString() }];
  await znovu(page);
  await expect(page.getByText("Verze 2", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Schválit|Zamítnout/ })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath("pripominky-mobil.png"), fullPage: true });
  expect(await necitelne(page)).toEqual([]);
  expect(chyby).toEqual([]);
});
