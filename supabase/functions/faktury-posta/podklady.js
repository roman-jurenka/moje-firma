// KOPIE supabase/functions/automatizace/podklady.js (edge funkce se nasazují samostatně) — při změně upravit obě.
// Výběr přijatých dokladů z Pošty pro měsíční podklady účetní.
// Čisté funkce bez databáze (testuje je e2e/podklady-ucetni.spec.js).
//
// Proč z Pošty: Fronta faktur se z e-mailu neplní, ale Pošta stahuje info@ spolehlivě
// a přílohy má uložené v bucketu "posta".

const FAKTURA = /faktur|daňov|danov|doklad|vyúčtov|vyuctov|invoice|potvrzení o úhradě/i;
const FAKTURA_SOUBOR = /faktur|daňov|danov|invoice|vyúčtov|^fa[_ -]?\d|^fv[_ -]?\d/i;
// doklady, které nejsou daňové, a běžné přílohy vedle faktury
const NENI_DOKLAD = /dodac|objedn[aá]v|nabídk|nabidk|podmínk|podmink|smlouv|protokol|zpráv|zprav|výchozí|vychozi|revizn|cenik|ceník|pojist|upomínk|upomink|leták|letak|přihlášk|prihlask|katalog|manual|certifik|prohlášení|prohlaseni|^spp_|návod|navod/i;
const ZALOHA = /proforma|zálohov|zalohov/i;
const VLASTNI = /@jurenkaelektro\.cz$/i;
const PREPOSLANO = /^romanjurenka1@|^roman\.jurenka@sefy\.cz$/i; // může být i vydaná faktura → jen ke kontrole

// Obecný název bez čísla („faktura.pdf“) používá víc dodavatelů → rozliší se velikostí souboru, ať se nic nevynechá.
export const klicSouboru = (nazev, velikost = 0) => {
  const k = String(nazev || "").toLowerCase().replace(/\s*\(\d+\)(?=\.pdf$)/, "").replace(/[^a-z0-9.]+/g, "");
  return /\d{4}/.test(k) ? k : `${k}|${Number(velikost) || 0}`;
};

// Faktury posílají konkrétní lidé („Nikola Kostihová“) → doplnit doménu, ať je vidět firma.
const odesilatel = (z) => {
  const domena = String(z.od_email || "").split("@")[1] || "";
  return z.od_jmeno && !String(z.od_jmeno).includes("@") ? `${z.od_jmeno} (${domena})` : domena;
};

// zpravy: [{ id, datum, od_email, od_jmeno, predmet, eiva_kategorie, text, prilohy: [{ nazev, cesta, velikost }] }]
// jizOdeslane: Set klíčů souborů, které účetní už dostala
// → { doklady, zalohy, zkontrolovat }  (zkontrolovat = vidí jen Roman v náhledu: faktura bez přílohy
//    nebo PDF, u kterého z názvu nejde poznat, co je)
export function vyberDoklady(zpravy, jizOdeslane = new Set()) {
  const doklady = [], zalohy = [], zkontrolovat = [];
  const videno = new Set();
  for (const z of zpravy) {
    if (z.smazano || VLASTNI.test(String(z.od_email || ""))) continue;
    const predmet = String(z.predmet || "");
    const jeFaktura = z.eiva_kategorie === "faktura" || FAKTURA.test(predmet);
    const pdf = (z.prilohy || []).filter((p) => /\.pdf$/i.test(p.nazev || ""));
    let nalezeno = 0;
    for (const p of pdf) {
      const nazev = String(p.nazev);
      const vNazvu = FAKTURA_SOUBOR.test(nazev);
      if (NENI_DOKLAD.test(nazev) && !vNazvu) continue;
      if (PREPOSLANO.test(String(z.od_email || "")) || (!vNazvu && !jeFaktura)) {
        if (!NENI_DOKLAD.test(predmet) && !jizOdeslane.has(klicSouboru(nazev, p.velikost))) zkontrolovat.push({ zprava_id: z.id, datum: String(z.datum).slice(0, 10), od: z.od_jmeno || z.od_email, predmet, nazev });
        continue;
      }
      nalezeno++;
      const klic = klicSouboru(nazev, p.velikost);
      if (jizOdeslane.has(klic) || videno.has(klic)) continue;
      videno.add(klic);
      const d = { klic, zprava_id: z.id, datum: String(z.datum).slice(0, 10), od: odesilatel(z), od_email: z.od_email, predmet, nazev, cesta: p.cesta, velikost: Number(p.velikost) || 0 };
      (ZALOHA.test(nazev) || ZALOHA.test(predmet) ? zalohy : doklady).push(d);
    }
    if (jeFaktura && !nalezeno && !PREPOSLANO.test(String(z.od_email || ""))) zkontrolovat.push({ zprava_id: z.id, datum: String(z.datum).slice(0, 10), od: z.od_jmeno || z.od_email, predmet });
  }
  return { doklady, zalohy, zkontrolovat };
}

// Vydané faktury do balíku: vystavené do konce měsíce a účetní je ještě nedostala.
// Chytí i fakturu založenou po uzávěrce s datem v minulém měsíci (např. 202600063).
// Rozhoduje dřívější z dat vystavení a plnění: práce hotová v prosinci a fakturovaná 3. ledna patří do prosince.
const obdobi = (f) => (!f.is_deposit && f.duzp && String(f.duzp) < String(f.issued) ? String(f.duzp) : String(f.issued));
export const vyberVydane = (faktury, doo, odKdy, jizOdeslaneId = new Set()) => faktury.filter((f) =>
  (f.invoice_type || "vydaná") === "vydaná" && obdobi(f) <= doo && String(f.issued) >= odKdy && !jizOdeslaneId.has(f.id));
