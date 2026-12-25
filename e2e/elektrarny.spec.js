import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";
import { casTestu, klicUctu, stavElektrarny, vypisChyb } from "../src/elektrarny.js";

const SEZNAM = [["p1", "Dvořák, Šumperk", 9.9], ["p2", "Novák, Olomouc", 8.1], ["p3", "Zkušební hala", 49.5]].map(([sn, nazev, vykon_kwp]) => ({ sn, nazev, vykon_kwp, business_type: sn === "p3" ? 4 : 1 }));

test("elektrárny: OK, FAIL a neověřeno", () => {
  const ted = Date.parse("2026-12-26T12:00:00Z"), e = (posledni_stav, x = {}) => stavElektrarny({ hlidat: true, posledni_stav, posledni_kontrola: "2026-12-26T11:40:00Z", posledni_detail: { text: "důvod" }, ...x }, ted);
  expect(e("ok").text).toBe("OK");
  for (const s of ["porucha", "nekomunikuje", "vystraha", "nevyrabi"]) expect(e(s).text).toBe("FAIL");
  expect(e("porucha").popis).toBe("Porucha");
  expect(vypisChyb({ posledni_stav: "vystraha", posledni_detail: { chyby: [{ text: "Grid Lost", kod: "60", sn: "S1", casText: "2026-12-26 08:05:11", zjisteno: "2026-12-26T11:40:00Z" }, { text: "Nulová výroba" }] } })).toEqual([
    { text: "Grid Lost (kód 60)", stridac: "S1", vznik: "26. 12. 2026 08:05", zjisteno: casTestu("2026-12-26T11:40:00Z") }, { text: "Nulová výroba", stridac: "", vznik: "SolaX čas neuvádí", zjisteno: "" }]);
  expect(e("chyba_api").text).toBe("NEOVĚŘENO");
  expect(e("ok", { posledni_kontrola: "2026-12-24T11:40:00Z" }).text).toBe("NEOVĚŘENO"); // starý výsledek není OK
  expect(e(null).text).toBe("NEOVĚŘENO");
  expect(e("porucha", { hlidat: false }).text).toBe("NEHLÍDÁ SE");
});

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
  Object.assign(db.fve_elektrarny[1], { hlidat: true, posledni_stav: "porucha", posledni_kontrola: new Date().toISOString(), posledni_detail: { vykon_w: 0, dnes_kwh: 0, text: "x", chyby: [{ text: "Porucha střídače", kod: 103, sn: "H34ZKUSEBNI01", zjisteno: new Date().toISOString() }, { text: "Grid Lost", kod: "60", sn: "H34ZKUSEBNI01", casText: "2026-12-25 08:05:11", zjisteno: new Date().toISOString() }] } });
  await expect(page.locator("[data-detail]")).toHaveCount(0); // podrobnosti až po rozkliknutí
  await page.locator('[data-elektrarna="p3"] button').first().click();
  await page.locator('[data-elektrarna="p3"]').getByRole("button", { name: "Otestovat" }).click();
  await expect(page.locator("[data-elektrarna]").first()).toContainText("FAIL"); // problém je nahoře
  await expect(page.locator('[data-elektrarna="p2"] [data-test-vysledek]')).toHaveText("OK");
  await expect(page.locator('[data-elektrarna="p3"] [data-chyby]')).toContainText("Čas chyby: 25. 12. 2026 08:05");
  await expect(page.locator('[data-elektrarna="p3"] [data-chyby]')).toContainText("Porucha střídače (kód 103)");
  await expect(page.locator('[data-elektrarna="p2"] [data-chyby]')).toHaveCount(0);
  await expect(page.getByText("1 OK · 1 FAIL. Test běží každý den ve 12:40.")).toBeVisible();
  expect(log.volani.some((v) => v.p.endsWith("/fve-kontrola") && v.telo.id === db.fve_elektrarny[1].id)).toBe(true);
  await expect(page.locator("[data-detail]")).toHaveCount(1);
  for (let i = 0; i < 6; i++) db.fve_elektrarny.push({ ...db.fve_elektrarny[0], id: 900 + i, sn: `x${i}`, nazev: `Zkušební ${i + 3}` });
  db.fve_elektrarny.push({ ...db.fve_elektrarny[1], id: 950, sn: "x9", nazev: "Zkušební dům", posledni_stav: "nekomunikuje", posledni_detail: { chyby: [{ text: "Střídač je offline", sn: "S9", cas: new Date(Date.now() - 5e6).toISOString(), casPopis: "poslední data", zjisteno: new Date().toISOString() }] } });
  await page.locator('[data-elektrarna="p3"]').getByRole("button", { name: "Otestovat" }).click();
  await expect(page.locator("[data-elektrarna]")).toHaveCount(9);
  await page.screenshot({ path: info.outputPath("okfail.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: info.outputPath("okfail-mobil.png") });
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});

test("elektrárny: kdo není admin, záložku nevidí", async ({ context, page }) => {
  await pripravit(context, "manager");
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await expect(page.locator(".sidebar-nav").getByText("Elektrárny", { exact: true })).toHaveCount(0);
});
