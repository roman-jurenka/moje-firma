import fs from "node:fs";
import { Buffer } from "node:buffer";
import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";
import { udajeZFotky, spocitej } from "../src/vymeraStrechy.js";

// JPEG s údaji jako z dronu DJI (EXIF ohnisko + XMP výška, náklon, poloha)
function djiFotka(jpeg) {
  const t = Buffer.alloc(8 + 18 + 18 + 4);
  t.write("II", 0); t.writeUInt16LE(42, 2); t.writeUInt32LE(8, 4);
  t.writeUInt16LE(1, 8); t.writeUInt16LE(0x8769, 10); t.writeUInt16LE(4, 12); t.writeUInt32LE(1, 14); t.writeUInt32LE(26, 18);
  t.writeUInt16LE(1, 26); t.writeUInt16LE(0xa405, 28); t.writeUInt16LE(3, 30); t.writeUInt32LE(1, 32); t.writeUInt16LE(24, 36);
  const app1 = (b) => { const h = Buffer.alloc(4); h.writeUInt16BE(0xffe1, 0); h.writeUInt16BE(b.length + 2, 2); return Buffer.concat([h, b]); };
  const xmp = 'http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><rdf:Description drone-dji:RelativeAltitude="+30.00" drone-dji:GimbalPitchDegree="-90.00" drone-dji:GimbalYawDegree="+10.00" drone-dji:GpsLatitude="49.593800" drone-dji:GpsLongitude="17.250900"/></x:xmpmeta>';
  return Buffer.concat([jpeg.subarray(0, 2), app1(Buffer.concat([Buffer.from("Exif\0\0"), t])), app1(Buffer.from(xmp)), jpeg.subarray(2)]);
}

test("údaje z DJI fotky a shodná kopie v Eivě", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 300 });
  const f = djiFotka(await page.screenshot({ type: "jpeg" }));
  const ab = f.buffer.slice(f.byteOffset, f.byteOffset + f.length);
  expect(udajeZFotky(ab)).toMatchObject({ f35: 24, vyskaLetu: 30, naklon: -90, smer: 10, lat: 49.5938, lon: 17.2509 });
  const eiva = await import("../eiva-app/vymeraUdaje.js");
  expect(eiva.udajeZFotky(ab)).toEqual(udajeZFotky(ab));
  expect(spocitej({ nastaveni: { rucne: { okap: 4, spad: 7 } } }).panelu).toBe(9);
});

test("z fotky v zakázce vyjde počet panelů a 3D návrh", async ({ context, page }, info) => {
  await page.setViewportSize({ width: 400, height: 300 });
  const foto = djiFotka(await page.screenshot({ type: "jpeg" }));
  await page.setViewportSize({ width: 1366, height: 900 });
  const { db, log } = await pripravit(context, "admin");
  const z = db.zakazky_prubeh[0];
  Object.assign(z, { faze: "nabidka", nazev: "FVE střecha", customer_id: 1, dokumenty: {} });
  db.zakazky_prubeh = [z]; db.deals = [];
  const chyby = hlidat(page);
  await context.route("**/storage/v1/object/zakazky-fotky/vymery/**", (r) => (r.request().method() === "GET" ? r.fulfill({ contentType: "image/jpeg", body: foto, headers: { "access-control-allow-origin": "*" } }) : r.fallback()));
  let cuzk = 0;
  await context.route("https://ags.cuzk.gov.cz/**", (r) => {
    cuzk++;
    const body = JSON.parse(new URLSearchParams(r.request().postData()).get("geometry")).points;
    const povrch = r.request().url().includes("/dmp/");
    return r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ samples: body.map((_, i) => ({ locationId: i, value: String(povrch ? 224 + Math.floor(i / 9) * 0.4 : 220) })) }) });
  });
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Leady a zakázky");
  await page.locator(".po-ob.po-r", { hasText: "Test1" }).click();
  await page.getByRole("tab", { name: "Výměra střechy" }).click();
  await page.getByLabel("Nahrát fotku z dronu").setInputFiles({ name: "DJI_0001.JPG", mimeType: "image/jpeg", buffer: foto });
  await expect(page.getByAltText("Fotka střechy z dronu")).toBeVisible();
  const radek = db.vymery_strech[0];
  expect(radek).toMatchObject({ stav: "ceka", prubeh_id: z.id, meta: { vyskaLetu: 30, f35: 24, sirka: 400, vyska: 300 } });
  expect(radek.nahled.startsWith("/9j/")).toBe(true);

  const roh = page.getByRole("button", { name: "Okap vlevo" });
  await roh.scrollIntoViewIfNeeded();
  const r = await roh.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2 - 5); await page.mouse.down(); await page.mouse.move(r.x + r.width / 2 + 2, r.y + r.height / 2, { steps: 3 }); await page.mouse.up();
  await page.getByRole("button", { name: "Výška a sklon z ČÚZK" }).click();
  await expect(page.getByText(/ČÚZK: hřeben asi/)).toBeVisible();
  expect(cuzk).toBe(4);
  await expect(page.getByText(/panel(y|ů)? · .* kWp/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("vymera-pc.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.getByText(/panel(y|ů)? · .* kWp/).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("vymera-mobil.png") });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.getByRole("button", { name: "Uložit a otevřít 3D návrh" }).click();
  await expect(page.locator("canvas").first()).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: info.outputPath("navrh3d.png") });
  expect(db.navrhy_3d).toHaveLength(1);
  expect(db.navrhy_3d[0].data.fve.reduce((s, p) => s + p.radky * p.sloupce, 0)).toBe(db.vymery_strech[0].vysledek.panelu);
  expect(db.vymery_strech[0]).toMatchObject({ stav: "hotovo", navrh3d_id: db.navrhy_3d[0].id });
  expect(log.chyby).toEqual([]);
  expect(chyby.filter((c) => !/WebGL|GPU/i.test(String(c)))).toEqual([]);
  fs.writeFileSync(info.outputPath("vysledek.json"), JSON.stringify(db.vymery_strech[0].vysledek));
});

test("Eiva: fotka střechy založí výměru, běžná poznámka ne", async ({ context, page }) => {
  await page.setViewportSize({ width: 400, height: 300 });
  const foto = djiFotka(await page.screenshot({ type: "jpeg" }));
  const { db } = await pripravit(context, "admin");
  await context.route("https://cdn.jsdelivr.net/**", (r) => r.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: "export * from 'http://localhost:5181/@id/@supabase/supabase-js';" }));
  for (const [cesta, typ] of [["eiva", "text/html"], ["app.js", "text/javascript"], ["vymeraUdaje.js", "text/javascript"], ["fotkaUdaje.js", "text/javascript"]])
    await context.route(`http://localhost:5181/${cesta}`, (r) => r.fulfill({ contentType: `${typ}; charset=utf-8`, body: fs.readFileSync(`eiva-app/${cesta === "eiva" ? "index.html" : cesta}`, "utf8") }));
  const zadat = async (text) => {
    await page.getByRole("button", { name: "Napsat" }).click();
    await page.locator("#foto").setInputFiles({ name: "DJI_0001.JPG", mimeType: "image/jpeg", buffer: foto });
    await page.locator("#text").fill(text);
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/eiva");
  const nahrane = [];
  await context.route("**/storage/v1/object/**", (r) => { if (r.request().method() === "POST") nahrane.push(r.request().postDataBuffer()); return r.fallback(); });
  await zadat("Nacenit FVE pro Nováka, střecha na jih");
  await expect(page.locator('[data-a="strecha"]')).toHaveAttribute("aria-pressed", "false");
  await page.locator("#text").fill("Spočítej střechu u Testu");
  await expect(page.locator('[data-a="strecha"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#strechaZak").selectOption({ label: "Lead Test" });
  await expect(page.getByText("Výška letu je ve fotce uložená.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("eiva.png") });
  await page.locator('[data-a="odeslat"]').click();
  await expect.poll(() => db.eiva_inbox?.[0]?.navrh_akce?.akce).toBe("vymera_strechy");
  expect(db.vymery_strech[0]).toMatchObject({ prubeh_id: 1, eiva_inbox_id: db.eiva_inbox[0].id, meta: { vyskaLetu: 30, sirka: 400 } });
  expect(db.eiva_inbox[0].stav).toBe("hotovo");
  expect(db.eiva_inbox[0].fotky[0].meta.vyskaLetu).toBe(30);
  // obě nahrané fotky (příloha i výměra) si nesou údaje z dronu
  expect(nahrane.length).toBe(2);
  for (const b of nahrane) expect(b.includes("RelativeAltitude")).toBe(true);
  await zadat("Nacenit FVE pro Nováka, střecha na jih");
  await page.locator('[data-a="odeslat"]').click();
  await expect.poll(() => db.eiva_inbox.length).toBe(2);
  expect(db.vymery_strech).toHaveLength(1);
});

test("zmenšení fotky zachová údaje z dronu a neotočí ji podruhé", async ({ context, page }) => {
  expect(fs.readFileSync("eiva-app/fotkaUdaje.js", "utf8")).toBe(fs.readFileSync("src/fotkaUdaje.js", "utf8"));
  await pripravit(context, "admin");
  await page.goto("/");
  await page.setViewportSize({ width: 400, height: 300 });
  const foto = [...djiFotka(await page.screenshot({ type: "jpeg" }))];
  const v = await page.evaluate(async (bajty) => {
    const { compressImage } = await import("/src/imageUtils.js");
    const { prenesUdaje } = await import("/src/fotkaUdaje.js");
    const { udajeZFotky } = await import("/src/vymeraStrechy.js");
    // velká fotka se šumem (přes 400 kB), do hlavičky údaje z dronu + otočení 6
    const c = document.createElement("canvas"); c.width = 2400; c.height = 1800;
    const g = c.getContext("2d"), d = g.createImageData(2400, 1800);
    for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : (i * 7919) % 251;
    g.putImageData(d, 0, 0);
    const hlava = new Uint8Array(bajty);
    // jediná položka EXIF se přepíše na značku otočení 6 (fotka na výšku)
    hlava.set([0x12, 0x01, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0], 22);
    const predtim = udajeZFotky(hlava.buffer).otoceni;
    const velka = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.95));
    const orig = new File([await prenesUdaje(new Blob([hlava]), velka)], "DJI.JPG", { type: "image/jpeg" });
    const mala = await compressImage(orig);
    const bmp = await createImageBitmap(mala);
    return { predtim, orig: orig.size, mala: mala.size, sirka: bmp.width, vyska: bmp.height, u: udajeZFotky(await mala.arrayBuffer()) };
  }, foto);
  expect(v.predtim).toBe(6);
  expect(v.mala).toBeLessThan(v.orig);
  expect([v.sirka, v.vyska]).toEqual([1600, 1200]);
  expect(v.u).toMatchObject({ vyskaLetu: 30, naklon: -90, lat: 49.5938, otoceni: 1 });
});
