import { test, expect } from "@playwright/test";
import { pripravit, hlidat, otevrit, necitelne, SEKCE } from "./prostredi.js";

test("všechny sekce se otevřou bez chyb a vejdou se na šířku", async ({ context, page }, info) => {
  const { log } = await pripravit(context);
  const chyby = hlidat(page), nalezy = [];
  await page.goto("/");
  await expect(page.locator(".main-content")).toBeVisible({ timeout: 30000 });
  for (const s of SEKCE) {
    const od = chyby.length;
    try { await otevrit(page, s); } catch (e) { nalezy.push(`${s}: nejde otevřít — ${e.message.split("\n")[0]}`); await page.goto("/"); await page.waitForTimeout(800); continue; }
    await page.waitForTimeout(400);
    if (await page.getByText("Něco se pokazilo").count()) { nalezy.push(`${s}: obrazovka spadla`); await page.goto("/"); await page.waitForTimeout(800); }
    const text = await page.locator(".main-content").innerText().catch(() => "");
    const divne = text.match(/.{0,30}(NaN|undefined|Invalid Date|object Object).{0,20}/);
    if (divne) nalezy.push(`${s}: v textu „${divne[0]}“`);
    for (const t of await necitelne(page)) nalezy.push(`${s}: nečitelný text „${t}“`);
    const presah = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (presah > 1) nalezy.push(`${s}: přetéká o ${presah} px`);
    chyby.slice(od).forEach((c) => nalezy.push(`${s}: ${c}`));
  }
  nalezy.push(...log.chyby);
  console.log(info.project.name, "zahozeno ven:", [...new Set(log.zahozeno)].join(", "));
  expect(nalezy).toEqual([]);
});
