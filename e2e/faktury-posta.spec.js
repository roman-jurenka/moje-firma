import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { vyberDoklady } from "../supabase/functions/faktury-posta/podklady.js";
import { chybiVeFronte, uidPrilohy } from "../supabase/functions/faktury-posta/fronta.js";

const mail = (id, predmet, ...nazvy) => ({ id, datum: "2026-12-16T09:00:00Z", od_email: "a@dodavatel.cz", predmet, prilohy: nazvy.map((nazev) => ({ nazev, cesta: `prijate/${id}/${nazev}`, velikost: 1000 })) });
const vyber = (...m) => vyberDoklady(m).doklady;

test("kopie výběru dokladů je stejná jako v automatizace", () => {
  const cti = (f) => readFileSync(new URL(`../supabase/functions/${f}/podklady.js`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  expect(cti("faktury-posta").split("\n").slice(1).join("\n")).toBe(cti("automatizace"));
});
test("nová faktura se načte, podruhé už ne", () => {
  const d = vyber(mail(1, "Faktura", "Faktura_9082699.pdf"));
  expect(chybiVeFronte(d, [])).toHaveLength(1);
  expect(chybiVeFronte(d, [{ email_uid: uidPrilohy(d[0]), invoice_number: null }])).toHaveLength(0);
});
test("stejná faktura přeposlaná v jiné zprávě se nenačte znovu", () => {
  const [a] = vyber(mail(1, "Faktura", "Faktura_9082699.pdf"));
  expect(chybiVeFronte(vyber(mail(2, "FW: Faktura", "Faktura 9082699.pdf")), [{ email_uid: uidPrilohy(a), invoice_number: null }])).toHaveLength(0);
});
test("faktura, kterou už načetla stará úloha, se pozná podle čísla", () => {
  const d = vyber(mail(1, "Faktura", "Faktura_9082699.pdf"), mail(2, "Faktura č. 2026-00123", "faktura.pdf"));
  expect(chybiVeFronte(d, [{ email_uid: "12", invoice_number: "9082699" }, { email_uid: "13", invoice_number: "202600123" }])).toHaveLength(0);
});
test("krátké číslo nesmí schovat jinou fakturu", () => {
  expect(chybiVeFronte(vyber(mail(1, "Faktura", "Faktura_9082699.pdf")), [{ email_uid: "12", invoice_number: "90" }])).toHaveLength(1);
});
