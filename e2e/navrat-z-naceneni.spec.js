// „← Zpět do Obchodu“ z kalkulace vrátí do případu, ze kterého se šlo nacenit (ne jen na seznam).
import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";

test("Zpět do Obchodu vrátí do otevřeného případu", async ({ context, page }) => {
  const { db, log } = await pripravit(context);
  const chyby = hlidat(page);
  const ted = new Date().toISOString();
  db.customers.push({ id: 4, name: "Pavel Ukázkový", company: "", email: "pavel@example.test", phone: "600 123 456", tag: "Aktivní", address: "Lipová 12, 779 00 Testov", archived: false, created_at: ted });
  db.zakazky_prubeh.push({ id: 4, nazev: "FVE Pavel Ukázkový", faze: "poptavka", contract_id: null, customer_id: 4, typ: "FVE", hodnota: 0, faze_od: ted, stav: "otevrena", hotove_ukoly: {}, preskocene: [], potrebne: [], vlastnik_obchod: "Testovací Admin", created_at: ted, updated_at: ted, misto_adresa: "Lipová 12, 779 00 Testov", udaje: {}, dokumenty: [], quote_id: null, zdroj: "web" });
  (db.zakazky_poznamky ||= []).push({ id: 9101, prubeh_id: 4, kdo: "Testovací Admin", text: "Roční spotřeba domu 5 MWh.", system: false, created_at: ted, datum: ted.slice(0, 10) });
  page.on("dialog", (d) => d.accept());

  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Leady a zakázky");
  await page.getByText("Ukázkový").first().click();
  const nacenit = page.getByRole("button", { name: "Nacenit (nová nabídka)" });
  await expect(nacenit).toBeVisible();
  await nacenit.click();
  await expect(page.getByLabel("Množství – Panely")).toBeVisible();

  await page.getByRole("button", { name: "← Zpět do Obchodu" }).first().click();
  // je zpátky v detailu téhož případu
  await expect(page.getByRole("button", { name: "Nacenit (nová nabídka)" })).toBeVisible();
  await expect(page.getByText("Roční spotřeba domu 5 MWh.").first()).toBeVisible();

  // běžný přechod z menu do Obchodu otevře seznam, ne starý případ
  await page.getByRole("button", { name: "← Zpět na seznam" }).click();
  await otevrit(page, "Nacenění");
  await otevrit(page, "Leady a zakázky");
  await expect(page.getByRole("button", { name: "Nacenit (nová nabídka)" })).toHaveCount(0);
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});
