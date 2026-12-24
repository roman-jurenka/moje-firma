// Společný vzhled nabídek a porovnání variant: A4 se záhlavím a zápatím firmy na každé straně.
export const FIRMA_ZAPATI = ["Jurenka Elektro s.r.o.", "Věry Pánkové 829/2, 779 00 Olomouc", "IČ: 19147813", "Infolinka: +420 702 172 622, e-mail: info@jurenkaelektro.cz"];
export const FIRMA_WEB = "www.jurenkaelektro.cz";
export const PATICKA_HTML = `<div class="nb-paticka"><div><b>${FIRMA_ZAPATI[0]}</b><br>${FIRMA_ZAPATI.slice(1).join("<br>")}</div><div style="text-align:right"><b>${FIRMA_WEB}</b></div></div>`;

export const CSS = `
.nb-porov th { vertical-align: top; }
.nb-porov th small { display: block; font-weight: 400; font-size: 8pt; opacity: .85; }
.nb-porov thead th { background: #16324F; color: #fff; padding: 2.2mm 3mm; font-size: 11pt; letter-spacing: 0; text-transform: none; text-align: left; }
.nb-porov tbody td { padding: 2.2mm 3mm; border-bottom: 1px solid #D9E2EC; vertical-align: top; }
.nb-porov tbody td.nb-porov-l { color: #5B6472; font-weight: 700; width: 21%; }
.nb-porov tr.lisi td { background: #FFF8E6; } .nb-porov tr.lisi td + td { font-weight: 700; }
.nb-porov tr.cena td, .nb-porov tr.cenaS td { background: #F4F8FC; color: #16324F; font-weight: 700; }
.nb-porov tr.cena1 td { border-top: 2px solid #16324F; }
.nb-porov tr.cenaS td + td { font-size: 13pt; }
.nb-porov.uzka td, .nb-porov.uzka thead th { font-size: 9pt; padding: 1.8mm 2mm; } .nb-porov.uzka tr.cenaS td + td { font-size: 11pt; }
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
  if(tisk){
    // tisk až po načtení obrázků, jinak by chybělo záhlaví nebo zápatí (nejdéle 5 s)
    var obr=[].slice.call(document.images), pozadi=new Image(), hotovo=false; pozadi.src="nabidka/paticka.png"; obr.push(pozadi);
    var zbyva=obr.length, tiskni=function(){ if(hotovo) return; hotovo=true; setTimeout(function(){ window.print(); }, 200); };
    var dalsi=function(){ zbyva--; if(zbyva<=0) tiskni(); };
    obr.forEach(function(o){ if(o.complete){ dalsi(); } else { o.onload=o.onerror=dalsi; } });
    setTimeout(tiskni, 5000);
  }
}`;

// Samostatné HTML, které se po otevření samo rozdělí na stránky A4 (tisk = rovnou otevřít tisk).
// Skript běží vždy, jinak by uložená kopie nebyla rozdělená na stránky.
export function dokumentNaStranky({ titulek, obsah, paticka = PATICKA_HTML, tisk = false }) {
  return `<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><title>${titulek}</title>
      <base href="${window.location.origin}/"><style>${CSS}${CSS_TISK}</style></head><body>
      <div id="nb-zdroj" class="nb-obsah">${obsah}</div>
      <div id="nb-paticka" style="display:none">${paticka}</div>
      <div id="nb-stranky"></div>
      <script>${STRANKOVANI}
      window.onload=function(){ var go=function(){ nbStrankuj(${tisk ? "true" : "false"}); };
        if(document.fonts && document.fonts.ready){ document.fonts.ready.then(go, go); } else { go(); } };</script></body></html>`;
}
