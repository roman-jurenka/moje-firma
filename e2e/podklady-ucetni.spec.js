import { test, expect } from "@playwright/test";
import { vyberDoklady, vyberVydane, klicSouboru } from "../supabase/functions/automatizace/podklady.js";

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
