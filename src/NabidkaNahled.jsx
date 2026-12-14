import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase.js";
import { cenaUkonu, ukonBezCeny, ukonyMajiMaterial, DUVERA, prinosPolozky } from "./nabidkaTexty.js";
import { ulozKonceptNabidky } from "./nabidkaKoncept.js";
import { emailNabidkyJE } from "./emailNabidkyJE.js";
import { emailVariantJE, doplnVariantyDoTextu } from "./emailVarianty.js";
import { textBezZnacek } from "../supabase/functions/posta/format.js";
import { parametryEko, vypocetEko, fmtRoky } from "./navratnost.js";

// ─── Náhled nabídky pro zákazníka (FVE, servis, rozšíření, hromosvody, elektro) ─
// Nabídka se skládá přímo v appce: texty jsou předvyplněné podle typu
// zakázky (nabidkaTexty.js) a dají se upravit kliknutím přímo do náhledu,
// částky se berou z kalkulace, záruky a platební podmínky z výchozích
// hodnot firmy (app_settings, klíč podle typu — klicNastaveni) — u konkrétní
// nabídky se dají přepsat. Úpravy se ukládají do nabídky. Tisk / PDF
// vytiskne přesně to, co je vidět, včetně záhlaví s logem a zápatí.

// Nová FVE má jiné podmínky (platnost, termín, záruky) než servis a menší
// zakázky — proto vlastní sadu výchozích hodnot.
const klicNastaveni = (typ) => (typ === "FVE" || typ === "FVO" ? "nabidky_vychozi_FVE" : "nabidky_vychozi");
const popisNastaveni = (typ) => (typ === "FVE" || typ === "FVO" ? "nabídky nové FVE" : "servis, rozšíření, hromosvody a elektroinstalace");
const FIRMA_EMAIL = "info@jurenkaelektro.cz";
const FIRMA_TELEFON = "+420 702 172 622";
const fmtCas = (iso) => new Date(iso).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });

// Výchozí hodnoty firmy — schválně prázdné, vyplní se jednou v nastavení.
// E-mail do nabídek a šablona e-mailu zákazníkovi — jedna sada pro všechny
// typy nabídek (app_settings, klíč EMAIL_KEY).
const EMAIL_KEY = "nabidky_email";
const VYCHOZI_EMAIL = {
  email: "",
  predmet: "Cenová nabídka č. {cislo} – {popis}",
  text: [
    "Dobrý den,",
    "",
    "děkujeme za Vaši poptávku a čas, který jste nám věnovali. V příloze Vám zasíláme cenovou nabídku č. {cislo} – {popis}, kterou jsme připravili na míru Vašim potřebám a požadavkům.",
    "",
    "Celková cena: {cena}.",
    "Platnost nabídky: do {plati_do}.",
    "",
    "Rozsah prací, platební podmínky a záruky najdete v přiložené nabídce. Pokud byste chtěli cokoliv upravit nebo se na něco zeptat, zavolejte mi prosím na {telefon} nebo odpovězte na tento e-mail. Rád Vám vše vysvětlím.",
    "",
    "Napište mi prosím, jestli chcete nabídku projít spolu po telefonu, nebo Vám rovnou připravím smlouvu.",
    "",
    "S pozdravem",
    "{obchodnik}",
    "Jurenka Elektro s.r.o.",
    "Riegrova 394/17, 779 00 Olomouc",
    "IČ: 19147813",
    "{telefon} · {email}",
    "www.jurenkaelektro.cz",
  ].join("\n"),
};
const ZNACKY_EMAILU = "{cislo} číslo nabídky · {popis} podnadpis nabídky · {zakaznik} · {cena} cena bez DPH a s DPH · {plati_do} · {obchodnik} · {email} · {telefon}";

const PRAZDNE_NASTAVENI = {
  platnost: "",       // počet dní, např. "30" (starší "30 dní" se taky přečte)
  zalohaPct: "",      // např. 50 (0 = bez zálohy)
  zalohaKdy: "",      // např. "před zahájením prací"
  termin: "",         // např. "4 týdnů"
  zarukaMaterial: "", // např. "24 měsíců"
  zarukaPrace: "",    // např. "24 měsíců"
};

const POLE_NASTAVENI = [
  ["platnost", "Platnost nabídky (dní)", "např. 30"],
  ["zalohaPct", "Záloha (%)", "např. 50, 0 = bez zálohy"],
  ["zalohaKdy", "Kdy se platí záloha", "např. před zahájením prací"],
  ["termin", "Termín provedení (do …)", "např. 4 týdnů"],
  ["zarukaMaterial", "Záruka na materiál a komponenty", "např. 24 měsíců"],
  ["zarukaPrace", "Záruka na provedenou práci", "např. 24 měsíců"],
];

const fmtKc = (n) => Math.round(Number(n) || 0).toLocaleString("cs-CZ", { maximumFractionDigits: 2 }) + " Kč";
const fmtDatum = (d) => d.toLocaleDateString("cs-CZ");
// "2026-09-22" → Date v místním čase (bez posunu přes UTC)
const zIso = (iso) => {
  const [r, m, d] = String(iso).split("-").map(Number);
  return r && m && d ? new Date(r, m - 1, d) : null;
};

const CSS = `
.nb-page { width: 210mm; max-width: 100%; margin: 0 auto; background: #fff; color: #1A1A1A; font-family: Calibri, Carlito, "Segoe UI", Arial, sans-serif; font-size: 10.5pt; line-height: 1.45; box-shadow: 0 2px 12px rgba(15,23,42,.15); }
.nb-hlavicka img { display: block; width: 100%; }
.nb-obsah { padding: 4mm 15mm 8mm; }
.nb-paticka { position: relative; height: 22mm; background: url("/nabidka/paticka.png") center / cover no-repeat, linear-gradient(90deg, #0a5aa6, #22a0dc); color: #fff; font-family: Arial, sans-serif; font-size: 8pt; line-height: 1.35; padding: 4mm 15mm; box-sizing: border-box; display: flex; justify-content: space-between; }
.nb-paticka b { font-size: 8.5pt; }
.nb-nadpis { font-size: 20pt; font-weight: 700; color: #16324F; margin: 0 0 1mm; }
.nb-nadpis-maly { font-size: 9pt; font-weight: 700; letter-spacing: 0.12em; color: #B9690F; margin: 0 0 1mm; }
.nb-titul { font-size: 19pt; font-weight: 700; line-height: 1.15; color: #16324F; margin: 0 0 1.5mm; }
.nb-titul em { font-style: normal; color: #1F7A45; }
.nb-celo { display: grid; grid-template-columns: minmax(0, 1fr) 62mm; gap: 7mm; align-items: start; margin: 0 0 4mm; break-inside: avoid; page-break-inside: avoid; }
.nb-celo .nb-titul { font-size: 22pt; }
.nb-celo .nb-podnadpis { border-bottom: 0; padding-bottom: 0; margin-bottom: 2.5mm; }
.nb-celo .nb-meta { margin-bottom: 0; }
.nb-celo-foto { margin: 0; border-radius: 2mm; overflow: hidden; background: #16324F; }
.nb-celo-foto img { display: block; width: 100%; height: 40mm; object-fit: cover; }
.nb-celo-foto figcaption { color: #fff; font-size: 8.5pt; padding: 1mm 3mm; }
.nb-prinos.nb-zelene { margin-bottom: 4mm; }
.nb-prinos.nb-zelene > div { background: #EAF6EE; padding: 2mm 4mm; }
.nb-prinos.nb-zelene b { font-size: 16pt; line-height: 1.2; color: #1F7A45; }
.nb-prinos.nb-zelene span { font-size: 9pt; letter-spacing: 0; color: #36505F; }
.nb-ozvete { display: flex; justify-content: space-between; align-items: center; gap: 6mm; background: #B85C00; color: #fff; border-radius: 2mm; padding: 2.8mm 5mm; margin: 0 0 4mm; line-height: 1.35; break-inside: avoid; page-break-inside: avoid; }
.nb-ozvete b { display: block; font-size: 13pt; }
.nb-ozvete .nb-oz-jmeno { color: #fff; margin: 0; }
.nb-ozvete .nb-oz-kontakt { color: #fff; margin: 0; }
.nb-ozvete-kdo { text-align: right; white-space: nowrap; }
.nb-postup-celo { margin-bottom: 4mm; break-inside: avoid; page-break-inside: avoid; }
.nb-postup-celo .nb-h { margin: 0 0 2mm; }
.nb-postup-celo .nb-kroky { margin-top: 0; }
.nb-postup-celo .nb-krok { width: 31mm; font-size: 8.5pt; line-height: 1.25; }
.nb-postup-celo .nb-krok img { width: 9mm; height: 9mm; margin-bottom: 0.5mm; }
.nb-postup-celo .nb-sipka { width: 5mm; margin-top: 4mm; }
.nb-celo-akce { padding: 1.3mm 4mm; }
.nb-celo-akce br { display: none; }
.nb-celo-akce b { margin-right: 2mm; }
.nb-celo-akce .nb-akce-ikona { font-size: 12pt; }
.nb-coresi { margin: 0 0 3mm; text-align: justify; }
.nb-prinos { display: flex; gap: 3mm; margin: 0 0 4mm; break-inside: avoid; page-break-inside: avoid; }
.nb-prinos > div { flex: 1; background: #F4F8FC; border-radius: 2mm; padding: 2mm 3mm; }
.nb-prinos span { display: block; font-size: 7.5pt; color: #5B6472; letter-spacing: 0.04em; }
.nb-prinos b { display: block; font-size: 13pt; color: #16324F; }
.nb-prinos-pozn { font-size: 7.5pt; color: #94a3b8; margin: -3mm 0 4mm; }
.nb-specB-tab td.nb-specB-prinos { color: #2F6B47; font-size: 9pt; }
.nb-zaruky { display: flex; gap: 4mm; align-items: flex-start; break-inside: avoid; page-break-inside: avoid; }
.nb-zaruky > .nb-tab { flex: 1.6; }
.nb-zaruky > .nb-jistoty { flex: 1; margin: 0; }
.nb-zaruky .nb-tab td { padding: 1.1mm 1.5mm; font-size: 9.5pt; line-height: 1.3; }
.nb-zaruky .nb-tab td.nb-l { width: 46%; }
.nb-jistoty { margin: 2.5mm 0 0; padding: 2.5mm 4mm; background: #F4F8FC; border-radius: 2mm; break-inside: avoid; page-break-inside: avoid; }
.nb-jistoty b { display: block; color: #16324F; font-size: 10.5pt; margin-bottom: 1mm; }
.nb-jistoty ul { margin: 0; padding-left: 5mm; }
.nb-jistoty li { margin: 0.6mm 0; font-size: 9.5pt; }
.nb-krok-hotovo { display: inline-block; margin-top: 1mm; font-size: 7pt; font-weight: 700; color: #fff; background: #2F8F5B; border-radius: 2mm; padding: 0.3mm 1.8mm; }
.nb-podnadpis { font-size: 11pt; color: #5B6472; padding-bottom: 2mm; border-bottom: 2px solid #E08A1E; margin-bottom: 1.5mm; }
.nb-meta { font-size: 9pt; color: #5B6472; margin-bottom: 4mm; }
.nb-p { margin: 0 0 3mm; text-align: justify; }
.nb-poznamka { margin: 0 0 3mm; font-style: italic; }
.nb-oz-jmeno { font-weight: 700; color: #16324F; margin-top: 2mm; }
.nb-oz-kontakt { font-size: 9pt; color: #5B6472; margin-bottom: 5mm; }
.nb-h { font-size: 12pt; font-weight: 700; color: #16324F; border-bottom: 1.5px solid #E08A1E; padding-bottom: 1mm; margin: 5mm 0 2.5mm; break-after: avoid; page-break-after: avoid; }
.nb-h + .nb-tab thead, .nb-h + .nb-p { break-before: avoid; }
.nb-kroky, .nb-dva, .nb-drzet { break-inside: avoid; page-break-inside: avoid; }
.nb-specB { border: 2px solid #16324F; border-radius: 2mm; overflow: hidden; margin: 0 0 4mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.nb-specB .nb-h { display: flex; justify-content: space-between; align-items: center; margin: 0; padding: 2.5mm 4mm; background: #16324F; color: #fff; border-bottom: 3px solid #E08A1E; font-size: 12.5pt; }
.nb-specB-pocet { font-size: 9.5pt; font-weight: 700; color: #16324F; background: #fff; border-radius: 10mm; padding: 0.6mm 3mm; }
.nb-specB-tab th { background: #EEF3F8; padding: 1.8mm 3mm; }
.nb-specB-tab td { padding: 2.4mm 3mm; border-bottom: 1px solid #D9E2EC; vertical-align: middle; }
.nb-specB-tab tbody tr:nth-child(even) td { background: #F7FAFC; }
.nb-specB-tab td.nb-specB-ks, .nb-specB-tab th.nb-specB-ks { width: 20mm; text-align: center; }
.nb-specB-tab td.nb-specB-ks { background: #FFF1DE !important; color: #16324F; font-size: 15pt; font-weight: 800; white-space: nowrap; }
.nb-specB-tab td.nb-specB-ks small { font-size: 8pt; font-weight: 700; color: #8A5A14; }
.nb-specB-tab td.nb-specB-kat { color: #5B6472; width: 30%; font-size: 9.5pt; }
.nb-specB-tab td.nb-specB-nazev { font-weight: 700; color: #16324F; font-size: 11pt; }
.nb-specB-info { display: flex; flex-wrap: wrap; gap: 1mm 7mm; padding: 1.8mm 4mm; background: #FFF8EE; border-bottom: 1px solid #F1D9B5; font-size: 9.5pt; color: #5B6472; }
.nb-specB-info b { color: #16324F; }
.nb-specB-husty .nb-specB-tab td { padding-top: 1.3mm; padding-bottom: 1.3mm; }
.nb-specB-husty .nb-specB-tab td.nb-specB-kat { width: 26%; }
.nb-specB-husty .nb-specB-tab td.nb-specB-ks, .nb-specB-husty .nb-specB-tab th.nb-specB-ks { width: 17mm; }
.nb-stlacit.nb-specB .nb-h { padding-top: 1.6mm; padding-bottom: 1.6mm; font-size: 11.5pt; }
.nb-stlacit .nb-specB-info, .nb-stlacit .nb-specB-pata { padding-top: 1.1mm; padding-bottom: 1.1mm; font-size: 9pt; }
.nb-stlacit .nb-specB-tab th { padding-top: 1mm; padding-bottom: 1mm; }
.nb-stlacit .nb-specB-tab td { padding-top: 0.8mm !important; padding-bottom: 0.8mm !important; }
.nb-stlacit .nb-specB-tab td.nb-specB-nazev { font-size: 10pt !important; }
.nb-stlacit .nb-specB-tab td.nb-specB-ks { font-size: 12pt !important; }
.nb-specB-husty .nb-specB-tab td.nb-specB-ks { font-size: 13pt; }
.nb-specB-husty .nb-specB-tab td.nb-specB-nazev { font-size: 10.5pt; }
.nb-specB-pata { padding: 2mm 4mm; background: #EEF3F8; font-size: 9.5pt; color: #16324F; text-align: right; }
.nb-tab { width: 100%; border-collapse: collapse; }
.nb-tab th { font-size: 8pt; font-weight: 700; color: #5B6472; text-align: left; padding: 1.5mm 1.5mm; border-bottom: 1px solid #D9D9D9; }
.nb-tab td { padding: 2mm 1.5mm; border-bottom: 1px solid #D9D9D9; vertical-align: top; }
.nb-tab tr { break-inside: avoid; page-break-inside: avoid; }
.nb-tab td.nb-l { color: #5B6472; width: 30%; }
.nb-tab td.nb-ks, .nb-tab th.nb-ks { text-align: center; width: 13%; font-weight: 700; }
.nb-tab td.nb-v { font-weight: 700; }
.nb-tab tr.nb-cena td { font-size: 11pt; }
.nb-tab td.nb-kc, .nb-tab th.nb-kc { text-align: right; width: 16%; white-space: nowrap; font-weight: 700; }
.nb-tab tr.nb-soucet td { border-bottom: none; padding-top: 1.2mm; padding-bottom: 1.2mm; }
.nb-tab tr.nb-soucet td.nb-l2 { text-align: right; color: #5B6472; }
.nb-tab tr.nb-soucet-hl td { font-size: 12pt; color: #16324F; border-top: 1.5px solid #16324F; }
.nb-drobne { font-size: 9pt; font-style: italic; color: #5B6472; margin: 2mm 0 0; }
.nb-dva { display: flex; gap: 6mm; }
.nb-dva > div { flex: 1; }
.nb-dva ul { margin: 1mm 0 0; padding: 0; list-style: none; }
.nb-dva li { margin: 0 0 1mm; font-size: 9.5pt; }
.nb-dva li::before { content: "— "; font-weight: 700; }
.nb-zahr li::before { color: #2F8F5B; } .nb-zahr b { color: #2F8F5B; }
.nb-nezahr li::before { color: #C23B3B; } .nb-nezahr b { color: #C23B3B; }
.nb-kroky { display: flex; align-items: flex-start; justify-content: space-between; margin-top: 2mm; }
.nb-krok { width: 29mm; text-align: center; font-size: 9pt; }
.nb-krok img { width: 12mm; height: 12mm; display: block; margin: 0 auto 1mm; }
.nb-krok-cislo { color: #E08A1E; font-weight: 700; font-size: 8pt; }
.nb-sipka { width: 7mm; margin-top: 5.5mm; }
.nb-cenabox { border: 1.5px solid #16324F; border-radius: 2mm; overflow: hidden; margin: 1mm 0 4mm; break-inside: avoid; page-break-inside: avoid; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.nb-cb-hlava { display: flex; justify-content: space-between; align-items: center; gap: 4mm 6mm; flex-wrap: wrap; background: #16324F; color: #fff; padding: 3.5mm 5mm; }
.nb-cb-popis { font-size: 9.5pt; color: #D7E3EE; }
.nb-cb-ceny { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 4mm; white-space: nowrap; }
.nb-cb-puvodni { font-size: 15pt; color: #D7E3EE; text-decoration: line-through; text-decoration-thickness: 2px; text-decoration-color: #FF8A7A; }
.nb-cb-cena { font-size: 23pt; line-height: 1.2; font-weight: 700; }
.nb-cb-cena.mensi { font-size: 16pt; }
.nb-cb-vpravo { text-align: right; margin-left: auto; }
.nb-cb-uspora { font-size: 11pt; font-weight: 700; color: #FFC875; white-space: nowrap; }
.nb-cb-platby { display: flex; border-bottom: 1px solid #D9E1EA; }
.nb-cb-platby > div { flex: 1 1 0; padding: 2.5mm 5mm; font-size: 9pt; color: #5B6472; line-height: 1.4; }
.nb-cb-platby > div + div { border-left: 1px solid #D9E1EA; }
.nb-cb-platby b { display: block; font-size: 13pt; color: #16324F; }
.nb-cb-pata { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0 6mm; background: #F4F8FC; padding: 2mm 5mm; font-size: 9pt; color: #5B6472; line-height: 1.5; }
.nb-krok-ted { display: inline-block; margin-top: 1mm; font-size: 7pt; font-weight: 700; color: #fff; background: #E08A1E; border-radius: 2mm; padding: 0.3mm 1.8mm; }
.nb-krok-dalsi { display: inline-block; margin-top: 1mm; font-size: 7pt; font-weight: 700; color: #16324F; border: 1px solid #16324F; border-radius: 2mm; padding: 0.2mm 1.8mm; }
.nb-vyzva { background: #FFF7EC; border: 1.5px solid #E08A1E; border-radius: 2mm; padding: 2.5mm 5mm; margin-top: 2.5mm; break-inside: avoid; page-break-inside: avoid; }
.nb-vyzva-h { font-size: 12pt; font-weight: 700; color: #16324F; margin-bottom: 1.5mm; }
.nb-vyzva-veta { margin: 1mm 0; padding: 1.3mm 3.5mm; background: #fff; border-left: 3px solid #E08A1E; border-radius: 1mm; font-weight: 700; color: #16324F; font-style: italic; }
.nb-vyzva .nb-p { margin-bottom: 0; line-height: 1.35; }
.nb-duvera { display: flex; gap: 4mm; margin: 0 0 4mm; break-inside: avoid; page-break-inside: avoid; }
.nb-duvera > div { flex: 1; border-top: 2px solid #E08A1E; padding-top: 1.8mm; font-size: 8.5pt; color: #5B6472; line-height: 1.4; }
.nb-duvera b { display: block; font-size: 10pt; color: #16324F; margin-bottom: 0.5mm; }
.nb-duvera b::before { content: "✓ "; color: #E08A1E; }
.nb-chybi { color: #b91c1c; background: #fee2e2; border-radius: 3px; padding: 0 3px; font-weight: 700; font-style: normal; }
[contenteditable="true"] { outline: 1px dashed transparent; border-radius: 3px; cursor: text; transition: outline-color .15s; }
.nb-edit [contenteditable="true"]:hover { outline-color: #93c5fd; }
.nb-edit [contenteditable="true"]:focus { outline: 2px solid #3b82f6; background: #f8fbff; }
[contenteditable="true"]:empty::before { content: attr(data-placeholder); color: #94a3b8; font-style: italic; }
.nb-zastarale { display: block; margin-top: 1mm; font-size: 8.5pt; font-style: normal; color: #b45309; background: #fef3c7; border-radius: 3px; padding: 1mm 2mm; }
.nb-zastarale button { margin-left: 6px; font-size: 8.5pt; color: #0369a1; background: none; border: none; cursor: pointer; padding: 0; text-decoration: underline; }
.nb-reset { margin-left: 6px; font-size: 8pt; color: #0369a1; background: none; border: none; cursor: pointer; padding: 0; font-style: normal; font-weight: 400; }
.nb-eko { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.nb-eko-dlazdice { display: flex; gap: 3mm; margin: 0 0 3mm; }
.nb-eko-dlazdice > div { flex: 1; background: #F4F8FC; border-radius: 2mm; padding: 2.5mm 3mm; text-align: center; }
.nb-eko-dlazdice b { display: block; font-size: 14pt; color: #16324F; line-height: 1.2; }
.nb-eko-dlazdice span { display: block; font-size: 7.5pt; color: #5B6472; }
.nb-eko-dlazdice > div.nb-eko-zisk { background: #E8F5EC; }
.nb-eko-dlazdice > div.nb-eko-zisk b { color: #1F7A45; }
.nb-eko-graf { display: block; width: 100%; height: auto; margin: 0 0 2mm; }
.nb-eko-tab td, .nb-eko-tab th { text-align: right; font-size: 9pt; padding: 1.2mm 1.5mm; }
.nb-eko-tab td:first-child, .nb-eko-tab th:first-child { text-align: left; color: #5B6472; }
.nb-eko-tab td.nb-eko-minus { color: #B42318; }
.nb-eko-tab td.nb-eko-plus { color: #1F7A45; font-weight: 700; }
.nb-eko-uver { margin-top: 3mm; }
.nb-akce { display: flex; gap: 3mm; align-items: center; background: #FFF4E5; border: 1px solid #F1D9B5; border-radius: 2mm; padding: 2mm 4mm; margin: -2mm 0 4mm; font-size: 9.5pt; color: #5B3A0A; line-height: 1.35; break-inside: avoid; page-break-inside: avoid; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.nb-akce-ikona { font-size: 15pt; }
.nb-realizace { break-inside: avoid; page-break-inside: avoid; }
.nb-realizace-foto { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; }
.nb-realizace-foto figure { margin: 0; border: 1px solid #E3E8EE; border-radius: 2mm; overflow: hidden; }
.nb-realizace-foto img { display: block; width: 100%; object-fit: cover; }
.nb-realizace-foto figcaption { display: flex; justify-content: space-between; gap: 2mm; padding: 1.2mm 2.5mm; font-size: 8.5pt; color: #5B6472; }
.nb-realizace-foto figcaption b { color: #16324F; }
.nb-realizace-pata { display: flex; gap: 3mm; margin-top: 3mm; }
.nb-realizace-pata > div { flex: 1; background: #F4F8FC; border-radius: 2mm; padding: 2.5mm 3.5mm; font-size: 9pt; }
.nb-realizace-pata b { display: block; color: #16324F; font-size: 10pt; margin-bottom: 1mm; }
.nb-realizace-pata ul { margin: 0; padding-left: 4.5mm; }
`;

// Ekonomika elektrárny v nabídce: dlaždice, graf kumulované úspory, tabulka po letech,
// případně splátka bezúročného úvěru proti měsíční úspoře.
function BlokEkonomiky({ eko, p, dotaceKc }) {
  const W = 520, H = 170, L = 46, R = 8, T = 12, B = 22;
  const hodnoty = eko.roky.map((r) => r.kum);
  const min = Math.min(-eko.investice, ...hodnoty), max = Math.max(0, ...hodnoty);
  const y = (v) => T + ((max - v) / (max - min || 1)) * (H - T - B);
  const sirka = (W - L - R) / eko.roky.length;
  const tis = (v) => `${Math.round(v / 1000).toLocaleString("cs-CZ")} tis.`;
  const osa = [min, min / 2, 0, max / 2, max].filter((v, i, a) => a.indexOf(v) === i);
  const vybrane = [1, 5, 10, 15, 20, 25, 30].filter((r) => r <= p.roky);
  return (
    <div className="nb-sekce nb-drzet nb-eko">
      <div className="nb-h">Ekonomika elektrárny</div>
      <div className="nb-eko-dlazdice">
        <div><b>{eko.vyroba1.toLocaleString("cs-CZ")} kWh</b><span>odhad roční výroby</span></div>
        <div><b>{fmtKc(eko.uspora1)}</b><span>úspora v prvním roce</span></div>
        <div><b>{fmtRoky(eko.navratnost, p.roky)}</b><span>návratnost investice</span></div>
        <div className="nb-eko-zisk"><b>{eko.zisk >= 0 ? "+" : ""}{fmtKc(eko.zisk)}</b><span>čistý přínos za {p.roky} let</span></div>
      </div>
      <svg className="nb-eko-graf" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Graf kumulované úspory po letech">
        {osa.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#16324F" : "#E2E8F0"} strokeWidth={v === 0 ? 1.2 : 0.6} />
            <text x={L - 4} y={y(v) + 3} fontSize="8" fill="#5B6472" textAnchor="end">{tis(v)}</text>
          </g>
        ))}
        {eko.roky.map((r, i) => {
          const x = L + i * sirka + sirka * 0.15;
          const y0 = y(0), y1 = y(r.kum);
          return <rect key={r.rok} x={x} width={sirka * 0.7} y={Math.min(y0, y1)} height={Math.max(0.8, Math.abs(y1 - y0))} fill={r.kum >= 0 ? "#2F8F5B" : "#E0795B"} rx="1" />;
        })}
        {eko.roky.filter((r) => r.rok === 1 || r.rok % 5 === 0).map((r) => (
          <text key={r.rok} x={L + (r.rok - 0.5) * sirka} y={H - 8} fontSize="8" fill="#5B6472" textAnchor="middle">{r.rok}. rok</text>
        ))}
      </svg>
      <table className="nb-tab nb-eko-tab">
        <thead><tr><th>Rok</th>{vybrane.map((r) => <th key={r}>{r}.</th>)}</tr></thead>
        <tbody>
          <tr><td>Roční úspora</td>{vybrane.map((r) => <td key={r}>{fmtKc(eko.roky[r - 1].uspora)}</td>)}</tr>
          <tr><td>Celkem po odečtení investice</td>{vybrane.map((r) => { const k = eko.roky[r - 1].kum; return <td key={r} className={k >= 0 ? "nb-eko-plus" : "nb-eko-minus"}>{fmtKc(k)}</td>; })}</tr>
        </tbody>
      </table>
      {eko.splatky.length > 0 && (
        <table className="nb-tab nb-eko-tab nb-eko-uver">
          <thead><tr><th>Bezúročný úvěr {fmtKc(eko.uverKc)}</th><th>Splátka / měsíc</th><th>Úspora / měsíc</th><th>Úspora − splátka</th></tr></thead>
          <tbody>
            {eko.splatky.map((s) => {
              const rozdil = eko.usporaMesic1 - s.mesic;
              return <tr key={s.let}><td>splácení {s.let} let</td><td>{fmtKc(s.mesic)}</td><td>{fmtKc(eko.usporaMesic1)}</td><td className={rozdil >= 0 ? "nb-eko-plus" : "nb-eko-minus"}>{rozdil >= 0 ? "+" : ""}{fmtKc(rozdil)}</td></tr>;
            })}
          </tbody>
        </table>
      )}
      <p className="nb-drobne">
        Vstupy výpočtu: výnos {p.vynos.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} kWh/kWp ročně · vlastní spotřeba {p.vlastni} % při ceně elektřiny {p.cena.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} Kč/kWh · přetoky {100 - p.vlastni} % za {p.vykup.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} Kč/kWh · růst cen energií {p.rust.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} % ročně · degradace panelů {p.degradace.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} % ročně · investice {fmtKc(eko.investice)} vč. DPH{dotaceKc > 0 ? " po odečtení dotace" : ""}.
        Výpočet je orientační, nejde o garanci úspor — skutečnost závisí na počasí, spotřebě domácnosti a vývoji cen energií.
      </p>
    </div>
  );
}

// Tisk: nabídka se v tiskovém okně sama rozdělí na stránky A4 (skript
// STRANKOVANI níže) — každá stránka má vlastní záhlaví, zápatí a číslo
// stránky. Nespoléhá na opakování "position: fixed" ani hlavičky tabulky,
// které Safari při tisku neopakuje, takže vypadá stejně v Chrome, Edge,
// Firefoxu i Safari (ověřeno v Chromiu a WebKitu). Velké tabulky se dělí
// po řádcích, malé sekce (.nb-drzet) se přesouvají celé.
const CSS_TISK = `
@page { size: A4; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
@media screen { body { background: #e5e7eb; padding: 8mm 0; } .nb-list { margin: 0 auto 8mm; box-shadow: 0 2px 12px rgba(15,23,42,.2); } }
.nb-list, #nb-zdroj { color: #1A1A1A; font-family: Calibri, Carlito, "Segoe UI", Arial, sans-serif; font-size: 10.5pt; line-height: 1.45; }
.nb-list { position: relative; width: 210mm; height: 296.5mm; overflow: hidden; background: #fff; break-after: page; page-break-after: always; box-sizing: border-box; }
.nb-list:last-child { break-after: auto; page-break-after: auto; }
.nb-list-hlavicka { position: absolute; top: 0; left: 0; width: 210mm; }
.nb-list-hlavicka img { width: 210mm; display: block; }
.nb-list-telo { position: absolute; top: 42mm; bottom: 27mm; left: 0; right: 0; padding: 0 15mm; overflow: hidden; }
.nb-list-paticka { position: absolute; bottom: 0; left: 0; width: 210mm; }
.nb-list-cislo { position: absolute; bottom: 23.5mm; right: 15mm; font-family: Arial, sans-serif; font-size: 7.5pt; color: #94a3b8; }
#nb-zdroj { position: absolute; left: -10000px; top: 0; width: 180mm; }
.nb-no-print, .nb-reset, .nb-zastarale { display: none !important; }
[contenteditable] { outline: none !important; background: none !important; }
[contenteditable]:empty::before { content: ""; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

// Stránkování v tiskovém okně (čistý JS bez knihoven, ES5 kvůli starším
// prohlížečům). Bloky obsahu se skládají na stránky; když se blok nevejde,
// jde na další stránku, tabulka se případně rozdělí po řádcích.
const STRANKOVANI = `function nbStrankuj(tisk){
  var zdroj=document.getElementById('nb-zdroj'), stranky=document.getElementById('nb-stranky');
  var paticka=document.getElementById('nb-paticka').innerHTML, telo;
  function novaStrana(){
    var s=document.createElement('div'); s.className='nb-list';
    s.innerHTML='<div class="nb-list-hlavicka"><img src="nabidka/hlavicka.png" alt=""></div><div class="nb-list-telo"></div><div class="nb-list-paticka">'+paticka+'</div>';
    stranky.appendChild(s); telo=s.querySelector('.nb-list-telo');
  }
  function preteka(){ return telo.scrollHeight > telo.clientHeight + 1; }
  function tbody(el){ return el.querySelector ? el.querySelector('table.nb-tab > tbody') : null; }
  function rozdel(el){
    var tb=tbody(el), tab=tb.parentNode, radky=[], za=[], i;
    while(tb.firstChild){ radky.push(tb.removeChild(tb.firstChild)); }
    while(tab.nextSibling){ za.push(tab.parentNode.removeChild(tab.nextSibling)); }
    var sablona=el.cloneNode(true), h=sablona.querySelector('.nb-h'); if(h){ h.parentNode.removeChild(h); }
    var kus=el; telo.appendChild(kus);
    for(i=0;i<radky.length;i++){
      tb.appendChild(radky[i]);
      if(!preteka()) continue;
      tb.removeChild(radky[i]);
      var sam=telo.children.length===1;
      if(!tb.children.length && sam){ tb.appendChild(radky[i]); continue; }
      if(!tb.children.length){ telo.removeChild(kus); novaStrana(); telo.appendChild(kus); i--; continue; }
      novaStrana(); kus=sablona.cloneNode(true); tb=tbody(kus); telo.appendChild(kus); i--;
    }
    for(i=0;i<za.length;i++){ kus.appendChild(za[i]); }
    if(za.length && preteka()){
      var obal=document.createElement('div');
      for(i=0;i<za.length;i++){ obal.appendChild(kus.removeChild(za[i])); }
      novaStrana(); telo.appendChild(obal);
    }
  }
  function pridej(el){
    telo.appendChild(el);
    if(!preteka()) return;
    telo.removeChild(el);
    var tb=tbody(el), drzet=el.className && String(el.className).indexOf('nb-drzet')>=0;
    if(tb && tb.children.length>1 && !drzet){ rozdel(el); return; }
    if(drzet && telo.children.length && el.className.indexOf('nb-spec')>=0){
      el.className+=' nb-stlacit'; telo.appendChild(el);
      if(!preteka()) return;
      telo.removeChild(el); el.className=el.className.replace(' nb-stlacit','');
    }
    if(telo.children.length){ novaStrana(); }
    telo.appendChild(el);
    if(preteka() && tb && tb.children.length>1){ telo.removeChild(el); rozdel(el); }
  }
  novaStrana();
  var bloky=[], n;
  while(zdroj.firstChild){ n=zdroj.removeChild(zdroj.firstChild); if(n.nodeType===1) bloky.push(n); }
  for(var i=0;i<bloky.length;i++){ pridej(bloky[i]); }
  zdroj.parentNode.removeChild(zdroj);
  var listy=stranky.children;
  for(i=0;i<listy.length;i++){
    var c=document.createElement('div'); c.className='nb-list-cislo'; c.textContent='Strana '+(i+1)+' / '+listy.length; listy[i].appendChild(c);
  }
  if(tisk){ setTimeout(function(){ window.print(); }, 200); }
}`;

// Text, který jde přepsat kliknutím přímo v náhledu. Prázdná hodnota =
// použije se předvyplněný text; "↺ původní" vrátí předvyplnění.
function Upravitelne({ hodnota, vychozi, zaklad, onZmena, className, placeholder, zvyraznit = "" }) {
  const text = hodnota ?? vychozi ?? "";
  // ručně upravený text vznikl z jiného předvyplnění (např. se mezitím
  // změnily úkony nebo přidávané komponenty) → může už nesedět
  const zastarale = hodnota !== undefined && zaklad !== undefined && vychozi !== undefined && zaklad !== vychozi;
  return (
    <div className={className}>
      <span
        key={text}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onBlur={(e) => {
          const t = e.currentTarget.innerText.replace(/\s+\n/g, "\n").trim();
          if (t !== text) onZmena(t === (vychozi ?? "") ? undefined : t);
        }}
      >{zvyraznit && text.includes(zvyraznit) ? <>{text.slice(0, text.indexOf(zvyraznit))}<em>{zvyraznit}</em>{text.slice(text.indexOf(zvyraznit) + zvyraznit.length)}</> : text}</span>
      {hodnota !== undefined && hodnota !== vychozi && vychozi !== undefined && (
        <button className="nb-reset" title="Vrátit předvyplněný text" onClick={() => onZmena(undefined)}>↺ původní</button>
      )}
      {zastarale && (
        <span className="nb-zastarale">
          ⚠️ Od tvé úpravy se změnil obsah nabídky (úkony, komponenty…) — zkontroluj, jestli text pořád sedí.
          <button onClick={() => onZmena(undefined)}>Použít nový předvyplněný text</button>
        </span>
      )}
    </div>
  );
}

// Ukázky naší práce v nabídce FVE (fotky v public/nabidka/realizace, bez čísel popisných)
const REALIZACE = [
  { foto: "/nabidka/realizace/rovna-strecha.jpg", alt: "Panely na rovné střeše", misto: "Senorady", popis: "rovná střecha · 12 panelů", h: "38mm", pos: "center 70%" },
  { foto: "/nabidka/realizace/sikma-strecha.jpg", alt: "Panely na šikmé střeše", misto: "Bystřice pod Lopeníkem", popis: "šikmá střecha · 5 panelů", h: "38mm", pos: "center 55%" },
  { foto: "/nabidka/realizace/stridac-baterie.jpg", alt: "Střídač Goodwe s baterií", misto: "Senorady", popis: "střídač Goodwe + baterie", h: "62mm", pos: "center 82%" },
  { foto: "/nabidka/realizace/ohrev-vody.jpg", alt: "Ohřev vody A-Z Water Inverter", misto: "Bystřice pod Lopeníkem", popis: "ohřev vody · A-Z Water Inverter", h: "62mm", pos: "center 50%" },
];
const ODBORNOST = [
  "Více než 6 let zkušeností s elektroinstalacemi",
  "Certifikace Elektromontér fotovoltaických systémů (26-014-H)",
  "Certifikace Montér dobíjecích stanic pro elektromobily (26-036-H)",
];

// Fotka vlastní realizace na první stranu podle typu zakázky a střechy
const fotkaNaCelo = (typ, specRadky) => {
  if (typ === "FVO") return REALIZACE[3];
  return (specRadky || []).some((r) => /konstrukce/i.test(r.label) && /rovn/i.test(r.hodnota || "")) ? REALIZACE[0] : REALIZACE[1];
};
// „10 let (dle technického listu)“ → „10 let“
const jenLeta = (v) => String(v || "").match(/\d+\s*(let|roky|rok|r\.)/i)?.[0] || "";

const Chybi = ({ co }) => <span className="nb-chybi">doplnit: {co}</span>;

export default function NabidkaNahled({
  texty, ukony, onUkonyChange, cenaSDph, cenaBezDph, dphPct, zahrnuto, nezahrnuto, seznamNoveFve,
  upravy, onUpravy, customerName, adresa, cisloNabidky, vystaveno, oz, isAdmin, onSave, S,
  odeslane, onOdeslano,
  chybiPripojeni,
  typ,                 // typ zakázky (FVE/SRV/FVR/HRM/ELK) — podle něj se berou výchozí hodnoty
  dotace = 0,          // Kč s DPH, o které se cena díla sníží dotací (jen FVE/FVR s dotací)
  poznamkaVychozi = "", // předvyplněná poznámka (u HRM/ELK poznámka k nabídce)
  upozorneni = [],     // další chybějící údaje od volající stránky
  customerEmail = "",  // e-mail zákazníka — předvyplní se do "Komu" v e-mailu
  sleva = null,        // dodatečná sleva (vypocetSlevy) — cenaBezDph/cenaSDph jsou už po slevě
  vykonKwp = 0,        // FVE: instalovaný výkon (pro výpočet návratnosti)
  bateriKwh = 0,       // FVE: kapacita baterií
  datasheety = [],     // technické listy položek sestavy (datasheety.js)
  datasheetyNacteno = true,
  autoKoncept = false, // Nabídka z hovoru: po načtení rovnou uložit e-mail do Rozepsaných
  onAutoKoncept,
  onOtevritPostu,
  quoteId = null,      // která nabídka je otevřená (při přepnutí varianty se zavře rozepsaný e-mail)
  verze = 1,           // číslo varianty (verze) této nabídky
  varianty = [],       // další uložené varianty: { id, verze, cislo, status, ulozenaCena }
  renderVarianta,      // (id, onVystup) → skrytý náhled jiné varianty; podklady vrátí přes onVystup
  onNovaVarianta,
  onVystup,            // tenhle náhled je skrytý a jen předává podklady jinému náhledu
}) {
  const nastaveniKlic = klicNastaveni(typ);
  const [nastaveni, setNastaveni] = useState(PRAZDNE_NASTAVENI);
  const [nastaveniNacteno, setNastaveniNacteno] = useState(false);
  const [nastaveniOtevreno, setNastaveniOtevreno] = useState(false);
  const [nastaveniForm, setNastaveniForm] = useState(PRAZDNE_NASTAVENI);
  const [ukladamNastaveni, setUkladamNastaveni] = useState(false);
  const stranka = useRef(null);

  useEffect(() => {
    let zruseno = false;
    supabase.from("app_settings").select("value").eq("key", nastaveniKlic).maybeSingle().then(({ data, error }) => {
      if (zruseno) return;
      if (error) console.error("Nepodařilo se načíst výchozí hodnoty nabídek:", error.message);
      const hodnoty = { ...PRAZDNE_NASTAVENI, ...(data?.value || {}) };
      setNastaveni(hodnoty);
      setNastaveniForm(hodnoty);
      setNastaveniNacteno(true);
    });
    return () => { zruseno = true; };
  }, [nastaveniKlic]);

  const [emailNastaveni, setEmailNastaveni] = useState(VYCHOZI_EMAIL);
  const [emailForm, setEmailForm] = useState(VYCHOZI_EMAIL);
  const [emailNacteno, setEmailNacteno] = useState(false);
  useEffect(() => {
    let zruseno = false;
    supabase.from("app_settings").select("value").eq("key", EMAIL_KEY).maybeSingle().then(({ data }) => {
      if (zruseno) return;
      const v = { ...VYCHOZI_EMAIL, ...Object.fromEntries(Object.entries(data?.value || {}).filter(([, x]) => String(x ?? "").trim() !== "")) };
      setEmailNastaveni(v);
      setEmailForm(v);
      setEmailNacteno(true);
    });
    return () => { zruseno = true; };
  }, []);

  const ulozNastaveni = async () => {
    setUkladamNastaveni(true);
    const { error: e1 } = await supabase.from("app_settings").upsert({ key: nastaveniKlic, value: nastaveniForm, updated_at: new Date().toISOString() });
    const { error: e2 } = await supabase.from("app_settings").upsert({ key: EMAIL_KEY, value: emailForm, updated_at: new Date().toISOString() });
    const error = e1 || e2;
    if (!error) setEmailNastaveni({ ...VYCHOZI_EMAIL, ...Object.fromEntries(Object.entries(emailForm).filter(([, x]) => String(x ?? "").trim() !== "")) });
    setUkladamNastaveni(false);
    if (error) { alert("Výchozí hodnoty se nepodařilo uložit: " + error.message); return; }
    setNastaveni(nastaveniForm);
    setNastaveniOtevreno(false);
  };

  const u = upravy || {};
  const nastav = (patch) => onUpravy({ ...u, ...patch });
  // úprava textu si uloží i předvyplnění, ze kterého vznikla (klíč_zaklad)
  const upravText = (k, vychozi) => (v) => nastav({ [k]: v, [`${k}_zaklad`]: v === undefined ? undefined : vychozi });

  // Kontakt obchodníka: e-mail a telefon z jeho zaměstnanecké karty, jinak firemní.
  const [kontaktOz, setKontaktOz] = useState(null);
  useEffect(() => {
    if (!oz.employeeId) return undefined;
    let zruseno = false;
    supabase.from("employees").select("email, phone").eq("id", oz.employeeId).maybeSingle()
      .then(({ data }) => { if (!zruseno) setKontaktOz(data || {}); });
    return () => { zruseno = true; };
  }, [oz.employeeId]);
  // V nabídkách je vždy firemní e-mail (jiný jde nastavit ve výchozích hodnotách nebo u nabídky).
  const ozEmailVychozi = (emailNastaveni.email || FIRMA_EMAIL).trim();
  const ozTelefonVychozi = (kontaktOz?.phone || oz.telefon || FIRMA_TELEFON).trim();
  // U konkrétní nabídky jde kontakt přepsat (např. nabídka za kolegu);
  // prázdné pole = kontakt z karty zaměstnance, případně firemní.
  const ozJmeno = String(u.ozJmeno ?? "").trim() || oz.jmeno || "";
  const ozEmail = String(u.ozEmail ?? "").trim() || ozEmailVychozi;
  const ozTelefon = String(u.ozTelefon ?? "").trim() || ozTelefonVychozi;
  // hodnota pro tuto nabídku: vlastní úprava, jinak výchozí z nastavení
  const hodnota = (k) => {
    const v = u[k];
    return v !== undefined && v !== "" ? v : nastaveni[k];
  };

  const platnost = String(hodnota("platnost") ?? "").trim();
  // Datum vystavení = kdy nabídka dostala číslo (první uložení); do té doby
  // dnešek. Platnost jako konkrétní datum, když je zadaná počtem dní.
  const datumVystaveni = zIso(vystaveno) || new Date();
  const platnostDni = parseInt(platnost, 10);
  const platiDo = Number.isFinite(platnostDni) && platnostDni > 0
    ? new Date(datumVystaveni.getFullYear(), datumVystaveni.getMonth(), datumVystaveni.getDate() + platnostDni)
    : null;
  const adresaInstalace = String(adresa ?? "").trim();
  const zalohaRaw = hodnota("zalohaPct");
  const zalohaZadana = zalohaRaw !== "" && zalohaRaw != null && !Number.isNaN(Number(zalohaRaw));
  const zalohaPct = zalohaZadana ? Math.min(100, Math.max(0, Number(zalohaRaw))) : null;
  const zalohaKdy = String(hodnota("zalohaKdy") ?? "").trim();
  const termin = String(hodnota("termin") ?? "").trim();
  const zarukaMaterial = String(hodnota("zarukaMaterial") ?? "").trim();
  // u servisu jen s revizí / diagnostikou / čištěním se nic nedodává
  const maMaterial = texty.maMaterial ?? (texty.maUkony ? ukonyMajiMaterial(ukony) : true);
  const dotaceKc = Math.max(0, Math.round(Number(dotace) || 0));
  // Ekonomika FVE (výroba, úspora, návratnost) — z výkonu a ceny po dotaci
  const maEko = (typ === "FVE" || typ === "FVR") && vykonKwp > 0;
  const ekoP = parametryEko(u.eko || {}, bateriKwh > 0);
  const eko = maEko ? vypocetEko(ekoP, vykonKwp, cenaSDph - dotaceKc) : null;
  const ekoVNabidce = !!eko && ekoP.zapnuto;
  const nastavEko = (patch) => nastav({ eko: { ...(u.eko || {}), ...patch } });
  const duvera = texty.duvera || DUVERA;
  const doplatekKdy = texty.doplatekKdy || "po dokončení prací a otestování funkčnosti";
  const zarukyNavic = texty.zarukyNavic || [];
  // výzva k přijetí nabídky (bod 6) — předvyplněná z kontaktu OZ a čísla nabídky
  // (podle Mistra Nabídek: jeden jasný krok, hotová věta pro zákazníka a poctivý důvod, proč do data)
  // Výzva ve třech částech (Mistr Nabídek): úvod → hotová věta pro zákazníka
  // na samostatném řádku → telefon, co bude dál a do kdy platí cena. Bez podpisu
  // — zákazník odpoví e-mailem, smlouvu dostane k prostudování.
  const vyzvaUvodVychozi = [
    String(u.hovor ?? "").trim() ? `Nabídku si v klidu projděte — ${String(u.hovor).trim()} Vám zavolám a projdeme spolu případné dotazy.` : "",
    `Pokud Vám navržené řešení vyhovuje, stačí odpovědět na e-mail${ozEmail ? ` ${ozEmail}` : ""}, třeba takto:`,
  ].filter(Boolean).join(" ");
  const vyzvaVeta = `„Dobrý den, máme zájem pokračovat s nabídkou${cisloNabidky ? ` č. ${cisloNabidky}` : ""}. Prosíme o zaslání smlouvy k prostudování.“`;
  const vyzvaZaverVychozi = [
    ozTelefon ? `Nebo nám zavolejte na ${ozTelefon}.` : "",
    "Smlouvu Vám pošleme a domluvíme termín.",
    platiDo ? `Cenu ${fmtKc(cenaSDph)} vč. DPH držíme do ${fmtDatum(platiDo)}, potom je potřeba znovu ověřit ceny komponent a volný termín.` : "",
  ].filter(Boolean).join(" ");
  const zarukaPrace = String(hodnota("zarukaPrace") ?? "").trim();
  const zalohaKc = zalohaPct != null ? Math.round((cenaSDph * zalohaPct) / 100) : 0;
  const doplatekKc = cenaSDph - zalohaKc;
  // FullBack zálohuje celý dům, u ostatních back-upů se okruhy musí vypsat
  const zalohaVychozi = (texty.specRadky || []).some((r) => /FullBack/.test(r.hodnota || "")) ? "celý dům" : "";
  const zalohaOkruhy = String(u.zalohaOkruhy ?? "").trim() || zalohaVychozi;

  const chybejici = [
    !cisloNabidky && "číslo nabídky (přidělí se při uložení — klikni na Uložit)",
    !adresaInstalace && "adresa instalace (vyplň v kalkulaci nebo u zákazníka)",
    !platnost && "platnost nabídky",
    sleva?.platiDo && zIso(sleva.platiDo) < new Date(new Date().setHours(0, 0, 0, 0)) && "platné datum slevy (Sleva platí do už prošlo)",
    zalohaPct == null && "výše zálohy",
    zalohaPct > 0 && !zalohaKdy && "kdy se platí záloha",
    !termin && "termín provedení",
    maMaterial && !zarukaMaterial && "záruka na materiál",
    !zarukaPrace && "záruka na práci",
    (texty.specRadky || []).some((r) => /back.?up|zálo/i.test(r.label)) && !zalohaOkruhy && "které okruhy back-up zálohuje (pole Zálohované okruhy)",
    texty.maUkony && !(ukony || []).some((x) => (x.nazev || "").trim()) && (texty.ukonyChybi || "úkony servisu"),
    texty.maUkony && (ukony || []).some(ukonBezCeny) && (texty.ukonBezCenyText || "cena u některého úkonu"),
    seznamNoveFve && "„Co je v ceně“ má položky pro novou instalaci FVE (oprav v kalkulaci)",
    chybiPripojeni && "jestli je v ceně změna připojení u distributora (vyber v kalkulaci)",
    ...upozorneni,
  ].filter(Boolean);

  // Celá nabídka jako samostatné HTML (stejné pro tisk i pro uloženou kopii).
  const sestavHtml = (sTiskem) => {
    const el = stranka.current;
    if (!el) return null;
    const obsah = el.querySelector(".nb-obsah").innerHTML;
    const paticka = el.querySelector(".nb-paticka").outerHTML;
    const origin = window.location.origin;
    // Bez skriptu by uložená kopie po otevření nebyla rozdělená na stránky,
    // proto se stránkování spouští vždy; tisk jen když sTiskem.
    const html = `<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><title>${cisloNabidky ? cisloNabidky + " – " : ""}${texty.nadpis} – ${customerName || ""}</title>
      <base href="${origin}/"><style>${CSS}${CSS_TISK}</style></head><body>
      <div id="nb-zdroj" class="nb-obsah">${obsah}</div>
      <div id="nb-paticka" style="display:none">${paticka}</div>
      <div id="nb-stranky"></div>
      <script>${STRANKOVANI}
      window.onload=function(){ var go=function(){ nbStrankuj(${sTiskem ? "true" : "false"}); };
        if(document.fonts && document.fonts.ready){ document.fonts.ready.then(go, go); } else { go(); } };</script></body></html>`;
    return html;
  };

  const otevritOkno = (html) => {
    const w = window.open("", "_blank");
    if (!w) { alert("Prohlížeč zablokoval nové okno — povol prosím vyskakovací okna pro tuto stránku."); return; }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  const tisk = () => {
    if (chybejici.length && !window.confirm(`V nabídce chybí: ${chybejici.join(", ")}.\n\nVytisknout i tak?`)) return;
    const html = sestavHtml(true);
    if (!html) return;
    const w = window.open("", "_blank");
    if (!w) { alert("Prohlížeč zablokoval nové okno pro tisk — povol prosím vyskakovací okna pro tuto stránku."); return; }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  // Evidence odeslání: kopie přesně toho, co zákazník dostal, + stav Odesláno.
  const [odesilam, setOdesilam] = useState(false);
  const oznacitOdeslano = async () => {
    if (!cisloNabidky) { alert("Nabídka ještě nemá číslo — nejdřív ji ulož (💾 Uložit)."); return; }
    if (chybejici.length && !window.confirm(`V nabídce chybí: ${chybejici.join(", ")}.\n\nOznačit jako odeslanou i tak?`)) return;
    if (!window.confirm(`Označit ${poslat.length ? `varianty ${[{ verze, cislo: cisloNabidky }, ...poslat].sort((a, b) => a.verze - b.verze).map((v) => v.cislo || v.verze).join(", ")} jako odeslané` : `nabídku ${cisloNabidky} jako odeslanou`} zákazníkovi?\n\nUloží se přesná kopie toho, co teď vidíš, a stav nabídky se přepne na „Odesláno“.`)) return;
    if (!variantyHotove) { alert("Varianty se ještě načítají, zkus to za chvilku."); return; }
    const html = sestavHtml(false);
    if (!html) return;
    setOdesilam(true);
    try {
      await onOdeslano({ html, cena: cenaSDph, dalsi: dalsiVarianty().map((v) => ({ id: v.id, html: v.html, cena: v.cena })) });
    } finally {
      setOdesilam(false);
    }
  };
  const zobrazitOdeslanou = async (id) => {
    const { data, error } = await supabase.from("nabidky_odeslane").select("html").eq("id", id).maybeSingle();
    if (error || !data) { alert("Kopii se nepodařilo načíst: " + (error?.message || "nenalezeno")); return; }
    otevritOkno(data.html);
  };

  // E-mail zákazníkovi: předvyplní se ze šablony, před odesláním jde upravit.
  const BEZ_CISLA = "(číslo se přidělí při uložení)";
  const [email, setEmail] = useState(null); // { komu, predmet, text } — null = zavřeno
  const doplnitEmail = (sablona) => {
    const cenaText = (dotaceKc > 0
      ? `${fmtKc(cenaBezDph)} bez DPH, ${fmtKc(cenaSDph)} vč. DPH ${dphPct} %, po odečtení dotace ${fmtKc(cenaSDph - dotaceKc)}`
      : `${fmtKc(cenaBezDph)} bez DPH, ${fmtKc(cenaSDph)} vč. DPH ${dphPct} %`)
      + (sleva ? ` (po slevě ${fmtKc(sleva.s)} vč. DPH)` : "");
    const hodnoty = {
      cislo: cisloNabidky || BEZ_CISLA,
      popis: String(u.podnadpis ?? texty.podnadpis ?? "").trim(),
      zakaznik: customerName || "",
      cena: cenaText,
      plati_do: platiDo ? fmtDatum(platiDo) : (platnost || "—"),
      obchodnik: ozJmeno,
      email: ozEmail,
      telefon: ozTelefon,
    };
    return String(sablona || "").replace(/\{(\w+)\}/g, (m, k) => (k in hodnoty ? hodnoty[k] : m));
  };
  // U FVE se před cenu doplní stručný seznam, co zákazník dostane.
  const sestavaDoTextu = (sablona) => {
    const radky = ["FVE", "FVO", "FVR"].includes(typ)
      ? (texty.specRadky || []).filter((r) => !/^(Cena|Konstrukce)/.test(r.label) && r.hodnota && r.hodnota !== "[doplnit]" && (r.ks === "" || Number(r.ks) > 0 || Number.isNaN(Number(r.ks))))
        .slice(0, 12).map((r) => `• ${r.label}: ${r.hodnota}${Number(r.ks) > 1 ? ` (${r.ks} ks)` : ""}`)
      : [];
    if (!radky.length || /\{sestava\}/.test(sablona)) return String(sablona || "").replace("{sestava}", radky.join("\n"));
    const casti = String(sablona || "").split("\n");
    const i = casti.findIndex((r) => r.includes("{cena}"));
    if (i < 0) return sablona;
    casti.splice(i, 0, "Navržené řešení:", ...radky, "");
    return casti.join("\n");
  };
  // FVE (nová, ohřev vody, rozšíření): e-mail podle pravidel JE — sestava, cena se slevou
  // v rámečku, platby, záruky, přílohy a doporučení; ostatní typy podle šablony v nastavení.
  const podkladyEmailu = () => {
    const spec = texty.specRadky || [];
    const vynos = spec.find((r) => /roční výnos/i.test(r.label))?.hodnota || (eko ? `${eko.vyroba1.toLocaleString("cs-CZ")} kWh` : "");
    const zaruky = [
      ...zarukyNavic.map((z) => ({ label: z.label, hodnota: String(u[z.k] ?? "").trim() || z.hodnota })),
      ...(maMaterial && zarukaMaterial ? [{ label: texty.zarukaMaterialLabel || "Dodaný materiál a komponenty", hodnota: zarukaMaterial }] : []),
      ...(zarukaPrace ? [{ label: "Provedená práce", hodnota: zarukaPrace }] : []),
    ];
    const terminText = termin ? `${(texty.terminPred || "Práce provedeme do").replace(/^S+s+/, (m) => m.toLowerCase())} ${termin} ${texty.terminOd || "od odsouhlasení nabídky"}` : "";
    return {
      verze, chybejici, ukony: texty.maUkony ? (ukony || []).map((x) => ({ nazev: x.nazev, cena: cenaUkonu(x) })) : [],
      customerName, adresa: adresaInstalace, cisloNabidky: cisloNabidky || BEZ_CISLA, typ, vykonKwp, bateriKwh, specRadky: spec,
      rocniVyroba: vynos, zalohaOkruhy, cenaSDph, dphPct, sleva, dotaceKc, platiDo, vystaveno: datumVystaveni,
      zalohaPct, zalohaKdy, doplatekKdy, zahrnuto, nezahrnuto, zaruky, terminText,
    };
  };

  // ── Víc variant v jednom e-mailu ──
  // Ostatní varianty se vykreslí skrytě, ať je PDF i cena stejná jako po jejich otevření.
  const [bezListu, setBezListu] = useState([]);  // odškrtnuté datasheety
  const [volbaVariant, setVolbaVariant] = useState({}); // { id: true/false }; jinak se posílají všechny nezamítnuté
  const [vystupy, setVystupy] = useState({});
  const poslat = varianty.filter((v) => volbaVariant[v.id] ?? v.status !== "Zamítnuto");
  const prijmiVystup = (id) => (v) => setVystupy((x) => (x[id]?.klic === v.klic ? x : { ...x, [id]: v }));
  const variantyHotove = poslat.every((v) => vystupy[v.id]);
  const dalsiVarianty = () => poslat.map((v) => ({ ...v, ...vystupy[v.id], podklady: { ...vystupy[v.id].podklady, verze: v.verze, ulozenaCena: v.ulozenaCena } }));
  const vsechnyListy = [datasheety, ...poslat.map((v) => vystupy[v.id]?.datasheety || [])].flat()
    .filter((d, i, a) => a.findIndex((x) => x.klic === d.klic) === i);
  const seznamPriloh = (podklady) => [
    ...podklady.map((d) => `Cenová nabídka č. ${d.cisloNabidky}${podklady.length > 1 ? ` – varianta ${d.verze}` : ""} (PDF)`),
    ...vsechnyListy.filter((x) => !bezListu.includes(x.klic)).map((x) => `Technický list – ${x.nazev}`),
  ];
  // Skrytý náhled předá hotové HTML a podklady, jakmile má všechno načtené (a znovu po každé změně).
  useEffect(() => {
    if (!onVystup || !nastaveniNacteno || !emailNacteno || !datasheetyNacteno || (oz.employeeId && kontaktOz === null)) return;
    const html = sestavHtml(false);
    if (!html) return;
    const podklady = podkladyEmailu();
    onVystup({ html, podklady, datasheety, cena: cenaSDph, klic: html + JSON.stringify(podklady) + datasheety.map((d) => d.klic).join() });
  });
  const novyEmail = () => {
    const podklady = [podkladyEmailu(), ...dalsiVarianty().map((v) => v.podklady)].sort((a, b) => a.verze - b.verze);
    const vice = podklady.length > 1;
    if (["FVE", "FVO", "FVR"].includes(typ)) {
      const e = vice ? emailVariantJE(podklady, seznamPriloh(podklady)) : emailNabidkyJE({ ...podklady[0], prilohy: seznamPriloh(podklady) });
      return { komu: customerEmail || "", predmet: e.predmet, text: e.text, kontrola: e.kontrola };
    }
    const text = doplnitEmail(sestavaDoTextu(emailNastaveni.text));
    const radekSCenou = doplnitEmail(String(emailNastaveni.text || "").split("\n").find((r) => r.includes("{cena}")));
    return {
      komu: customerEmail || "",
      predmet: doplnitEmail(emailNastaveni.predmet) + (vice ? ` – varianty ${podklady.map((d) => d.verze).join(", ")}` : ""),
      ...(vice ? doplnVariantyDoTextu(text, radekSCenou, podklady) : { text }),
    };
  };
  // text e-mailu se složí, až jsou načtené všechny vybrané varianty
  const [chciEmail, setChciEmail] = useState(false);
  const otevritEmail = () => setChciEmail(true);
  useEffect(() => {
    if (!chciEmail || !variantyHotove) return;
    setChciEmail(false); // eslint-disable-line react-hooks/set-state-in-effect
    setEmail(novyEmail());
  }, [chciEmail, variantyHotove]); // eslint-disable-line react-hooks/exhaustive-deps
  const prepnoutVariantu = (id, ano) => {
    setVolbaVariant((x) => ({ ...x, [id]: ano }));
    setKoncept(null);
    if (email) { setEmail(null); otevritEmail(); } // otevřený text by neodpovídal přílohám
  };

  // Nabídka jako PDF + datasheety + text → rozepsaný e-mail v Poště (neodesílá se)
  const [koncept, setKoncept] = useState(null);  // { stav: "pracuji" | "hotovo" | "chyba", text }
  // Po přepnutí na jinou nabídku nebo variantu nesmí zůstat otevřený e-mail té předchozí.
  const [videnaNabidka, setVidenaNabidka] = useState(quoteId);
  if (videnaNabidka !== quoteId) {
    setVidenaNabidka(quoteId);
    if (videnaNabidka != null) { setEmail(null); setKoncept(null); setVolbaVariant({}); setVystupy({}); }
  }
  const klicKonceptu = `nabidka_koncept_${cisloNabidky}`; // který koncept přepsat při opakování
  const doRozepsanych = async (e) => {
    if (!cisloNabidky) { alert("Nabídka ještě nemá číslo — nejdřív ji ulož (💾 Uložit)."); return; }
    const html = sestavHtml(false);
    if (!html) return;
    setKoncept({ stav: "pracuji" });
    try {
      const dalsi = dalsiVarianty();
      const neuplne = chybejici.length > 0 || dalsi.some((v) => v.podklady.chybejici.length > 0);
      // Neúplná nabídka se pozná už z předmětu, ať neodejde omylem
      const predmet = neuplne ? `[DOPLNIT NABÍDKU] ${e.predmet}` : e.predmet;
      const v = await ulozKonceptNabidky({
        konceptId: localStorage.getItem(klicKonceptu), komu: e.komu.trim(),
        nabidky: [{ verze, html, nazevPdf: `Nabidka_${cisloNabidky}.pdf` }, ...dalsi.map((v) => ({ verze: v.verze, html: v.html, nazevPdf: `Nabidka_${v.cislo || `varianta_${v.verze}`}.pdf` }))].sort((a, b) => a.verze - b.verze),
        // text otevřený ještě před prvním uložením nemá číslo nabídky
        predmet: predmet.replace(BEZ_CISLA, cisloNabidky), text: e.text.replaceAll(BEZ_CISLA, cisloNabidky),
        datasheety: vsechnyListy.filter((d) => !bezListu.includes(d.klic)),
      });
      localStorage.setItem(klicKonceptu, String(v.id));
      setKoncept({ stav: "hotovo", text: [
        `E-mail je v Poště v Rozepsaných: ${dalsi.length ? `nabídka ve variantách ${[verze, ...dalsi.map((x) => x.verze)].sort((a, b) => a - b).join(", ")}, každá v PDF` : "nabídka v PDF"}${v.pripojeno ? ` a datasheety (${v.pripojeno})` : ""}.`,
        !e.komu.trim() && "Chybí e-mail zákazníka, doplň ho v konceptu.",
        chybejici.length > 0 && `V nabídce chybí: ${chybejici.join(", ")}. Doplň to a ulož e-mail do Rozepsaných znovu, starý se přepíše.`,
        v.vynechano.length > 0 && `Nepřiložilo se: ${v.vynechano.join(", ")}.`,
      ].filter(Boolean).join(" "), kontrola: e.kontrola || [], pozor: !e.komu.trim() || neuplne || v.vynechano.length > 0 });
    } catch (err) {
      setKoncept({ stav: "chyba", text: err?.message || String(err) });
    }
  };
  const podkladyNacteny = nastaveniNacteno && emailNacteno && datasheetyNacteno && !!cisloNabidky && (!oz.employeeId || kontaktOz !== null);
  // Tlačítko v liště: uloží nabídku (i kvůli číslu) a po překreslení vytvoří e-mail s přílohami.
  const [zadostOEmail, setZadostOEmail] = useState(false);
  const vytvoritEmail = async () => {
    const stary = cisloNabidky && localStorage.getItem(klicKonceptu);
    setKoncept({ stav: "pracuji" });
    if (stary) {
      const { data } = await supabase.from("posta_koncepty").select("id").eq("id", stary).maybeSingle();
      if (data && !window.confirm("E-mail k této nabídce už v Rozepsaných je. Přepsat ho novým? Úpravy, které jsi v něm udělal v Poště, se ztratí.")) { setKoncept(null); return; }
    }
    if (onSave && !(await onSave())) { setKoncept(null); return; } // důvod už ohlásilo ukládání
    setZadostOEmail(true);
  };
  useEffect(() => {
    if (!zadostOEmail || !podkladyNacteny || !variantyHotove) return;
    setZadostOEmail(false); // eslint-disable-line react-hooks/set-state-in-effect
    doRozepsanych(email || novyEmail());
  }, [zadostOEmail, podkladyNacteny, variantyHotove]); // eslint-disable-line react-hooks/exhaustive-deps
  const autoSpusteno = useRef(false);
  const pripraveno = autoKoncept && podkladyNacteny;
  useEffect(() => {
    if (!pripraveno || autoSpusteno.current) return;
    autoSpusteno.current = true;
    onAutoKoncept?.();
    doRozepsanych(novyEmail());
  }, [pripraveno]); // eslint-disable-line react-hooks/exhaustive-deps
  const mailto = email
    ? `mailto:${email.komu.trim().replace(/[\s;]+/g, ",")}?subject=${encodeURIComponent(email.predmet)}&body=${encodeURIComponent(textBezZnacek(email.text))}`
    : "";
  const [zkopirovano, setZkopirovano] = useState(false);
  const kopirovatEmail = async () => {
    try {
      await navigator.clipboard.writeText(`${email.predmet}\n\n${textBezZnacek(email.text)}`);
      setZkopirovano(true);
      setTimeout(() => setZkopirovano(false), 2000);
    } catch {
      alert("Text se nepodařilo zkopírovat — označ ho v poli a zkopíruj ručně (Ctrl+C).");
    }
  };

  const upravUkon = (id, patch) => onUkonyChange((ukony || []).map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const platneUkony = (ukony || []).filter((x) => (x.nazev || "").trim() || (x.popis || "").trim());
  // sloupec "počet ks" jen když ho některý řádek má (u sekcí HRM/ELK většinou ne)
  const ukonyMajiKs = platneUkony.some((x) => String(x.ks ?? "").trim() !== "");
  const specRadky = texty.specRadky || [];
  const specMaPopis = specRadky.some((r) => String(r.hodnota ?? "").trim() !== "");
  // počítají se jen skutečné položky s množstvím (ne řádky jako výkon nebo roční výnos)
  const specPolozky = specRadky.filter((r) => !/^Cena/.test(r.label) && String(r.ks ?? "").trim() !== "");
  const pocetPolozek = (n) => `${n} ${n === 1 ? "položka" : n >= 2 && n <= 4 ? "položky" : "položek"}`;
  // U FVE a rozšíření jde rozpis hned pod cenu a je zvýrazněný — zákazník má
  // na první pohled vidět, co za tu cenu dostane (u servisu je to jen popis
  // stávající soustavy, ten zůstává dál v nabídce).
  const specPodCenou = !texty.maUkony;
  const nastaveniChybi = nastaveniNacteno && POLE_NASTAVENI.some(([k]) => String(nastaveni[k] ?? "").trim() === "");

  // Rozpis se nikdy nedělí na dvě strany (nb-drzet): když se nevejde pod
  // cenu, přesune se celý na další stranu. Informační řádky bez množství
  // (výkon, roční výnos) jsou v jednom proužku, delší seznam je hustší.
  const specInfo = specRadky.filter((r) => String(r.ks ?? "").trim() === "" && !/^Cena/.test(r.label) && r.hodnota !== "[doplnit]");
  const specTabulka = specRadky.filter((r) => !specInfo.includes(r));
  const prinosRadku = (r) => (zalohaOkruhy && /back.?up|zálo/i.test(r.label) ? `Při výpadku sítě napájí: ${zalohaOkruhy}` : prinosPolozky(r.label, r.hodnota));
  const specMaPrinos = specMaPopis && specTabulka.some((r) => prinosRadku(r));
  const blokSpecifikace = specRadky.length > 0 && (
    <div className={`nb-sekce nb-specB nb-drzet${specTabulka.length > 5 ? " nb-specB-husty" : ""}`}>
      <div className="nb-h"><span>{texty.nadpisSpecifikace}</span>{specPolozky.length > 0 && <span className="nb-specB-pocet">{pocetPolozek(specPolozky.length)} v ceně</span>}</div>
      {specInfo.length > 0 && (
        <div className="nb-specB-info">{specInfo.map((r, i) => <span key={i}>{r.label}: <b>{r.hodnota}</b></span>)}</div>
      )}
      <table className="nb-tab nb-specB-tab">
        <thead><tr><th className="nb-specB-ks">MNOŽSTVÍ</th><th>{specMaPopis ? "DRUH" : "POLOŽKA"}</th>{specMaPopis && <th>VÝROBEK / TYP</th>}{specMaPrinos && <th>CO VÁM TO PŘINESE</th>}</tr></thead>
        <tbody>
          {specTabulka.map((r, i) => (
            <tr key={i}>
              <td className="nb-specB-ks">{String(r.ks ?? "").trim() !== "" ? <>{r.ks} <small>ks</small></> : ""}</td>
              <td className="nb-specB-kat">{r.label}</td>
              {specMaPopis && <td className="nb-specB-nazev">{r.hodnota === "[doplnit]" ? <Chybi co="zadej v kalkulaci výše" /> : r.hodnota}</td>}
              {specMaPrinos && <td className="nb-specB-prinos">{prinosRadku(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="nb-specB-pata">Vše výše uvedené je zahrnuto v ceně <b>{fmtKc(cenaSDph)}</b> vč. DPH {dphPct} %.</div>
    </div>
  );

  // U FVE hned za rozpisem sestavy (druhá strana nabídky), jinde až za platbami
  const blokVCene = (zahrnuto.length > 0 || nezahrnuto.length > 0) && (
    <div className="nb-sekce nb-drzet">
      <div className="nb-h">{nezahrnuto.length > 0 ? "Co je a co není v ceně" : "Co je v ceně"}</div>
      <div className="nb-dva">
        {zahrnuto.length > 0 && <div className="nb-zahr"><b>Cena ZAHRNUJE</b><ul>{zahrnuto.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
        {nezahrnuto.length > 0 && <div className="nb-nezahr"><b>Cena NEZAHRNUJE</b><ul>{nezahrnuto.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
      </div>
      <p className="nb-drobne">Případné práce mimo tento rozsah Vám vždy předem naceníme a bez Vašeho souhlasu je neprovedeme.</p>
    </div>
  );

  const prohlidkaCeka = texty.krokHotovo === 1 && !!u.prohlidkaCeka; // nabídka z hovoru
  const inp = { ...S.input, marginBottom: 0 };
  // úvod navazuje na „Dobrý den,“ malým písmenem; po odstavci „co klient řeší“ je to nová věta
  const uvodVychozi = String(u.coResi ?? "").trim() && texty.uvod
    ? texty.uvodNavazujici || texty.uvod.charAt(0).toUpperCase() + texty.uvod.slice(1)
    : texty.uvod;
  // Očekávaný přínos (jen když ho obchodník vyplní — nevymýšlet bez podkladů)
  const maPrinos = ["FVE", "FVO", "FVR"].includes(typ);
  const prinosy = maPrinos ? [
    ["ODHAD ROČNÍ ÚSPORY", String(u.prinosUspora ?? "").trim() || (ekoVNabidce ? `${fmtKc(eko.uspora1)} / rok` : "")],
    ["VLASTNÍ SPOTŘEBA VYROBENÉ ENERGIE", String(u.prinosVlastni ?? "").trim() || (ekoVNabidce ? `${ekoP.vlastni} %` : "")],
    ["ODHAD NÁVRATNOSTI", String(u.prinosNavratnost ?? "").trim() || (ekoVNabidce ? fmtRoky(eko.navratnost, ekoP.roky) : "")],
  ].filter(([, v]) => v) : [];

  // ── První strana nabídky elektrárny: úspora v nadpisu, fotka, tři jistoty a výzva ──
  // Úspora do nadpisu: ručně vyplněná („28 000 Kč / rok“), jinak z ekonomiky. Bez ní zůstává obecný nadpis.
  const rucniUspora = String(u.prinosUspora ?? "").trim();
  const usporaRok = rucniUspora
    ? (/rok|ročně/i.test(rucniUspora) && !/[–-]\s*\d/.test(rucniUspora) ? Number((rucniUspora.match(/\d[\d\s]*/)?.[0] || "").replace(/\s/g, "")) || 0 : 0)
    : ekoVNabidce ? eko.uspora1 : 0;
  const usporaText = typ === "FVE" && usporaRok >= 1000 ? `${(Math.floor(usporaRok / 1000) * 1000).toLocaleString("cs-CZ")}\u00a0Kč ročně`.replace(/\s(?=\d)/g, "\u00a0") : "";
  const titulVychozi = usporaText ? `Ušetřete zhruba ${usporaText} za elektřinu` : texty.nadpisVysledek;
  const dlazdice = [
    usporaRok >= 1000 ? [`${(Math.round(usporaRok / 120) * 10).toLocaleString("cs-CZ")} Kč`, "odhad úspory za měsíc"] : prinosy.some(([l]) => /ÚSPORY/.test(l)) ? [prinosy.find(([l]) => /ÚSPORY/.test(l))[1], "odhad úspory"] : null,
    prinosy.some(([l]) => /NÁVRATNOSTI/.test(l)) ? [prinosy.find(([l]) => /NÁVRATNOSTI/.test(l))[1].replace(/(,\d+) let$/, "$1 roku"), "odhad návratnosti"] : null,
    prinosy.some(([l]) => /SPOTŘEBA/.test(l)) ? [prinosy.find(([l]) => /SPOTŘEBA/.test(l))[1], "vyrobené energie využijete doma"] : null,
  ].filter(Boolean);
  // Jistoty jen z toho, co v téhle nabídce opravdu je; zbytek doplní obecné důvody.
  const vCene = (re) => zahrnuto.some((x) => re.test(x));
  const maPripojeni = vCene(/připojení/i) && !nezahrnuto.some((x) => /připojení/i.test(x)), maRevizi = vCene(/reviz/i);
  const zaruka = (k) => { const z = zarukyNavic.find((x) => x.k === k); return z ? jenLeta(u[k] ?? z.hodnota) : ""; };
  const zaruky = [["střídač", zaruka("zarukaStridac")], ["baterie", zaruka("zarukaBaterie")], ["výkon panelů", zaruka("zarukaPanelyVykon")]].filter(([, v]) => v);
  const jistotyCelo = [
    zalohaPct > 0 && doplatekKc > 0 && /předáv|dokončen/i.test(doplatekKdy) && { nadpis: "Doplatek až nakonec", text: `Zbývajících ${100 - zalohaPct} % platíte až ${doplatekKdy}.` },
    maPripojeni && maRevizi && { nadpis: "Papíry vyřídíme my", text: "Připojení k síti, revizi i protokoly." },
    zaruky.length > 0 && { nadpis: "Dlouhé záruky", text: `${zaruky.map(([co, let_]) => `${co} ${let_}`).join(", ").replace(/^./, (c) => c.toUpperCase())}.` },
  ].filter(Boolean);
  for (const d of duvera) if (jistotyCelo.length < 3 && !jistotyCelo.some((x) => x.nadpis === d.nadpis)) jistotyCelo.push(d);
  // bez vlastního data platí sleva stejně dlouho jako nabídka
  const slevaDoDatum = sleva ? zIso(sleva.platiDo) || platiDo : null;
  const slevaDo = slevaDoDatum ? fmtDatum(slevaDoDatum) : "";
  const foto = maPrinos ? fotkaNaCelo(typ, texty.specRadky) : null;
  // číslo a jednotka se nerozdělí na dva řádky
  const podnadpisVychozi = texty.podnadpis?.replace(/(\d) (kW)/g, "$1\u00a0$2");
  const hlavickaNabidky = (
    <>
      {texty.nadpisVysledek ? (
        <>
          <div className="nb-nadpis-maly">{String(texty.nadpis || "").toUpperCase()}</div>
          <Upravitelne className="nb-titul" hodnota={u.titul} vychozi={titulVychozi} zaklad={u.titul_zaklad} onZmena={upravText("titul", titulVychozi)} zvyraznit={usporaText} />
        </>
      ) : <div className="nb-nadpis">{texty.nadpis}</div>}
      <Upravitelne className="nb-podnadpis" hodnota={u.podnadpis} vychozi={podnadpisVychozi} zaklad={u.podnadpis_zaklad?.replace(/(\d) (kW)/g, "$1\u00a0$2")} onZmena={upravText("podnadpis", podnadpisVychozi)} />
      <div className="nb-meta">
        <div>
          Nabídka č. <b>{cisloNabidky || <Chybi co="číslo se přidělí při uložení" />}</b>
          {" · "}Vystaveno {fmtDatum(datumVystaveni)}
          {platiDo && <> · Platí do <b>{fmtDatum(platiDo)}</b></>}
          {texty.metaNavic ? <> · {texty.metaNavic}</> : null}
        </div>
        <div>
          {customerName ? <>Pro: <b>{customerName}</b> · </> : ""}
          {texty.mistoLabel || "Místo instalace"}: {adresaInstalace || <Chybi co="adresa" />}
        </div>
      </div>
    </>
  );
  const blokPostup = (
    <div className={maPrinos ? "nb-sekce nb-drzet nb-postup-celo" : "nb-sekce"}>
      <div className="nb-h">{texty.nadpisPostup}</div>
      <div className="nb-kroky">
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} style={{ display: "contents" }}>
            <div className="nb-krok">
              <img src={`/nabidka/krok${n}.png`} alt="" />
              <div className="nb-krok-cislo">KROK {n}</div>
              <div>{n === 1 && prohlidkaCeka ? "Prohlídka – domluvíme" : texty[`krok${n}`]}</div>
              {n === (texty.krokHotovo || 0) && !prohlidkaCeka && <div className="nb-krok-hotovo">HOTOVO</div>}
              {n === (texty.krokTed || 3) && <div className="nb-krok-ted">JSTE ZDE</div>}
              {n === (texty.krokTed || 3) + 1 && <div className="nb-krok-dalsi">DALŠÍ KROK</div>}
            </div>
            {n < 5 && <img className="nb-sipka" src="/nabidka/sipka.png" alt="→" />}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div style={{ marginTop: 16 }}>
      <style>{CSS}</style>
      {renderVarianta && poslat.length > 0 && <div hidden>{poslat.map((v) => <div key={v.id}>{renderVarianta(v.id, prijmiVystup(v.id))}</div>)}</div>}

      {/* ── Údaje této nabídky + výchozí hodnoty ── */}
      <div className="nb-no-print" style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 14, marginBottom: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
          <div style={{ fontWeight: 700, color: "#1A1A1A" }}>📝 Náhled nabídky pro zákazníka</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {onSave && <button style={S.btn("#34d399")} onClick={onSave}>💾 Uložit</button>}
            <button style={S.btn("#0369a1")} onClick={tisk}>🖨️ Tisk / PDF</button>
            <button style={S.btn("#0f766e")} onClick={() => (email ? setEmail(null) : otevritEmail())}>✉️ E-mail zákazníkovi</button>
            {onOtevritPostu && (
              <button style={S.btn("#b45309")} disabled={koncept?.stav === "pracuji"} onClick={vytvoritEmail}
                title="Uloží nabídku a do Pošty → Rozepsané připraví e-mail s textem a přílohami. Nic se neodešle.">
                {koncept?.stav === "pracuji" ? "Připravuji…" : "📎 Vytvořit e-mail s přílohami"}
              </button>
            )}
            {onOdeslano && (
              <button style={S.btn("#7c3aed")} disabled={odesilam} onClick={oznacitOdeslano}
                title="Uloží přesnou kopii nabídky tak, jak ji zákazník dostal, a přepne stav na Odesláno">
                {odesilam ? "Ukládám…" : "📨 Označit jako odeslanou"}
              </button>
            )}
          </div>
        </div>
        {(varianty.length > 0 || onNovaVarianta) && (
          <div role="group" aria-label="Varianty pro zákazníka" style={{ display: "flex", gap: "4px 14px", flexWrap: "wrap", alignItems: "center", background: "#fff", border: "1px solid #cbd5e1", borderRadius: 8, padding: "6px 12px", marginBottom: 12, fontSize: 14, color: "#1A1A1A" }}>
            <b>{varianty.length ? "Poslat zákazníkovi:" : "Chce zákazník víc variant?"}</b>
            {varianty.length > 0 && [{ id: "ted", verze }, ...varianty].sort((a, b) => a.verze - b.verze).map((v) => (
              <label key={v.id} style={{ display: "inline-flex", gap: 7, alignItems: "center", minHeight: 44, cursor: v.id === "ted" ? "default" : "pointer" }}>
                <input type="checkbox" style={{ width: 18, height: 18 }} disabled={v.id === "ted" || koncept?.stav === "pracuji"} checked={v.id === "ted" || poslat.some((x) => x.id === v.id)} onChange={(e) => prepnoutVariantu(v.id, e.target.checked)} />
                <span>Varianta {v.verze} · {v.id === "ted" ? <>{fmtKc(cenaSDph)} <span style={{ color: "#475569" }}>(otevřená)</span></> : <>{vystupy[v.id]?.cena || v.ulozenaCena ? fmtKc(vystupy[v.id]?.cena || v.ulozenaCena) : "bez ceny"}{v.status === "Zamítnuto" ? " (zamítnutá)" : ""}</>}</span>
              </label>
            ))}
            {onNovaVarianta && <button type="button" style={{ ...S.btnGhost, minHeight: 44 }} onClick={onNovaVarianta} title="Založí kopii této nabídky jako další variantu">➕ Přidat variantu</button>}
            <span style={{ flexBasis: "100%", fontSize: 12.5, color: "#475569" }}>
              {poslat.length ? "Do e-mailu půjde PDF každé zaškrtnuté varianty a v textu budou vypsané rozdíly mezi nimi." : varianty.length ? "Pošle se jen otevřená varianta." : "Přidej variantu a uprav ji. Zákazníkovi pak pošleš obě v jednom e-mailu s vypsanými rozdíly."}
            </span>
          </div>
        )}
        {koncept && (
          <div role="status" style={{ background: koncept.stav === "chyba" ? "#fef2f2" : koncept.pozor ? "#fffbeb" : "#f0fdf4", border: "1px solid #cbd5e1", color: koncept.stav === "chyba" ? "#991b1b" : "#1A1A1A", borderRadius: 8, padding: "10px 12px", marginBottom: 12, fontSize: 14 }}>
            {koncept.stav === "pracuji" ? "⏳ Připravuji PDF a e-mail… (asi 10 vteřin, nezavírej stránku)" : koncept.text}
            {koncept.kontrola?.length > 0 && (
              <div style={{ marginTop: 6 }}>
                <b>Zkontroluj před odesláním:</b>
                <ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>{koncept.kontrola.map((k, i) => <li key={i}>{k}</li>)}</ul>
              </div>
            )}
            {koncept.stav === "hotovo" && onOtevritPostu && <button type="button" style={{ ...S.btnGhost, marginLeft: 10, padding: "6px 12px", fontSize: 13 }} onClick={onOtevritPostu}>Otevřít Rozepsané</button>}
          </div>
        )}
        {email && (
          <div style={{ background: "#f0fdfa", border: "1px solid #99f6e4", borderRadius: 8, padding: 12, marginBottom: 12 }}>
            <div style={{ fontWeight: 700, color: "#115e59", marginBottom: 8 }}>✉️ E-mail zákazníkovi</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 10 }}>
              <div>
                <label style={S.label}>Komu</label>
                <input style={{ ...inp, borderColor: email.komu.trim() ? undefined : "#f87171" }} type="email" value={email.komu} placeholder="e-mail zákazníka"
                  onChange={(e) => setEmail({ ...email, komu: e.target.value })} />
              </div>
              <div>
                <label style={S.label}>Předmět</label>
                <input style={inp} value={email.predmet} onChange={(e) => setEmail({ ...email, predmet: e.target.value })} />
              </div>
            </div>
            <div style={{ marginTop: 10 }}>
              <label style={S.label}>Text</label>
              <textarea style={{ ...inp, minHeight: 230, resize: "vertical", fontFamily: "inherit" }} value={email.text} onChange={(e) => setEmail({ ...email, text: e.target.value })} />
              <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 4 }}>**tučně** · !!červeně (sleva)!! · ~~přeškrtnuté~~ · ++větší tučně++ · řádek s „• “ = odrážka · [[rámeček]] … [[/rámeček]] = barevný rámeček s cenou</div>
            </div>
            {email.kontrola?.length > 0 && (
              <div style={{ marginTop: 10, background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "#78350f" }}>
                <b>Zkontroluj před odesláním:</b>
                <ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>{email.kontrola.map((k, i) => <li key={i}>{k}</li>)}</ul>
              </div>
            )}
            {vsechnyListy.length > 0 && (
              <div style={{ display: "flex", gap: "6px 14px", flexWrap: "wrap", marginTop: 10, fontSize: 13, color: "#334155" }}>
                <b>Přiložit:</b>
                {vsechnyListy.map((d) => (
                  <label key={d.klic} style={{ display: "inline-flex", gap: 5, alignItems: "center" }}>
                    <input type="checkbox" checked={!bezListu.includes(d.klic)} onChange={(e) => setBezListu((x) => (e.target.checked ? x.filter((k) => k !== d.klic) : [...x, d.klic]))} />{d.nazev}
                  </label>
                ))}
              </div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10, alignItems: "center" }}>
              <button type="button" style={S.btn("#15803d")} disabled={koncept?.stav === "pracuji"} onClick={() => doRozepsanych(email)}>{koncept?.stav === "pracuji" ? "Připravuji…" : `📥 Uložit do Rozepsaných (PDF${vsechnyListy.length ? " + datasheety" : ""})`}</button>
              <a href={mailto} style={{ ...S.btnGhost, textDecoration: "none", display: "inline-block" }}>📧 Otevřít v jiné poště</a>
              <button style={S.btnGhost} onClick={kopirovatEmail}>{zkopirovano ? "✓ Zkopírováno" : "📋 Kopírovat text"}</button>
              <button style={{ ...S.btnGhost, padding: "6px 12px", fontSize: 12 }} onClick={otevritEmail}>↺ Vytvořit text znovu</button>
            </div>
            <div style={{ fontSize: 12, color: "#475569", marginTop: 8 }}>
              📥 uloží e-mail i s přílohami do Pošty, odešleš ho odtud sám. Po odeslání klikni 📨 Označit jako odeslanou.
              {!customerEmail && " U zákazníka není vyplněný e-mail — doplň ho sem nebo do karty zákazníka."}
            </div>
          </div>
        )}
        {(odeslane || []).length > 0 && (
          <div style={{ background: "#f5f3ff", border: "1px solid #ddd6fe", borderRadius: 8, padding: "8px 12px", fontSize: 12, color: "#4c1d95", marginBottom: 12 }}>
            <b>Odesláno zákazníkovi:</b>{" "}
            {odeslane.map((o, i) => (
              <span key={o.id}>
                {i > 0 && " · "}
                {fmtCas(o.created_at)}{o.odeslal ? ` (${o.odeslal})` : ""}{o.cena != null ? `, ${fmtKc(o.cena)}` : ""}{" "}
                <button style={{ background: "none", border: "none", color: "#6d28d9", textDecoration: "underline", cursor: "pointer", padding: 0, fontSize: 12 }}
                  onClick={() => zobrazitOdeslanou(o.id)}>zobrazit kopii</button>
              </span>
            ))}
          </div>
        )}
        <div style={{ fontSize: 12, color: "#475569", marginBottom: 12 }}>
          Texty v náhledu upravíš kliknutím přímo do nich. Ceny a počty se berou z kalkulace výše. Pro PDF zvol v tisku „Uložit jako PDF“.
        </div>

        {nastaveniChybi && !nastaveniOtevreno && (
          <div style={{ background: "#fef3c7", border: "1px solid #fcd34d", borderRadius: 8, padding: "8px 12px", fontSize: 12, color: "#92400e", marginBottom: 12 }}>
            Výchozí záruky a platební podmínky pro {popisNastaveni(typ)} ještě nejsou nastavené. {isAdmin ? "Nastav je jednou, pak se doplňují samy:" : "Požádej administrátora, ať je nastaví."}
            {isAdmin && <button style={{ ...S.btnGhost, padding: "3px 10px", fontSize: 12, marginLeft: 8 }} onClick={() => setNastaveniOtevreno(true)}>⚙️ Nastavit</button>}
          </div>
        )}

        <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>Tato nabídka <span style={{ textTransform: "none", fontWeight: 400 }}>(prázdné = výchozí hodnota)</span></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
          {POLE_NASTAVENI.map(([k, label, ph]) => (
            <div key={k}>
              <label style={S.label}>{label}</label>
              <input style={inp} type={k === "zalohaPct" ? "number" : "text"} min={k === "zalohaPct" ? 0 : undefined} max={k === "zalohaPct" ? 100 : undefined}
                value={u[k] ?? ""} placeholder={String(nastaveni[k] ?? "") !== "" ? String(nastaveni[k]) : ph}
                onChange={(e) => nastav({ [k]: e.target.value === "" ? undefined : e.target.value })} />
            </div>
          ))}
        </div>
        {maEko && (
          <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 8, padding: 10, marginTop: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
              <label style={{ fontWeight: 700, color: "#166534", display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input type="checkbox" checked={ekoP.zapnuto} onChange={(e) => nastavEko({ zapnuto: e.target.checked })} />
                📈 Ekonomika elektrárny v nabídce (výroba, úspora, návratnost, graf)
              </label>
              {eko && <span style={{ fontSize: 12, color: "#166534" }}>
                {eko.vyroba1.toLocaleString("cs-CZ")} kWh/rok · úspora {fmtKc(eko.uspora1)} v 1. roce · návratnost {fmtRoky(eko.navratnost, ekoP.roky)} · zisk za {ekoP.roky} let {fmtKc(eko.zisk)}
              </span>}
            </div>
            {ekoP.zapnuto && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
                {[["vynos", "Výnos (kWh/kWp/rok)", "1000"], ["cena", "Cena elektřiny (Kč/kWh)", "6,5"], ["vlastni", "Vlastní spotřeba (%)", bateriKwh > 0 ? "70" : "40"],
                  ["vykup", "Výkup přetoků (Kč/kWh)", "1"], ["rust", "Růst cen (% ročně)", "3"], ["degradace", "Degradace (% ročně)", "0,4"], ["roky", "Období (let)", "25"]].map(([k, label, ph]) => (
                  <div key={k}>
                    <label style={S.label}>{label}</label>
                    <input style={inp} inputMode="decimal" value={u.eko?.[k] ?? ""} placeholder={ph} onChange={(e) => nastavEko({ [k]: e.target.value === "" ? undefined : e.target.value })} />
                  </div>
                ))}
                <div>
                  <label style={S.label}>Bezúročný úvěr NZÚ</label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, padding: "8px 0" }}>
                    <input type="checkbox" checked={ekoP.uver} onChange={(e) => nastavEko({ uver: e.target.checked })} /> splátka vs. úspora
                  </label>
                </div>
                {ekoP.uver && (
                  <div>
                    <label style={S.label}>Výše úvěru (Kč)</label>
                    <input style={inp} inputMode="numeric" value={u.eko?.uverKc ?? ""} placeholder={String(eko?.investice ?? "")} onChange={(e) => nastavEko({ uverKc: e.target.value === "" ? undefined : e.target.value })} />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        {maPrinos && (
          <>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.4, margin: "12px 0 6px" }}>
              Očekávaný přínos <span style={{ textTransform: "none", fontWeight: 400 }}>(vyplněné přepíše výpočet; prázdné = z ekonomiky výše, jinak se neukáže)</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
              {[["prinosUspora", "Odhad roční úspory", "např. 28 000 Kč / rok"], ["prinosVlastni", "Vlastní spotřeba vyrobené energie", "např. 65 %"], ["prinosNavratnost", "Odhad návratnosti", "např. 12 let"],
                ["prinosPredpoklady", "Předpoklady výpočtu (vytiskne se pod boxy)", "např. spotřeba 9 000 kWh/rok, 6 Kč/kWh, bez dotace"]].map(([k, label, ph]) => (
                <div key={k}>
                  <label style={S.label}>{label}</label>
                  <input style={inp} value={u[k] ?? ""} placeholder={ph} onChange={(e) => nastav({ [k]: e.target.value === "" ? undefined : e.target.value })} />
                </div>
              ))}
            </div>
          </>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10, marginTop: 12 }}>
          {(texty.specRadky || []).some((r) => /back.?up|zálo/i.test(r.label)) && (
            <div>
              <label style={S.label}>Zálohované okruhy (back-up)</label>
              <input style={inp} value={u.zalohaOkruhy ?? ""} placeholder={zalohaVychozi || "např. lednice, kotel, osvětlení, zásuvky v kuchyni"} onChange={(e) => nastav({ zalohaOkruhy: e.target.value === "" ? undefined : e.target.value })} />
            </div>
          )}
          <div>
            <label style={S.label}>Domluvený hovor (jen když je opravdu domluvený)</label>
            <input style={inp} value={u.hovor ?? ""} placeholder="např. ve čtvrtek 5. 11. v 17:00" onChange={(e) => nastav({ hovor: e.target.value === "" ? undefined : e.target.value })} />
          </div>
          {texty.krokHotovo === 1 && (
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, color: "#1A1A1A", minHeight: 44 }}>
              <input type="checkbox" checked={!u.prohlidkaCeka} onChange={(e) => nastav({ prohlidkaCeka: e.target.checked ? undefined : true })} /> Prohlídka u zákazníka už proběhla
            </label>
          )}
        </div>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.4, margin: "12px 0 6px" }}>
          Kontakt obchodníka v této nabídce <span style={{ textTransform: "none", fontWeight: 400 }}>(prázdné = {emailNastaveni.email ? "e-mail z výchozích hodnot, telefon z karty zaměstnance" : "z karty zaměstnance, jinak firemní"})</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
          {[["ozJmeno", "Jméno obchodníka", oz.jmeno || "jméno"], ["ozEmail", "E-mail", ozEmailVychozi], ["ozTelefon", "Telefon", ozTelefonVychozi]].map(([k, label, ph]) => (
            <div key={k}>
              <label style={S.label}>{label}</label>
              <input style={inp} type={k === "ozEmail" ? "email" : k === "ozTelefon" ? "tel" : "text"} value={u[k] ?? ""} placeholder={ph}
                onChange={(e) => nastav({ [k]: e.target.value === "" ? undefined : e.target.value })} />
            </div>
          ))}
        </div>

        <div style={{ marginTop: 10 }}>
          <button style={{ ...S.btnGhost, padding: "4px 12px", fontSize: 12 }} onClick={() => { setNastaveniForm(nastaveni); setNastaveniOtevreno((v) => !v); }}>
            ⚙️ Výchozí hodnoty — {popisNastaveni(typ)} {nastaveniOtevreno ? "▲" : "▼"}
          </button>
        </div>
        {nastaveniOtevreno && (
          <div style={{ marginTop: 10, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 8, padding: 12 }}>
            {!isAdmin && <div style={{ color: "#f59e0b", fontSize: 12, marginBottom: 8 }}>Výchozí hodnoty smí měnit jen administrátor — tady je jen náhled.</div>}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
              {POLE_NASTAVENI.map(([k, label, ph]) => (
                <div key={k}>
                  <label style={S.label}>{label}</label>
                  <input style={inp} disabled={!isAdmin} type={k === "zalohaPct" ? "number" : "text"} value={nastaveniForm[k] ?? ""} placeholder={ph}
                    onChange={(e) => setNastaveniForm({ ...nastaveniForm, [k]: e.target.value })} />
                </div>
              ))}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.4, margin: "14px 0 6px" }}>
              E-mail — společný pro všechny typy nabídek
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 10 }}>
              <div>
                <label style={S.label}>E-mail do všech nabídek</label>
                <input style={inp} disabled={!isAdmin} type="email" value={emailForm.email ?? ""} placeholder={`prázdné = ${FIRMA_EMAIL}`}
                  onChange={(e) => setEmailForm({ ...emailForm, email: e.target.value })} />
              </div>
              <div>
                <label style={S.label}>Předmět e-mailu zákazníkovi</label>
                <input style={inp} disabled={!isAdmin} value={emailForm.predmet ?? ""} onChange={(e) => setEmailForm({ ...emailForm, predmet: e.target.value })} />
              </div>
            </div>
            <div style={{ marginTop: 10 }}>
              <label style={S.label}>Text e-mailu zákazníkovi</label>
              <textarea style={{ ...inp, minHeight: 210, resize: "vertical", fontFamily: "inherit" }} disabled={!isAdmin} value={emailForm.text ?? ""}
                onChange={(e) => setEmailForm({ ...emailForm, text: e.target.value })} />
              <div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>Doplní se samo: {ZNACKY_EMAILU}</div>
            </div>
            {isAdmin && (
              <button style={{ ...S.btn("#0369a1"), marginTop: 10 }} disabled={ukladamNastaveni} onClick={ulozNastaveni}>
                {ukladamNastaveni ? "Ukládám…" : "Uložit výchozí hodnoty"}
              </button>
            )}
          </div>
        )}

        {chybejici.length > 0 && (
          <div style={{ marginTop: 10, fontSize: 12, color: "#b91c1c", fontWeight: 600 }}>Chybí: {chybejici.join(", ")}</div>
        )}
      </div>

      {/* ── Samotná stránka nabídky ── */}
      <div ref={stranka} className="nb-page nb-edit">
        <div className="nb-hlavicka"><img src="/nabidka/hlavicka.png" alt="Jurenka Elektro" /></div>
        <div className="nb-obsah">
          {maPrinos ? (
            <>
              <div className="nb-celo">
                <div>{hlavickaNabidky}</div>
                <figure className="nb-celo-foto"><img src={foto.foto} alt={foto.alt} /><figcaption>Naše realizace · {foto.misto}</figcaption></figure>
              </div>
              {/* co klient řeší jen u starších nabídek, kde je vyplněné */}
              {String(u.coResi ?? "").trim() && <Upravitelne className="nb-coresi" hodnota={u.coResi} vychozi="" onZmena={(v) => nastav({ coResi: v || undefined })} />}
              {u.uvod !== undefined && <Upravitelne className="nb-p" hodnota={u.uvod} vychozi={uvodVychozi} zaklad={u.uvod_zaklad} onZmena={upravText("uvod", uvodVychozi)} />}
              <Upravitelne className="nb-poznamka" hodnota={u.poznamka} vychozi={poznamkaVychozi || ""} placeholder="＋ Klikni a doplň vlastní poznámku pro zákazníka — prázdné se netiskne"
                onZmena={(v) => nastav({ poznamka: v || undefined })} />
              {dlazdice.length > 0 && (
                <>
                  <div className="nb-prinos nb-zelene">{dlazdice.map(([v, l]) => <div key={l}><b>{v}</b><span>{l}</span></div>)}</div>
                  <div className="nb-prinos-pozn">Orientační výpočet{String(u.prinosPredpoklady ?? "").trim() ? ` — vychází z: ${String(u.prinosPredpoklady).trim()}` : ekoVNabidce ? ", podrobně v části Ekonomika elektrárny" : " podle předpokladů z návrhu"}. Skutečnost závisí na počasí a spotřebě domácnosti, nejde o zaručený výsledek.</div>
                </>
              )}
            </>
          ) : (
            <>
              {hlavickaNabidky}
            <p className="nb-p">Dobrý den,</p>
            <Upravitelne className="nb-coresi" hodnota={u.coResi} vychozi="" placeholder="＋ Klikni a napiš, co klient řeší (1–3 věty z prohlídky, např. „Při prohlídce jsme řešili rostoucí účty za elektřinu…“) — prázdné se netiskne"
              onZmena={(v) => nastav({ coResi: v || undefined })} />
            <Upravitelne className="nb-p" hodnota={u.uvod} vychozi={uvodVychozi} zaklad={u.uvod_zaklad} onZmena={upravText("uvod", uvodVychozi)} />
            <Upravitelne className="nb-poznamka" hodnota={u.poznamka} vychozi={poznamkaVychozi || ""} placeholder="＋ Klikni a doplň vlastní poznámku (např. zjištěná závada, stav soustavy…) — prázdné se netiskne"
              onZmena={(v) => nastav({ poznamka: v || undefined })} />
            <div className="nb-oz-jmeno">{ozJmeno}</div>
            <div className="nb-oz-kontakt">{[ozEmail, ozTelefon].filter(Boolean).join("   ·   ")}</div>
            </>
          )}

          {/* Cena a platby: se slevou je původní cena přeškrtnutá a hned vedle cena po slevě.
              U dotace je vpravo cena po dotaci. Pod tím kdy se kolik platí a cena bez DPH. */}
          <div className="nb-cenabox">
            <div className="nb-cb-hlava">
              <div>
                <div className="nb-cb-popis">{texty.cenaNadpis || (texty.maUkony ? "Cena servisu" : "Cena rozšíření")}{sleva ? " po slevě" : ""} s DPH</div>
                <div className="nb-cb-ceny">
                  {sleva && <span className="nb-cb-puvodni">{fmtKc(sleva.zakladS)}</span>}
                  <span className={dotaceKc > 0 ? "nb-cb-cena mensi" : "nb-cb-cena"}>{fmtKc(cenaSDph)}</span>
                </div>
                {sleva && dotaceKc > 0 && <div className="nb-cb-uspora">Ušetříte {fmtKc(sleva.s)}{slevaDo ? `, platí do ${slevaDo}` : ""}</div>}
              </div>
              {dotaceKc > 0 ? (
                <div className="nb-cb-vpravo">
                  <div className="nb-cb-popis">Vaše cena po dotaci Nová zelená úsporám (− {fmtKc(dotaceKc)})</div>
                  <div className="nb-cb-cena">{fmtKc(cenaSDph - dotaceKc)}</div>
                </div>
              ) : sleva ? (
                <div className="nb-cb-vpravo">
                  {(slevaDo || (sleva.popisek && !sleva.akceText)) && <div className="nb-cb-popis">{sleva.popisek}{slevaDo ? ` do ${slevaDo}` : ""}</div>}
                  <div className="nb-cb-uspora">Ušetříte {fmtKc(sleva.s)}</div>
                </div>
              ) : null}
            </div>
            {zalohaPct > 0 && (
              <div className="nb-cb-platby">
                <div>{doplatekKc > 0 ? "1. " : ""}Záloha {zalohaPct} %<b>{fmtKc(zalohaKc)}</b>{zalohaKdy}</div>
                {doplatekKc > 0 && <div>2. Doplatek {100 - zalohaPct} %<b>{fmtKc(doplatekKc)}</b>{doplatekKdy}</div>}
              </div>
            )}
            <div className="nb-cb-pata">
              <span>Bez DPH {fmtKc(cenaBezDph)} · DPH {dphPct} % {fmtKc(cenaSDph - cenaBezDph)}</span>
              {maPrinos && maPripojeni && maRevizi && vCene(/montáž|instalace/i) ? <span>Montáž, revize i vyřízení připojení v ceně</span>
                : specPodCenou && specPolozky.length > 0 && <span>V ceně {pocetPolozek(specPolozky.length)}, rozpis níže</span>}
              <span>{platiDo ? <>Platí do {fmtDatum(platiDo)}</> : <>Platnost: {platnost || <Chybi co="platnost" />}</>}</span>
            </div>
          </div>
          {sleva?.akceText && (
            <div className={maPrinos ? "nb-akce nb-celo-akce" : "nb-akce"}>
              <span className="nb-akce-ikona" aria-hidden="true">🎁</span>
              <div><b>{sleva.popisek} −{fmtKc(sleva.s)}</b><br />{sleva.akceText}</div>
            </div>
          )}
          {maPrinos && (
            <>
              <div className="nb-duvera">{jistotyCelo.map((d) => <div key={d.nadpis}><b>{d.nadpis}</b>{d.text}</div>)}</div>
              <div className="nb-ozvete">
                <div><b>Líbí se Vám návrh?</b>Odpovězte na e-mail „Máme zájem“ a pošleme Vám smlouvu k prostudování.</div>
                <div className="nb-ozvete-kdo">
                  <div className="nb-oz-jmeno">{ozJmeno}</div>
                  <b>{ozTelefon}</b>
                  <div className="nb-oz-kontakt">{ozEmail}</div>
                </div>
              </div>
              {blokPostup}
            </>
          )}
          {specPodCenou && blokSpecifikace}
          {specPodCenou && blokVCene}
          {ekoVNabidce && <BlokEkonomiky eko={eko} p={ekoP} dotaceKc={dotaceKc} />}

          {!maPrinos && (
            <div className="nb-duvera">
              {duvera.map((d) => <div key={d.nadpis}><b>{d.nadpis}</b>{d.text}</div>)}
            </div>
          )}

          {texty.maUkony && (
            <div className="nb-sekce">
              <div className="nb-h">Co pro Vás provedeme</div>
              <table className="nb-tab">
                <thead><tr><th>{texty.ukonySloupec || "ÚKON"}</th>{ukonyMajiKs && <th className="nb-ks">POČET KS</th>}<th>POPIS</th><th className="nb-kc">CENA BEZ DPH</th></tr></thead>
                <tbody>
                  {platneUkony.length === 0 && (
                    <tr><td className="nb-l">Rozsah prací</td>{ukonyMajiKs && <td className="nb-ks"></td>}<td className="nb-v"><Chybi co={texty.ukonyChybi || "úkony zadej v kalkulaci výše"} /></td><td className="nb-kc"></td></tr>
                  )}
                  {platneUkony.map((x) => (
                    <tr key={x.id}>
                      <td className="nb-l"><span key={x.nazev} contentEditable suppressContentEditableWarning onBlur={(e) => upravUkon(x.id, { nazev: e.currentTarget.innerText.trim() })}>{x.nazev}</span></td>
                      {ukonyMajiKs && <td className="nb-ks">{x.ks ?? ""}</td>}
                      <td className="nb-v"><span key={x.popis} contentEditable suppressContentEditableWarning onBlur={(e) => upravUkon(x.id, { popis: e.currentTarget.innerText.trim() })}>{x.popis}</span></td>
                      <td className="nb-kc">{ukonBezCeny(x) ? <Chybi co="cena" /> : fmtKc(cenaUkonu(x))}</td>
                    </tr>
                  ))}
                  {sleva && <>
                    <tr className="nb-soucet"><td colSpan={ukonyMajiKs ? 3 : 2} className="nb-l2">Součet bez DPH</td><td className="nb-kc">{fmtKc(sleva.zakladBez)}</td></tr>
                    <tr className="nb-soucet"><td colSpan={ukonyMajiKs ? 3 : 2} className="nb-l2">{sleva.popisek}</td><td className="nb-kc">− {fmtKc(sleva.bez)}</td></tr>
                  </>}
                  <tr className="nb-soucet"><td colSpan={ukonyMajiKs ? 3 : 2} className="nb-l2">Cena celkem{sleva ? " po slevě" : ""} bez DPH</td><td className="nb-kc">{fmtKc(cenaBezDph)}</td></tr>
                  <tr className="nb-soucet"><td colSpan={ukonyMajiKs ? 3 : 2} className="nb-l2">DPH {dphPct} %</td><td className="nb-kc">{fmtKc(cenaSDph - cenaBezDph)}</td></tr>
                  <tr className="nb-soucet nb-soucet-hl"><td colSpan={ukonyMajiKs ? 3 : 2} className="nb-l2" style={{ color: "#16324F", fontWeight: 700 }}>Cena celkem s DPH</td><td className="nb-kc">{fmtKc(cenaSDph)}</td></tr>
                </tbody>
              </table>
            </div>
          )}

          <div className="nb-sekce">
            <div className="nb-h">{texty.zpracovaniNadpis || "Zpracování nabídky"}</div>
            <Upravitelne className="nb-p" hodnota={u.zpracovani} vychozi={texty.zpracovani} zaklad={u.zpracovani_zaklad} onZmena={upravText("zpracovani", texty.zpracovani)} />
          </div>

          {!specPodCenou && blokSpecifikace}

          <div className="nb-sekce nb-drzet">
            <div className="nb-h">Platby a termín</div>
            <table className="nb-tab">
              <tbody>
                {zalohaPct == null && (
                  <tr><td className="nb-l">Platba</td><td className="nb-v"><Chybi co="výše zálohy" /></td></tr>
                )}
                {zalohaPct === 0 && (
                  <tr><td className="nb-l">Platba</td><td className="nb-v">{fmtKc(cenaSDph)} (100 % ceny vč. DPH) — {doplatekKdy}</td></tr>
                )}
                {zalohaPct > 0 && (
                  <>
                    <tr><td className="nb-l">1. Zálohová platba</td><td className="nb-v">{fmtKc(zalohaKc)} ({zalohaPct} % z celkové ceny vč. DPH) — {zalohaKdy || <Chybi co="kdy se platí" />}</td></tr>
                    <tr><td className="nb-l">2. Konečná platba</td><td className="nb-v">{fmtKc(doplatekKc)} ({100 - zalohaPct} % z celkové ceny vč. DPH) — {doplatekKdy}</td></tr>
                  </>
                )}
                <tr><td className="nb-l">Termín provedení</td><td className="nb-v">{texty.terminPred || "Práce provedeme do"} {termin || <Chybi co="termín" />} {texty.terminOd || "od odsouhlasení nabídky"}.{texty.terminPozn ? <span style={{ fontWeight: 400 }}> {texty.terminPozn}</span> : null}</td></tr>
              </tbody>
            </table>
            {dotaceKc > 0 && (
              <p className="nb-drobne">Platby se počítají z ceny díla {fmtKc(cenaSDph)} vč. DPH. Dotaci ve výši {fmtKc(dotaceKc)} vyplácí Státní fond životního prostředí ČR v rámci programu Nová zelená úsporám.</p>
            )}
          </div>

          {!specPodCenou && blokVCene}

          <div className="nb-sekce nb-drzet">
            <div className="nb-h">Záruční podmínky</div>
            <div className={(texty.jistoty || []).length > 0 ? "nb-zaruky" : ""}>
            <table className="nb-tab">
              <tbody>
                {zarukyNavic.map((z) => (
                  <tr key={z.k}><td className="nb-l">{z.label}</td><td className="nb-v">
                    <Upravitelne hodnota={u[z.k]} vychozi={z.hodnota} onZmena={(v) => nastav({ [z.k]: v })} />
                  </td></tr>
                ))}
                {maMaterial && <tr><td className="nb-l">{texty.zarukaMaterialLabel || "Dodaný materiál a komponenty"}</td><td className="nb-v">{zarukaMaterial || <Chybi co="záruka" />}</td></tr>}
                <tr><td className="nb-l">Provedená práce</td><td className="nb-v">{zarukaPrace || <Chybi co="záruka" />}</td></tr>
              </tbody>
            </table>
            {(texty.jistoty || []).length > 0 && (
              <div className="nb-jistoty">
                <b>Na co se můžete spolehnout</b>
                <ul>{texty.jistoty.map((j, i) => (
                  <li key={i}><Upravitelne hodnota={u[`jistota${i}`]} vychozi={j} onZmena={(v) => nastav({ [`jistota${i}`]: v })} /></li>
                ))}</ul>
              </div>
            )}
            </div>
            {texty.zarukyPozn && <p className="nb-drobne">{texty.zarukyPozn}{zarukaPrace ? ` Záruka na naše montážní práce činí ${zarukaPrace}.` : ""}</p>}
          </div>

          {maPrinos && (
            <div className="nb-sekce nb-drzet nb-realizace">
              <div className="nb-h">Naše realizace</div>
              <div className="nb-realizace-foto">
                {REALIZACE.map((f) => (
                  <figure key={f.foto}>
                    <img src={f.foto} alt={f.alt} style={{ height: f.h, objectPosition: f.pos }} />
                    <figcaption><b>{f.misto}</b><span>{f.popis}</span></figcaption>
                  </figure>
                ))}
              </div>
              <div className="nb-realizace-pata">
                <div><b>Chcete vidět elektrárnu naživo?</b>Domluvíme Vám návštěvu u některého z našich zákazníků — uvidíte montáž, technologii i aplikaci s výrobou.</div>
                <div><b>Odbornost a oprávnění</b><ul>{ODBORNOST.map((o) => <li key={o}>{o}</li>)}</ul></div>
              </div>
            </div>
          )}

          {!maPrinos && blokPostup}

          <div className="nb-vyzva">
            <div className="nb-vyzva-h">Jak pokračovat?</div>
            <Upravitelne className="nb-p" hodnota={u.vyzvaUvod} vychozi={vyzvaUvodVychozi} zaklad={u.vyzvaUvod_zaklad} onZmena={upravText("vyzvaUvod", vyzvaUvodVychozi)} />
            <div className="nb-vyzva-veta">{vyzvaVeta}</div>
            <Upravitelne className="nb-p" hodnota={u.vyzvaZaver} vychozi={vyzvaZaverVychozi} zaklad={u.vyzvaZaver_zaklad} onZmena={upravText("vyzvaZaver", vyzvaZaverVychozi)} />
          </div>
        </div>
        <div className="nb-paticka">
          <div>
            <b>Jurenka Elektro s.r.o.</b><br />
            Riegrova 394/17, 779 00 Olomouc<br />
            IČ: 19147813<br />
            Infolinka: +420 702 172 622, e-mail: info@jurenkaelektro.cz
          </div>
          <div style={{ textAlign: "right" }}><b>www.jurenkaelektro.cz</b></div>
        </div>
      </div>
    </div>
  );
}
