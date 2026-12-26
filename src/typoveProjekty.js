// ─── Typové projekty (Back office → Projekt) ─────────────────────────────────
// Každý typový projekt = čistá šablona výkresu (PDF bez zákazníka a s prázdným
// razítkem, public/projekty/*.pdf) + pole, která se do ní dopíšou: parametry
// zakázky (panely, střídač, baterie, bojler…) a razítko. Editor (EditorProjektu.jsx)
// ukazuje živý náhled a „Vygenerovat projekt“ uloží PDF. Další projekty = další
// položka v TYPOVE_PROJEKTY se stejnou strukturou. Místo PDF šablony může mít
// projekt „listy(h, zaklad)“ — výkres se pak celý nakreslí značkami Elektro CADu —
// a „kontrola(h)“ s upozorněními pro editor (do výkresu se nepíšou).
//
// Pole: { strana (0 = první), x, y, size, sx (vodorovné zúžení písma jako ve výkresu),
//         rot (90 = text svisle zdola nahoru), max (šířka políčka v bodech → písmo se zmenší) }

import { PARAMETRY_FULLBACKUP, PODNAZEV_FULLBACKUP, listyFullBackup, kontrolaFullBackup } from "./elektroCad/jpsFullBackup.js";
import { pocetPanelu, zeVsechStrech } from "./strechyFve.js";
const mesicRok = (d = new Date()) => `${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
const iniciály = (jmeno) => String(jmeno || "").trim().split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + ".").join("");
const cislo = (v) => Number(String(v ?? "").replace(/\s/g, "").replace(",", ".")) || 0;
const cz = (x, des = 0) => (Math.round(x * 10 ** des) / 10 ** des).toFixed(des).replace(".", ",");
const czk = (x) => String(Math.round(x * 100) / 100).replace(".", ",");
const slova = (t) => String(t || "").trim().split(/\s+/).filter(Boolean);

// Razítko společné všem projektům (polohy se liší podle výkresu)
const RAZITKO_ZAKLAD = [
  { id: "zakaznik", label: "Zákazník (jméno)", vychozi: (c) => c.jmeno || "" },
  { id: "adresa", label: "Adresa realizace", vychozi: (c) => c.adresa || "" },
  { id: "cislo_zak", label: "Číslo zakázky", vychozi: (c) => c.cisloZak || "" },
  { id: "datum", label: "Datum", vychozi: () => mesicRok() },
  { id: "projektant", label: "Projektant", vychozi: (c) => c.projektant || "Roman Jurenka" },
  { id: "vypracoval", label: "Vypracoval", vychozi: (c) => c.projektant || "Roman Jurenka" },
  { id: "kontroloval", label: "Kontroloval", vychozi: () => "" },
  { id: "stupen", label: "Stupeň dokumentace", vychozi: () => "RDS" },
];

export const TYPOVE_PROJEKTY = [
  {
    id: "FVE ohřev vody — A-Z WATER INVERTER",
    typy: ["FVO"],
    popis: "Přehledové schéma fotovoltaického ohřevu TUV: střídač A-Z WATER INVERTER (1f), rozvaděč R-DC1T1-16P+BPAC (DC jistič B16, SPD T1+T2, přepínač SÍŤ/AUTO/FVE přes 0 — galvanicky odděleno), topná patrona, blokace relé KA1 z HDO",
    sablona: "/projekty/fve-ohrev-vody.pdf",
    soubor: "Schema_FVE_ohrev_vody",
    firma: { x: 639.42, y: 165.43, size: 5.58, max: 162 }, // název a sídlo do razítka
    parametry: [
      { id: "panely_pocet", label: "Počet panelů", typ: "number", vychozi: (c) => c.panelyKs || 6 },
      { id: "panel_typ", label: "Typ panelu", vychozi: (c) => c.panelTyp || "AIKO 450Wp" },
      { id: "bojler", label: "Typ bojleru / ohřívače", vychozi: (c) => c.bojler || "Topná Patrona" },
    ],
    razitko: [
      ...RAZITKO_ZAKLAD,
      { id: "podpis", label: "Podpis (iniciály)", vychozi: (c) => iniciály(c.projektant || "Roman Jurenka") },
      { id: "nazev1", label: "Název — řádek 1", vychozi: () => "Přehledové schéma" },
      { id: "nazev2", label: "Název — řádek 2", vychozi: () => "Technologie FOTOVOLTAICKÉHO ohřevu TUV" },
      { id: "nazev3", label: "Název výkresu", vychozi: () => "Schéma fotovoltaického ohřevu do TUV" },
      { id: "nazev4", label: "Označení", vychozi: () => "R-DC1T1-16P+BPAC" },
      { id: "format", label: "Formátů", vychozi: () => "1 A4" },
      { id: "meritko", label: "Měřítko", vychozi: () => "-" },
      { id: "cislo_prilohy", label: "Č. přílohy", vychozi: () => "1" },
    ],
    pole: [
      { text: (h) => (h.panely_pocet || h.panel_typ ? `${h.panely_pocet || ""}x${h.panel_typ || ""}` : ""), x: 74, y: 468.5, size: 3.7, max: 70 },
      { text: (h) => h.bojler, x: 358, y: 199, size: 3.72, max: 70 },
      { text: (h) => { const z = [h.adresa, h.zakaznik].filter(Boolean).join(", "); return z ? `Zákazník: ${z}` : ""; }, x: 638.5, y: 138.5, size: 5.58, max: 142 },
      { text: (h) => h.projektant, x: 648.8, y: 152.8, size: 3.72, max: 36 },
      { text: (h) => h.vypracoval, x: 687.6, y: 152.8, size: 3.72, max: 40 },
      { text: (h) => h.kontroloval, x: 734.2, y: 152.8, size: 3.72, max: 36 },
      { text: (h) => h.podpis, x: 613.4, y: 156.1, size: 9.81, max: 22 },
      { text: (h) => h.nazev1, x: 638.5, y: 129.8, size: 7.25, max: 142 },
      { text: (h) => h.nazev2, x: 638.5, y: 123.6, size: 5.58, max: 142 },
      { text: (h) => h.nazev3, x: 638.5, y: 110.7, size: 7.36, max: 142 },
      { text: (h) => h.nazev4, x: 638.5, y: 101.8, size: 9.29, max: 142 },
      { text: (h) => h.stupen, x: 814.8, y: 155.7, size: 5.58, max: 24 },
      { text: (h) => h.cislo_zak, x: 808, y: 148.6, size: 5.58, max: 32 },
      { text: (h) => h.format, x: 815.4, y: 141.4, size: 5.58, max: 24 },
      { text: (h) => h.datum, x: 809.1, y: 133.8, size: 5.58, max: 30 },
      { text: (h) => h.meritko, x: 815, y: 127.2, size: 5.58, max: 24 },
      { text: (h) => h.cislo_prilohy, x: 824.9, y: 105.3, size: 9.29, max: 12 },
    ],
  },
  {
    id: "FVE hybrid s baterií — back-up zásuvky u technologie",
    typy: ["FVE", "FVR"],
    popis: "Přehledové schéma hybridní FVE (ČEZ): 2 řetězce panelů, hybridní střídač s baterií, rozvaděče R-FVE-DC (DC2T2), R-FVE-Z3 (back-up zásuvky u technologie), R-FVE-M4; řízení výkonu 0/100 % a blokace tepelných spotřebičů z HDO. List 1 přehled, list 2 DC rozvaděč.",
    sablona: "/projekty/fve-hybrid-backup-zasuvky.pdf",
    soubor: "Schema_FVE_hybrid",
    firma: { x: 81.86, y: 169.01, size: 14, max: 350 },
    parametry: [
      { id: "panel_typ", label: "Panel — výrobce a typ", vychozi: (c) => c.panelVyrobce || "Canadian Solar" },
      { id: "panel_wp", label: "Výkon panelu (Wp)", typ: "number", vychozi: (c) => c.panelWp || 450 },
      { id: "retezec1", label: "Řetězec 1 (MPPT 1) — panelů", typ: "number", vychozi: (c) => (c.panelyKs ? Math.ceil(c.panelyKs / 2) : 12) },
      { id: "retezec2", label: "Řetězec 2 (MPPT 2) — panelů", typ: "number", vychozi: (c) => (c.panelyKs ? c.panelyKs - Math.ceil(c.panelyKs / 2) : 10) },
      { id: "panel_isc", label: "Isc panelu (A)", vychozi: () => "11,65" },
      { id: "panel_umpp", label: "Umpp panelu (V)", vychozi: () => "40,5" },
      { id: "panel_uoc20", label: "Uoc panelu při −20 °C (V)", vychozi: () => "55,275" },
      { id: "stridac", label: "Střídač", vychozi: (c) => c.stridac || "Goodwe GW10K-ET" },
      { id: "baterie_modul", label: "Baterie — modul (s kWh)", vychozi: (c) => c.baterieModul || "Pylontech Force H2 3,55" },
      { id: "baterie_ks", label: "Baterie — počet modulů", typ: "number", vychozi: (c) => c.baterieKs || 3 },
      { id: "baterie_napeti", label: "Baterie — napětí", vychozi: () => "288V (324V)" },
      { id: "baterie_kabel", label: "Baterie — kabel/set", vychozi: (c) => (/pylontech/i.test(c.baterieModul || "Pylontech") ? "set Pylontech Powercube" : "BAT kabel dle výrobce baterie") },
    ],
    razitko: [
      ...RAZITKO_ZAKLAD,
      { id: "ico", label: "IČO", vychozi: () => "19147813" },
      { id: "formatu", label: "Formátů (A4)", vychozi: () => "2" },
    ],
    pole: (() => {
      const celkem = (h) => cislo(h.retezec1) + cislo(h.retezec2);
      const panely = (h) => `${h.panel_typ || ""} ${h.panel_wp || ""} Wp`.trim();
      const vykon = (h) => `celkový instalovaný výkon ${celkem(h) * cislo(h.panel_wp)} Wp`;
      const deleniModulu = (h) => { const n = slova(h.baterie_modul).length; return n >= 4 ? n - 2 : 1; };
      const modulBezKwh = (h) => slova(h.baterie_modul).filter((w) => !/^\d+([.,]\d+)?$/.test(w)).join(" ");
      const kwh = (h) => { const k = cislo(String(h.baterie_modul || "").match(/(\d+(?:[.,]\d+)?)\s*(?:kWh)?\s*$/)?.[1]); return k > 0 && k < 100 ? k : 0; };
      const retezec = (n) => [
        { text: (h) => (cislo(h[n]) ? `SOLÁRNÍ PANELY ŘETĚZEC ${cislo(h[n])} panelů` : "") },
        { text: (h) => (cislo(h[n]) ? `${cislo(h[n]) * cislo(h.panel_wp)} Wp (${cislo(h[n])}x${cislo(h.panel_wp)}W)` : ""), sx: 0.833 },
        { text: (h) => (cislo(h[n]) ? `Zkratový proud 1 řetězce panelů (Isc) max.${h.panel_isc}A` : "") },
      ];
      const napeti = (n) => [
        { text: (h) => (cislo(h[n]) ? `Napěťová soustava DC : 2 - ${cz(cislo(h[n]) * cislo(h.panel_umpp))} V /IT` : "") },
        { text: (h) => (cislo(h[n]) ? `Maximální napětí soustavy DC (při = -20°C) Uoc = ${cz(cislo(h[n]) * cislo(h.panel_uoc20), 2)} V` : "") },
      ];
      return [
        // ── list 1: přehledové schéma
        { text: (h) => `SOLÁRNÍ PANELY ${panely(h)}`, x: 112.1, y: 604.49, size: 7.92, sx: 0.667, max: 200 },
        { text: vykon, x: 111.14, y: 590.33, size: 7.92, sx: 0.8, max: 200 },
        { text: (h) => (cislo(h.retezec1) ? `${cislo(h.retezec1)} ks` : ""), x: 131.06, y: 575.93, size: 7.92, sx: 0.8, max: 40 },
        { text: (h) => (cislo(h.retezec2) ? `${cislo(h.retezec2)} ks` : ""), x: 185.33, y: 575.93, size: 7.92, sx: 0.8, max: 40 },
        { text: (h) => `střídač ${slova(h.stridac)[0] || ""}`.trim(), x: 259.97, y: 510.62, size: 7.92, sx: 0.733, max: 75 },
        { text: (h) => slova(h.stridac).slice(1).join(" "), x: 259.97, y: 500.3, size: 7.92, sx: 0.8, max: 75 },
        { text: (h) => `střídač ${slova(h.stridac)[0] || ""}`.trim(), x: 253.73, y: 256.39, size: 7.92, sx: 0.733, max: 75 },
        { text: (h) => slova(h.baterie_modul).slice(0, deleniModulu(h)).join(" "), x: 42.72, y: 404.76, size: 6.96, max: 70 },
        { text: (h) => slova(h.baterie_modul).slice(deleniModulu(h)).join(" "), x: 53.76, y: 396.6, size: 6.96, max: 60 },
        { text: (h) => h.baterie_napeti, x: 50.4, y: 350.98, size: 7.92, sx: 0.8, max: 70 },
        { text: (h) => (h.baterie_modul ? `${cislo(h.baterie_ks)}x${modulBezKwh(h).toUpperCase()}${kwh(h) ? ` ${czk(kwh(h))}kWh-${czk(kwh(h) * cislo(h.baterie_ks))}kWh` : ""}` : ""), x: 19.92, y: 303.7, size: 7.92, sx: 0.733, max: 150 },
        { text: (h) => h.baterie_kabel, x: 130.34, y: 401.16, size: 6.48, sx: 0.833, max: 110 },
        // razítko
        { text: (h) => h.ico, x: 438.1, y: 166.85, size: 7.92, max: 50 },
        { text: (h) => h.stupen, x: 461.38, y: 152.93, size: 7.92, max: 50 },
        { text: (h) => h.projektant, x: 102.26, y: 147.17, size: 7.92, max: 85 },
        { text: (h) => h.vypracoval, x: 198.77, y: 147.17, size: 7.92, max: 85 },
        { text: (h) => h.kontroloval, x: 295, y: 147.17, size: 7.92, max: 60 },
        { text: (h) => h.cislo_zak, x: 442.42, y: 138.53, size: 7.92, max: 75 },
        { text: (h) => (h.zakaznik ? `FVE - ${h.zakaznik}` : ""), x: 17.28, y: 120.29, size: 16.56, max: 340 },
        { text: (h) => h.adresa, x: 17.28, y: 102.77, size: 16.56, max: 340 },
        { text: (h) => h.formatu, x: 459.7, y: 126.53, size: 7.92, max: 28 },
        { text: (h) => h.datum, x: 447.94, y: 111.65, size: 7.92, max: 70 },
        // ── list 2: DC rozvaděč
        { strana: 1, text: (h) => `${celkem(h)}x SOLÁRNÍ PANELY ${panely(h)}`, x: 524.76, y: 810.48, size: 6.48, sx: 0.75, max: 200 },
        { strana: 1, text: vykon, x: 530.04, y: 798, size: 6.48, sx: 0.75, max: 200 },
        ...retezec("retezec1").map((p, i) => ({ strana: 1, x: i === 2 ? 367.75 : 367.27, y: [757.9, 748.78, 738.46][i], size: 6.48, sx: 0.75, max: 190, ...p })),
        ...retezec("retezec2").map((p, i) => ({ strana: 1, x: i === 2 ? 640.46 : 639.74, y: [757.9, 748.78, 738.7][i], size: 6.48, sx: 0.75, max: 190, ...p })),
        ...napeti("retezec1").map((p, i) => ({ strana: 1, x: [486.1, 501.7][i], y: 310.42, size: 7.92, rot: 90, max: 260, ...p })),
        ...napeti("retezec2").map((p, i) => ({ strana: 1, x: [759.05, 774.17][i], y: 310.42, size: 7.92, rot: 90, max: 260, ...p })),
      ];
    })(),
  },
  {
    id: "FVE hybrid — full back-up celého domu (R-GW40)",
    typy: ["FVE", "FVR"],
    popis: "Jednopólové schéma hybridní FVE se zálohou objektu: automatika R-GW40 a DC rozváděč R-FVE-DC2T1-IKA (A-Z TRADERS), 1 až 2 stringy, baterie volitelně, přímé i nepřímé měření, nezálohované a zálohované vývody. List 1 přehled, list 2 DC rozváděč.",
    listy: listyFullBackup,
    kontrola: kontrolaFullBackup,
    soubor: "JPS_FVE_full_backup",
    parametry: PARAMETRY_FULLBACKUP,
    razitko: [...RAZITKO_ZAKLAD, { id: "podnazev", label: "Podnázev", vychozi: () => PODNAZEV_FULLBACKUP }],
  },
];

export const projektById = (id) => TYPOVE_PROJEKTY.find((p) => p.id === id) || null;
// Typové projekty pro typ zakázky (když žádný nesedí, nabídnou se všechny)
export const typoveProjekty = (typ) => {
  const pro = TYPOVE_PROJEKTY.filter((t) => !t.typy || t.typy.includes(typ));
  return pro.length ? pro : TYPOVE_PROJEKTY;
};

// Výchozí hodnoty z kontextu zakázky; uložené hodnoty (podklady.projekt.hodnoty) mají přednost.
export function hodnotyProjektu(projekt, kontext = {}, ulozene = {}) {
  const h = {};
  for (const p of [...projekt.parametry, ...projekt.razitko]) h[p.id] = ulozene[p.id] ?? p.vychozi(kontext) ?? "";
  return h;
}

// Výrobce střídače podle typového označení (ceník má často jen „GW10K-ET“)
const VYROBCI_STRIDACU = [[/^GW\d/i, "Goodwe"], [/^(X1|X3)-/i, "Solax"], [/^SUN-/i, "Deye"], [/^SUN2000/i, "Huawei"], [/^SYMO|^PRIMO|^GEN24/i, "Fronius"]];
const sVyrobcem = (t) => {
  const s = String(t || "").trim();
  const v = VYROBCI_STRIDACU.find(([re]) => re.test(s));
  return v && !s.toLowerCase().startsWith(v[1].toLowerCase()) ? `${v[1]} ${s}` : s;
};
const bezBez = (t) => (t && !/^bez\b/i.test(String(t).trim()) ? String(t).trim() : "");

// Kontext pro výchozí hodnoty. Přednost má Specifikace díla (podklady zakázky),
// pak nabídka (quote.data.fve), pak zákazník.
export function kontextProjektu({ zakaznik, z, kodZakazky, quote, projektant }) {
  const fve = quote?.data?.fve || {};
  const tech = z?.podklady?.technicka || {};
  const adr = z?.podklady?.adresa || {};
  const realne = (x) => bezBez(x?.name) && Number(x.qty ?? 1) > 0;
  const nazevPanelu = bezBez(tech.typ_panelu) || zeVsechStrech(fve, "panel").map((x) => x.name).join(" + ");
  const panelyKs = cislo(tech.pocet_panelu) || pocetPanelu(fve) || null;
  const stridac = bezBez(tech.typ_stridace) || (realne(fve.stridac) ? fve.stridac.name : "");
  const baterie = bezBez(tech.typ_baterie) || (realne(fve.baterie) ? fve.baterie.name : "");
  const baterieKs = cislo(tech.pocet_baterii) || (realne(fve.baterie) ? Number(fve.baterie.qty) : 0) || null;
  const bojler = bezBez(tech.typ_bojleru) || bezBez(tech.patrona) || (realne(fve.bojler) ? fve.bojler.name : "");
  const backup = bezBez(tech.backup) || (realne(fve.backup) ? fve.backup.name : "") || (/^bez/i.test(String(tech.backup || "")) ? "Bez back-upu" : "");
  return {
    jmeno: zakaznik?.name || zakaznik?.company || "",
    adresa: adr.adresa || z?.misto_adresa || zakaznik?.address || "",
    cisloZak: kodZakazky || quote?.cislo || "",
    panelyKs,
    panelTyp: nazevPanelu ? nazevPanelu.replace(/(\d{3})\s*wp?\b/i, "$1Wp").toUpperCase().replace(/WP$/, "Wp") : "",
    panelWp: Number(nazevPanelu.match(/(\d{3})\s*w/i)?.[1]) || null,
    panelVyrobce: nazevPanelu ? nazevPanelu.replace(/\s*\d{3}\s*wp?\b.*$/i, "").trim() : "",
    stridac: sVyrobcem(stridac),
    baterieModul: String(baterie).replace(/^.*?Energy Storage System\s*-\s*/i, "").replace(/\s*kWh\b/i, "").trim(),
    baterieKs,
    bojler,
    backup,
    typ: z?.typ || "",
    projektant,
  };
}

// Který typový projekt sedí na zakázku (podle typu a back-upu z nabídky / specifikace).
export function doporucenyProjekt(kontext) {
  const b = String(kontext.backup || "");
  if (kontext.typ === "FVO") return { projekt: TYPOVE_PROJEKTY[0], duvod: "FVE ohřev vody" };
  if (/okruh|zásuv|zasuv|vybran/i.test(b)) return { projekt: TYPOVE_PROJEKTY[1], duvod: `back-up: ${b}` };
  if (/full\s*-?\s*back|cel(ý|ého|y|eho) (d[uů]m|domu|objekt)/i.test(b)) return { projekt: TYPOVE_PROJEKTY[2], duvod: `back-up: ${b}` };
  return { projekt: null, duvod: b ? `back-up: ${b} — typový projekt pro tuto variantu zatím není` : "back-up není v nabídce ani ve specifikaci" };
}

const cache = {};
const nacti = (url) => (cache[url] ||= fetch(url).then((r) => { if (!r.ok) throw new Error(`Soubor ${url} nenalezen`); return r.arrayBuffer(); }));

// Projekt kreslený značkami Elektro CADu: každý list → PDF → jeden soubor.
async function pdfZListu(projekt, hodnoty) {
  const [{ PDFDocument }, { exportPdf }, { vychoziProjekt }, { COMPANY }] = await Promise.all([
    import("pdf-lib"), import("./elektroCad/exporty.js"), import("./elektroCad/sablony.js"), import("./invoicingUtils.js"),
  ]);
  const doc = await PDFDocument.create();
  for (const list of projekt.listy(hodnoty, vychoziProjekt())) {
    const blob = await exportPdf(list, COMPANY, { sVypocty: false, vratit: true });
    const cast = await PDFDocument.load(await blob.arrayBuffer());
    for (const s of await doc.copyPages(cast, cast.getPageIndices())) doc.addPage(s);
  }
  doc.setTitle(`${projekt.id}${hodnoty.zakaznik ? " — " + hodnoty.zakaznik : ""}`);
  doc.setProducer("ProudOS"); doc.setCreator("ProudOS");
  return doc.save();
}

// Vygeneruje PDF projektu (Uint8Array) — šablona + dopsaná pole písmem DejaVu Sans.
export async function vygenerovatProjektPdf(projekt, hodnoty) {
  if (projekt.listy) return pdfZListu(projekt, hodnoty);
  const [{ PDFDocument, rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix }, fontkit, sablona, pismo, { COMPANY }] = await Promise.all([
    import("pdf-lib"), import("@pdf-lib/fontkit").then((m) => m.default || m), nacti(projekt.sablona), nacti("/fonts/DejaVuSans.ttf"), import("./invoicingUtils.js"),
  ]);
  const doc = await PDFDocument.load(sablona);
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(pismo, { subset: true });
  const strany = doc.getPages();
  // Název a sídlo firmy nejsou nakreslené v předloze, berou se z Údajů firmy.
  const firma = { ...projekt.firma, text: () => `${COMPANY.name} ${COMPANY.addressLine}, ${COMPANY.city}` };
  for (const pole of projekt.firma ? [firma, ...projekt.pole] : projekt.pole) {
    const t = String(pole.text(hodnoty) ?? "").trim();
    const strana = strany[pole.strana || 0];
    if (!t || !strana) continue;
    const sx = pole.sx || 1;
    let size = pole.size;
    const w = font.widthOfTextAtSize(t, size) * sx;
    if (pole.max && w > pole.max) size = (size * pole.max) / w;
    if (sx === 1 && !pole.rot) { strana.drawText(t, { x: pole.x, y: pole.y, size, font, color: rgb(0, 0, 0) }); continue; }
    const r = ((pole.rot || 0) * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
    strana.pushOperators(pushGraphicsState(), concatTransformationMatrix(sx * cos, sx * sin, -sin, cos, pole.x, pole.y));
    strana.drawText(t, { x: 0, y: 0, size, font, color: rgb(0, 0, 0) });
    strana.pushOperators(popGraphicsState());
  }
  doc.setTitle(`${projekt.id}${hodnoty.zakaznik ? " — " + hodnoty.zakaznik : ""}`);
  doc.setProducer("ProudOS"); doc.setCreator("ProudOS");
  return doc.save();
}
