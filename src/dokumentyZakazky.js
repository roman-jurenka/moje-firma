// ─── Dokumenty zakázky: návrh smlouvy o dílo, předávací protokol, dodatek ─────
// Vyplní se z dat zakázky (firma, zákazník, místo, technické údaje, cena
// z nabídky) a stáhnou jako Word (.doc) — dají se před podpisem upravit.
// Text je obecný vzor; místa „…………“ se doplňují ručně. Znění smluv je
// vhodné nechat zkontrolovat, případně ho tady upravit na firemní verzi.

import { zeVsechStrech } from "./strechyFve.js";
import { COMPANY, COMPANY_ACCOUNT_DISPLAY } from "./invoicingUtils.js";
import { znackyProhlaseni } from "./protokolProhlaseni.js";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const kc = (n) => `${Math.round(Number(n) || 0).toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} Kč`;
const MEZERA = "………………………";
const hod = (v) => (v ? esc(v) : MEZERA);

function obal(titulek, telo) {
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${esc(titulek)}</title>
<style>
  @page { size: 21cm 29.7cm; margin: 2cm; }
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; line-height: 1.15; }
  p { margin: 0 0 5pt; }
  h1 { font-size: 16pt; text-align: center; margin: 0 0 4pt; }
  .pod { text-align: center; font-size: 10pt; color: #444; margin-bottom: 14pt; }
  .navrh { border: 1px solid #d97706; background: #fffbeb; color: #92400e; padding: 6pt; font-size: 9pt; margin-bottom: 12pt; }
  h2 { font-size: 12pt; margin: 12pt 0 3pt; }
  table { border-collapse: collapse; width: 100%; }
  td, th { border: 1px solid #999; padding: 4pt 6pt; vertical-align: top; font-size: 10.5pt; }
  th { background: #f1f5f9; text-align: left; }
  .bez td { border: none; padding: 2pt 0; }
  .podpisy td { border: none; padding-top: 40pt; width: 50%; }
  .cara { border-top: 1px solid #000; padding-top: 3pt; text-align: center; }
</style></head><body>${telo}</body></html>`;
}

function strany(d) {
  const z = d.zakaznik || {};
  return `<table class="bez">
<tr><td style="width:50%"><b>Zhotovitel:</b><br>${esc(COMPANY.name)}<br>${esc(COMPANY.addressLine)}, ${esc(COMPANY.city)}<br>
IČO: ${esc(COMPANY.ico)}, DIČ: ${esc(COMPANY.dic)}<br>Bankovní účet: ${esc(COMPANY_ACCOUNT_DISPLAY)}<br>
Zastoupený: ${hod(d.zastupce)}</td>
<td><b>Objednatel:</b><br>${hod(z.name)}${z.company ? `<br>${esc(z.company)}` : ""}<br>Adresa: ${hod(z.address)}<br>
Datum narození / IČO: ${MEZERA}<br>Telefon: ${hod(z.phone)}<br>E-mail: ${hod(z.email)}</td></tr></table>`;
}

function technicke(d) {
  const u = d.udaje || {};
  return `<table><tr><th style="width:40%">EAN odběrného místa</th><td>${hod(u.ean)}</td></tr>
<tr><th>Hlavní jistič</th><td>${u.jistic_a ? `${esc(u.jistic_a)} A` : MEZERA}</td></tr>
<tr><th>Počet fází</th><td>${u.faze ? `${esc(u.faze)}f` : MEZERA}</td></tr></table>`;
}

function podpisy(d) {
  return `<p>V ${MEZERA} dne ${hod(d.datum)}</p>
<table class="podpisy"><tr><td><div class="cara">za zhotovitele<br>${esc(COMPANY.name)}</div></td>
<td><div class="cara">objednatel<br>${hod(d.zakaznik?.name)}</div></td></tr></table>`;
}

// Hlavní komponenty z nabídky (d.specifikace, řádky oddělené \n).
function komponenty(d) {
  if (!d.specifikace) return "";
  return `<p><b>Hlavní komponenty systému:</b><br>${esc(d.specifikace).replace(/\n/g, "<br>")}</p>`;
}

const NAVRH = `<div class="navrh"><b>NÁVRH</b> — před podpisem zkontrolujte a doplňte vyznačená místa (……). Tento řádek před tiskem smažte.</div>`;

// ── Smlouva o dílo (návrh) ──
export function htmlSmlouvy(d) {
  const cena = d.cena || {};
  const dph = Number(cena.dphPct ?? 21);
  const bez = Math.round(Number(cena.bezDph) || 0);
  const sDph = Math.round(bez * (1 + dph / 100));
  const telo = `${NAVRH}
<h1>SMLOUVA O DÍLO</h1>
<div class="pod">č. ${hod(d.cisloZakazky)} · uzavřená podle § 2586 a násl. zákona č. 89/2012 Sb., občanský zákoník</div>

<h2>Čl. I — Smluvní strany</h2>
${strany(d)}

<h2>Čl. II — Předmět díla</h2>
<p>1. Zhotovitel se zavazuje provést pro objednatele dílo: <b>${hod(d.predmet)}</b> (dále jen „dílo“) na adrese <b>${hod(d.misto)}</b>.</p>
<p>2. Rozsah díla je dán cenovou nabídkou zhotovitele ${d.nabidka?.cislo ? `č. <b>${esc(d.nabidka.cislo)}</b>` : MEZERA}, která je přílohou č. 1 a nedílnou součástí této smlouvy.</p>
${komponenty(d)}
<p>3. Technické údaje odběrného místa:</p>
${technicke(d)}
<p>4. Součástí díla nejsou práce a dodávky, které nejsou uvedené v nabídce; ty lze sjednat písemným dodatkem k této smlouvě.</p>

<h2>Čl. III — Doba plnění</h2>
<p>1. Zhotovitel zahájí provádění díla nejpozději dne ${MEZERA} a dílo dokončí nejpozději dne ${MEZERA}.</p>
<p>2. Termín se přiměřeně prodlužuje o dobu, po kterou zhotovitel nemohl dílo provádět z důvodů na straně objednatele, nepříznivého počasí, dodavatelů materiálu nebo provozovatele distribuční soustavy.</p>

<h2>Čl. IV — Cena díla</h2>
<table><tr><th style="width:40%">Cena bez DPH</th><td>${bez ? kc(bez) : MEZERA}</td></tr>
<tr><th>DPH ${dph} %</th><td>${bez ? kc(sDph - bez) : MEZERA}</td></tr>
<tr><th>Cena celkem včetně DPH</th><td><b>${bez ? kc(sDph) : MEZERA}</b></td></tr></table>
<p>Cena je sjednána dohodou jako cena pevná pro rozsah díla podle čl. II. Změnu ceny lze sjednat pouze písemným dodatkem.</p>

<h2>Čl. V — Platební podmínky</h2>
<p>1. Objednatel uhradí zálohu ve výši ${MEZERA} % ceny díla na základě zálohové faktury před zahájením prací.</p>
<p>2. Zbývající část ceny uhradí objednatel po předání díla na základě faktury se splatností 14 dnů na účet zhotovitele č. ${esc(COMPANY_ACCOUNT_DISPLAY)}.</p>

<h2>Čl. VI — Předání a převzetí díla</h2>
<p>Dílo bude předáno a převzato předávacím protokolem podepsaným oběma stranami. Drobné vady, které nebrání užívání díla, nejsou důvodem k odmítnutí převzetí; zhotovitel je odstraní v dohodnutém termínu.</p>

<h2>Čl. VII — Záruka</h2>
<p>Zhotovitel poskytuje na provedené práce záruku ${MEZERA} měsíců od předání díla. Na dodaný materiál a zařízení platí záruka podle podmínek výrobce.</p>

<h2>Čl. VIII — Ostatní ujednání</h2>
<p>1. Objednatel zajistí zhotoviteli přístup na místo plnění a potřebnou elektrickou energii.</p>
<p>2. Tuto smlouvu lze měnit pouze písemnými dodatky podepsanými oběma stranami.</p>
<p>3. Objednatel souhlasí se zpracováním svých osobních údajů v rozsahu nutném pro plnění této smlouvy.</p>
<p>4. Smlouva je vyhotovena ve dvou stejnopisech, každá strana obdrží jeden. Nabývá platnosti a účinnosti dnem podpisu oběma stranami.</p>
<p>Příloha č. 1: cenová nabídka ${d.nabidka?.cislo ? esc(d.nabidka.cislo) : ""}</p>
${podpisy(d)}`;
  return obal(`Smlouva o dílo ${d.cisloZakazky || ""}`, telo);
}

// ── Plná moc (zákazník zmocňuje firmu k jednání s distributorem, případně
// se stavebním úřadem a SFŽP kvůli dotaci). Rozsah podle podkladů zakázky.
const DISTRIBUTORI = {
  "ČEZ": "ČEZ Distribuce, a. s., IČO 24729035",
  "EG.D": "EG.D, a. s., IČO 28085400",
  "PRE": "PREdistribuce, a. s., IČO 27376516",
};
export function htmlPlneMoci(d) {
  const z = d.zakaznik || {};
  const p = d.podklady || {};
  const o = p.odberne || {};
  const a = p.adresa || {};
  const distributor = DISTRIBUTORI[o.distribuce] || (o.distribuce ? esc(o.distribuce) : `provozovatelem distribuční soustavy ${MEZERA}`);
  const ano = (v) => String(v || "").toLowerCase() === "ano";
  const fv = ["FVE", "FVR", "FVO"].includes(d.typ);
  const body = [
    `jednat jeho jménem s provozovatelem distribuční soustavy — <b>${distributor}</b> — ve věci ${fv ? "připojení výrobny elektřiny (fotovoltaické elektrárny)" : "úprav odběrného místa"}: podávat a podepisovat žádosti o připojení a o změnu rezervovaného příkonu či výkonu, uzavírat a podepisovat smlouvy o připojení, přijímat jejich návrhy, žádat o uvedení výrobny do provozu a výměnu elektroměru, předkládat potřebné dokumenty (revize, instalační dokumenty, protokoly) a přebírat písemnosti`,
    `podávat žádosti a jednat v zákaznickém portálu distributora za odběrné místo uvedené níže`,
  ];
  if (ano(p.fakturace?.stavebni_povoleni)) body.push(`jednat s příslušným stavebním úřadem ve věci povolení či ohlášení stavby souvisejícího s dílem, podávat žádosti a přebírat písemnosti`);
  if (ano(p.dotace?.vyrizeni)) body.push(`jednat se Státním fondem životního prostředí ČR ve věci dotace z programu Nová zelená úsporám (Light) na realizované opatření — podat žádost, doložit podklady a přebírat písemnosti; dotace bude vyplacena na účet zmocnitele`);
  const adresaMista = [a.ulice && `${a.ulice} ${a.cp || ""}`.trim(), a.mesto, a.psc].filter(Boolean).join(", ") || d.misto;
  const telo = `${NAVRH}
<h1>PLNÁ MOC</h1>
<div class="pod">k zastupování ve věci ${fv ? "připojení fotovoltaické elektrárny" : "odběrného místa"}${d.cisloZakazky ? ` · zakázka ${esc(d.cisloZakazky)}` : ""}</div>

<h2>Zmocnitel</h2>
<table class="bez">
<tr><td style="width:40%">Jméno a příjmení / firma:</td><td><b>${hod(z.company || z.name)}</b></td></tr>
<tr><td>Datum narození / IČO:</td><td>${MEZERA}</td></tr>
<tr><td>Trvalé bydliště / sídlo:</td><td>${hod(z.address)}</td></tr>
<tr><td>Telefon, e-mail:</td><td>${[z.phone, z.email].filter(Boolean).map(esc).join(", ") || MEZERA}</td></tr>
</table>

<h2>Zmocněnec</h2>
<table class="bez">
<tr><td style="width:40%">Firma:</td><td><b>${esc(COMPANY.name)}</b></td></tr>
<tr><td>Sídlo:</td><td>${esc(COMPANY.addressLine)}, ${esc(COMPANY.city)}</td></tr>
<tr><td>IČO / DIČ:</td><td>${esc(COMPANY.ico)} / ${esc(COMPANY.dic)}</td></tr>
</table>

<h2>Odběrné místo</h2>
<table>
<tr><th style="width:40%">Adresa odběrného místa</th><td>${hod(adresaMista)}</td></tr>
<tr><th>EAN</th><td>${hod(o.ean || d.udaje?.ean)}</td></tr>
${o.sop ? `<tr><th>Číslo SoP</th><td>${esc(o.sop)}</td></tr>` : ""}
${a.parcela ? `<tr><th>Parcela / katastrální území</th><td>${esc(a.parcela)}${a.nazev_ku ? `, k. ú. ${esc(a.nazev_ku)}` : ""}</td></tr>` : ""}
</table>

<h2>Rozsah zmocnění</h2>
<p>Zmocnitel tímto zmocňuje zmocněnce, aby jej zastupoval a za něj:</p>
${body.map((b, i) => `<p>${i + 1}. ${b}.</p>`).join("")}
<p>Zmocněnec je oprávněn pověřit dalším jednáním svého zaměstnance. Plná moc se uděluje na dobu do dokončení a uvedení díla do provozu, nejdéle však do ${MEZERA}.</p>

<p style="margin-top:14pt">V ${MEZERA} dne ${hod(d.datum)}</p>
<table class="podpisy"><tr><td><div class="cara">zmocnitel<br>${hod(z.company || z.name)}</div></td>
<td><div class="cara">plnou moc přijímám — zmocněnec<br>${esc(COMPANY.name)}</div></td></tr></table>`;
  return obal(`Plná moc ${z.name || ""}`, telo);
}

// ── Předávací protokol ──
export function htmlProtokolu(d) {
  const radky = Array.from({ length: 4 }, () => "<tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>").join("");
  const prohlaseni = znackyProhlaseni(d.protokol), prejimajici = znackyProhlaseni(d.protokol, "prejimajici");
  const telo = `<h1>PŘEDÁVACÍ PROTOKOL</h1>
<div class="pod">k zakázce ${hod(d.cisloZakazky)} · ${hod(d.nazev)}</div>
${strany(d)}

<h2>Předmět předání</h2>
<p>Dílo <b>${hod(d.predmet)}</b> na adrese <b>${hod(d.misto)}</b>, provedené podle smlouvy o dílo č. ${hod(d.cisloZakazky)}${d.nabidka?.cislo ? ` a nabídky č. ${esc(d.nabidka.cislo)}` : ""}.</p>
${d.protokol?.predmet ? `<p><b>Předmět předání:</b> ${esc(d.protokol.predmet)}</p>` : ""}
${komponenty(d)}
${technicke(d)}
${prohlaseni.length ? `<h2>Prohlášení předávajícího</h2>
<ol>${prohlaseni.map((b) => `<li>${b.casti.map((c) => (c.b ? `<b>${esc(c.t)}</b>` : esc(c.t))).join("")}</li>`).join("")}</ol>
<p style="font-size:9pt">* Nehodící se škrtněte</p>` : ""}
${prejimajici.length ? `<h2>Prohlášení přejímajícího</h2>
<ol>${prejimajici.map((b) => `<li>${b.casti.map((c) => (c.b ? `<b>${esc(c.t)}</b>` : esc(c.t))).join("")}</li>`).join("")}</ol>` : ""}
${d.protokol?.zaver ? `<p><b>Předávající a přejímající</b><br>${esc(d.protokol.zaver)}</p>` : ""}

<h2>Instalovaná zařízení</h2>
<table><tr><th>Zařízení / typ</th><th>Výrobní číslo</th><th>Poznámka</th></tr>${radky}</table>

<h2>Předaná dokumentace a seznámení s obsluhou</h2>
<p>☐ Objednatel byl seznámen s obsluhou a bezpečným provozem zařízení.<br>
☐ Návody k obsluze a záruční listy výrobců<br>
☐ Revizní zpráva č. ${MEZERA}<br>
☐ Další: ${MEZERA}</p>

<h2>Zjištěné vady a nedodělky</h2>
<p>${MEZERA}${MEZERA}${MEZERA}<br>${MEZERA}${MEZERA}${MEZERA}</p>
<p>Termín odstranění: ${MEZERA}</p>

<h2>Závěr</h2>
<p>Objednatel dílo přebírá ☐ bez výhrad &nbsp;&nbsp; ☐ s výhradami uvedenými výše.<br>
Dnem podpisu tohoto protokolu začíná běžet záruční doba.</p>
${podpisy(d)}`;
  return obal(`Předávací protokol ${d.cisloZakazky || ""}`, telo);
}

// ── Dodatek ke smlouvě o dílo ──
export function htmlDodatku(d, dod) {
  const puvodni = Math.round(Number(dod.cena_puvodni) || 0);
  const nova = dod.cena_nova !== "" && dod.cena_nova != null ? Math.round(Number(dod.cena_nova)) : null;
  const telo = `${NAVRH}
<h1>DODATEK č. ${esc(dod.cislo)}</h1>
<div class="pod">ke smlouvě o dílo č. ${hod(d.cisloZakazky)} (${hod(d.nazev)})</div>
<h2>Smluvní strany</h2>
${strany(d)}

<h2>Čl. I — Předmět dodatku</h2>
<p>Smluvní strany se dohodly na této změně díla:</p>
<p style="border:1px solid #999; padding:6pt; min-height:60pt">${dod.popis ? esc(dod.popis).replace(/\n/g, "<br>") : MEZERA}</p>
${komponenty(d)}

<h2>Čl. II — Cena díla</h2>
${nova != null && nova !== puvodni ? `<table>
<tr><th style="width:40%">Původní cena bez DPH</th><td>${puvodni ? kc(puvodni) : MEZERA}</td></tr>
<tr><th>Nová cena bez DPH</th><td><b>${kc(nova)}</b></td></tr>
<tr><th>Změna</th><td>${nova - puvodni > 0 ? "+" : ""}${kc(nova - puvodni)}</td></tr></table>
<p>K ceně bude připočtena DPH v zákonné výši.</p>` : "<p>Cena díla se tímto dodatkem nemění.</p>"}

<h2>Čl. III — Doba plnění</h2>
<p>${dod.termin ? `Nový termín dokončení díla: <b>${esc(new Date(dod.termin + "T00:00:00").toLocaleDateString("cs-CZ"))}</b>.` : "Doba plnění se tímto dodatkem nemění."}</p>

<h2>Čl. IV — Závěrečná ustanovení</h2>
<p>Ostatní ujednání smlouvy o dílo zůstávají beze změny. Dodatek je nedílnou součástí smlouvy, je vyhotoven ve dvou stejnopisech a nabývá platnosti dnem podpisu oběma stranami.</p>
${podpisy(d)}`;
  return obal(`Dodatek ${dod.cislo} ${d.cisloZakazky || ""}`, telo);
}

// Specifikace díla z nabídky: u FVE/FVR komponenty z kalkulace („12 ks: Fotovoltaické
// panely …“), jinak sekce nabídky. Řádky oddělené \n (šablona je zalomí).
export function specifikaceZNabidky(data, predmet) {
  const fve = data?.fve;
  const ks = (x) => Number(x?.qty) || 0;
  if (fve) {
    const radky = [];
    // názvy z ceníku občas končí prázdnými závorkami „()“ — do dokumentů bez nich
    const pridat = (x, text) => { if (ks(x) > 0 && x.name) radky.push(`${ks(x)} ks: ${String(text).replace(/\s*\(\s*\)/g, "")}`); };
    zeVsechStrech(fve, "panel").forEach((x) => pridat(x, `Fotovoltaické panely ${x.name}`));
    const konstrukci = zeVsechStrech(fve, "konstrukce").reduce((s, x) => s + x.qty, 0);
    if (konstrukci > 0) radky.push(`${konstrukci} ks: Konstrukce pro uchycení panelů`);
    pridat(fve.stridac, `Střídač ${fve.stridac?.name}`);
    pridat(fve.baterie, `Bateriové úložiště ${fve.baterie?.name}${ks(fve.bms) > 0 ? " + BMS" : ""}`);
    pridat(fve.backup, `Back-up: ${fve.backup?.name}`);
    pridat(fve.wallbox, `Dobíjecí stanice ${fve.wallbox?.name}`);
    pridat(fve.regulace, `Regulace ${fve.regulace?.name}`);
    pridat(fve.bojler, fve.bojler?.name);
    (fve.customRows || []).filter((r) => r.sekce === "material" && r.name && ks(r) > 0).forEach((r) => radky.push(`${ks(r)} ks: ${r.name}`));
    radky.push("1 ks: elektroinstalační práce a materiál");
    return radky.join("\n");
  }
  const sekce = (data?.zakaznik?.sekce || []).map((s) => s.nazev).filter(Boolean);
  return sekce.length ? sekce.join("\n") : (predmet || "");
}

// Stáhne HTML jako dokument Wordu (.doc) — Word ho otevře a dá se upravit.
// Vrací { blob, soubor } — volající ho pak uloží i na OneDrive.
export function stahnoutWord(nazev, html, stahnout = true) {
  const blob = new Blob(["﻿", html], { type: "application/msword" });
  const soubor = `${nazev.replace(/[/\\?%*:|"<>]/g, "_").replace(/\s+/g, " ").trim()}.doc`;
  if (!stahnout) return { blob, soubor };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = soubor;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return { blob, soubor };
}

// Počet věcí u zakázky pro odznak na ikoně (fotky + dokumenty evidované v appce).
export function pocetVeSlozce(zak, fotky) {
  const d = zak.dokumenty || {};
  return (fotky || []).length + (d.smlouva ? 1 : 0) + (d.protokol ? 1 : 0) + (d.dodatky || []).length + (zak.naceneni_rea?.excel?.soubor ? 1 : 0);
}
