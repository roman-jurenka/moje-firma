// Nabídka z hovoru: text → kontrola → nabídka → rozepsaný e-mail s PDF a datasheety.
import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { pripravit, hlidat, otevrit, necitelne } from "./prostredi.js";
import { podleKategorie } from "./cenik.js";
import { zmenBaterii } from "../src/fvePresets.js";
import { rozeberHovor } from "../src/nabidkaZHovoru.js";

const TEXT = "Volal pan Jan Zkušební, telefon 600 111 222, mail jan@example.test. Adresa Testov 12. Chce elektrárnu 10 kWp s baterií 11 kWh na šikmou střechu, záloha celého domu, wallbox a dotaci. Je to 40 km. Roční spotřeba 8000 kWh. Tajná poznámka: smlouvá o cenu.";

test("rozbor textu z hovoru", () => {
  const r = rozeberHovor(TEXT, podleKategorie);
  expect(r.zakaznik).toEqual({ name: "Jan Zkušební", phone: "600 111 222", email: "jan@example.test", address: "Testov 12" });
  expect([r.cfg.panel.qty, r.cfg.stridac.name, r.cfg.baterie.qty, r.cfg.svcDopravaKm, r.cfg.dotaceOn]).toEqual([21, "GW10K-ET G2 - AFCI", 2, 80, true]);
  expect([r.cfg.panel.name, r.cfg.baterie.name, r.cfg.bms.name, r.cfg.marze]).toEqual(["AIKO 490 Wp", "pylontech -Force H3, 5,12kwh", "BMS Pylotech force H3", 0.3]);
  expect(rozeberHovor("12 panelů canadian, baterie titan", podleKategorie).cfg).toMatchObject({ panel: { name: "Canadian Solar 455 Wp" }, baterie: { name: "HV Energy Storage System - Titan GS-HV-3.74" } });
  const voda = rozeberHovor("jen ohřev vody, osm panelů, stávající bojler, záloha 50 procent", podleKategorie);
  expect([voda.typ, voda.cfg.panel.qty, voda.cfg.baterie.qty, voda.cfg.backup.qty, voda.cfg.bojler.qty, voda.cfg.regulace.qty]).toEqual(["FVO", 8, 0, 0, 0, 1]);
  expect(rozeberHovor("deye 12 kW, 24 panelů, baterie, nechce wallbox", podleKategorie).cfg).toMatchObject({ stridac: { name: "Deye LV 12 kW hybrid" }, wallbox: { qty: 0 } });
});

test("baterie si vybere svoje BMS", () => {
  const bms = podleKategorie.bms;
  const start = { baterie: { name: "HV Energy Storage System - Titan GS-HV-3.74", qty: 3 }, bms: { name: "BMS - Energy Storage System - Titan", qty: 1, cenaKs: "9" } };
  const h3 = zmenBaterii(start, { name: "pylontech -Force H3, 5,12kwh" }, bms, "FVE");
  expect(h3.bms).toMatchObject({ name: "BMS Pylotech force H3", qty: 1, cenaKs: "" });
  expect(zmenBaterii(h3, { qty: 4 }, bms, "FVE").bms).toEqual(h3.bms);
  const nula = zmenBaterii(h3, { qty: 0 }, bms, "FVE");
  expect(nula.bms.qty).toBe(0);
  expect(zmenBaterii(nula, { qty: 2 }, bms, "FVE").bms).toMatchObject({ name: "BMS Pylotech force H3", qty: 1 });
  expect(zmenBaterii(h3, { name: "LV Pylontech - US3000C" }, bms, "FVE").bms).toMatchObject({ name: "Bez BMS", qty: 0 });
});

test("hovor skončí v Rozepsaných a nic se neodešle", async ({ context, page }, info) => {
  test.setTimeout(120000);
  const { db, log } = await pripravit(context);
  db.app_settings.push({ key: "automatizace", value: { podpis_html: "<p>Podpis s <b>logem</b> TEST</p>" } });
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Nacenění");
  await page.getByRole("button", { name: "Nabídka z hovoru" }).click();
  await page.getByLabel("Co zákazník chce").fill(TEXT);
  await page.getByRole("button", { name: "Připravit nabídku" }).click();
  await page.screenshot({ path: info.outputPath("kontrola.png"), fullPage: true });
  expect(await necitelne(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: /Vytvořit nabídku a e-mail/ }).click();
  await expect(page.getByText("E-mail je v Poště v Rozepsaných")).toBeVisible({ timeout: 90000 });
  await page.screenshot({ path: info.outputPath("nahled.png") });

  await expect(page.getByText("Prohlídka – domluvíme")).toBeVisible();
  await expect(page.locator(".nb-krok-hotovo")).toHaveCount(0);
  expect(db.posta_koncepty).toHaveLength(1);
  const k = db.posta_koncepty[0], q = db.quotes.find((x) => x.type === "FVE");
  console.log(k.predmet, "\n", k.telo, "\n", k.prilohy.map((p) => `${p.nazev} ${Math.round(p.velikost / 1024)} kB`).join("\n "));
  expect(k.komu).toBe("jan@example.test");
  expect(k.podpis_id).toBe(-1);
  expect(k.telo).not.toMatch(/S pozdravem/);
  // E-mail podle pravidel JE (projekt email|JE)
  expect(k.predmet).toMatch(/ – nabídka FVE [\d,]+ kWp/);
  expect(k.telo).toMatch(/^Dobrý den, pane Zkušební,/);
  expect(k.predmet).toContain("Jan Zkušební – Testov 12 – nabídka FVE");
  expect(k.telo).toContain("**Navržené řešení:**");
  expect(k.telo).toContain("**Platební podmínky:**");
  expect(k.telo).toContain("+420 702 172 622");
  expect(k.telo).toContain("Do 2 dnů se Vám sám ozvu");
  expect(k.telo).not.toContain("Tajná");
  expect(q.data.notes).toContain("Tajná");
  expect(q.cislo).toMatch(/^N-FVE-/);
  expect(Number(q.data.zakaznik.cenaKonecna.s)).toBeGreaterThan(100000);
  expect(k.prilohy.map((p) => p.nazev)).toEqual([`Nabidka_${q.cislo}.pdf`, "Datasheet_aiko-490.pdf", "Datasheet_goodwe-et-g2.pdf", "Datasheet_pylontech-force-h3.pdf", "Datasheet_azcharger-crystal.pdf"]);
  expect(log.funkce.filter((f) => /functions.*posta/.test(f))).toEqual([]);
  const telo = log.soubory.find((s) => s.cesta.includes("Nabidka_"))?.telo;
  if (telo) { const b = telo.indexOf("%PDF"); fs.writeFileSync(info.outputPath("nabidka.pdf"), telo.subarray(b)); }
  expect(JSON.stringify(q.data.fve.nahled)).not.toContain("Tajná");

  // Opakované uložení přepíše původní koncept
  await page.getByRole("button", { name: "E-mail zákazníkovi" }).click();
  await page.getByRole("button", { name: /Uložit do Rozepsaných/ }).click();
  await expect(page.getByText("Připravuji PDF")).toBeVisible();
  await expect(page.getByText("E-mail je v Poště v Rozepsaných")).toBeVisible({ timeout: 60000 });
  expect(db.posta_koncepty).toHaveLength(1);
  await page.getByRole("button", { name: "Otevřít Rozepsané" }).click();
  await expect(page.getByText("jan@example.test").first()).toBeVisible();
  // Koncept se otevře s firemním podpisem a odešle se s ním
  await page.getByText(/nabídka FVE/).first().click();
  await expect(page.getByLabel("Podpis")).toHaveValue("-1");
  await expect(page.frameLocator('iframe[title="Firemní podpis"]').getByText("TEST")).toBeVisible();
  await page.getByRole("button", { name: /Náhled, jak to uvidí zákazník/ }).click();
  await expect(page.frameLocator('iframe[title="Náhled e-mailu"]').locator("strong", { hasText: "Platební podmínky:" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("posta-nahled.png") });
  await page.getByRole("button", { name: "Odeslat" }).click();
  await expect.poll(() => log.volani.find((v) => v.telo?.akce === "odeslat")?.telo).toMatchObject({ firemniPodpis: true, komu: "jan@example.test" });
  expect(log.volani.find((v) => v.telo?.akce === "odeslat").telo.text).not.toMatch(/S pozdravem/);
  await expect(page.getByRole("status").filter({ hasText: "E-mail odeslán" })).toBeVisible();
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});

test("tlačítko v náhledu uloží novou nabídku a vytvoří e-mail", async ({ context, page }, info) => {
  test.setTimeout(120000);
  const { db, log } = await pripravit(context);
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Nacenění");
  await page.getByRole("button", { name: "+ Nová nabídka" }).click();
  await page.locator(".main-content").getByRole("button", { name: /ohřev/i }).first().click();
  await page.getByPlaceholder("např. FVE Novák 9kWp").fill("Zkušební ohřev");
  await page.getByRole("tab", { name: /Nabídka/ }).click();
  // Úprava odběrného místa je na straně podle kalkulace
  const misto = /Úprava odběrného místa/;
  await expect(page.locator(".nb-zahr").getByText(misto)).toBeVisible();
  await expect(page.locator(".nb-nezahr")).toContainText("Výkopové práce");
  await expect(page.locator(".nb-nezahr")).not.toContainText("Úprava odběrného");
  await expect(page.locator(".nb-oz-kontakt")).toContainText("info@jurenkaelektro.cz");
  await page.getByRole("tab", { name: /Konfigurátor/ }).click();
  await page.getByLabel("Úprava ELMR").selectOption("Bez úpravy");
  await page.getByRole("tab", { name: /Nabídka/ }).click();
  await expect(page.locator(".nb-nezahr").getByText(misto)).toBeVisible();
  await expect(page.locator(".nb-zahr").getByText(misto)).toHaveCount(0);
  const tl = page.getByRole("button", { name: "Vytvořit e-mail s přílohami" });
  await tl.click();
  await expect(page.getByText("E-mail je v Poště v Rozepsaných")).toBeVisible({ timeout: 60000 });
  await page.screenshot({ path: info.outputPath("tlacitko.png") });
  const q = db.quotes.find((x) => x.type === "FVO" && x.cislo);
  expect(db.posta_koncepty).toHaveLength(1);
  expect(db.posta_koncepty[0].prilohy[0].nazev).toBe(`Nabidka_${q.cislo}.pdf`);
  expect(db.posta_koncepty[0].prilohy.length).toBeGreaterThan(1);
  expect(db.posta_koncepty[0].predmet + db.posta_koncepty[0].telo).not.toContain("číslo se přidělí");
  // Druhé kliknutí se zeptá; po odmítnutí zůstane původní e-mail
  const pred = db.posta_koncepty[0].updated_at;
  let dotaz = "";
  page.removeAllListeners("dialog");
  page.once("dialog", (d) => { dotaz = d.message(); d.dismiss(); });
  await tl.click();
  await expect.poll(() => dotaz).toContain("Přepsat");
  await expect(tl).toBeEnabled();
  expect(db.posta_koncepty[0].updated_at).toBe(pred);
  expect(log.funkce.filter((f) => /functions.*posta/.test(f))).toEqual([]);
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});

test("nová nabídka FVE se otevře se standardní sestavou", async ({ context, page }, info) => {
  const { db, log } = await pripravit(context);
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Nacenění");
  await page.getByRole("button", { name: "+ Nová nabídka" }).click();
  await page.locator(".main-content").getByRole("button", { name: /^(?!.*(ohřev|rozšíř)).*FVE/i }).first().click();
  await page.getByPlaceholder("např. FVE Novák 9kWp").fill("Zkušební FVE");
  await expect(page.getByLabel("Sestava", { exact: true })).toHaveValue("standard");
  await expect(page.locator(".fk-shrnuti")).toHaveText("6,86 kWp · 10,24 kWh");
  await expect(page.getByText("Bez dotace", { exact: true })).toBeVisible();
  await expect(page.getByTestId("vypocet-panel")).toHaveText("14 × 490 Wp = 6,86 kWp na střeše");
  await expect(page.getByTestId("vypocet-baterie")).toHaveText("2 × 5,12 kWh = 10,24 kWh kapacita baterie");
  await page.screenshot({ path: info.outputPath("standard.png"), fullPage: true });
  await page.getByRole("button", { name: /Uložit/ }).first().click();
  await expect.poll(() => db.quotes.find((x) => x.name === "Zkušební FVE")?.data.fve?.stridac.name).toBe("GW10K-ET G2 - AFCI");
  const f = db.quotes.find((x) => x.name === "Zkušební FVE").data.fve;
  expect([f.marze, f.dotaceOn, f.svcDotace]).toEqual([0.3, false, 0]);
  expect([f.panel, f.baterie, f.bms, f.backup]).toEqual([{ name: "AIKO 490 Wp", qty: 14 }, { name: "pylontech -Force H3, 5,12kwh", qty: 2 }, { name: "BMS Pylotech force H3", qty: 1 }, { name: "Rozvaděč FullBack - automatický ()", qty: 1 }]);
  // Smazání počtu panelů (při přepisování) nesmí řádek schovat — jinak se nedá vrátit.
  const panely = page.getByLabel("Množství – Panely");
  await panely.fill("");
  await expect(panely).toBeVisible();
  await panely.fill("11");
  await expect(page.getByTestId("vypocet-panel")).toHaveText("11 × 490 Wp = 5,39 kWp na střeše");
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});

test("datasheet jde stáhnout u položky kalkulace", async ({ context, page }) => {
  await pripravit(context);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Nacenění");
  await page.getByRole("button", { name: "+ Nová nabídka" }).click();
  await page.locator(".main-content").getByRole("button", { name: /ohřev/i }).first().click();
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Stáhnout datasheet – Canadian/ }).click()]);
  expect(d.suggestedFilename()).toBe("Datasheet_canadian-455.pdf");
  expect(fs.readFileSync(await d.path()).subarray(0, 4).toString()).toBe("%PDF");
});
