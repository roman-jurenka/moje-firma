import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";

// Rozbalené filtry v Leadech a zakázkách musí být celé vidět (rámeček je dřív ořezával).
for (const [nazev, sirka] of [["pocitac", 1580], ["mobil", 390]]) {
  test(`filtry obchodu jdou otevřít a vybrat (${nazev})`, async ({ context, page }, info) => {
    await pripravit(context, "admin");
    const chyby = hlidat(page);
    await page.goto("/");
    await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
    await page.waitForTimeout(800);
    await otevrit(page, "Leady a zakázky");
    await page.setViewportSize({ width: sirka, height: 900 });
    for (const popis of ["Obchodník", "Kampaň"]) {
      await page.getByRole("button", { name: new RegExp(`^${popis}:`) }).click();
      const menu = page.getByRole("group", { name: popis });
      await menu.scrollIntoViewIfNeeded();
      // každá volba je opravdu navrchu a v okně, ne jen v DOM
      const skryte = await menu.evaluate((m) => [...m.querySelectorAll("label")].slice(0, 6).filter((l) => {
        const r = l.getBoundingClientRect();
        const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return r.left < 0 || r.right > innerWidth + 1 || !l.contains(el);
      }).map((l) => l.textContent));
      await page.screenshot({ path: info.outputPath(`filtr-${popis}-${nazev}.png`) });
      expect(skryte).toEqual([]);
      await menu.getByRole("checkbox").nth(1).check();
      await expect(menu.getByRole("checkbox").nth(1)).toBeChecked();
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
    }
    expect(chyby).toEqual([]);
  });
}
