// Můj den bez signálu: fotky ani odškrtnuté úkoly se nesmí ztratit potichu.
import { test, expect } from "@playwright/test";
import { pripravit, hlidat } from "./prostredi.js";

const foto = (n) => ({ name: `foto${n}.jpg`, mimeType: "image/jpeg", buffer: Buffer.from(`fotka ${n}`) });

async function otevritDen(context, page, role = "employee") {
  const { db, log } = await pripravit(context, role);
  const dnes = new Date().toLocaleDateString("sv-SE");
  db.tasks[0].due = dnes;
  db.calendar_events.push({ id: 50, employee_id: 1, employee_name: "Testovací Admin", date: dnes, work_type: "Montáž", title: "Montáž Test", contract_id: 1, prubeh_id: 2 });
  // sit: "ok" | "vypadek" (všechno spadne) | "slaba" (projdou 2 fotky, pak výpadek) | "odmita" (server vrací chybu)
  const stav = { sit: "ok", nahrano: 0 };
  await context.route(/supabase\.co\/(rest|storage)/, (route) => {
    const jeFotka = route.request().method() === "POST" && route.request().url().includes("/storage/v1/object/zakazky-fotky");
    if (stav.sit === "vypadek") return route.abort();
    if (stav.sit === "slaba" && jeFotka && ++stav.nahrano > 2) { stav.sit = "vypadek"; return route.abort(); }
    if (stav.sit === "odmita" && jeFotka) return route.fulfill({ status: 403, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: JSON.stringify({ statusCode: "403", error: "x", message: "úložiště odmítlo soubor" }) });
    return route.fallback();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Rozbalit" }).first().click();
  await expect(page.getByText(/ÚKOLY ·/)).toBeVisible();
  return { db, log, stav };
}
const fotky = (page) => page.locator('.muj-den input[type="file"]');
const vyfotit = async (page, pocet) => {
  await page.getByRole("button", { name: /📷\s*Fotka/ }).click();
  await fotky(page).setInputFiles(Array.from({ length: pocet }, (_, i) => foto(i + 1)));
};

test.use({ viewport: { width: 375, height: 812 } });

test("při výpadku uprostřed se zbylé fotky uloží v telefonu a odešlou samy", async ({ context, page }) => {
  const chyby = hlidat(page);
  const { db, log, stav } = await otevritDen(context, page);
  stav.sit = "slaba";
  await vyfotit(page, 5);
  await expect(page.getByText("✓ Nahráno 2 fotky · čeká na signál: 3 fotky")).toBeVisible();
  await expect(page.getByText("Čeká na odeslání: 3 fotky")).toBeVisible();
  expect(db.contract_photos).toHaveLength(2);
  await page.screenshot({ path: test.info().outputPath("ceka.png") });
  stav.sit = "ok";
  await page.getByRole("button", { name: "Odeslat teď" }).click();
  await expect.poll(() => db.contract_photos.length).toBe(5);
  await expect(page.getByText(/Čeká na odeslání/)).toHaveCount(0);
  expect(db.contract_photos.every((f) => f.prubeh_id === 2 && f.contract_id === 1 && f.uploaded_by)).toBe(true);
  expect(log.chyby).toEqual([]);
  expect(chyby.filter((c) => !/Failed to load resource|ERR_FAILED|Failed to fetch/.test(String(c)))).toEqual([]);
});

test("odmítnuté fotky zůstanou s důvodem a jdou zkusit znovu", async ({ context, page }) => {
  const { db, stav } = await otevritDen(context, page);
  stav.sit = "odmita";
  await vyfotit(page, 2);
  await expect(page.getByText("Nenahrálo se: 2 fotky", { exact: true })).toBeVisible();
  await expect(page.getByText(/úložiště odmítlo soubor/)).toBeVisible();
  stav.sit = "ok";
  await page.getByRole("button", { name: "Zkusit znovu" }).click();
  await expect.poll(() => (db.contract_photos || []).length).toBe(2);
  await expect(page.getByRole("button", { name: "Zkusit znovu" })).toHaveCount(0);
});

test("úkol odškrtnutý bez signálu se doplní a nepřepíše práci kanceláře", async ({ context, page }) => {
  const { db, stav } = await otevritDen(context, page);
  const zak = db.zakazky_prubeh.find((z) => z.id === 2);
  const ukol = page.locator('.muj-den label:has(input[type="checkbox"])').first();
  stav.sit = "vypadek";
  await ukol.getByRole("checkbox").click();
  await expect(ukol.getByRole("checkbox")).toBeChecked();
  await expect(page.getByText("Čeká na odeslání: 1 úkol")).toBeVisible();
  expect(zak.hotove_ukoly).toEqual({});
  zak.hotove_ukoly = { "kancelar.neco": true }; // mezitím odškrtla kancelář
  stav.sit = "ok";
  await page.getByRole("button", { name: "Odeslat teď" }).click();
  await expect.poll(() => Object.keys(zak.hotove_ukoly).length).toBe(2);
  expect(zak.hotove_ukoly["kancelar.neco"]).toBe(true);
  await expect.poll(() => (db.zakazky_poznamky || []).filter((p) => /Hotovo: .*z terénu/.test(p.text)).length).toBe(1);
});

test("úkol z Moje úkoly se bez signálu neztratí", async ({ context, page }) => {
  const { db, stav } = await otevritDen(context, page, "admin");
  const t = db.tasks[0];
  stav.sit = "vypadek";
  const radek = page.locator(".muj-den label", { hasText: "Zkušební úkol" });
  await radek.getByRole("checkbox").click();
  await expect(page.getByText("Čeká na odeslání: 1 úkol")).toBeVisible();
  expect(t.done).toBe(false);
  stav.sit = "ok";
  await page.getByRole("button", { name: "Odeslat teď" }).click();
  await expect.poll(() => t.done).toBe(true);
});
