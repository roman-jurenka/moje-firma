import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { pripravit, hlidat } from "./prostredi.js";

const UID = "00000000-0000-4000-8000-000000000001";
const den = (p = 0) => { const d = new Date(); d.setDate(d.getDate() + p); return d.toLocaleDateString("sv-SE"); };

async function otevritEivu(context, page, prazdna = false) {
  const { db } = await pripravit(context, "admin");
  const ted = new Date().toISOString(), spol = { vytvoril: UID, typ: "pokyn", zdroj: "text", projekt: "FirmaCRM", fotky: [], vytvoreno: ted, zpracovano_kdy: ted };
  db.eiva_inbox = prazdna ? [] : [
    { ...spol, id: 3, stav: "ke schválení", obsah: "Poslat Novákovi termín montáže", odpoved_eivy: "Zapíšu do kalendáře montáž u Novákových na úterý 12. 1. od 7:00 pro tebe a Petra.", navrh_akce: { popis: "Montáž 12. 1." } },
    { ...spol, id: 2, stav: "doplň info", obsah: "Objednat kabely na zakázku", odpoved_eivy: "Na kterou zakázku mám kabely objednat?" },
    { ...spol, id: 1, stav: "hotovo", obsah: "Zapsat revizi", odpoved_eivy: "Zapsáno." },
  ];
  db.vymery_strech = prazdna ? [] : [{ id: 1, prubeh_id: 1, nazev: "Jižní plocha", stav: "ke_kontrole", vysledek: { panelu: 14 }, zakazky_prubeh: { nazev: "FVE Testov" } }];
  db.calendar_events = [{ id: 1, employee_id: 1, employee_name: "Testovací Admin", date: den(), cas_od: "23:58:00", title: "Obhlídka u Zkušebních", address: "Zkušební 3, Testov", oblast: "obchod" }];
  db.tasks = prazdna ? [] : [1, 2].map((id) => ({ id, title: `Úkol ${id}`, assigned_to: "Testovací Admin", due: den(id === 1 ? -2 : 0), done: false }));
  await context.route("https://cdn.jsdelivr.net/**", (r) => r.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: "export * from 'http://localhost:5181/@id/@supabase/supabase-js';" }));
  for (const [cesta, typ] of [["eiva", "text/html"], ["app.js", "text/javascript"], ["vymeraUdaje.js", "text/javascript"], ["fotkaUdaje.js", "text/javascript"]])
    await context.route(`http://localhost:5181/${cesta}`, (r) => r.fulfill({ contentType: `${typ}; charset=utf-8`, body: fs.readFileSync(`eiva-app/${cesta === "eiva" ? "index.html" : cesta}`, "utf8") }));
  await page.setViewportSize({ width: 390, height: 844 });
  const chyby = hlidat(page);
  await page.goto("/eiva");
  await page.getByRole("button", { name: "Nadiktovat" }).waitFor();
  return { db, chyby };
}

test("Eiva: schválení jedním ťuknutím, vrácení, odpověď na otázku", async ({ context, page }, info) => {
  const { db, chyby } = await otevritEivu(context, page);
  await expect(page.getByRole("heading", { name: "Čeká na tebe 3" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 1010 });
  await page.screenshot({ path: info.outputPath("ted.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  const z = (id) => db.eiva_inbox.find((x) => x.id === id);
  await page.getByRole("button", { name: "Schválit" }).click();
  await expect.poll(() => z(3).stav).toBe("schváleno");
  await page.getByRole("button", { name: "Vrátit" }).click();
  await expect.poll(() => z(3).stav).toBe("ke schválení");
  expect(z(3).schvaleno_kdy).toBeNull();
  await page.getByLabel("Odpověď Eivě").fill("Na Testov");
  await page.getByRole("button", { name: "Odeslat" }).click();
  await expect.poll(() => z(2).stav).toBe("nový");
  expect(z(2).obsah).toContain("Doplnění: Na Testov");
  await expect(page.getByRole("link", { name: /Zkontroluj střechu/ })).toHaveAttribute("href", /otevrit=prubeh:1$/);
  await page.getByRole("button", { name: "Historie" }).click();
  await expect(page.getByText("Zapsat revizi")).toBeVisible();
  await page.screenshot({ path: info.outputPath("historie.png") });
  await page.getByRole("button", { name: /^Teď/ }).click();
  await page.getByRole("button", { name: /Obhlídka u Zkušebních/ }).click();
  await expect(page.getByText("Milníky dne")).toBeVisible();
  await page.getByRole("button", { name: "Zpět" }).click();
  await page.getByRole("button", { name: "Nadiktovat" }).click();
  await expect(page.locator("#text")).toBeFocused();
  await expect(page.locator(".toast")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("zadat.png") });
  expect(chyby).toEqual([]);
});

test("Eiva: když nic nečeká, obrazovka to řekne", async ({ context, page }, info) => {
  await otevritEivu(context, page, true);
  await expect(page.getByText("Nic. Všechno je vyřízené.")).toBeVisible();
  await page.screenshot({ path: info.outputPath("klid.png"), fullPage: true });
});
