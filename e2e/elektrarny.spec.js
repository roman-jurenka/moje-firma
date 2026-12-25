import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";
import { klicUctu, radkyModulu } from "../src/elektrarny.js";

test("elektrárny: čtení čísel modulů a názvu účtu", () => {
  expect(radkyModulu("sabc123456 Novák, Olomouc\n\nnesmysl\nSABC123456 podruhé\nSXYZ987654")).toEqual([{ sn: "SABC123456", nazev: "Novák, Olomouc" }, { sn: "SXYZ987654", nazev: "" }]);
  expect(klicUctu(" Šefy s.r.o. ")).toBe("SEFY_S_R_O");
});

test("elektrárny: přidání, kontrola a stav", async ({ context, page }, info) => {
  const { db, log } = await pripravit(context), chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await otevrit(page, "Elektrárny");
  await expect(page.getByText("Jak začít")).toBeVisible();
  await page.getByRole("button", { name: "Přidat elektrárny" }).click();
  await page.locator("#fve-moduly").fill("SABC123456 Zkušební jedna\nSXYZ987654 Zkušební dvě");
  await page.getByRole("button", { name: "Uložit" }).click();
  await expect(page.locator("[data-elektrarna]")).toHaveCount(2);
  expect(db.fve_elektrarny.map((x) => [x.ucet, x.sn, x.nazev])).toEqual([["JURENKA", "SABC123456", "Zkušební jedna"], ["JURENKA", "SXYZ987654", "Zkušební dvě"]]);
  Object.assign(db.fve_elektrarny[0], { hlidat: true, posledni_stav: "ok", posledni_kontrola: new Date().toISOString(), posledni_detail: { vykon_w: 3120, dnes_kwh: 8.4, soc: 76, text: "normální" } });
  Object.assign(db.fve_elektrarny[1], { hlidat: true, posledni_stav: "porucha", posledni_kontrola: new Date().toISOString(), posledni_detail: { vykon_w: 0, dnes_kwh: 0, text: "PORUCHA (kód 103)" } });
  await page.locator('[data-elektrarna="SXYZ987654"]').getByRole("button", { name: "Zkontrolovat" }).click();
  await expect(page.locator("[data-elektrarna]").first()).toContainText("Porucha"); // problém je nahoře
  await expect(page.getByText("Hlídáme 2, s problémem 1.")).toBeVisible();
  expect(log.volani.some((v) => v.p.endsWith("/fve-kontrola") && v.telo.id === db.fve_elektrarny[1].id)).toBe(true);
  await page.screenshot({ path: info.outputPath("elektrarny.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("elektrarny-mobil.png") });
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});

test("elektrárny: kdo není admin, záložku nevidí", async ({ context, page }) => {
  await pripravit(context, "manager");
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await expect(page.locator(".sidebar-nav").getByText("Elektrárny", { exact: true })).toHaveCount(0);
});
