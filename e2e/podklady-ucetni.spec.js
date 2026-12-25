import { test, expect } from "@playwright/test";
import { vyberDoklady, vyberVydane, klicSouboru } from "../supabase/functions/automatizace/podklady.js";
import { invoiceToIsdoc } from "../supabase/functions/automatizace/isdoc.js";

const mail = (id, od_email, predmet, ...nazvy) => ({ id, datum: "2026-12-16T09:00:00Z", od_email, predmet, prilohy: nazvy.map((nazev) => ({ nazev, cesta: `prijate/${id}/${nazev}`, velikost: 1000 })) });

test("z e-mailu vezme fakturu a vynechá dodací list", () => {
  const r = vyberDoklady([mail(1, "a@dodavatel.cz", "FAKTURA č. 90826", "Faktura_9082699.PDF", "Dodaci_list_8082634.PDF"), mail(2, "b@dodavatel.cz", "Nabídka", "Nabídka 12345.pdf")]);
  expect(r.doklady.map((d) => d.nazev)).toEqual(["Faktura_9082699.PDF"]);
});
test("co už účetní dostala, podruhé nepošle", () => {
  const r = vyberDoklady([mail(1, "a@x.cz", "Faktura", "Faktura 9114069.PDF")], new Set([klicSouboru("Faktura_9114069.pdf")]));
  expect(r.doklady).toHaveLength(0);
});
test("dva dodavatelé se stejným názvem faktura.pdf se neztratí", () => {
  expect(vyberDoklady([mail(1, "a@x.cz", "Faktura", "faktura.pdf"), { ...mail(2, "b@y.cz", "Faktura", "faktura.pdf"), prilohy: [{ nazev: "faktura.pdf", cesta: "x", velikost: 2000 }] }]).doklady).toHaveLength(2);
});
test("proforma jde mezi zálohy, neznámé PDF jen ke kontrole", () => {
  const r = vyberDoklady([mail(1, "a@x.cz", "Proforma faktura", "proforma-220261.pdf"), mail(2, "b@y.cz", "Ahoj", "Firma XY.pdf")]);
  expect([r.doklady.length, r.zalohy.length, r.zkontrolovat.length]).toEqual([0, 1, 1]);
});
test("vydaná faktura založená po uzávěrce s datem minulého měsíce se neztratí", () => {
  const f = [{ id: 1, issued: "2026-11-30" }, { id: 2, issued: "2026-12-05" }, { id: 3, issued: "2027-01-02" }];
  expect(vyberVydane(f, "2026-12-31", "2026-10-30", new Set([2])).map((x) => x.id)).toEqual([1]);
});
test("práce hotová v prosinci a fakturovaná v lednu jde do prosincového balíku", () => {
  const f = [{ id: 1, issued: "2027-01-03", duzp: "2026-12-30" }, { id: 2, issued: "2027-01-03", duzp: null }, { id: 3, issued: "2027-01-03", duzp: "2026-12-30", is_deposit: true }];
  expect(vyberVydane(f, "2026-12-31", "2026-10-30").map((x) => x.id)).toEqual([1]);
});
test("ISDOC: datum plnění se liší od vystavení, záloha ho nemá", () => {
  const f = { id: 1, number: "202600099", issued: "2027-01-03", duzp: "2026-12-30", due: "2027-01-17", items: [{ desc: "x", qty: 1, price: 100, vatRate: 21 }] };
  expect(invoiceToIsdoc(f, {})).toContain("<TaxPointDate>2026-12-30</TaxPointDate>");
  expect(invoiceToIsdoc({ ...f, duzp: null }, {})).toContain("<TaxPointDate>2027-01-03</TaxPointDate>");
  expect(invoiceToIsdoc({ ...f, is_deposit: true }, {})).toContain("<TaxPointDate>2027-01-03</TaxPointDate>");
});
