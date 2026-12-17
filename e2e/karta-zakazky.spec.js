import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat, necitelne } from "./prostredi.js";

// Karta zakázky: časová osa celé zakázky, blok Další krok, záložka Komunikace, předaná zakázka ve stejné kartě.
const den = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE");
const iso = (n) => new Date(Date.now() + n * 864e5).toISOString();

const priprav = async (context, page) => {
  const { db } = await pripravit(context);
  const vzor = db.zakazky_prubeh[0], zak = db.customers[0];
  db.deals = [];
  db.customers.push({ ...zak, id: 950, name: "Karta Lead", company: "" }, { ...zak, id: 951, name: "Karta Předaná", company: "" });
  db.zakazky_prubeh = [
    { ...vzor, id: 950, customer_id: 950, nazev: "FVE karta", typ: "FVE", faze: "obhlidka", contract_id: null, quote_id: null, created_at: iso(-5), faze_od: iso(-2), dalsi_krok: "Obhlídka u zákazníka", dalsi_krok_termin: den(1) },
    { ...vzor, id: 951, customer_id: 951, nazev: "FVE předaná", typ: "FVE", faze: "zaloha", contract_id: null, quote_id: null, created_at: iso(-40), faze_od: iso(-3), dalsi_krok_termin: null },
  ];
  db.contracts.push({ id: 952, customer_id: 951, name: "Zakázka předaná", status: "Probíhá", price: 300000, code: "26FVE099", type: "FVE" });
  db.zakazky_prubeh[1].contract_id = 952;
  db.quotes = [{ id: 953, name: "Nabídka karta", customer_id: 951, status: "Schváleno", type: "FVE", cislo: "N26-099", vystaveno: den(-20), created_at: iso(-20), data: { zakaznik: { cilovaCena: 300000, cenaSDph: 363000, dph: 21 } } }];
  db.zakazky_prubeh[1].quote_id = 953;
  db.invoices.push({ id: 954, number: "202699099", customer_id: 951, contract_id: 952, amount: 100000, tax: 21000, status: "Zaplacena", issued: den(-10), due: den(-3), invoice_type: "vydaná", is_deposit: true });
  db.nabidky_odeslane = [{ id: 955, quote_id: 953, cislo: "N26-099", cena: 363000, odeslal: "Testovací Admin", created_at: iso(-19) }];
  db.contract_photos = [{ id: 956, prubeh_id: 951, contract_id: 952, category: "Obhlídka", url: "data:image/png;base64,iVBORw0KGgo=", storage_path: "fotka.png", created_at: iso(-15) }];
  db.zakazky_poznamky = [1, 2, 3, 4].map((n) => ({ id: 960 + n, prubeh_id: 950, kdo: "Test", text: `poznámka ${n}`, system: false, datum: den(-n), created_at: iso(-n) }));
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Leady a zakázky");
  return chyby;
};

test("karta zakázky: osa, další krok, komunikace", async ({ context, page }, info) => {
  const chyby = await priprav(context, page);
  await page.locator(".po-ob.po-r", { hasText: "Karta Lead" }).click();
  const osa = page.getByLabel("Průběh zakázky");
  await expect(osa).toContainText("✓ Poptávka");
  await expect(osa.locator("[aria-current=step]")).toHaveText("Obhlídka");
  await expect(osa).toContainText("Montáž"); // celá zakázka, ne jen obchod
  await expect(page.locator(".po-dalsi")).toContainText("Další krok: Obhlídka u zákazníka");
  await expect(page.locator(".po-dalsi").getByRole("button", { name: "Obhlídka hotová → nacenit" })).toBeVisible();
  await expect(page.getByText("Poslední komunikace")).toBeVisible();
  await expect(page.getByRole("button", { name: "Celá historie (4) →" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("karta-prehled.png"), fullPage: true });
  await page.getByRole("tab", { name: "Komunikace (4)" }).click();
  await expect(page.getByText("Poznámky a komunikace")).toBeVisible();
  await expect(page.getByText("poznámka 4")).toBeVisible();
  // předaná zakázka se otevře ve stejné kartě
  await page.getByRole("button", { name: "← Zpět na seznam" }).click();
  await page.getByRole("tab", { name: /Předané/ }).click();
  await page.locator(".po-pr-r", { hasText: "Karta Předaná" }).locator("b").first().click();
  await expect(page.getByLabel("Průběh zakázky").locator("[aria-current=step]").first()).toHaveText("Záloha");
  await expect(page.locator(".po-dalsi")).toContainText("Back office: Záloha");
  await expect(page.getByRole("button", { name: "Prohráno…" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Peníze" }).click();
  await expect(page.getByText("300 000 Kč bez DPH").first()).toBeVisible();
  await expect(page.getByText("Zbývá vyfakturovat")).toBeVisible();
  await expect(page.getByText("200 000 Kč", { exact: true })).toBeVisible();
  await expect(page.getByText("zaplaceno", { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("karta-penize.png"), fullPage: true });
  // vystavení zálohové faktury přímo z karty
  await page.getByRole("button", { name: "🧾 Vystavit zálohovou fakturu" }).click();
  await page.getByRole("button", { name: /Vystavit zálohu/ }).click();
  await expect(page.getByText("Zaplacené faktury").locator("..")).toContainText("1 z 2");
  await page.screenshot({ path: info.outputPath("karta-faktura.png"), fullPage: true });
  await page.getByRole("tab", { name: "Fotky (1)" }).click();
  await expect(page.getByText("Obhlídka (1)")).toBeVisible();
  await page.getByRole("tab", { name: "Komunikace" }).click();
  await expect(page.getByText("Odeslané nabídky e-mailem")).toBeVisible();
  await expect(page.getByText("363 000 Kč s DPH", { exact: false })).toBeVisible();
  // z back office (panel zakázky) tlačítkem zpět na kartu
  await page.locator(".po-dalsi").getByRole("button", { name: "Back office ↗" }).click();
  await page.getByRole("button", { name: "🗂 Karta zakázky" }).click();
  await expect(page.locator(".po-dalsi")).toContainText("Zakázka je předaná");
  await page.screenshot({ path: info.outputPath("karta-predana.png"), fullPage: true });
  expect(chyby).toEqual([]);
});

test("karta zakázky na mobilu a iPadu", async ({ context, page }, info) => {
  await priprav(context, page);
  await page.locator(".po-ob.po-r", { hasText: "Karta Lead" }).click();
  for (const [w, h] of [[390, 844], [768, 1024]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `šířka ${w}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath(`karta-${w}.png`), fullPage: true });
  }
  expect(await necitelne(page)).toEqual([]);
});
