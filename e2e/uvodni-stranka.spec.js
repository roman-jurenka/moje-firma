// Úvodní stránka: montér má jen Můj den (úkoly hned pod dnešní prací, zítřek, hodiny dole),
// vedení vidí čísla celá i na iPadu a faktura má všude stejnou částku.
import { test, expect } from "@playwright/test";
import { pripravit, otevrit, hlidat } from "./prostredi.js";

const den = (p) => { const d = new Date(); d.setDate(d.getDate() + p); return d.toLocaleDateString("sv-SE"); };
const ja = "Testovací Admin";
const spustit = async (page) => {
  await page.goto("/");
  await page.locator(".sidebar-nav").waitFor({ state: "attached", timeout: 30000 });
};

test("montér: jeden pozdrav, úkoly pod zakázkou, zítřejší práce, hodiny a dovolená", async ({ context, page }, info) => {
  const { db, log } = await pripravit(context, "employee");
  const chyby = hlidat(page);
  db.tasks[0].due = den(-2);
  db.attendance.push({ id: 9, employee_id: 1, date: den(0), checkin: "07:00", checkout: "15:30", contract_id: 1 });
  db.calendar_events.push(
    { id: 5, employee_id: 1, employee_name: ja, date: den(0), work_type: "Montáž", title: "Dnešní montáž", contract_id: 1 },
    { id: 6, employee_id: 1, employee_name: ja, date: den(1), cas_od: "07:30:00", work_type: "Montáž", title: "Zítřejší montáž", address: "Lipová 12, Testov", work_description: "Vzít dlouhý žebřík." },
    { id: 7, employee_id: 1, employee_name: ja, date: den(3), work_type: "Servis", title: "Až za tři dny" },
    { id: 8, employee_id: 2, employee_name: "Jan Zkušební", date: den(1), work_type: "Servis", title: "Cizí práce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await spustit(page);
  const hl = page.locator(".main-content");
  const zitra = hl.getByRole("region", { name: "Další práce" });
  await expect(zitra).toContainText("Zítra");
  for (const x of ["07:30 · Zítřejší montáž", "Lipová 12, Testov", "Vzít dlouhý žebřík."]) await expect(zitra).toContainText(x);
  await expect(hl).not.toContainText("Až za tři dny");
  await expect(hl).not.toContainText("Cizí práce");
  await expect(hl.getByText(/👋/)).toHaveCount(1);
  await expect(hl.getByText("Moje úkoly")).toHaveCount(1);
  await expect(hl).toContainText("7 h 30 min");
  await expect(hl).toContainText("20 z 20 dní");
  const y = async (l) => (await l.boundingBox()).y;
  const ukoly = hl.getByText("Moje úkoly");
  expect(await y(ukoly)).toBeGreaterThan(await y(hl.getByText("Zakázka Test 1").first()));
  expect(await y(ukoly)).toBeLessThan(await y(zitra));
  await page.screenshot({ path: info.outputPath("monter.png"), fullPage: true });
  await hl.getByRole("button", { name: "+ Přidat" }).click();
  await hl.getByPlaceholder("Název úkolu...").fill("Koupit hmoždinky");
  await hl.getByRole("button", { name: "Uložit úkol" }).click();
  await expect(hl.getByText("Koupit hmoždinky")).toBeVisible();
  await hl.getByText("Poslední docházka").click();
  await expect(hl.getByText(/07:00 – 15:30/)).toBeVisible();
  expect(log.chyby).toEqual([]);
  expect(chyby).toEqual([]);
});

test("když zítra nic není, ukáže se nejbližší další práce", async ({ context, page }) => {
  const { db } = await pripravit(context, "employee");
  db.calendar_events.push({ id: 7, employee_id: 1, employee_name: ja, date: den(3), work_type: "Servis", title: "Až za tři dny" });
  await spustit(page);
  await expect(page.getByRole("region", { name: "Další práce" })).toContainText(/Příště: .*Až za tři dny/s);
});

test("vedení: na iPadu se vejdou všechna čísla a faktura má všude částku s DPH", async ({ context, page }, info) => {
  const { db } = await pripravit(context);
  Object.assign(db.invoices[1], { amount: 100000, tax: 21000, due: den(-9) });
  await context.addInitScript(() => localStorage.setItem("proudos_prehled_firmy", "1"));
  await page.setViewportSize({ width: 820, height: 1180 });
  await spustit(page);
  const hl = page.locator(".main-content");
  await expect(hl.getByRole("heading", { name: "Přehled firmy" })).toBeVisible();
  const pretika = await hl.evaluate((m) => [...m.querySelectorAll("*")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length);
  expect(pretika).toBe(0);
  const posledni = hl.getByText("Poslední faktury").locator("xpath=..");
  await expect(posledni).toContainText(/121\s000\sKč/);
  await expect(posledni).not.toContainText(/100\s000\sKč/);
  await page.screenshot({ path: info.outputPath("vedeni.png"), fullPage: true });
});

test("z Průběhu se otevře přímo servisní ticket zakázky", async ({ context, page }) => {
  const { db } = await pripravit(context);
  Object.assign(db.zakazky_prubeh[1], { typ: "SRV", nazev: "Servisní zakázka" });
  db.service_tickets.push({ ...db.service_tickets[0], id: 2, cislo: "S26002", nazev: "Druhý ticket", created_at: "2026-01-01T08:00:00Z", prubeh_id: db.zakazky_prubeh[1].id });
  await spustit(page);
  await otevrit(page, "Průběh zakázek");
  await page.getByText("Servisní zakázka").first().click();
  await page.locator('button[title^="Evidence servisu"]').click();
  // vybraný je ticket té zakázky, ne první (novější) v seznamu
  await expect(page.locator('button[aria-current="true"]').filter({ hasText: "S26002" })).toBeVisible();
});
