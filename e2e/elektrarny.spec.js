import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";
import { klicUctu } from "../src/elektrarny.js";

const SEZNAM = [["p1", "Dvořák, Šumperk", 9.9], ["p2", "Novák, Olomouc", 8.1], ["p3", "Zkušební hala", 49.5]].map(([sn, nazev, vykon_kwp]) => ({ sn, nazev, vykon_kwp, business_type: sn === "p3" ? 4 : 1 }));

test("elektrárny: načtení ze SolaXu, výběr, kontrola a stav", async ({ context, page }, info) => {
  expect(klicUctu(" Šefy s.r.o. ")).toBe("SEFY_S_R_O");
  const { db, log } = await pripravit(context), chyby = hlidat(page);
  await page.route("**/functions/v1/fve-kontrola", async (route) => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    const telo = route.request().postDataJSON();
    if (telo.akce !== "seznam") return route.fallback();
    const vysl = telo.ucet === "JURENKA" ? { elektrarny: SEZNAM } : { error: "v Supabase chybí SOLAX_CLIENT_ID_GODE nebo SOLAX_CLIENT_SECRET_GODE" };
    return route.fulfill({ headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: JSON.stringify(vysl) });
  });
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await otevrit(page, "Elektrárny");
  await expect(page.getByText("Jak začít")).toBeVisible();
  await page.getByRole("button", { name: "Přidat elektrárny" }).click();
  await page.locator("#fve-ucet").fill("Gode");
  await page.getByRole("button", { name: "Načíst elektrárny" }).click();
  await expect(page.getByRole("alert")).toContainText("SOLAX_CLIENT_ID_GODE");
  await page.locator("#fve-ucet").fill("JURENKA");
  await page.getByRole("button", { name: "Načíst elektrárny" }).click();
  await page.getByLabel("Hledat elektrárnu").fill("novak");
  await page.getByRole("button", { name: "Vybrat zobrazené (1)" }).click();
  await page.getByLabel("Hledat elektrárnu").fill("");
  await page.getByLabel(/Zkušební hala/).check();
  await page.screenshot({ path: info.outputPath("vyber.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: info.outputPath("vyber-mobil.png") });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("button", { name: "Hlídat vybrané (2)" }).click();
  await expect(page.locator("[data-elektrarna]")).toHaveCount(2);
  expect(db.fve_elektrarny.map((x) => [x.ucet, x.sn, x.business_type])).toEqual([["JURENKA", "p2", 1], ["JURENKA", "p3", 4]]);
  Object.assign(db.fve_elektrarny[0], { hlidat: true, posledni_stav: "ok", posledni_kontrola: new Date().toISOString(), posledni_detail: { vykon_w: 3120, dnes_kwh: 8.4, soc: 76, text: "dnes 8.4 kWh" } });
  Object.assign(db.fve_elektrarny[1], { hlidat: true, posledni_stav: "porucha", posledni_kontrola: new Date().toISOString(), posledni_detail: { vykon_w: 0, dnes_kwh: 0, text: "střídač hlásí: PORUCHA" } });
  await page.locator('[data-elektrarna="p3"]').getByRole("button", { name: "Zkontrolovat" }).click();
  await expect(page.locator("[data-elektrarna]").first()).toContainText("Porucha"); // problém je nahoře
  await expect(page.getByText("Hlídáme 2, s problémem 1.")).toBeVisible();
  expect(log.volani.some((v) => v.p.endsWith("/fve-kontrola") && v.telo.id === db.fve_elektrarny[1].id)).toBe(true);
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});

test("elektrárny: kdo není admin, záložku nevidí", async ({ context, page }) => {
  await pripravit(context, "manager");
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await expect(page.locator(".sidebar-nav").getByText("Elektrárny", { exact: true })).toHaveCount(0);
});
