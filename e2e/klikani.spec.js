import { test, expect } from "@playwright/test";
import { pripravit, hlidat, otevrit, necitelne, SEKCE } from "./prostredi.js";

// Proklikání: v každé sekci zmáčkne každé tlačítko (a tlačítka, která se po něm
// nově objeví). Hlídá pády a zápisy, které by ostrá databáze odmítla.
// Pouští se zvlášť, trvá několik minut: KLIKANI=1 npx playwright test klikani
test.skip(!process.env.KLIKANI, "jen s KLIKANI=1");

const TLACITKA = ".main-content button:visible:enabled, .main-content tbody tr:visible, .main-content [role=button]:visible, .main-content [role=tab]:visible";
const popisy = (page) => page.locator(TLACITKA).evaluateAll((l) => l.map((b) => (b.innerText || b.getAttribute("aria-label") || b.title || "").trim().slice(0, 50)));

for (const s of SEKCE) test(`proklikat: ${s}`, async ({ context, page }) => {
  test.setTimeout(400000);
  const { log } = await pripravit(context);
  const chyby = hlidat(page), nalezy = new Set();
  let cesta = "start", kliku = 0;
  page.on("dialog", (d) => d.accept("5").catch(() => {}));
  context.on("page", (p) => { if (p !== page) p.close().catch(() => {}); });
  const zapis = () => {
    chyby.splice(0).forEach((c) => nalezy.add(`${cesta} → ${c}`));
    log.chyby.splice(0).forEach((c) => nalezy.add(`${cesta} → DB odmítla: ${c}`));
  };
  const start = async () => { await page.goto("/"); await page.locator(".sidebar-nav").waitFor({ timeout: 30000 }); await page.waitForTimeout(300); await otevrit(page, s); };
  const klik = async (i) => {
    const b = page.locator(TLACITKA).nth(i);
    try { await b.click({ timeout: 1200 }); } catch { return false; }
    kliku++;
    await page.waitForTimeout(120);
    if (await page.getByText("Něco se pokazilo", { exact: true }).count()) { nalezy.add(`${cesta} → OBRAZOVKA SPADLA: ${(await page.locator("body").innerText()).slice(0, 400).replace(/\s+/g, " ")}`); zapis(); await start(); return false; }
    zapis();
    for (const t of await necitelne(page)) nalezy.add(`NEČITELNÉ „${t}“ (${s})`);
    return true;
  };
  await start(); zapis();
  const videne = new Set();
  const zaklad = [...new Set(await popisy(page))].filter(Boolean).slice(0, 45);
  const konec = Date.now() + 240000;
  for (const j of zaklad) {
    if (Date.now() > konec) { nalezy.add("(nestihlo se všechno)"); break; }
    cesta = `${s} › start`; await otevrit(page, s).catch(start);
    const pred = await popisy(page), i = pred.indexOf(j);
    if (i < 0) continue;
    cesta = `${s} › ${j}`; videne.add(j);
    if (!(await klik(i))) continue;
    for (let krok = 0; krok < 14; krok++) {
      const nyni = await popisy(page), k = nyni.findIndex((x) => x && !pred.includes(x) && !videne.has(x));
      if (k < 0) break;
      videne.add(nyni[k]); cesta = `${s} › ${j} › ${nyni[k]}`;
      await klik(k);
    }
  }
  console.log(`@@ ${s}: kliků ${kliku}, zápisů ${log.zapisy.length}, funkce ${[...new Set(log.funkce)].filter((f) => !f.startsWith("rpc get")).join(" ")}`);
  for (const n of nalezy) console.log(`## ${n.replace(/\s+/g, " ").slice(0, 420)}`);
  expect([...nalezy].filter((n) => /PÁD|SPADLA|DB odmítla/.test(n))).toEqual([]);
});
