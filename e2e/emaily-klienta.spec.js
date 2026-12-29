import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";

// U zákazníka tlačítko E-maily: přijaté i odeslané zprávy z Pošty s jeho adresou.
const iso = (n) => new Date(Date.now() + n * 864e5).toISOString();
const zprava = (id, slozka, od, komu, predmet, dni) => ({
  id, schranka: "firma@example.test", slozka, imap_slozka: slozka === "prijate" ? "INBOX" : "Sent", uid: id, uid_validity: 1,
  od_email: od, od_jmeno: "", komu: komu.map((email) => ({ email, jmeno: "" })), kopie: [], predmet, datum: iso(dni),
  text: `Text zprávy ${predmet}`, html: null, nahled: `Text zprávy ${predmet}`, prilohy: [], precteno: true, oznaceno: false, smazano: false, customer_id: null,
});

const priprav = async (context, page) => {
  const { db } = await pripravit(context);
  const zak = db.customers[0];
  db.customers.push({ ...zak, id: 990, name: "Emailový Klient", company: "", email: "Klient@Example.test", archived: false });
  db.posta_zpravy = [
    zprava(1, "prijate", "klient@example.test", ["firma@example.test"], "Dotaz na střídač", -1),
    zprava(2, "odeslane", "firma@example.test", ["klient@example.test"], "Nabídka FVE", -3),
    zprava(3, "prijate", "cizi@example.test", ["firma@example.test"], "Cizí zpráva", -2),
  ];
  const chyby = hlidat(page);
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  return chyby;
};

test("zákazník: tlačítko E-maily ukáže přijaté i odeslané", async ({ context, page }, info) => {
  const chyby = await priprav(context, page);
  await otevrit(page, "Zákazníci");
  await page.getByText("Emailový Klient").first().click();
  await page.getByRole("button", { name: "✉️ E-maily" }).click();
  const box = page.locator(".emaily-klienta");
  await expect(box.locator(".emaily-radek")).toHaveCount(2);
  await expect(box.locator(".emaily-radek").nth(0)).toContainText("↙ přijatý");
  await expect(box.locator(".emaily-radek").nth(0)).toContainText("Dotaz na střídač");
  await expect(box.locator(".emaily-radek").nth(1)).toContainText("↗ odeslaný");
  await expect(box).not.toContainText("Cizí zpráva");
  // filtr
  await box.getByRole("button", { name: "Odeslané 1" }).click();
  await expect(box.locator(".emaily-radek")).toHaveCount(1);
  await expect(box.locator(".emaily-radek")).toContainText("Nabídka FVE");
  await box.getByRole("button", { name: "Vše 2" }).click();
  // rozbalení zprávy
  await box.locator(".emaily-radek").nth(0).click();
  await expect(box.getByText("Text zprávy Dotaz na střídač").last()).toBeVisible();
  await page.screenshot({ path: info.outputPath("emaily-klienta.png"), fullPage: true });
  // napsat e-mail → Pošta s předvyplněným příjemcem
  await box.getByRole("button", { name: "✉ Napsat e-mail" }).click();
  await expect(page.getByPlaceholder("adresa@example.cz, další…")).toHaveValue("klient@example.test");
  expect(chyby).toEqual([]);
});

test("zákazník: odeslané e-maily najde i podle kopie a bez přijaté pošty", async ({ context, page }) => {
  const { db } = await pripravit(context);
  db.customers.push({ ...db.customers[0], id: 990, name: "Emailový Klient", company: "", email: "klient@example.test", archived: false });
  db.posta_zpravy = [
    zprava(2, "odeslane", "firma@example.test", ["klient@example.test"], "Nabídka FVE", -3),
    { ...zprava(4, "odeslane", "firma@example.test", ["jiny@example.test"], "V kopii", -4), kopie: [{ email: "klient@example.test", jmeno: "" }] },
    zprava(5, "odeslane", "firma@example.test", ["jiny@example.test"], "Pro jiného", -5),
  ];
  const dotazy = [];
  page.on("request", (r) => { if (r.url().includes("/posta_zpravy")) dotazy.push(decodeURIComponent(r.url())); });
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
  await page.waitForTimeout(800);
  await otevrit(page, "Zákazníci");
  await page.getByText("Emailový Klient").first().click();
  await page.getByRole("button", { name: "✉️ E-maily" }).click();
  await expect(page.locator(".emaily-klienta .emaily-radek")).toHaveCount(2);
  expect(dotazy.filter((u) => u.includes("[object"))).toEqual([]);
});
