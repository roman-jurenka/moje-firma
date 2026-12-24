import { pocetPanelu, zeVsechStrech } from "./strechyFve.js";
import { useState, useEffect, useRef, Fragment } from "react";
import { supabase } from "./supabase.js";
import { telefonKUlozeni } from "./telefon.js";
import FveCalculator from "./FveCalculator.jsx";
import ReaKalkulacka from "./ReaKalkulacka.jsx";
import { vypocetRea, prevzitPravidla, REA_FIRMY_KEY } from "./reaVypocet.js";
import { vychoziKalkulace, rozsireniZKalkulace } from "./fvePresets.js";
import NabidkaNahled from "./NabidkaNahled.jsx";
import NabidkaZHovoru from "./NabidkaZHovoru.jsx";
import { textyNabidky, seznamyPodleTypu } from "./nabidkaTexty.js";
import { fazeById, terminFaze, planovaneMd } from "./prubehFaze.js";
import { vypocetSlevy, textSlevy, konecnaCenaNabidky } from "./slevaNabidky.js";
import * as ui from "./ui.js";
import { ulozitDoDokumentu } from "./dokumentyOneDrive.js";
import { stahnoutPorovnani } from "./porovnaniNabidek.js";
import { isConnected } from "./onedrive.js";

const S = {
  app:      { fontFamily: ui.pismo, background: ui.barvy.pozadi, minHeight: "100vh", color: ui.barvy.text, padding: "20px 28px" },
  card:     { ...ui.karta, marginBottom: 16 },
  input:    { ...ui.pole, padding: "8px 10px" },
  select:   { ...ui.pole, padding: "8px 10px" },
  label:    ui.popisek,
  btn:      (c) => ui.tlacitko(c),
  btnGhost: ui.tlacitkoObrys(),
  th:       { textAlign: "left", padding: "7px 8px", fontSize: 11, color: "#475569", borderBottom: "1px solid #e2e8f0", textTransform: "uppercase", letterSpacing: "0.05em" },
  td:       { padding: "5px 8px", fontSize: 13, color: "#1A1A1A" },
};

const fmtKc = (n) => (Number(n) || 0).toLocaleString("cs-CZ", { maximumFractionDigits: 2 }) + " Kč";
const uid = () => Date.now() + Math.random();
const RATE_PER_KM = 6.5; // Kč/km — stejný paušál jako v Knize jízd

// Stejné typy jako u poptávek/zakázek (App.jsx JOB_TYPES, Contracts.jsx
// TYPY_ZAKAZEK) — typ se řetězí celou cestou Nabídka → Poptávka → Zakázka.
const JOB_TYPES = [
  { id: "FVE", label: "FVE — Fotovoltaika" },
  { id: "FVR", label: "FVR — FVE rozšíření" },
  { id: "FVO", label: "FVO — FVE ohřev vody" },
  { id: "REA", label: "REA — Realizace na objednávku" },
  { id: "HRM", label: "HRM — Hromosvody" },
  { id: "ELK", label: "ELK — Elektroinstalace" },
  { id: "SRV", label: "SRV — Servis" },
  { id: "TKF", label: "TKF — Technická kontrola FVE" },
  { id: "PRJ", label: "PRJ — Projekce (3D návrh, statika, elektro projekt)" },
];

// Číslo nabídky: N-{typ}-{rok}-{pořadí}, např. N-SRV-2026-0001 nebo
// N-FVE-2026-0001. Pořadí se počítá zvlášť pro každý typ a rok z čerstvých
// dat v databázi (ne z lokálního stavu), duplicitu hlídá UNIQUE index
// quotes_cislo_key (sql-cislo-nabidky.sql).
const CISLOVANE_TYPY = ["FVE", "FVR", "FVO", "SRV", "HRM", "ELK", "REA", "TKF", "PRJ"];
// Hromosvody a elektroinstalace: nabídka pro zákazníka se skládá ze sekcí
// (název, popis, cena bez DPH) — cílová cena je u nich BEZ DPH.
const SEKCOVE_TYPY = ["HRM", "ELK"];
const SAZBY_DPH = [
  { v: 21, label: "21 %" },
  { v: 12, label: "12 % (bytová výstavba)" },
  { v: 0, label: "0 % (přenesená daňová povinnost)" },
];
async function dalsiCisloNabidky(typ) {
  const prefix = `N-${typ}-${new Date().getFullYear()}-`;
  const { data, error } = await supabase.from("quotes").select("cislo").like("cislo", `${prefix}%`);
  if (error) throw error;
  const max = (data || []).reduce((m, r) => Math.max(m, Number(String(r.cislo).slice(prefix.length)) || 0), 0);
  return prefix + String(max + 1).padStart(4, "0");
}

const PRAZDNA_NABIDKA = () => ({
  interni: {
    sazbaMd: 3200,   // Kč / MD (člověko-den) — jednotná sazba pro celou nabídku
    sazbaBod: 0,     // Kč / bod — pro řádky elektroinstalace účtované po bodech
    sazbaHod: 0,     // Kč / hodina — pro řádky elektroinstalace účtované hodinově
    radky: [],       // [{id, popis, dopravaKm, materialKc, pocetMd, pocetLidi, jednotka, kusovnik}]
    polozky: [],     // [{id, nazev, md}] — samostatné položky mimo fáze, např. revize, dokumentace
  },
  zakaznik: {
    cilovaCena: "",  // prodejní cena BEZ DPH — u FVE/FVR/SRV se přebírá z kalkulace, jinak = náklad + marže
    marzePct: "",    // marže jako přirážka k nákladu v % (HRM, ELK, bez typu); prázdné = VYCHOZI_MARZE
    dph: 21,         // sazba DPH v % — připočítá se až k ceně bez DPH
    sekce: [],       // [{id, nazev, castka}] — volné sekce, appka je nijak nepředepisuje
  },
  denniPlan: [],     // [{id, datum, pocetLidi, poznamka}] — rozvrh po dnech, přenese se do projektu/zakázky
  notes: "",
  fve: null,         // konfigurace FVE kalkulačky (jen u typu FVE) — viz FveCalculator.jsx
});

// Cena řádku interního nacenění: Počet MD (dní) se píše ručně a když na tom
// dni dělá víc lidí, Počet lidí to dál násobí (2 dny × 3 lidi = 6 MD).
// Celkovým MD se násobí práce; doprava se násobí jen počtem dní (stejná
// cesta, ať jede kdokoliv). Materiál je samostatný — nenásobí se vůbec,
// je to prostě celková částka materiálu na daný řádek.
// Samostatná (bezstavová) verze výpočtu celkové ceny nabídky — používá se
// pro KPI v seznamu nabídek, kde nechceme znovu procházet celý editor.
// ─── Cena nabídky: NÁKLAD + MARŽE = CENA BEZ DPH, + DPH = CENA S DPH ───────
// Všechny částky se vedou bez DPH, DPH se připočítá až na konci. U FVE,
// rozšíření a servisu počítá cenu kalkulace výše (FVE: materiál, práce,
// služby + marže; servis: součet úkonů) a do nabídky se propíše sama.
// U hromosvodů, elektroinstalací a nabídek bez typu je náklad z interního
// nacenění a marže se zadává v % jako přirážka k nákladu.
const VYCHOZI_MARZE = 25;
const KALKULACNI_TYPY = ["FVE", "FVR", "FVO", "SRV"];
function marzeNabidky(d, naklad) {
  const z = d?.zakaznik || {};
  if (z.marzePct !== undefined && z.marzePct !== "" && z.marzePct !== null) return Number(z.marzePct) || 0;
  // starší nabídka s ručně zadanou cenou → dopočítat, jaké marži odpovídá
  if (z.cilovaCena !== "" && z.cilovaCena != null && naklad > 0) return Math.round((Number(z.cilovaCena) / naklad - 1) * 10000) / 100;
  return VYCHOZI_MARZE;
}
// Hlavička nabídky; na užší obrazovce jen ikony, na mobilu je název na vlastním řádku.
const NAB_CSS = `
.nab-lista { position: sticky; top: var(--horni-lista, 0px); z-index: 20; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 8px 12px; margin-bottom: 12px; box-shadow: 0 4px 12px rgba(15,23,42,.06); text-align: left; }
.nab-radek { display: flex; align-items: center; gap: 8px; }
.nab-ceny { margin-top: 8px; gap: 6px 14px; flex-wrap: wrap; font-size: 13px; color: #475569; }
.nab-nazev { flex: 1 1 0; min-width: 0; padding: 0 4px; }
.nab-jmeno { font-size: 17px; font-weight: 800; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nab-pod { font-size: 12px; color: #475569; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nab-tl { min-height: 44px; min-width: 44px; padding: 0 12px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; color: #334155; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; white-space: nowrap; flex: none; }
.nab-tl:hover { background: #f8fafc; }
.nab-tl.on { background: #eff6ff; border-color: #93c5fd; color: #1e3a8a; }
.nab-tl.nab-ulozit { background: #15803d; border-color: #15803d; color: #fff; }
.nab-tl:disabled { opacity: .7; cursor: default; }
.nab-krok { min-height: 36px; border: 1px solid #e2e8f0; background: #f8fafc; color: #334155; border-radius: 8px; padding: 0 12px; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
@media (max-width: 1000px) { .nab-tl .nab-jen-pc { display: none; } .nab-tl { padding: 0 10px; } }
@media (max-width: 768px) {
  .nab-lista .nab-jen-pc { display: none !important; }
  .nab-radek { gap: 6px; flex-wrap: wrap; }
  .nab-nazev { order: -1; flex: 1 0 100%; padding: 0; }
  .nab-jmeno { font-size: 15px; }
  .nab-ulozit { margin-left: auto; }
  .nab-ceny { justify-content: space-between; }
}
`;

// ─── Způsob nacenění ────────────────────────────────────────────────────────
// kalkulace — cenu dává kalkulačka (FVE, servis, pravidla firmy u REA)
// naklad    — interní nacenění (náklad) + marže v %
// pevna     — cena = součet sekcí nabídky zapsaných ručně
// U FVE/FVR/FVO/SRV je kalkulačka vždy; u REA jde vybrat ze všech tří,
// u ostatních typů náklad + marže nebo pevná cena. Uloženo v data.zpusob.
const ZPUSOBY = { kalkulace: "Kalkulačka", naklad: "Náklad + marže", pevna: "Pevná cena" };
function zpusobyTypu(typ) {
  if (["FVE", "FVR", "FVO", "SRV"].includes(typ)) return ["kalkulace"];
  if (typ === "REA") return ["kalkulace", "naklad", "pevna"];
  return ["naklad", "pevna"];
}
function zpusobNabidky(d, typ) {
  const mozne = zpusobyTypu(typ);
  if (d?.zpusob && mozne.includes(d.zpusob)) return d.zpusob;
  if (typ === "REA") return d?.rea?.firmaId ? "kalkulace" : "naklad"; // starší nabídky REA
  return mozne[0];
}
// Typy pro výběr nové nabídky: popis a výchozí způsob výpočtu
const POPIS_TYPU = {
  FVE: ["Fotovoltaika", "ti-solar-panel", "Kalkulačka FVE"], FVR: ["Rozšíření FVE", "ti-battery-charging", "Kalkulačka FVE"],
  FVO: ["Ohřev vody z FVE", "ti-flame", "Kalkulačka FVE"], REA: ["Realizace pro firmu", "ti-building-factory", "Pravidla firmy"],
  HRM: ["Hromosvod", "ti-bolt", "Náklad + marže"], ELK: ["Elektroinstalace", "ti-plug", "Náklad + marže"],
  SRV: ["Servis FVE", "ti-tool", "Úkony servisu"], TKF: ["Technická kontrola FVE", "ti-clipboard-check", "Náklad + marže / pevná cena"],
  PRJ: ["Projekce", "ti-ruler-2", "Náklad + marže / pevná cena"],
};
// REA s vybranou firmou: cena = odměna podle pravidel firmy (ReaKalkulacka)
const reaSKalkulaci = (d, typ) => typ === "REA" && zpusobNabidky(d, typ) === "kalkulace" && !!d?.rea?.firmaId;
const soucetSekci = (d) => Math.round((d?.zakaznik?.sekce || []).reduce((s, x) => s + (Number(x.castka) || 0), 0) * 100) / 100;
function cenaNabidkyBezDph(d, typ, naklad) {
  if (reaSKalkulaci(d, typ)) return Math.round(vypocetRea(d.rea).celkem);
  if (KALKULACNI_TYPY.includes(typ)) return Math.round(Number(d?.zakaznik?.cilovaCena) || 0);
  if (zpusobNabidky(d, typ) === "pevna") return Math.round(soucetSekci(d));
  return Math.round(naklad * (1 + marzeNabidky(d, naklad) / 100));
}

// Řetězec ceny — stejné zobrazení v kartě nabídky i v souhrnu dole.
function RetezecCeny({ naklad, marzeKc, marzePct, cenaBez, dphPct, cenaS, poznamka }) {
  const dlazdice = [
    ["Náklad (bez DPH)", fmtKc(naklad), "#f87171"],
    [`+ Marže${marzePct != null ? ` ${String(marzePct).replace(".", ",")} %` : ""}`, fmtKc(marzeKc), marzeKc >= 0 ? "#16a34a" : "#dc2626"],
    ["= Cena bez DPH", fmtKc(cenaBez), "#0369a1"],
    [`+ DPH ${dphPct} %`, fmtKc(cenaS - cenaBez), "#64748b"],
    ["= Cena s DPH", fmtKc(cenaS), "#1A1A1A"],
  ];
  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 8 }}>
        {dlazdice.map(([l, v, c], i) => (
          <div key={l} style={{ background: i === 4 ? "#eff6ff" : "#fff", border: "1px solid " + (i === 4 ? "#93c5fd" : "#e2e8f0"), borderRadius: 10, padding: "8px 10px" }}>
            <div style={{ ...S.label, marginBottom: 2 }}>{l}</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: c, whiteSpace: "nowrap" }}>{v}</div>
          </div>
        ))}
      </div>
      {poznamka && <div style={{ fontSize: 11, color: "#475569", marginTop: 6 }}>{poznamka}</div>}
    </div>
  );
}

function computeQuoteTotals(qdata, typ) {
  const d = qdata || {};
  const sazbaMd = d?.interni?.sazbaMd || 0;
  const sazbaBod = d?.interni?.sazbaBod || 0;
  const sazbaHod = d?.interni?.sazbaHod || 0;
  const radky = d?.interni?.radky || [];
  const polozky = d?.interni?.polozky || [];
  const radkyV = radky.map(r => radekVypocet(r, sazbaMd, sazbaBod, sazbaHod));
  const celkemPolozkyMd = polozky.reduce((s, p) => s + (Number(p.md) || 0), 0);
  const celkemPolozkyKc = celkemPolozkyMd * sazbaMd;
  const celkemDoprava = radkyV.reduce((s, v) => s + v.doprava, 0);
  const celkemMaterial = radkyV.reduce((s, v) => s + v.material, 0);
  const celkemPrace = radkyV.reduce((s, v) => s + v.laborKc, 0) + celkemPolozkyKc;
  const celkemNaklad = celkemDoprava + celkemMaterial + celkemPrace;
  const zaklad = cenaNabidkyBezDph(d, typ, celkemNaklad); // bez DPH, před slevou
  const sl = vypocetSlevy(zaklad, d?.zakaznik?.cenaSDph, d?.zakaznik?.dph ?? 21, d?.zakaznik?.sleva);
  return { celkemNaklad, cilovaCena: sl ? sl.poBez : zaklad };
}

// Rozpis materiálu na položky (kusovník) — když u řádku existuje, materiál
// řádku se z něj dopočítá; jinak se použije ruční částka v materialKc.
const kusovnikSoucet = (items) => (items || []).reduce((s, it) => s + (Number(it.mnozstvi) || 0) * (Number(it.cenaZaJednotku) || 0), 0);

// Jednotka práce u řádku — výchozí "md" (člověko-den, počítá se jako dřív:
// dny × lidé × sazbaMd). "bod" a "hod" jsou pro menší zakázky (elektroinstalace
// po bodech/hodinách) — množství se čte ze stejného pole (pocetMd) a násobí
// příslušnou sazbou, bez násobení počtem lidí.
const radekVypocet = (r, sazbaMd, sazbaBod, sazbaHod) => {
  const jednotka = r.jednotka || "md";
  const material = (r.kusovnik && r.kusovnik.length > 0) ? kusovnikSoucet(r.kusovnik) : (Number(r.materialKc) || 0);

  if (jednotka === "bod" || jednotka === "hod") {
    const mnozstvi = Number(r.pocetMd) || 0;
    const sazba = jednotka === "bod" ? (Number(sazbaBod) || 0) : (Number(sazbaHod) || 0);
    const laborKc = mnozstvi * sazba;
    const doprava = (Number(r.dopravaKm) || 0) * RATE_PER_KM;
    return { dny: 0, lide: 0, md: 0, doprava, material, laborKc, cena: laborKc + doprava + material };
  }

  const dny = Number(r.pocetMd) || 0;
  const lide = Number(r.pocetLidi) || 1;
  const md = dny * lide;
  const doprava = (Number(r.dopravaKm) || 0) * RATE_PER_KM * dny;
  const laborKc = md * (Number(sazbaMd) || 0);
  const cena = laborKc + doprava + material;
  return { dny, lide, md, doprava, material, laborKc, cena };
};

// ─── Tabulka interního nacenění (MD) ────────────────────────────────────────
const JEDNOTKY_RADKU = [
  { id: "md", label: "MD (den)" },
  { id: "bod", label: "Bod" },
  { id: "hod", label: "Hodina" },
];

// Nejčastější položky u hromosvodů — rychlé tlačítko rovnou přidá řádek
// kusovníku, ať se nepíše pokaždé ručně od nuly.
const HRM_KUSOVNIK_POLOZKY = ["Jímač", "Svod", "Zemnič", "Svorka"];

// Rozpis materiálu na položky (množství × cena/jednotku) pro jeden řádek
// interního nacenění — používá se hlavně u hromosvodů, kde je materiál
// přirozeně v kusech/metrech, ne v jedné souhrnné částce.
function KusovnikRozpis({ kusovnik, setKusovnik }) {
  const items = kusovnik || [];
  const update = (id, key, value) => setKusovnik(items.map(it => it.id === id ? { ...it, [key]: value } : it));
  const remove = (id) => setKusovnik(items.filter(it => it.id !== id));
  const add = (nazev = "") => setKusovnik([...items, { id: uid(), nazev, mnozstvi: "", jednotka: "ks", cenaZaJednotku: "" }]);

  return (
    <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: 10 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        {HRM_KUSOVNIK_POLOZKY.map(n => (
          <button key={n} onClick={() => add(n)} style={{ ...S.btnGhost, padding: "3px 10px", fontSize: 11 }}>+ {n}</button>
        ))}
        <button onClick={() => add("")} style={{ ...S.btnGhost, padding: "3px 10px", fontSize: 11 }}>+ jiná položka</button>
      </div>
      {items.length === 0 ? (
        <div style={{ fontSize: 12, color: "#64748b" }}>Zatím žádné položky rozpisu — materiál se počítá z pole „Materiál (Kč)" vedle.</div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={S.th}>Položka</th>
              <th style={S.th}>Množství</th>
              <th style={S.th}>Jednotka</th>
              <th style={S.th}>Cena / jednotku</th>
              <th style={S.th}>Celkem</th>
              <th style={S.th}></th>
            </tr>
          </thead>
          <tbody>
            {items.map(it => (
              <tr key={it.id}>
                <td style={S.td}><input style={{ ...S.input, marginBottom: 0 }} value={it.nazev ?? ""} onChange={e => update(it.id, "nazev", e.target.value)} /></td>
                <td style={S.td}><input type="number" style={{ ...S.input, marginBottom: 0, width: 80 }} value={it.mnozstvi ?? ""} onChange={e => update(it.id, "mnozstvi", e.target.value)} /></td>
                <td style={S.td}>
                  <select style={{ ...S.select, width: 70 }} value={it.jednotka || "ks"} onChange={e => update(it.id, "jednotka", e.target.value)}>
                    <option value="ks">ks</option>
                    <option value="m">m</option>
                  </select>
                </td>
                <td style={S.td}><input type="number" style={{ ...S.input, marginBottom: 0, width: 100 }} value={it.cenaZaJednotku ?? ""} onChange={e => update(it.id, "cenaZaJednotku", e.target.value)} /></td>
                <td style={{ ...S.td, fontWeight: 600 }}>{fmtKc((Number(it.mnozstvi) || 0) * (Number(it.cenaZaJednotku) || 0))}</td>
                <td style={S.td}><button onClick={() => remove(it.id)} style={{ ...S.btn("#ef4444"), padding: "3px 8px", fontSize: 11 }}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function InterniTabulka({ radky, setRadky, sazbaMd, sazbaBod, sazbaHod }) {
  const update = (id, key, value) => setRadky(radky.map(r => r.id === id ? { ...r, [key]: value } : r));
  const remove = (id) => setRadky(radky.filter(r => r.id !== id));
  const add = () => setRadky([...radky, { id: uid(), popis: "", dopravaKm: "", materialKc: "", pocetMd: "", pocetLidi: "", jednotka: "md", kusovnik: [] }]);
  const [rozbaleno, setRozbaleno] = useState(() => new Set());
  const toggleRozpis = (id) => setRozbaleno(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  return (
    <div>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={S.th}>Popis (fáze / úkon)</th>
            <th style={S.th}>Jednotka</th>
            <th style={S.th}>Doprava (km)</th>
            <th style={S.th}>Množství</th>
            <th style={S.th}>Počet lidí</th>
            <th style={S.th}>Materiál (Kč)</th>
            <th style={S.th}>Celkem MD</th>
            <th style={S.th}>Cena</th>
            <th style={S.th}></th>
          </tr>
        </thead>
        <tbody>
          {radky.map(r => {
            const v = radekVypocet(r, sazbaMd, sazbaBod, sazbaHod);
            const jednotka = r.jednotka || "md";
            const maRozpis = (r.kusovnik || []).length > 0;
            return (
              <Fragment key={r.id}>
                <tr>
                  <td style={S.td}><input style={{ ...S.input, marginBottom: 0 }} value={r.popis ?? ""} onChange={e => update(r.id, "popis", e.target.value)} /></td>
                  <td style={S.td}>
                    <select style={{ ...S.select, width: 92 }} value={jednotka} onChange={e => update(r.id, "jednotka", e.target.value)}>
                      {JEDNOTKY_RADKU.map(j => <option key={j.id} value={j.id}>{j.label}</option>)}
                    </select>
                  </td>
                  <td style={S.td}><input type="number" style={{ ...S.input, marginBottom: 0, width: 90 }} value={r.dopravaKm ?? ""} onChange={e => update(r.id, "dopravaKm", e.target.value)} /></td>
                  <td style={S.td}><input type="number" style={{ ...S.input, marginBottom: 0, width: 90 }} value={r.pocetMd ?? ""} onChange={e => update(r.id, "pocetMd", e.target.value)} /></td>
                  <td style={S.td}><input type="number" style={{ ...S.input, marginBottom: 0, width: 80 }} disabled={jednotka !== "md"} value={r.pocetLidi ?? ""} onChange={e => update(r.id, "pocetLidi", e.target.value)} /></td>
                  <td style={S.td}>
                    {maRozpis ? (
                      <input type="number" style={{ ...S.input, marginBottom: 0, width: 110 }} value={v.material} disabled title="Spočítáno z rozpisu materiálu níže" />
                    ) : (
                      <input type="number" style={{ ...S.input, marginBottom: 0, width: 110 }} value={r.materialKc ?? ""} onChange={e => update(r.id, "materialKc", e.target.value)} />
                    )}
                  </td>
                  <td style={{ ...S.td, color: "#a78bfa", fontWeight: 700, whiteSpace: "nowrap" }}>{Math.round(v.md * 100) / 100}</td>
                  <td style={{ ...S.td, color: "#f87171", fontWeight: 700, whiteSpace: "nowrap" }}>{fmtKc(v.cena)}</td>
                  <td style={{ ...S.td, whiteSpace: "nowrap" }}>
                    <button onClick={() => toggleRozpis(r.id)} style={{ ...S.btnGhost, padding: "4px 9px", fontSize: 11, marginRight: 4 }}>{rozbaleno.has(r.id) ? "▲" : "▼"} rozpis</button>
                    <button onClick={() => remove(r.id)} style={{ ...S.btn("#ef4444"), padding: "4px 9px", fontSize: 11 }}>✕</button>
                  </td>
                </tr>
                {rozbaleno.has(r.id) && (
                  <tr>
                    <td colSpan={9} style={{ ...S.td, padding: "6px 8px 14px" }}>
                      <KusovnikRozpis kusovnik={r.kusovnik} setKusovnik={kusovnik => update(r.id, "kusovnik", kusovnik)} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
          {radky.length === 0 && (
            <tr><td colSpan={9} style={{ ...S.td, color: "#64748b", padding: "12px 8px" }}>Zatím žádné řádky interního nacenění.</td></tr>
          )}
        </tbody>
      </table>
      <button onClick={add} style={{ ...S.btnGhost, marginTop: 10, padding: "6px 14px", fontSize: 12 }}>+ Přidat řádek</button>
    </div>
  );
}

// ─── Samostatné položky (revize, dokumentace, cokoli mimo fáze) ─────────────
// historicke = ploché pole položek ze VŠECH dřívějších nabídek (napříč typy,
// tedy i mimo FVE — servis, hromosvody, elektroinstalace...), aby appka
// mohla při psaní napovědět, kolik MD podobná položka trvala naposledy,
// místo aby se to pokaždé odhadovalo od nuly.
function PolozkyTabulka({ polozky, setPolozky, sazbaMd, historicke }) {
  const [suggestFor, setSuggestFor] = useState(null); // id řádku, u kterého se zrovna napovídá
  const update = (id, key, value) => setPolozky(polozky.map(p => p.id === id ? { ...p, [key]: value } : p));
  const remove = (id) => setPolozky(polozky.filter(p => p.id !== id));
  const add = () => setPolozky([...polozky, { id: uid(), nazev: "", md: "" }]);

  const findSuggestions = (text) => {
    if (!text || text.length < 2 || !historicke?.length) return [];
    const q = text.toLowerCase();
    const matches = historicke.filter(h => h.nazev?.toLowerCase().includes(q));
    const byName = new Map();
    matches.forEach(h => byName.set(h.nazev.toLowerCase(), h)); // poslední v pořadí (od nejnovější nabídky) vyhraje
    return [...byName.values()].slice(0, 6);
  };

  return (
    <div style={{ marginTop: 18 }}>
      <div style={{ fontSize: 12, color: "#475569", marginBottom: 8 }}>Samostatné položky (mimo fáze výše) — např. revize, dokumentace, zaškolení. Při psaní appka napoví z dřívějších nabídek, kolik MD podobná položka trvala.</div>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th style={S.th}>Název položky</th><th style={S.th}>MD</th><th style={S.th}>Cena</th><th style={S.th}></th></tr></thead>
        <tbody>
          {polozky.map(p => {
            const md = Number(p.md) || 0;
            const cena = md * (Number(sazbaMd) || 0);
            const suggestions = suggestFor === p.id ? findSuggestions(p.nazev) : [];
            return (
              <tr key={p.id}>
                <td style={{ ...S.td, position: "relative" }}>
                  <input style={{ ...S.input, marginBottom: 0 }} placeholder="např. Revize, Dokumentace..." value={p.nazev}
                    onChange={e => { update(p.id, "nazev", e.target.value); setSuggestFor(p.id); }}
                    onBlur={() => setTimeout(() => setSuggestFor(s => s === p.id ? null : s), 150)} />
                  {suggestions.length > 0 && (
                    <div style={{ position: "absolute", zIndex: 99, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 8, minWidth: 220, top: "100%", boxShadow: "0 4px 16px #0000001a" }}>
                      {suggestions.map((h, i) => (
                        <div key={i} style={{ padding: "7px 11px", cursor: "pointer", fontSize: 12, display: "flex", justifyContent: "space-between", gap: 10, borderBottom: "1px solid #f1f5f9" }}
                          onClick={() => { update(p.id, "nazev", h.nazev); update(p.id, "md", h.md); setSuggestFor(null); }}>
                          <span style={{ color: "#1A1A1A", fontWeight: 500 }}>{h.nazev}</span>
                          <span style={{ color: "#475569", flexShrink: 0 }}>{h.md} MD</span>
                        </div>
                      ))}
                    </div>
                  )}
                </td>
                <td style={S.td}><input type="number" style={{ ...S.input, marginBottom: 0, width: 90 }} value={p.md} onChange={e => update(p.id, "md", e.target.value)} /></td>
                <td style={{ ...S.td, color: "#f87171", fontWeight: 700, whiteSpace: "nowrap" }}>{fmtKc(cena)}</td>
                <td style={S.td}><button onClick={() => remove(p.id)} style={{ ...S.btn("#ef4444"), padding: "4px 9px", fontSize: 11 }}>✕</button></td>
              </tr>
            );
          })}
          {polozky.length === 0 && (
            <tr><td colSpan={4} style={{ ...S.td, color: "#64748b", padding: "10px 8px" }}>Zatím žádné samostatné položky.</td></tr>
          )}
        </tbody>
      </table>
      <button onClick={add} style={{ ...S.btnGhost, marginTop: 10, padding: "6px 14px", fontSize: 12 }}>+ Přidat položku</button>
    </div>
  );
}

// ─── Tabulka sekcí pro zákazníka ─────────────────────────────────────────────
function SekceTabulka({ sekce, setSekce }) {
  const update = (id, key, value) => setSekce(sekce.map(s => s.id === id ? { ...s, [key]: value } : s));
  const remove = (id) => setSekce(sekce.filter(s => s.id !== id));
  const add = () => setSekce([...sekce, { id: uid(), nazev: "", popis: "", castka: "" }]);

  return (
    <div>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th style={S.th}>Název sekce (vlastní)</th><th style={S.th}>Popis pro zákazníka</th><th style={S.th}>Částka (Kč)</th><th style={S.th}></th></tr></thead>
        <tbody>
          {sekce.map(s => (
            <tr key={s.id}>
              <td style={{ ...S.td, width: "28%" }}><input style={{ ...S.input, marginBottom: 0 }} placeholder="např. Materiál, Montáž, Doprava a revize..." value={s.nazev} onChange={e => update(s.id, "nazev", e.target.value)} /></td>
              <td style={S.td}><textarea style={{ ...S.input, marginBottom: 0, minHeight: 36, resize: "vertical", fontFamily: "inherit" }} placeholder="co přesně zahrnuje (nepovinné)" value={s.popis ?? ""} onChange={e => update(s.id, "popis", e.target.value)} /></td>
              <td style={S.td}><input type="number" style={{ ...S.input, marginBottom: 0, width: 130 }} value={s.castka} onChange={e => update(s.id, "castka", e.target.value)} /></td>
              <td style={S.td}><button onClick={() => remove(s.id)} style={{ ...S.btn("#ef4444"), padding: "4px 9px", fontSize: 11 }}>✕</button></td>
            </tr>
          ))}
          {sekce.length === 0 && (
            <tr><td colSpan={4} style={{ ...S.td, color: "#64748b", padding: "12px 8px" }}>Zatím žádné sekce — přidej vlastní členění, které dává smysl u téhle zakázky.</td></tr>
          )}
        </tbody>
      </table>
      <button onClick={add} style={{ ...S.btnGhost, marginTop: 10, padding: "6px 14px", fontSize: 12 }}>+ Přidat sekci</button>
    </div>
  );
}

// ─── Co je / není v ceně (hromosvody, elektroinstalace) ─────────────────────
// Stejné chování jako v kalkulačce FVE: položky jde odškrtnout, smazat nebo
// přidat vlastní; do nabídky jdou jen zaškrtnuté.
function SeznamVCene({ nadpis, polozky, onChange }) {
  const [novy, setNovy] = useState("");
  const pridat = () => {
    if (!novy.trim()) return;
    onChange([...polozky, { id: String(uid()), text: novy.trim(), checked: true }]);
    setNovy("");
  };
  return (
    <div>
      <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 6 }}>{nadpis}</div>
      {polozky.map(it => (
        <div key={it.id} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
          <input type="checkbox" checked={it.checked} onChange={() => onChange(polozky.map(x => x.id === it.id ? { ...x, checked: !x.checked } : x))} />
          <span style={{ flex: 1, fontSize: 13, color: it.checked ? "#1A1A1A" : "#64748b", textDecoration: it.checked ? "none" : "line-through" }}>{it.text}</span>
          <button onClick={() => onChange(polozky.filter(x => x.id !== it.id))} style={{ ...S.btn("#ef4444"), padding: "2px 8px", fontSize: 10 }}>✕</button>
        </div>
      ))}
      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        <input style={S.input} placeholder="+ přidat položku" value={novy} onChange={e => setNovy(e.target.value)} onKeyDown={e => e.key === "Enter" && pridat()} />
        <button style={{ ...S.btnGhost, padding: "6px 12px", fontSize: 12 }} onClick={pridat}>Přidat</button>
      </div>
    </div>
  );
}

// Náhled nabídky pro hromosvody (HRM) a elektroinstalace (ELK): položky =
// sekce (název, popis, cena bez DPH), specifikace = u HRM rozpis materiálu
// z kusovníků, u ELK počet bodů / hodin. Úpravy textů jdou do data.zakaznik.nahled.
function NahledSekcove({ quoteId, verze, varianty, renderVarianta, onNovaVarianta, onVystup, type, data, setData, cilovaCena, dphPct, sleva, customer, obchodAdresa, quote, currentUser, odeslane, onOdeslano, onSave, onOtevritPostu }) {
  const sekce = data.zakaznik.sekce || [];
  const ukony = sekce
    .filter(s => (s.nazev || "").trim() || (s.popis || "").trim())
    .map(s => ({ id: s.id, nazev: s.nazev || "", popis: s.popis || "", cena: s.castka ?? "", ks: "" }));
  const radkyInt = data.interni.radky || [];
  let radky = [];
  if (type === "HRM") {
    const grouped = {};
    radkyInt.flatMap(r => r.kusovnik || []).forEach(it => {
      const nazev = (it.nazev || "").trim();
      if (!nazev) return;
      const klic = nazev + "|" + (it.jednotka || "ks");
      if (!grouped[klic]) grouped[klic] = { nazev, jednotka: it.jednotka || "ks", mnozstvi: 0 };
      grouped[klic].mnozstvi += Number(it.mnozstvi) || 0;
    });
    radky = Object.values(grouped).filter(g => g.mnozstvi > 0)
      .map(g => ({ label: g.nazev, ks: `${Math.round(g.mnozstvi * 100) / 100} ${g.jednotka}`, hodnota: "" }));
  } else {
    const sumBod = radkyInt.filter(r => r.jednotka === "bod").reduce((s, r) => s + (Number(r.pocetMd) || 0), 0);
    const sumHod = radkyInt.filter(r => r.jednotka === "hod").reduce((s, r) => s + (Number(r.pocetMd) || 0), 0);
    if (sumBod) radky.push({ label: "Elektroinstalační body (zásuvky, vypínače, světelné vývody…)", ks: `${sumBod}`, hodnota: "" });
    if (sumHod) radky.push({ label: "Práce v hodinové sazbě", ks: `${sumHod} h`, hodnota: "" });
  }
  const texty = textyNabidky({ jobType: type, ukony, radky });
  const vychozi = seznamyPodleTypu(type);
  const zahrnuto = (data.zakaznik.zahrnutoItems || vychozi.zahrnutoItems).filter(it => it.checked).map(it => it.text);
  const nezahrnuto = (data.zakaznik.nezahrnutoItems || vychozi.nezahrnutoItems).filter(it => it.checked).map(it => it.text);
  const cenaBezDph = Math.round(Number(cilovaCena) || 0);
  const cenaSDph = Math.round(cenaBezDph * (1 + dphPct / 100));
  const soucetSekci = sekce.reduce((s, x) => s + (Number(x.castka) || 0), 0);
  const upozorneni = [
    cenaBezDph <= 0 && "cena (vyplň interní nacenění — cena = náklad + marže)",
    ukony.length > 0 && Math.abs(soucetSekci - cenaBezDph) >= 1 && `součet položek ${fmtKc(soucetSekci)} nesedí na cenu bez DPH ${fmtKc(cenaBezDph)} (uprav sekce)`,
  ].filter(Boolean);
  const nastavZakaznik = (patch) => setData({ ...data, zakaznik: { ...data.zakaznik, ...patch } });
  return (
    <NabidkaNahled
      texty={texty}
      ukony={ukony}
      onUkonyChange={(nove) => nastavZakaznik({
        sekce: sekce.map(s => { const x = nove.find(n => n.id === s.id); return x ? { ...s, nazev: x.nazev, popis: x.popis } : s; }),
      })}
      cenaSDph={sleva ? sleva.poS : cenaSDph}
      cenaBezDph={sleva ? sleva.poBez : cenaBezDph}
      sleva={sleva}
      dphPct={dphPct}
      zahrnuto={zahrnuto}
      nezahrnuto={nezahrnuto}
      seznamNoveFve={false}
      upozorneni={upozorneni}
      poznamkaVychozi={data.notes || ""}
      upravy={data.zakaznik.nahled}
      onUpravy={(nahled) => nastavZakaznik({ nahled })}
      customerName={customer?.name}
      adresa={(data.zakaznik.adresa || "").trim() || obchodAdresa || customer?.address}
      customerEmail={customer?.email || customer?.email_contact || ""}
      cisloNabidky={quote?.cislo}
      vystaveno={quote?.vystaveno}
      oz={{ jmeno: currentUser?.name || "", email: currentUser?.email || "", employeeId: currentUser?.employeeId ?? null }}
      odeslane={odeslane}
      onOdeslano={onOdeslano}
      isAdmin={currentUser?.role === "admin"}
      onSave={onSave}
      onOtevritPostu={onOtevritPostu}
      quoteId={quoteId}
      verze={verze}
      varianty={varianty}
      renderVarianta={renderVarianta}
      onNovaVarianta={onNovaVarianta}
      onVystup={onVystup}
      typ={type}
      S={S}
    />
  );
}

export default function Pricing({ customers, currentUser, onConvertToDeal, initialQuoteId, onClearInitial, navrhZObchodu, onClearNavrh, onZpetDoObchodu, onNovyZakaznik, onOtevritPostu }) {
  const [quotes, setQuotes] = useState([]);
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState(null);
  const [name, setName] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [status, setStatus] = useState("Návrh");
  const [type, setType] = useState("");
  const [data, setData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [converting, setConverting] = useState(false);
  const savedSnapshotRef = useRef(null);
  const [typeFilter, setTypeFilter] = useState("vse");
  const [nahledOtevren, setNahledOtevren] = useState(false);
  // Režim „U zákazníka“ z kalkulačky FVE — schová i souhrn nákladů a marže pod ní.
  const [uZakaznika, setUZakaznika] = useState(false);
  // Údaje nabídky (název, typ, zákazník, stav): null = otevřené, jen když něco chybí
  const [udajeOtevrene, setUdajeOtevrene] = useState(null);
  // Krátká potvrzovací hláška nahoře (uloženo, odesláno, zkopírováno…).
  const [hlaska, setHlaska] = useState(null);
  const hlaskaTimer = useRef(null);
  const ukazHlasku = (text) => {
    clearTimeout(hlaskaTimer.current);
    setHlaska(text);
    hlaskaTimer.current = setTimeout(() => setHlaska(null), 4000);
  };
  useEffect(() => () => clearTimeout(hlaskaTimer.current), []);
  // Upozornění, že se kopie nabídky neuložila na OneDrive (okno v appce, ne window.alert).
  const [chybaOneDrive, setChybaOneDrive] = useState(null);
  const hlaskaEl = <>
    {hlaska && (
      <div role="status" style={{ position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 9999, background: "#15803d", color: "#fff", borderRadius: 10, padding: "10px 18px", fontSize: 14, fontWeight: 600, boxShadow: "0 6px 20px rgba(0,0,0,.2)", maxWidth: "90vw" }}
        onClick={() => setHlaska(null)}>
        {hlaska}
      </div>
    )}
    {chybaOneDrive && (
      <div role="dialog" aria-modal="true" aria-labelledby="nab-od-titulek" style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", zIndex: 10000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
        <div style={{ background: "#fff", borderRadius: 12, padding: 20, maxWidth: 440, width: "100%", boxShadow: "0 20px 50px rgba(0,0,0,.3)" }}>
          <div id="nab-od-titulek" style={{ fontSize: 17, fontWeight: 800, color: "#991b1b", marginBottom: 8 }}>⚠ Na OneDrive se neuložilo</div>
          <div style={{ fontSize: 14, color: "#334155", whiteSpace: "pre-line", marginBottom: 16 }}>{chybaOneDrive}</div>
          <div style={{ textAlign: "right" }}><button type="button" autoFocus onClick={() => setChybaOneDrive(null)} style={{ background: "#0f172a", color: "#fff", border: "none", borderRadius: 8, padding: "8px 18px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>OK</button></div>
        </div>
      </div>
    )}
  </>;
  const nahledRef = useRef(null);
  const kalkRef = useRef(null);
  const [volbaTypu, setVolbaTypu] = useState(false); // nová nabídka: nejdřív výběr typu
  const [firmyRea, setFirmyRea] = useState(null);     // firmy pro výběr u REA
  const [reaVyber, setReaVyber] = useState(false);
  const [fveNahled, setFveNahled] = useState(0);      // počítadlo: otevřít záložku nabídky v kalkulačce
  const [nakladOtevren, setNakladOtevren] = useState(null); // null = podle způsobu
  const [statusFilter, setStatusFilter] = useState("vse");

  useEffect(() => {
    supabase.from("quotes").select("*").order("updated_at", { ascending: false }).then(({ data: d }) => setQuotes(d || []));
  }, []);

  // Stará data (před přechodem na interní/MD model) nemusí mít nové klíče —
  // doplníme prázdnou kostru, ať appka nespadne na starších nabídkách.
  const normalize = (d) => ({
    ...PRAZDNA_NABIDKA(),
    ...d,
    interni: { ...PRAZDNA_NABIDKA().interni, ...(d?.interni || {}) },
    zakaznik: { ...PRAZDNA_NABIDKA().zakaznik, ...(d?.zakaznik || {}) },
    denniPlan: d?.denniPlan || [],
    fve: d?.fve || null,
  });

  // Evidence odeslaných nabídek (kopie HTML) pro otevřenou nabídku.
  const [odeslane, setOdeslane] = useState([]);
  const nactiOdeslane = async (quoteId) => {
    if (!quoteId) { setOdeslane([]); return; }
    const { data: rows } = await supabase.from("nabidky_odeslane")
      .select("id, cislo, cena, odeslal, created_at, onedrive_url, onedrive_chyba").eq("quote_id", quoteId).order("created_at", { ascending: true });
    setOdeslane(rows || []);
  };
  // Odeslané kopie nabídek, které se nepovedlo uložit na OneDrive (upozornění zůstává, dokud se nenahrají).
  const [odCeka, setOdCeka] = useState([]);
  const nactiOdCeka = async () => {
    const { data: rows } = await supabase.from("nabidky_odeslane").select("id, quote_id, cislo, onedrive_chyba, created_at")
      .is("onedrive_url", null).not("onedrive_chyba", "is", null).order("created_at", { ascending: true });
    setOdCeka(rows || []);
    return rows || [];
  };
  // Složka zakázky jako u fotek a dokumentů z Průběhu: název zakázky, jinak název z Průběhu, jinak název nabídky.
  const slozkaNabidky = async (quoteId) => {
    const { data: pr } = await supabase.from("zakazky_prubeh").select("nazev, contract_id").eq("quote_id", quoteId).order("created_at", { ascending: true }).limit(1).maybeSingle();
    if (pr?.contract_id) {
      const { data: k } = await supabase.from("contracts").select("name").eq("id", pr.contract_id).maybeSingle();
      if (k?.name) return k.name;
    }
    return pr?.nazev || quotes.find((q) => q.id === quoteId)?.name || `Nabídka ${quoteId}`;
  };
  // Nahraje kopii odeslané nabídky do FirmaCRM/Zakázky/<zakázka>/Dokumenty a zapíše výsledek.
  const nabidkuNaOneDrive = async ({ id, quote_id, cislo, html }) => {
    let url = null, chyba = null;
    try {
      if (html == null) {
        const { data, error } = await supabase.from("nabidky_odeslane").select("html").eq("id", id).maybeSingle();
        if (error || !data) throw new Error(error?.message || "kopie nabídky nenalezena");
        html = data.html;
      }
      const q = quotes.find((x) => x.id === quote_id);
      const res = await ulozitDoDokumentu(await slozkaNabidky(quote_id), `Nabídka ${cislo || q?.cislo || quote_id} ${q?.name || ""}.html`, new Blob([html], { type: "text/html" }), "text/html");
      if (res) url = res.webUrl; else chyba = "OneDrive není připojený";
    } catch (e) {
      console.warn("Uložení nabídky na OneDrive selhalo:", e);
      chyba = e.message || String(e);
    }
    await supabase.from("nabidky_odeslane").update({ onedrive_url: url, onedrive_chyba: chyba }).eq("id", id);
    return { url, chyba };
  };
  const [nahravamOd, setNahravamOd] = useState(false);
  const zkusitNabidkyZnovu = async (polozky, tiche = false) => {
    if (!polozky.length) return;
    setNahravamOd(true);
    let ok = 0, posledniChyba = "";
    for (const p of polozky) { const v = await nabidkuNaOneDrive(p); if (v.url) ok++; else posledniChyba = v.chyba; }
    setNahravamOd(false);
    await nactiOdCeka();
    if (activeId) await nactiOdeslane(activeId);
    if (tiche && !ok) return;
    if (ok === polozky.length) ukazHlasku(`✓ Uloženo na OneDrive do složky Dokumenty (${ok === 1 ? "1 nabídka" : `${ok} nabídky`})`);
    else if (!tiche) setChybaOneDrive(`Uloženo ${ok} z ${polozky.length}.\n\nDůvod: ${posledniChyba}\n\nUpozornění zůstává, dokud se nabídky nenahrají. Zkontroluj připojení OneDrivu a zkus to znovu.`);
  };
  useEffect(() => {
    let zruseno = false;
    nactiOdCeka().then((ceka) => { if (!zruseno && ceka.length && isConnected()) zkusitNabidkyZnovu(ceka, true); });
    return () => { zruseno = true; };
    // jen jednou po otevření Nacenění
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    let zruseno = false;
    if (!activeId) return undefined;
    supabase.from("nabidky_odeslane").select("id, cislo, cena, odeslal, created_at, onedrive_url, onedrive_chyba").eq("quote_id", activeId)
      .order("created_at", { ascending: true })
      .then(({ data: rows }) => { if (!zruseno) setOdeslane(rows || []); });
    return () => { zruseno = true; };
  }, [activeId]);

  // ── Historie nabídky: automatické záznamy (stav, cena, sleva, verze,
  // odeslání) + ručně zapsané informace („klient chce menší baterii“…). ──
  const [historie, setHistorie] = useState([]);
  const [novaInfo, setNovaInfo] = useState("");
  const [upravaMarze, setUpravaMarze] = useState(null); // cílová marže (%) v rámečku slevy; null = zavřeno
  // Aktuální akce firmy (např. Vánoční sleva) — jedna pro všechny nabídky,
  // mění se během roku (app_settings "nabidky_akce"). Do nabídky se vloží
  // tlačítkem jako sleva v Kč s DPH s podmínkou pro zákazníka.
  const [akce, setAkce] = useState(null);
  const [akceForm, setAkceForm] = useState(null); // null = editor zavřený
  useEffect(() => {
    supabase.from("app_settings").select("value").eq("key", "nabidky_akce").maybeSingle()
      .then(({ data: d }) => setAkce(d?.value || null));
  }, []);
  const ulozAkci = async () => {
    const v = { nazev: String(akceForm.nazev || "").trim(), slevaKc: String(akceForm.slevaKc || "").trim(), text: String(akceForm.text || "").trim() };
    const { error } = await supabase.from("app_settings").upsert({ key: "nabidky_akce", value: v, updated_at: new Date().toISOString() });
    if (error) { alert("Akci se nepodařilo uložit: " + error.message); return; }
    setAkce(v); setAkceForm(null);
  };
  const aktivniRef = useRef(null);
  useEffect(() => {
    aktivniRef.current = activeId;
    let zruseno = false;
    if (!activeId) return undefined;
    supabase.from("nabidky_historie").select("*").eq("quote_id", activeId).order("created_at", { ascending: false })
      .then(({ data: rows }) => { if (!zruseno) setHistorie(rows || []); });
    return () => { zruseno = true; };
  }, [activeId]);
  const zapsatHistorii = async (quoteId, zaznamy) => {
    const rows = zaznamy.filter(Boolean).map((z) => ({ quote_id: quoteId, kdo: currentUser?.name || null, typ: z.typ, text: z.text }));
    if (!quoteId || !rows.length) return true;
    const { data: nove, error } = await supabase.from("nabidky_historie").insert(rows).select();
    if (error) { console.warn("Historii nabídky se nepodařilo zapsat:", error.message); return false; }
    if (quoteId === aktivniRef.current) setHistorie((h) => [...(nove || []).reverse(), ...h]);
    return true;
  };
  const pridatInfo = async () => {
    const text = novaInfo.trim();
    if (!text) return;
    if (!activeId) { alert("Nabídku nejdřív ulož."); return; }
    if (await zapsatHistorii(activeId, [{ typ: "poznamka", text }])) { setNovaInfo(""); ukazHlasku("✓ Informace zapsaná k nabídce"); }
    else alert("Informaci se nepodařilo zapsat.");
  };

  // ── Verze nabídky: klient chce víc variant → kopie propojené s první nabídkou ──
  const korenVerze = (q) => (q ? q.verze_od || q.id : null);
  const verzeNabidky = (q) => {
    const k = korenVerze(q);
    return k ? quotes.filter((x) => (x.verze_od || x.id) === k).sort((a, b) => (a.verze || 1) - (b.verze || 1)) : [];
  };
  const novaVerze = async () => {
    const q = quotes.find((x) => x.id === activeId);
    if (!q) { alert("Nabídku nejdřív ulož."); return; }
    if (hasUnsavedChanges()) { alert("Máš neuložené změny — nejdřív nabídku ulož (💾 Uložit), nová verze vznikne z uložené podoby."); return; }
    const koren = quotes.find((x) => x.id === korenVerze(q)) || q;
    const n = Math.max(...verzeNabidky(q).map((x) => x.verze || 1)) + 1;
    const row = {
      name: `${(koren.name || "Nabídka").replace(/ – verze \d+$/, "")} – verze ${n}`,
      customer_id: q.customer_id, status: "Návrh", type: q.type, data: q.data, deal_id: q.deal_id || null,
      verze_od: koren.id, verze: n, updated_at: new Date().toISOString(),
      ...(koren.cislo ? { cislo: `${koren.cislo}-V${n}`, vystaveno: new Date().toLocaleDateString("sv-SE") } : {}),
    };
    setSaving(true);
    const { data: inserted, error } = await supabase.from("quotes").insert(row).select().single();
    setSaving(false);
    if (error) { alert("Novou verzi se nepodařilo založit: " + error.message); return; }
    setQuotes((qs) => [inserted, ...qs]);
    await zapsatHistorii(q.id, [{ typ: "verze", text: `Vytvořena verze ${n}${inserted.cislo ? ` (${inserted.cislo})` : ""}.` }]);
    await zapsatHistorii(inserted.id, [{ typ: "verze", text: `Verze ${n} vznikla kopií nabídky ${q.cislo || q.name}.` }]);
    openQuote(inserted);
    ukazHlasku(`✓ Založena verze ${n}${inserted.cislo ? ` — ${inserted.cislo}` : ""}. Uprav ji a ulož.`);
  };

  // Klient schválil jednu z verzí: ostatní verze → Zamítnuto (nevybráno) a
  // zakázka v Průběhu se přepojí na schválenou verzi.
  const poSchvaleniVerze = async (q, cenaBez) => {
    const skupina = verzeNabidky(q).filter((x) => x.id !== q.id);
    if (!skupina.length) return;
    const oznaceni = `verzi ${q.verze || 1}${q.cislo ? ` (${q.cislo})` : ""}`;
    const otevrene = skupina.filter((x) => x.status !== "Zamítnuto");
    if (otevrene.length && confirm(`Klient schválil ${oznaceni}.\n\nOstatní verze (${otevrene.map((x) => x.cislo || x.name).join(", ")}) označit jako Zamítnuto — nevybrané?`)) {
      const { error } = await supabase.from("quotes").update({ status: "Zamítnuto", updated_at: new Date().toISOString() }).in("id", otevrene.map((x) => x.id));
      if (error) alert("Ostatní verze se nepodařilo označit: " + error.message);
      else {
        setQuotes((qs) => qs.map((x) => (otevrene.some((o) => o.id === x.id) ? { ...x, status: "Zamítnuto" } : x)));
        for (const o of otevrene) await zapsatHistorii(o.id, [{ typ: "stav", text: `Stav: ${o.status} → Zamítnuto — klient vybral ${oznaceni}.` }]);
      }
    }
    const { data: zakazky } = await supabase.from("zakazky_prubeh").select("id, quote_id").in("quote_id", skupina.map((x) => x.id));
    if (zakazky?.length) {
      // Cenu přepsat jen u jediné zakázky (víc zakázek z nabídky mají ceny rozdělené).
      const patch = { quote_id: q.id, updated_at: new Date().toISOString(), ...(zakazky.length === 1 && cenaBez > 0 ? { hodnota: cenaBez } : {}) };
      const { error } = await supabase.from("zakazky_prubeh").update(patch).in("id", zakazky.map((z) => z.id));
      if (error) { alert("Zakázku v Průběhu se nepodařilo přepojit na schválenou verzi: " + error.message); return; }
      await supabase.from("zakazky_poznamky").insert(zakazky.map((z) => ({
        prubeh_id: z.id, kdo: currentUser?.name || "Systém", system: true,
        text: `Klient schválil ${oznaceni} — zakázka přepojená na ni${patch.hodnota ? ` (cena ${fmtKc(patch.hodnota)} bez DPH)` : ""}.`,
      })));
      await zapsatHistorii(q.id, [{ typ: "verze", text: `Zakázka v Průběhu přepojená na tuto verzi.` }]);
    }
  };

  // Nabídka odeslána zákazníkovi: uloží přesnou kopii a přepne stav na Odesláno
  // (Schváleno/Zamítnuto se nepřepisuje). Jen pro uloženou nabídku bez
  // neuložených změn, ať kopie odpovídá tomu, co je v databázi.
  const oznacitOdeslano = async ({ html, cena, dalsi = [] }) => {
    if (!activeId) { alert("Nabídku nejdřív ulož."); return; }
    if (hasUnsavedChanges()) { alert("Máš neuložené změny — nejdřív nabídku ulož (💾 Uložit), ať odeslaná kopie odpovídá uložené nabídce."); return; }
    const cislo = quotes.find((q) => q.id === activeId)?.cislo || null;
    const { data: kopie, error } = await supabase.from("nabidky_odeslane").insert({
      quote_id: activeId, cislo, cena: Math.round(Number(cena) || 0), html, odeslal: currentUser?.name || null,
    }).select("id").single();
    if (error) { alert("Kopii nabídky se nepodařilo uložit: " + error.message); return; }
    const od = await nabidkuNaOneDrive({ id: kopie.id, quote_id: activeId, cislo, html });
    await zapsatHistorii(activeId, [{ typ: "odeslano", text: `Odesláno zákazníkovi — ${fmtKc(cena)} s DPH.` }]);
    if (status === "Návrh") {
      const { error: e2 } = await supabase.from("quotes").update({ status: "Odesláno", updated_at: new Date().toISOString() }).eq("id", activeId);
      if (e2) { alert("Kopie je uložená, ale stav se nepodařilo změnit: " + e2.message); }
      else {
        setStatus("Odesláno");
        setQuotes(quotes.map((q) => (q.id === activeId ? { ...q, status: "Odesláno" } : q)));
        savedSnapshotRef.current = JSON.stringify({ name, customerId, status: "Odesláno", type, data });
      }
    }
    // další varianty poslané ve stejném e-mailu
    const prepnute = [];
    for (const v of dalsi) {
      const q = quotes.find((x) => x.id === v.id);
      const oznaceni = q?.cislo || q?.name || "";
      const { data: k, error: e3 } = await supabase.from("nabidky_odeslane").insert({
        quote_id: v.id, cislo: q?.cislo || null, cena: Math.round(Number(v.cena) || 0), html: v.html, odeslal: currentUser?.name || null,
      }).select("id").single();
      if (e3) { alert(`Kopii varianty ${oznaceni} se nepodařilo uložit: ${e3.message}`); continue; }
      await nabidkuNaOneDrive({ id: k.id, quote_id: v.id, cislo: q?.cislo || null, html: v.html });
      await zapsatHistorii(v.id, [{ typ: "odeslano", text: `Odesláno zákazníkovi spolu s dalšími variantami — ${fmtKc(v.cena)} s DPH.` }]);
      if ((q?.status || "Návrh") !== "Návrh") continue;
      const { error: e4 } = await supabase.from("quotes").update({ status: "Odesláno", updated_at: new Date().toISOString() }).eq("id", v.id);
      if (e4) alert(`Stav varianty ${oznaceni} se nepodařilo změnit: ${e4.message}`); else prepnute.push(v.id);
    }
    if (prepnute.length) setQuotes((qs) => qs.map((x) => (prepnute.includes(x.id) ? { ...x, status: "Odesláno" } : x)));
    await nactiOdeslane(activeId);
    await nactiOdCeka();
    const posunuto = await posunoutObchodPoOdeslani(activeId);
    if (posunuto && onZpetDoObchodu && od.url) {
      ukazHlasku("✓ Nabídka odeslaná — zakázka je v Obchodě ve fázi Jednání, termín za 3 pracovní dny");
      setTimeout(() => onZpetDoObchodu(), 1200);
      return;
    }
    if (od.url) ukazHlasku(`${status === "Návrh" ? "✓ Označeno jako odeslané (stav Odesláno)" : "✓ Odeslání zaznamenáno"} — kopie uložena i na OneDrive do složky Dokumenty`);
    else setChybaOneDrive(`Odeslání je zaznamenané a kopie nabídky je uložená v appce, ale do složky Dokumenty na OneDrivu se neuložila.\n\nDůvod: ${od.chyba}\n\nU nabídky zůstane upozornění, dokud se kopie nenahraje — tlačítkem „Zkusit znovu“ (nebo se nahraje sama, až bude OneDrive připojený).`);
  };

  const hasUnsavedChanges = () => {
    if (savedSnapshotRef.current === null) return false;
    return savedSnapshotRef.current !== JSON.stringify({ name, customerId, status, type, data });
  };

  const confirmDiscardChanges = () => {
    if (!hasUnsavedChanges()) return true;
    return confirm("Máte neuložené změny v nabídce. Opravdu chcete pokračovat bez uložení?");
  };

  const openQuote = (q) => {
    if (!confirmDiscardChanges()) return;
    const cId = q.customer_id ? String(q.customer_id) : "";
    const st = q.status || "Návrh";
    const ty = q.type || "";
    const normalized = normalize(q.data);
    setActiveId(q.id);
    if (prubehRef.current && q.id !== activeId) { prubehRef.current = null; setNavrhInfo(null); }
    setName(q.name);
    setCustomerId(cId);
    setStatus(st);
    setType(ty);
    setData(normalized);
    setNahledOtevren(false);
    setUdajeOtevrene(null);
    setUpravaMarze(null);
    savedSnapshotRef.current = JSON.stringify({ name: q.name, customerId: cId, status: st, type: ty, data: normalized });
  };

  const newQuote = () => {
    if (!confirmDiscardChanges()) return;
    const fresh = PRAZDNA_NABIDKA();
    prubehRef.current = null; setNavrhInfo(null);
    setActiveId(null);
    setName("");
    setCustomerId("");
    setStatus("Návrh");
    setType("");
    setData(fresh);
    savedSnapshotRef.current = JSON.stringify({ name: "", customerId: "", status: "Návrh", type: "", data: fresh });
    setNakladOtevren(null); setReaVyber(false); setVolbaTypu(true);
  };
  // Výběr typu nové nabídky (dlaždice) — u REA i firma; snímek se posune, ať prázdná nabídka nehlásí neuložené změny
  const zvolitTyp = (typ, firma) => {
    const d = { ...data, ...(typ === "REA" ? (firma ? { rea: prevzitPravidla(firma), zpusob: "kalkulace" } : { zpusob: "naklad" }) : {}) };
    setType(typ); setData(d);
    savedSnapshotRef.current = JSON.stringify({ name: "", customerId: "", status: "Návrh", type: typ, data: d });
    setReaVyber(false); setVolbaTypu(false);
  };
  const otevritVyberFirmy = () => {
    setReaVyber(true);
    if (firmyRea === null) supabase.from("app_settings").select("value").eq("key", REA_FIRMY_KEY).maybeSingle()
      .then(({ data: r }) => setFirmyRea(r?.value?.firmy || []));
  };
  // Změna typu u rozpracované nabídky přepne kalkulaci — zeptat se
  const zmenitTyp = (novy) => {
    if (novy === type) return;
    const obsah = data && (data.fve || data.rea || (data.interni?.radky || []).length || (data.zakaznik?.sekce || []).length);
    if (type && obsah && !window.confirm("Změnou typu se přepne kalkulace a výpočet ceny. Zadaná data zůstanou uložená v nabídce, ale nemusí se použít. Pokračovat?")) return;
    setType(novy);
  };

  // Výběr sestavy „Jen baterie / rozšíření“ u nové FVE → typ FVR s prázdnou sestavou a zvolenou baterií
  const prepnoutNaRozsireni = (fve) => {
    if (!window.confirm("Přepnout na rozšíření stávající FVE? Zůstane baterie s BMS, přirážka a DPH. Panely, střídač, práce a služby se vynulují.")) return;
    setType("FVR");
    setData((d) => ({ ...d, fve: rozsireniZKalkulace(fve) }));
  };

  // „Nacenit“ z Obchodu: nová nabídka předvyplněná ze zakázky; po prvním
  // uložení se se zakázkou sama propojí (zakazky_prubeh.quote_id).
  const prubehRef = useRef(null);
  const [navrhInfo, setNavrhInfo] = useState(null);
  useEffect(() => {
    if (!navrhZObchodu) return;
    const n = navrhZObchodu;
    onClearNavrh?.();
    Promise.resolve().then(() => {
      const fresh = PRAZDNA_NABIDKA();
      // místo realizace ze zakázky v Obchodě → adresa instalace v nabídce
      if (n.adresa) fresh.zakaznik = { ...fresh.zakaznik, adresa: n.adresa };
      setActiveId(null);
      setName(n.nazev || "");
      setCustomerId(n.customerId ? String(n.customerId) : "");
      setStatus("Návrh");
      setType(n.typ || "");
      setData(fresh);
      setNahledOtevren(false);
      savedSnapshotRef.current = JSON.stringify({ name: "", customerId: "", status: "Návrh", type: "", data: fresh });
      prubehRef.current = n.prubehId;
      setNavrhInfo(n);
    });
  }, [navrhZObchodu]); // eslint-disable-line react-hooks/exhaustive-deps
  // Adresa instalace z Obchodu (místo realizace zakázky) i u nabídek otevřených
  // později ze seznamu — když nabídka nemá vlastní „Místo realizace“.
  const [obchodAdresa, setObchodAdresa] = useState("");
  useEffect(() => {
    setObchodAdresa("");
    if (!activeId) return;
    let zruseno = false;
    supabase.from("zakazky_prubeh").select("misto_adresa").eq("quote_id", activeId).not("misto_adresa", "is", null).limit(1)
      .then(({ data: z }) => { if (!zruseno) setObchodAdresa(String(z?.[0]?.misto_adresa || "").trim()); });
    return () => { zruseno = true; };
  }, [activeId]);
  // Poznámky z leadu i u nabídky otevřené ze seznamu (zakázka může být propojená s jinou verzí nabídky)
  const [poznamkyObchod, setPoznamkyObchod] = useState([]);
  const idVerzi = activeId ? [...new Set([activeId, ...verzeNabidky(quotes.find((q) => q.id === activeId)).map((q) => q.id)])].join(",") : "";
  useEffect(() => {
    setPoznamkyObchod([]);
    if (!idVerzi) return;
    let zruseno = false;
    (async () => {
      const { data: z } = await supabase.from("zakazky_prubeh").select("id").in("quote_id", idVerzi.split(",").map(Number)).limit(1);
      if (zruseno || !z?.[0]) return;
      const { data: p } = await supabase.from("zakazky_poznamky").select("text, datum, created_at").eq("prubeh_id", z[0].id).eq("system", false)
        .order("datum", { ascending: false }).order("created_at", { ascending: false }).limit(6);
      if (!zruseno) setPoznamkyObchod((p || []).map((x) => { const [, m, d] = String(x.datum || x.created_at || "").slice(0, 10).split("-"); return `${Number(d)}.${Number(m)}. ${x.text}`; }));
    })();
    return () => { zruseno = true; };
  }, [idVerzi]);
  const zaPracDni = (k) => { const d = new Date(); let i = 0; while (i < k) { d.setDate(d.getDate() + 1); if (d.getDay() % 6 !== 0) i++; } return d.toLocaleDateString("sv-SE"); };
  const propojitSObchodem = async (q, cenaBez) => {
    const prubehId = prubehRef.current;
    prubehRef.current = null;
    if (!prubehId || !q?.id) return;
    const { data: z } = await supabase.from("zakazky_prubeh").select("id, faze, quote_id, hotove_ukoly").eq("id", prubehId).maybeSingle();
    if (!z || z.quote_id) return;
    const patch = { quote_id: q.id, updated_at: new Date().toISOString(), ...(cenaBez > 0 ? { hodnota: cenaBez } : {}) };
    if (["poptavka", "obhlidka"].includes(z.faze) && fazeById.nabidka) {
      Object.assign(patch, { faze: "nabidka", faze_od: new Date().toISOString(), dalsi_krok: "Nabídka odeslaná zákazníkovi", dalsi_krok_termin: zaPracDni(2), duvod_cekani: null });
    }
    const { error } = await supabase.from("zakazky_prubeh").update(patch).eq("id", prubehId);
    if (error) { alert("Nabídka je uložená, ale se zakázkou v Obchodě se nepropojila: " + error.message); return; }
    await supabase.from("zakazky_poznamky").insert({ prubeh_id: prubehId, kdo: currentUser?.name || "Systém", system: true,
      text: `Založena nabídka ${q.cislo || q.name}${patch.faze ? " — fáze → Nabídka" : ""}.` });
  };
  // Nabídka odeslaná zákazníkovi → zakázka v Obchodě jde do Jednání a termín
  // dalšího kroku (zavolat, jak se rozhodl) je za 3 pracovní dny.
  const posunoutObchodPoOdeslani = async (quoteId) => {
    const q = quotes.find((x) => x.id === quoteId);
    const skupina = q ? verzeNabidky(q).map((x) => x.id) : [quoteId];
    const { data: zak } = await supabase.from("zakazky_prubeh").select("id, faze, stav, hotove_ukoly").in("quote_id", skupina.length ? skupina : [quoteId]).eq("stav", "otevrena");
    for (const z of zak || []) {
      if (!["poptavka", "obhlidka", "nabidka"].includes(z.faze)) continue;
      const text = `nabídka ${q?.cislo || q?.name || ""} odeslána zákazníkovi`.replace(/\s+/g, " ");
      const patch = {
        dalsi_krok: text, dalsi_krok_termin: zaPracDni(3), duvod_cekani: null, updated_at: new Date().toISOString(),
        hotove_ukoly: { ...(z.hotove_ukoly || {}), "nabidka.nacenena": true, "nabidka.odeslana": true },
        ...(fazeById.jednani ? { faze: "jednani", faze_od: new Date().toISOString() } : {}),
      };
      const { error } = await supabase.from("zakazky_prubeh").update(patch).eq("id", z.id);
      if (error) { console.warn("Posun zakázky po odeslání nabídky:", error.message); continue; }
      await supabase.from("zakazky_poznamky").insert([
        { prubeh_id: z.id, kdo: currentUser?.name || null, system: false, text },
        ...(patch.faze ? [{ prubeh_id: z.id, kdo: currentUser?.name || "Systém", system: true, text: "Fáze → Jednání (nabídka odeslána)." }] : []),
      ]);
    }
    return (zak || []).length > 0;
  };

  // Otevřít konkrétní nabídku po příchodu odjinud (např. „Nacenit“ ze servisního ticketu).
  useEffect(() => {
    if (!initialQuoteId || !quotes.length) return;
    const q = quotes.find((x) => x.id === initialQuoteId);
    if (q) openQuote(q);
    onClearInitial?.();
  }, [initialQuoteId, quotes]); // eslint-disable-line react-hooks/exhaustive-deps

  // Během ukládání jsou tlačítka zpět vypnutá: doběhlé uložení by zavřený formulář otevřelo znovu jako novou nabídku.
  const closeQuote = () => { setUdajeOtevrene(null); setVolbaTypu(false); setReaVyber(false); setNakladOtevren(null); setActiveId(null); setData(null); setNahledOtevren(false); savedSnapshotRef.current = null; prubehRef.current = null; setNavrhInfo(null); };

  // ── Varianty v jednom e-mailu: náhledy ostatních uložených verzí stejného druhu ──
  const aktivniQ = activeId ? quotes.find((q) => q.id === activeId) : null;
  const druhNabidky = (t) => (["FVE", "FVO", "FVR"].includes(t) ? "FVE" : t);
  const propsVariant = {
    quoteId: activeId,
    verze: aktivniQ?.verze || 1,
    varianty: verzeNabidky(aktivniQ).filter((q) => q.id !== activeId && druhNabidky(q.type) === druhNabidky(type))
      .map((q) => ({ id: q.id, verze: q.verze || 1, cislo: q.cislo, status: q.status, ulozenaCena: konecnaCenaNabidky(q.data).s || 0 })),
    onNovaVarianta: activeId && !saving ? novaVerze : undefined,
    renderVarianta: (id, onVystup) => {
      const q = quotes.find((x) => x.id === id);
      if (!q) return null;
      const d = normalize(q.data), zak = customers.find((c) => c.id === q.customer_id), nic = () => {};
      if (["FVE", "FVO", "FVR", "SRV"].includes(q.type)) {
        return <FveCalculator value={d.fve} onChange={nic} onUseAsTarget={nic} currentUser={currentUser} S={S} jobType={q.type} quoteName={q.name} customerName={zak?.name}
          customerAddress={String(d.zakaznik.adresa || "").trim() || obchodAdresa || zak?.address} customerEmail={zak?.email || zak?.email_contact || ""}
          cisloNabidky={q.cislo} vystaveno={q.vystaveno} odeslane={[]} verze={q.verze || 1} cenaVNabidce={d.zakaznik} slevaNabidky={d.zakaznik.sleva} onVystup={onVystup} />;
      }
      const dph = Number(d.zakaznik.dph ?? 21), cena = computeQuoteTotals(q.data, q.type).cilovaCena;
      return <NahledSekcove type={q.type} data={d} setData={nic} cilovaCena={cena} dphPct={dph} sleva={vypocetSlevy(cena, Math.round(cena * (1 + dph / 100)), dph, d.zakaznik.sleva)}
        customer={zak} obchodAdresa={obchodAdresa} quote={q} currentUser={currentUser} odeslane={[]} verze={q.verze || 1} onVystup={onVystup} />;
    },
  };

  // ── Výpočty ──
  const sazbaMd = data?.interni?.sazbaMd || 0;
  const sazbaBod = data?.interni?.sazbaBod || 0;
  const sazbaHod = data?.interni?.sazbaHod || 0;
  const radkyVypoctene = data ? data.interni.radky.map(r => ({ r, v: radekVypocet(r, sazbaMd, sazbaBod, sazbaHod) })) : [];
  const polozkyVypoctene = data ? data.interni.polozky.map(p => ({ p, md: Number(p.md) || 0, cena: (Number(p.md) || 0) * sazbaMd })) : [];
  const celkemPolozkyMd = polozkyVypoctene.reduce((s, x) => s + x.md, 0);
  const celkemPolozkyKc = polozkyVypoctene.reduce((s, x) => s + x.cena, 0);
  const celkemMd = radkyVypoctene.reduce((s, x) => s + x.v.md, 0) + celkemPolozkyMd;
  const celkemDoprava = radkyVypoctene.reduce((s, x) => s + x.v.doprava, 0);
  const celkemMaterial = radkyVypoctene.reduce((s, x) => s + x.v.material, 0);
  const celkemPrace = radkyVypoctene.reduce((s, x) => s + x.v.laborKc, 0) + celkemPolozkyKc;
  const celkemNaklad = celkemDoprava + celkemMaterial + celkemPrace;

  // Náklad + marže = cena bez DPH, + DPH = cena s DPH (viz RetezecCeny).
  // U FVE/FVR je náklad z kalkulace (materiál, práce, služby), u ostatních
  // z interního nacenění níže.
  const zpusob = zpusobNabidky(data, type);
  const pevna = zpusob === "pevna";
  const kalkulacni = KALKULACNI_TYPY.includes(type) || reaSKalkulaci(data, type);
  const nakladZKalkulace = type === "FVE" || type === "FVR" || type === "FVO";
  const nakladNabidky = nakladZKalkulace ? Math.round(Number(data?.zakaznik?.nakladKalkulace) || 0) : celkemNaklad;
  const marzeZadana = kalkulacni || pevna ? null : marzeNabidky(data, celkemNaklad);
  const cilovaCena = data ? cenaNabidkyBezDph(data, type, celkemNaklad) : 0; // cena BEZ DPH
  const dphPct = data?.zakaznik?.dph ?? 21;
  // u kalkulace přesně její cena s DPH (FVE se zaokrouhluje na tisíce), jinak dopočet
  const cenaSDph = KALKULACNI_TYPY.includes(type) && data?.zakaznik?.cenaSDph ? Math.round(Number(data.zakaznik.cenaSDph)) : Math.round(cilovaCena * (1 + dphPct / 100));
  // Dodatečná sleva nad hotovou cenou → konečná cena, kterou zákazník platí.
  const slevaInfo = data ? vypocetSlevy(cilovaCena, cenaSDph, dphPct, data.zakaznik.sleva) : null;
  const cenaBezFinal = slevaInfo ? slevaInfo.poBez : cilovaCena;
  const cenaSFinal = slevaInfo ? slevaInfo.poS : cenaSDph;
  const marze = cenaBezFinal - nakladNabidky;
  const marzePct = nakladNabidky > 0 ? Math.round((marze / nakladNabidky) * 1000) / 10 : null; // přirážka k nákladu

  const sekceSuma = data ? data.zakaznik.sekce.reduce((s, x) => s + (Number(x.castka) || 0), 0) : 0;
  const sekceRozdil = cilovaCena - sekceSuma;

  // ── Nabídka pro zákazníka u hromosvodů a elektroinstalací (náhled) ──
  const sekcova = SEKCOVE_TYPY.includes(type);

  // Plán práce v MD: u FVE/FVR z kalkulace, jinak z interního nacenění.
  const planMd = data ? (nakladZKalkulace ? planovaneMd(data, type) : celkemMd) : 0;

  const save = async () => {
    if (!name.trim()) { alert("Zadejte název nabídky."); return false; }
    setSaving(true);
    // Servis a rozšíření dostanou při prvním uložení číslo nabídky a datum
    // vystavení; pak už se nemění. Při kolizi čísla (dva lidé ukládají
    // současně, hlídá UNIQUE index) se zkusí další volné číslo.
    const puvodni = activeId ? quotes.find(q => q.id === activeId) : null;
    const potrebaCislo = CISLOVANE_TYPY.includes(type) && !puvodni?.cislo;
    // Konečná cena (po slevě) se ukládá s nabídkou — odtud ji bere Průběh, dokumenty i faktury.
    // U pravidel firmy a pevné ceny se nepoužívá cilovaCena — případný zbytek z jiné kalkulace smazat.
    // Nedotčená výchozí sestava se uloží taky, ať se nabídka nezmění s příští změnou výchozích hodnot.
    const dataUloz = { ...data, ...(!data.fve && (type === "FVE" || type === "FVO") ? { fve: vychoziKalkulace(type) } : {}), zakaznik: { ...data.zakaznik, ...(pevna || reaSKalkulaci(data, type) ? { cilovaCena: "", cenaSDph: "" } : {}), cenaKonecna: { bez: cenaBezFinal, s: cenaSFinal } } };
    for (let pokus = 0; pokus < 5; pokus++) {
      const row = {
        name: name.trim(),
        customer_id: customerId ? Number(customerId) : null,
        status,
        type: type || null,
        data: dataUloz,
        updated_at: new Date().toISOString(),
      };
      if (potrebaCislo) {
        try {
          row.cislo = await dalsiCisloNabidky(type);
        } catch (e) {
          alert("Nepodařilo se přidělit číslo nabídky: " + (e?.message || e));
          setSaving(false);
          return;
        }
        row.vystaveno = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD v místním čase
      }
      let error;
      let inserted = null;
      if (activeId) {
        ({ error } = await supabase.from("quotes").update(row).eq("id", activeId));
      } else {
        ({ data: inserted, error } = await supabase.from("quotes").insert(row).select().single());
      }
      if (error) {
        if (potrebaCislo && error.code === "23505") continue; // číslo mezitím obsadil někdo jiný
        alert("Nabídku se nepodařilo uložit: " + error.message);
        setSaving(false);
        return;
      }
      // Historie: co se tímhle uložením změnilo
      const idNabidky = activeId || inserted?.id;
      const zmeny = [];
      if (!puvodni) zmeny.push({ typ: "zmena", text: "Nabídka založená." });
      if (row.cislo) zmeny.push({ typ: "zmena", text: `Přiděleno číslo ${row.cislo}.` });
      if (puvodni) {
        if ((puvodni.name || "") !== row.name) zmeny.push({ typ: "zmena", text: `Název: „${puvodni.name || ""}“ → „${row.name}“.` });
        if ((puvodni.status || "Návrh") !== status) zmeny.push({ typ: "stav", text: `Stav: ${puvodni.status || "Návrh"} → ${status}.` });
        if ((puvodni.customer_id || null) !== row.customer_id) zmeny.push({ typ: "zmena", text: `Zákazník: ${customers.find(c => c.id === puvodni.customer_id)?.name || "—"} → ${customers.find(c => c.id === row.customer_id)?.name || "—"}.` });
        if ((puvodni.type || null) !== row.type) zmeny.push({ typ: "zmena", text: `Typ: ${puvodni.type || "—"} → ${row.type || "—"}.` });
        const cenaDriv = computeQuoteTotals(puvodni.data, puvodni.type).cilovaCena;
        if (Math.abs(cenaDriv - cenaBezFinal) >= 1) zmeny.push({ typ: "cena", text: `Cena bez DPH: ${fmtKc(cenaDriv)} → ${fmtKc(cenaBezFinal)}.` });
      }
      const slevaDriv = puvodni?.data?.zakaznik?.sleva;
      const slevaTed = data.zakaznik.sleva;
      const slevaKlic = (s) => (Number(s?.hodnota) > 0 ? JSON.stringify([s.zpusob, Number(s.hodnota), s.popisek || "", s.duvod || ""]) : "");
      if (slevaKlic(slevaDriv) !== slevaKlic(slevaTed)) {
        zmeny.push({ typ: "sleva", text: slevaInfo
          ? `Sleva: ${textSlevy(slevaTed, slevaInfo)}${slevaInfo.duvod ? ` — důvod: ${slevaInfo.duvod}` : ""}. Cena po slevě ${fmtKc(cenaBezFinal)} bez DPH.`
          : "Sleva zrušená." });
      }
      await zapsatHistorii(idNabidky, zmeny);
      const ulozena = { ...(puvodni || inserted), ...row };
      if (activeId) setQuotes(qs => qs.map(q => q.id === activeId ? ulozena : q));
      else if (inserted) { setQuotes(qs => [inserted, ...qs]); setActiveId(inserted.id); await propojitSObchodem(inserted, cenaBezFinal); }
      setName(row.name);
      setData(dataUloz);
      savedSnapshotRef.current = JSON.stringify({ name: row.name, customerId, status, type, data: dataUloz });
      setSaving(false);
      ukazHlasku(row.cislo ? `✓ Nabídka uložena — přiděleno číslo ${row.cislo}` : "✓ Nabídka uložena");
      if (status === "Schváleno" && puvodni && puvodni.status !== "Schváleno") await poSchvaleniVerze(ulozena, cenaBezFinal);
      return true;
    }
    alert("Nabídku se nepodařilo uložit: nepodařilo se přidělit volné číslo nabídky. Zkus to prosím znovu.");
    setSaving(false);
  };

  // ── Nabídka z hovoru: zákazník → kalkulace spočítá cenu → uložit → náhled → e-mail do Rozepsaných ──
  const [hovor, setHovor] = useState(false);       // otevřené okno zadání
  const [hovorKrok, setHovorKrok] = useState(null); // "cena" | "ukladam" | "nahled"
  const vytvoritZHovoru = async (n) => {
    let zak = n.zakaznikId ? customers.find((c) => String(c.id) === n.zakaznikId) : null;
    if (!zak) {
      const { data: novy, error } = await supabase.from("customers").insert({
        name: n.zakaznik.name.trim(), company: "", email: n.zakaznik.email.trim(), phone: telefonKUlozeni(n.zakaznik.phone), address: n.zakaznik.address.trim(), tag: "Nový", customer_type: "Koncový zákazník",
      }).select().single();
      if (error) throw new Error("Zákazníka se nepodařilo založit: " + error.message);
      zak = novy;
      onNovyZakaznik?.(novy);
    }
    const okruhy = n.okruhy ?? (/FullBack/.test(n.cfg.backup.name) ? "celý dům" : "");
    const fresh = PRAZDNA_NABIDKA();
    fresh.fve = { ...n.cfg, nahled: { prohlidkaCeka: true, ...(okruhy ? { zalohaOkruhy: okruhy } : {}) } };
    fresh.zakaznik.adresa = n.zakaznik.address.trim();
    fresh.notes = `${new Date().toLocaleDateString("cs-CZ")} – z hovoru (${currentUser?.name || ""}):\n${n.text.trim()}`;
    prubehRef.current = null; setNavrhInfo(null);
    setActiveId(null);
    setName(`${n.typ} ${zak.name}`);
    setCustomerId(String(zak.id));
    setStatus("Návrh");
    setType(n.typ);
    setVolbaTypu(false); setNahledOtevren(false); setUZakaznika(false);
    savedSnapshotRef.current = JSON.stringify({ name: "", customerId: "", status: "Návrh", type: "", data: PRAZDNA_NABIDKA() });
    setData(fresh);
    setHovor(false);
    setHovorKrok(n.sEmailem ? "cena" : null);
    window.scrollTo({ top: 0 });
  };
  const hovorCena = hovorKrok === "cena" && Number(data?.zakaznik?.cilovaCena) > 0;
  useEffect(() => {
    if (!hovorCena) return;
    setHovorKrok("ukladam");
    save();
  }, [hovorCena]); // eslint-disable-line react-hooks/exhaustive-deps
  const hovorUlozeno = hovorKrok === "ukladam" && !!activeId && !saving;
  useEffect(() => {
    if (!hovorUlozeno) return;
    setHovorKrok("nahled");
    setFveNahled((x) => x + 1);
  }, [hovorUlozeno]);

  const deleteQuote = async (id) => {
    if (!confirm("Smazat tuto nabídku?")) return;
    const { error } = await supabase.from("quotes").delete().eq("id", id);
    if (error) { alert("Nabídku se nepodařilo smazat: " + error.message); return; }
    setQuotes(quotes.filter(q => q.id !== id));
    if (activeId === id) closeQuote();
    ukazHlasku("Nabídka smazána");
  };

  // Duplikace nabídky — ušetří přepisování celého interního nacenění, když
  // je nová poptávka hodně podobná nějaké dřívější (typický případ: stejná
  // sestava FVE u jiného zákazníka). Kopie vždy začíná jako "Návrh" a bez
  // vazby na obchodní případ, ať omylem nevznikne dojem, že jde o tu samou
  // nabídku, která už třeba byla odeslaná/schválená.
  const duplicateQuote = async (q) => {
    const row = {
      name: (q.name || "Nabídka") + " (kopie)",
      customer_id: q.customer_id,
      status: "Návrh",
      type: q.type,
      data: q.data,
      updated_at: new Date().toISOString(),
    };
    const { data: inserted, error } = await supabase.from("quotes").insert(row).select().single();
    if (error) { alert("Nabídku se nepodařilo zkopírovat: " + error.message); return; }
    if (inserted) { setQuotes([inserted, ...quotes]); ukazHlasku(`✓ Nabídka zkopírována jako „${row.name}“`); }
  };

  const convertToDeal = async () => {
    if (!activeId) { alert("Nejdřív nabídku uložte."); return; }
    if (!onConvertToDeal) return;
    setConverting(true);
    const cust = customers.find(c => c.id === Number(customerId));
    const aktivni = quotes.find(q => q.id === activeId);
    // Nabídka už v Průběhu zakázek je → jen ji tam otevřít, nic nezakládat podruhé.
    const { data: podleNabidky } = await supabase.from("zakazky_prubeh").select("id").eq("quote_id", activeId);
    let prubehId = podleNabidky?.[0]?.id || null;
    if (!prubehId && aktivni?.deal_id) {
      const { data: podleDealu } = await supabase.from("zakazky_prubeh").select("id").eq("deal_id", aktivni.deal_id);
      prubehId = podleDealu?.[0]?.id || null;
    }
    if (prubehId) {
      setConverting(false);
      onConvertToDeal(null, cust, prubehId);
      return;
    }
    // Obchodní případ se dál zakládá na pozadí (úkoly, zprávy, přehledy);
    // pracuje se s ním v Průběhu zakázek.
    let dealRow = null;
    if (aktivni?.deal_id) {
      const { data } = await supabase.from("deals").select("*").eq("id", aktivni.deal_id).maybeSingle();
      dealRow = data;
    }
    if (!dealRow) {
      const { data, error } = await supabase.from("deals").insert({
        name, value: Math.round(cenaBezFinal), stage: "Nabídka",
        customer_id: customerId ? Number(customerId) : null,
        assigned_to: currentUser?.name || "",
        type: type || null,
        site_address: cust?.address || null,
      }).select().single();
      if (error) {
        alert("Nabídku se nepodařilo předat do Průběhu zakázek: " + error.message);
        setConverting(false);
        return;
      }
      dealRow = data;
    }
    if (dealRow) {
      const { data: pr, error: prErr } = await supabase.from("zakazky_prubeh").insert({
        nazev: name || "Zakázka", customer_id: customerId ? Number(customerId) : null, typ: type || null,
        hodnota: Math.round(cenaBezFinal) || null, deal_id: dealRow.id, quote_id: activeId, faze: "jednani", stav: "otevrena",
        vlastnik_obchod: currentUser?.name || null, dalsi_krok: "Zákazník se k nabídce vyjádřil", dalsi_krok_kdo: currentUser?.name || null,
        dalsi_krok_termin: terminFaze(fazeById.jednani), misto_adresa: cust?.address || null,
      }).select().single();
      if (pr) {
        prubehId = pr.id;
        await supabase.from("zakazky_poznamky").insert({ prubeh_id: pr.id, kdo: currentUser?.name || "Systém", text: `Předáno z Nacenění (nabídka ${aktivni?.cislo || name}) — čeká se na vyjádření zákazníka.`, system: true });
      } else if (prErr) {
        console.warn("Zápis do Průběhu zakázek selhal (převezme se při otevření):", prErr.message);
      }
      const { error: updErr } = await supabase.from("quotes").update({ deal_id: dealRow.id, status: "Odesláno" }).eq("id", activeId);
      if (updErr) {
        alert("Obchodní případ vznikl, ale nabídku se nepodařilo označit jako odeslanou: " + updErr.message);
      } else {
        setQuotes(quotes.map(q => q.id === activeId ? { ...q, deal_id: dealRow.id, status: "Odesláno" } : q));
      }
      onConvertToDeal(dealRow, cust, prubehId);
    }
    setConverting(false);
  };

  // Technický souhrn podle typu zakázky — vytáhne z interních dat to, co
  // dává zákazníkovi smysl vidět (u HRM rozpis hromosvodu, u ELK rozsah
  // prací, u FVE/FVR klíčové technické parametry). Nic ručně nepřepisuje —
  // jde navíc k sekcím, které si uživatel sám vyplní v SekceTabulka.
  const buildTypeSummaryHtml = async () => {
    if (type === "HRM") {
      const vsechny = (data.interni.radky || []).flatMap(r => r.kusovnik || []);
      if (vsechny.length === 0) return "";
      const grouped = {};
      vsechny.forEach(it => {
        const klic = (it.nazev || "—") + "|" + (it.jednotka || "ks");
        if (!grouped[klic]) grouped[klic] = { nazev: it.nazev || "—", jednotka: it.jednotka || "ks", mnozstvi: 0 };
        grouped[klic].mnozstvi += Number(it.mnozstvi) || 0;
      });
      const radky = Object.values(grouped);
      if (radky.length === 0) return "";
      return "<h2 style='margin-top:22px;font-size:15px;color:#111;font-weight:700'>Rozpis materiálu</h2>" +
        "<table><thead><tr><th>Položka</th><th>Množství</th></tr></thead><tbody>" +
        radky.map(r => `<tr><td>${r.nazev}</td><td>${r.mnozstvi} ${r.jednotka}</td></tr>`).join("") +
        "</tbody></table>";
    }
    if (type === "ELK") {
      const radky = data.interni.radky || [];
      const sumBod = radky.filter(r => r.jednotka === "bod").reduce((s, r) => s + (Number(r.pocetMd) || 0), 0);
      const sumHod = radky.filter(r => r.jednotka === "hod").reduce((s, r) => s + (Number(r.pocetMd) || 0), 0);
      if (!sumBod && !sumHod) return "";
      let radkyHtml = "";
      if (sumBod) radkyHtml += `<tr><td>Počet bodů</td><td>${sumBod}</td></tr>`;
      if (sumHod) radkyHtml += `<tr><td>Počet hodin</td><td>${sumHod}</td></tr>`;
      return "<h2 style='margin-top:22px;font-size:15px;color:#111;font-weight:700'>Rozsah prací</h2>" +
        "<table><thead><tr><th>Ukazatel</th><th>Hodnota</th></tr></thead><tbody>" + radkyHtml + "</tbody></table>";
    }
    if ((type === "FVE" || type === "FVR" || type === "FVO") && data.fve) {
      const cfg = data.fve;
      const { data: items } = await supabase.from("fve_cenik_items").select("*").eq("active", true);
      const najdi = (kat, nazev) => (items || []).find(i => i.category === kat && i.name === nazev) || {};
      const baterie = najdi("baterie", cfg.baterie?.name);
      const stridac = najdi("stridace", cfg.stridac?.name);
      const vykonFve = zeVsechStrech(cfg, "panel").reduce((s, x) => s + (najdi("panely", x.name).wp || 0) * x.qty, 0) / 1000;
      const bateriKwh = (baterie.kwh || 0) * (Number(cfg.baterie?.qty) || 0);
      const panelu = pocetPanelu(cfg);
      const maPanely = panelu > 0;
      const maStridac = Number(cfg.stridac?.qty) > 0;
      const maBaterii = Number(cfg.baterie?.qty) > 0 && bateriKwh > 0;
      // Nic nevyplněno (prázdný "servis" preset apod.) — radši nezobrazit
      // prázdnou/matoucí tabulku se samými "Bez ..." položkami z ceníku.
      if (!vykonFve && !maPanely && !maStridac && !maBaterii) return "";
      let radkyHtml = "";
      if (vykonFve > 0) radkyHtml += `<tr><td>Instalovaný výkon</td><td>${Math.round(vykonFve * 10) / 10} kWp</td></tr>`;
      if (maPanely) radkyHtml += `<tr><td>Počet panelů</td><td>${panelu} ks</td></tr>`;
      if (maStridac) radkyHtml += `<tr><td>Střídač</td><td>${stridac.name}</td></tr>`;
      if (maBaterii) radkyHtml += `<tr><td>Bateriové úložiště</td><td>${Math.round(bateriKwh * 100) / 100} kWh</td></tr>`;
      if (!radkyHtml) return "";
      return "<h2 style='margin-top:22px;font-size:15px;color:#111;font-weight:700'>Technická specifikace</h2>" +
        "<table><thead><tr><th>Parametr</th><th>Hodnota</th></tr></thead><tbody>" + radkyHtml + "</tbody></table>";
    }
    return "";
  };

  // Nabídka pro zákazníka — technický souhrn podle typu (viz výše) + sekce +
  // celková cena, žádný vnitřní rozpis nákladů. Rozložení (barva/nadpis) se
  // liší podle typu zakázky, ať je hned vidět, o jaký druh práce jde.
  const printQuote = async () => {
    const w = window.open("", "_blank");
    w.document.write("<!DOCTYPE html><html><body style='font-family:Arial,sans-serif;padding:32px;color:#64748b'>Připravuji nabídku…</body></html>");
    const cust = customers.find(c => c.id === Number(customerId));
    const typeInfo = JOB_TYPES.find(t => t.id === type);
    const accent = typeBadgeColor(type);
    const sekceHtml = data.zakaznik.sekce.length === 0 ? "" : `
      <h2 style="margin-top:22px;font-size:15px;color:#111;font-weight:700">Nabízené položky</h2>
      <table><thead><tr><th>Položka</th><th>Cena</th></tr></thead><tbody>
      ${data.zakaznik.sekce.map(s => `<tr><td>${s.nazev || "—"}</td><td>${fmtKc(s.castka)}</td></tr>`).join("")}
      </tbody></table>`;
    const typeSummaryHtml = await buildTypeSummaryHtml();
    const html = "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Nabídka – " + name + "</title>" +
      "<style>body{font-family:Arial,sans-serif;padding:32px;color:#111}h1{font-size:22px;margin-bottom:2px;border-left:6px solid " + accent + ";padding-left:12px}h2.top{font-size:13px;color:#555;font-weight:normal;margin-bottom:4px;padding-left:18px}.typebadge{display:inline-block;margin-left:18px;margin-bottom:20px;font-size:11px;font-weight:700;color:#fff;background:" + accent + ";padding:3px 10px;border-radius:10px}table{width:100%;border-collapse:collapse;margin-bottom:10px}th{background:#0E3B5E;color:#fff;padding:8px 12px;text-align:left;font-size:13px}td{padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px}.total{font-size:20px;font-weight:bold;margin-top:18px;text-align:right}@media print{body{padding:16px}}</style>" +
      "</head><body>" +
      "<h1>Nabídka – " + name + "</h1>" +
      "<h2 class='top'>" + (cust ? cust.name : "") + " · " + new Date().toLocaleDateString("cs-CZ") + "</h2>" +
      "<span class='typebadge'>" + (typeInfo ? typeInfo.label : "") + "</span>" +
      typeSummaryHtml +
      sekceHtml +
      "<div class='total'>Cena bez DPH: " + fmtKc(cilovaCena) + "<br>DPH " + dphPct + " %: " + fmtKc(cenaSDph - cilovaCena) + "<br>Celková cena s DPH: " + fmtKc(cenaSDph) + "</div>" +
      (data.notes ? "<p style='margin-top:20px;white-space:pre-wrap;font-size:13px'>" + data.notes + "</p>" : "") +
      "<script>window.onload=function(){window.print();}</script></body></html>";
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  // Interní přehled — MD rozpis, jen pro vlastní potřebu firmy (necháváme si to interně).
  const printInterni = () => {
    const html = "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Interní nacenění – " + name + "</title>" +
      "<style>body{font-family:Arial,sans-serif;padding:32px;color:#111}h1{font-size:22px;margin-bottom:2px}h2{font-size:13px;color:#555;font-weight:normal;margin-bottom:20px}table{width:100%;border-collapse:collapse;margin-bottom:10px}th{background:#64748b;color:#fff;padding:6px 8px;text-align:left;font-size:11px}td{padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:12px}.total{font-size:16px;font-weight:bold;margin-top:16px;text-align:right}@media print{body{padding:16px}}</style>" +
      "</head><body>" +
      "<h1>Interní nacenění – " + name + "</h1>" +
      (nakladZKalkulace
        ? "<h2>Práce podle kalkulace: elektro " + (Number(data.fve?.mdElektro) || 0) + " MD · střecha " + (Number(data.fve?.mdStrecha) || 0) + " MD · instalatér " + (Number(data.fve?.mdInstalater) || 0) + " MD</h2>"
        : "<h2>Sazba: " + fmtKc(sazbaMd) + " / MD</h2>" +
      "<table><thead><tr><th>Popis</th><th>Doprava km/den</th><th>Počet dní</th><th>Počet lidí</th><th>Celkem MD</th><th>Materiál</th><th>Cena</th></tr></thead><tbody>" +
      radkyVypoctene.map(({ r, v }) => `<tr><td>${r.popis || "—"}</td><td>${r.dopravaKm || 0}</td><td>${v.dny}</td><td>${v.lide}</td><td>${Math.round(v.md * 100) / 100}</td><td>${fmtKc(v.material)}</td><td>${fmtKc(v.cena)}</td></tr>`).join("") +
      "</tbody></table>" +
      (polozkyVypoctene.length ? "<h2 style='margin-top:14px'>Samostatné položky</h2><table><thead><tr><th>Název</th><th>MD</th><th>Cena</th></tr></thead><tbody>" +
        polozkyVypoctene.map(({ p, md, cena }) => `<tr><td>${p.nazev || "—"}</td><td>${Math.round(md * 100) / 100}</td><td>${fmtKc(cena)}</td></tr>`).join("") +
        "</tbody></table>" : "")) +
      "<div class='total'>Celkem MD: " + (Math.round(planMd * 100) / 100) + " · Náklad: " + fmtKc(nakladNabidky) + " · Marže: " + fmtKc(marze) + (marzePct != null ? " (" + marzePct + " %)" : "") + " · Cena bez DPH: " + fmtKc(cilovaCena) + " · Cena s DPH " + dphPct + " %: " + fmtKc(cenaSDph) + "</div>" +
      "<script>window.onload=function(){window.print();}</script></body></html>";
    const w = window.open("", "_blank");
    w.document.write(html);
    w.document.close();
  };

  const filtered = quotes
    .filter(q => !search || (q.name || "").toLowerCase().includes(search.toLowerCase()))
    .filter(q => typeFilter === "vse" || q.type === typeFilter || (typeFilter === "bez" && !q.type))
    .filter(q => statusFilter === "vse" || q.status === statusFilter);

  const typeBadgeColor = (id) => ({ FVE: "#f59e0b", FVR: "#ea580c", FVO: "#ca8a04", REA: "#334155", HRM: "#a78bfa", ELK: "#0369a1", SRV: "#34d399", TKF: "#0d9488", PRJ: "#4f46e5" }[id] || "#475569");
  const statusColor = (s) => ({ "Návrh": "#64748b", "Odesláno": "#0369a1", "Schváleno": "#34d399", "Zamítnuto": "#ef4444" }[s] || "#64748b");

  // KPI nad seznamem — kolik nabídek je rozpracovaných/schválených a jaká je
  // hodnota otevřené pipeline (bez zamítnutých), ať je vidět stav bez klikání
  // do každé nabídky zvlášť.
  const kpiSchvaleno = quotes.filter(q => q.status === "Schváleno");
  const kpiOtevreno = quotes.filter(q => q.status !== "Zamítnuto");
  const kpiHodnotaOtevrenych = kpiOtevreno.reduce((s, q) => s + computeQuoteTotals(q.data, q.type).cilovaCena, 0);

  // Historie samostatných položek napříč VŠEMI nabídkami (i mimo FVE) — pro
  // ceník/napovídání v PolozkyTabulka.
  const historickePolozky = quotes.flatMap(q => (q.data?.interni?.polozky || []).filter(p => p.nazev));

  // Upozornění na kopie nabídek neuložené na OneDrive (v editoru jen té otevřené).
  const vykresliOdCeka = (polozky) => polozky.length > 0 && (
    <div role="alert" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "10px 14px", marginBottom: 14, color: "#991b1b", fontSize: 13, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <span style={{ flex: 1, minWidth: 220 }}>
        <b>⚠ Na OneDrive se neuložila kopie {polozky.length === 1 ? "nabídky" : `${polozky.length} nabídek`}:</b>{" "}
        {polozky.map((p) => p.cislo || quotes.find((q) => q.id === p.quote_id)?.name || "nabídka").join(", ")}
        <span style={{ fontSize: 12 }}> — {polozky[polozky.length - 1].onedrive_chyba}</span>
      </span>
      <button type="button" disabled={nahravamOd} onClick={() => zkusitNabidkyZnovu(polozky)}
        style={{ ...S.btnGhost, padding: "5px 12px", fontSize: 12, borderColor: "#fca5a5", color: "#991b1b" }}>{nahravamOd ? "Nahrávám…" : "↻ Zkusit znovu"}</button>
    </div>
  );

  // ─── SEZNAM NABÍDEK ──────────────────────────────────────────────────────
  if (!data) {
    return (
      <div style={S.app}>
        {hlaskaEl}
        {vykresliOdCeka(odCeka)}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 18 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "#1A1A1A", margin: 0 }}>💰 Nacenění</h1>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {onZpetDoObchodu && <button style={S.btnGhost} onClick={onZpetDoObchodu}>← Zpět do Obchodu</button>}
            <button style={S.btn("#0f766e")} onClick={() => setHovor(true)}>🎤 Nabídka z hovoru</button>
            <button style={S.btn()} onClick={newQuote}>+ Nová nabídka</button>
          </div>
        </div>
        {hovor && <NabidkaZHovoru customers={customers} S={S} onZavrit={() => setHovor(false)} onVytvorit={vytvoritZHovoru} />}
        <p style={{ color: "#475569", fontSize: 13, marginBottom: 18 }}>Nabídky pro zákazníky: náklad práce (ve dnech práce), materiál, marže a cena. Uloženou nabídku připojíš k zakázce v Obchodě nebo v Průběhu zakázek.</p>

        {/* KPI */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginBottom: 18 }}>
          <div style={S.card}>
            <div style={S.label}>Celkem nabídek</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "#0369a1" }}>{quotes.length}</div>
          </div>
          <div style={S.card}>
            <div style={S.label}>Schváleno</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "#34d399" }}>{kpiSchvaleno.length}</div>
          </div>
          <div style={S.card}>
            <div style={S.label}>Hodnota otevřené pipeline (bez DPH)</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "#f59e0b" }}>{fmtKc(kpiHodnotaOtevrenych)}</div>
          </div>
        </div>

        <input style={{ ...S.input, marginBottom: 16, maxWidth: 340 }} placeholder="Hledat nabídku..." value={search} onChange={e => setSearch(e.target.value)} />

        <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
          {[["vse", "Vše"], ...JOB_TYPES.map(t => [t.id, t.label]), ["bez", "Bez typu"]].map(([k, l]) => (
            <button key={k} onClick={() => setTypeFilter(k)}
              style={{
                background: typeFilter === k ? "#0369a1" : "#f8fafc", color: typeFilter === k ? "#fff" : "#475569",
                border: "1px solid " + (typeFilter === k ? "#0369a1" : "#e2e8f0"), borderRadius: 8,
                padding: "6px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer",
              }}>
              {l}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", gap: 6, marginBottom: 16, flexWrap: "wrap" }}>
          {["vse", "Návrh", "Odesláno", "Schváleno", "Zamítnuto"].map(s => (
            <button key={s} onClick={() => setStatusFilter(s)}
              style={{
                background: statusFilter === s ? statusColor(s === "vse" ? "" : s) : "#f8fafc",
                color: statusFilter === s ? "#fff" : "#475569",
                border: "1px solid " + (statusFilter === s ? statusColor(s === "vse" ? "" : s) : "#e2e8f0"), borderRadius: 8,
                padding: "6px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer",
              }}>
              {s === "vse" ? "Všechny stavy" : s}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {filtered.length === 0 && <div style={{ color: "#64748b", fontSize: 13 }}>Zatím žádné nabídky.</div>}
          {filtered.filter((q, i) => filtered.findIndex(x => korenVerze(x) === korenVerze(q)) === i).map(q => {
            const cust = customers.find(c => c.id === q.customer_id);
            const varianty = verzeNabidky(q);
            return (
              <div key={q.id} onClick={() => openQuote(q)}
                style={{ ...S.card, marginBottom: 0, cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 14 }}>{q.name}</div>
                    {q.type && (
                      <span style={{ background: typeBadgeColor(q.type) + "22", color: typeBadgeColor(q.type), border: "1px solid " + typeBadgeColor(q.type), borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700 }}>
                        {q.type}
                      </span>
                    )}
                    <span style={{ background: statusColor(q.status) + "22", color: statusColor(q.status), border: "1px solid " + statusColor(q.status), borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700 }}>
                      {q.status}
                    </span>
                    {verzeNabidky(q).length > 1 && (
                      <span title={`Nabídka má ${verzeNabidky(q).length} verze`} style={{ background: "#f1f5f9", color: "#334155", border: "1px solid #cbd5e1", borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700 }}>
                        V{q.verze || 1}/{verzeNabidky(q).length}
                      </span>
                    )}
                    {Number(q.data?.zakaznik?.sleva?.hodnota) > 0 && (
                      <span style={{ background: "#fff7ed", color: "#c2410c", border: "1px solid #fdba74", borderRadius: 6, padding: "1px 8px", fontSize: 10, fontWeight: 700 }}>sleva</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>{q.cislo ? <b>{q.cislo} · </b> : ""}{cust ? cust.name : "bez zákazníka"} · {fmtKc(computeQuoteTotals(q.data, q.type).cilovaCena)} bez DPH</div>
                  {varianty.length > 1 && (
                    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#475569" }}>Varianty:</span>
                      {varianty.map(v => (
                        <button key={v.id} type="button" onClick={e => { e.stopPropagation(); openQuote(v); }}
                          title={`${v.name} · otevřít variantu`}
                          style={{ border: "1px solid #cbd5e1", background: "#fff", color: "#334155", borderRadius: 8, padding: "2px 8px", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                          V{v.verze || 1} · {fmtKc(computeQuoteTotals(v.data, v.type).cilovaCena)}
                          <span style={{ marginLeft: 5, color: statusColor(v.status) }}>{v.status}</span>
                        </button>
                      ))}
                      <button type="button" onClick={e => { e.stopPropagation(); stahnoutPorovnani(varianty, "pdf", { zakaznik: cust?.name }); }}
                        title="Porovnání variant vedle sebe — otevře tisk, ulož jako PDF" style={{ ...S.btnGhost, padding: "2px 10px", fontSize: 11 }}>⬇ Porovnání PDF</button>
                      <button type="button" onClick={e => { e.stopPropagation(); stahnoutPorovnani(varianty, "word", { zakaznik: cust?.name }); }}
                        title="Porovnání variant jako dokument Wordu" style={{ ...S.btnGhost, padding: "2px 10px", fontSize: 11 }}>⬇ Word</button>
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                  <button onClick={e => { e.stopPropagation(); duplicateQuote(q); }} title="Duplikovat nabídku" style={{ ...S.btnGhost, padding: "5px 12px", fontSize: 11 }}>📋 Duplikovat</button>
                  <button onClick={e => { e.stopPropagation(); deleteQuote(q.id); }} style={{ ...S.btn("#ef4444"), padding: "5px 12px", fontSize: 11 }}>✕</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ─── NOVÁ NABÍDKA: VÝBĚR TYPU ────────────────────────────────────────────
  if (volbaTypu) {
    const dlazdice = { border: "1px solid #cbd5e1", background: "#fff", borderRadius: 12, padding: "12px 14px", textAlign: "left", cursor: "pointer", fontFamily: "inherit", display: "flex", flexDirection: "column", gap: 3 };
    return (
      <div style={S.app}>
        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <button onClick={closeQuote} style={{ ...S.btnGhost, padding: "6px 14px" }}>← Zpět na seznam</button>
        </div>
        <div style={S.card}>
          <div style={{ fontSize: 18, fontWeight: 800, color: "#1A1A1A" }}>Nová nabídka — co nacenujeme?</div>
          <div style={{ fontSize: 13, color: "#475569", margin: "2px 0 14px" }}>Typ určí kalkulaci a podobu nabídky pro zákazníka. Způsob výpočtu jde později změnit nahoře v nabídce.</div>
          {!reaVyber ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
              {JOB_TYPES.map((t) => { const [popis, ikona, metoda] = POPIS_TYPU[t.id] || [t.label, "ti-file", ""]; return (
                <button key={t.id} type="button" style={{ ...dlazdice, borderLeft: `4px solid ${typeBadgeColor(t.id)}` }} onClick={() => (t.id === "REA" ? otevritVyberFirmy() : zvolitTyp(t.id))}>
                  <span style={{ fontSize: 15, fontWeight: 800, color: "#0f172a" }}><i className={`ti ${ikona}`} aria-hidden="true" style={{ marginRight: 6 }}></i>{t.id}</span>
                  <span style={{ fontSize: 13, color: "#334155" }}>{popis}</span>
                  <span style={{ fontSize: 11, color: "#64748b" }}>{metoda}</span>
                </button>
              ); })}
              <button type="button" style={{ ...dlazdice, borderStyle: "dashed" }} onClick={() => zvolitTyp("")}>
                <span style={{ fontSize: 15, fontWeight: 800, color: "#475569" }}>Bez typu</span>
                <span style={{ fontSize: 13, color: "#64748b" }}>Obecná nabídka</span>
                <span style={{ fontSize: 11, color: "#64748b" }}>Náklad + marže</span>
              </button>
            </div>
          ) : (
            <div>
              <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 8 }}>REA — pro kterou firmu realizaci děláme?</div>
              {firmyRea === null ? <div style={{ fontSize: 13, color: "#64748b" }}>Načítám firmy…</div> : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
                  {firmyRea.map((f) => (
                    <button key={f.id} type="button" style={dlazdice} onClick={() => zvolitTyp("REA", f)}>
                      <span style={{ fontSize: 15, fontWeight: 800, color: "#0f172a" }}><i className="ti ti-building-factory" aria-hidden="true" style={{ marginRight: 6 }}></i>{f.nazev}</span>
                      <span style={{ fontSize: 11, color: "#64748b" }}>{(f.pravidla || []).length} pravidel{(f.hodinoveSazby || []).length ? ` · ${f.hodinoveSazby.map((d) => `${d.nazev} ${d.sazba} Kč/h`).join(", ")}` : ""}</span>
                    </button>
                  ))}
                  <button type="button" style={{ ...dlazdice, borderStyle: "dashed" }} onClick={() => zvolitTyp("REA")}>
                    <span style={{ fontSize: 15, fontWeight: 800, color: "#475569" }}>Jiná firma / vlastní cena</span>
                    <span style={{ fontSize: 11, color: "#64748b" }}>Náklad + marže</span>
                  </button>
                </div>
              )}
              <button type="button" style={{ ...S.btnGhost, marginTop: 12, padding: "5px 12px", fontSize: 12 }} onClick={() => setReaVyber(false)}>← Jiný typ</button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ─── EDITOR NABÍDKY ──────────────────────────────────────────────────────
  const otevritNahled = () => {
    if (["FVE", "FVR", "FVO", "SRV"].includes(type)) { setFveNahled((k) => k + 1); setTimeout(() => kalkRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }
    else if (sekcova) { setNahledOtevren(true); setTimeout(() => nahledRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }
    else printQuote();
  };
  const naKrok = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const nakladOtevreno = nakladOtevren ?? !(kalkulacni || pevna);
  const fveKalk = ["FVE", "FVR", "FVO", "SRV"].includes(type);
  const udajeVidet = udajeOtevrene ?? !(name && type && customerId);
  const kotva = { scrollMarginTop: "calc(var(--horni-lista, 0px) + 120px)" };
  return (
    <div style={S.app}>
      {hlaskaEl}
      {vykresliOdCeka(odCeka.filter((p) => p.quote_id === activeId))}
      {/* HLAVIČKA: zpět, název, uložit — drží se nahoře. U kalkulačky FVE je cena v liště dole, jinde tady. */}
      <style>{NAB_CSS}</style>
      <div className="nab-lista">
        <div className="nab-radek">
          {onZpetDoObchodu && <button type="button" className="nab-tl" aria-label="← Zpět do Obchodu" disabled={saving} title="Zpět do případu v Obchodě" onClick={() => { if (confirmDiscardChanges()) { closeQuote(); onZpetDoObchodu(); } }}>←<span className="nab-jen-pc"> Obchod</span></button>}
          <button type="button" className={onZpetDoObchodu ? "nab-tl nab-jen-pc" : "nab-tl"} aria-label="← Zpět na seznam" disabled={saving} title="Zpět na seznam nabídek" onClick={() => { if (confirmDiscardChanges()) closeQuote(); }}>{onZpetDoObchodu ? "Seznam" : <>←<span className="nab-jen-pc"> Seznam</span></>}</button>
          <div className="nab-nazev">
            <div className="nab-jmeno">{name || "Nová nabídka"}</div>
            <div className="nab-pod">{[
              customers.find((c) => c.id === Number(customerId))?.name || "bez zákazníka", type, status,
              navrhInfo && (activeId ? "propojeno s Obchodem" : "propojí se po uložení"),
            ].filter(Boolean).join(" · ")}</div>
          </div>
          <button type="button" className="nab-tl" aria-expanded={udajeVidet} aria-label="Údaje nabídky" title="Název, typ, zákazník a stav nabídky" onClick={() => setUdajeOtevrene(!udajeVidet)}>✏️<span className="nab-jen-pc"> Údaje</span></button>
          {fveKalk && (
            <button type="button" className={uZakaznika ? "nab-tl on" : "nab-tl"} aria-pressed={uZakaznika} aria-label="Režim U zákazníka" title="Schová náklady, přirážku a provize — obrazovku jde ukázat zákazníkovi" onClick={() => setUZakaznika(!uZakaznika)}>👁<span className="nab-jen-pc"> U zákazníka</span></button>
          )}
          <button type="button" className="nab-tl nab-ulozit" onClick={save} disabled={saving}>{saving ? "Ukládám…" : "💾 Uložit"}</button>
        </div>
        {!fveKalk && (
          <div className="nab-radek nab-ceny">
            <span className="nab-jen-pc">Přirážka <b style={{ color: marze >= 0 ? "#15803d" : "#dc2626" }}>{marzePct != null ? `${String(marzePct).replace(".", ",")} %` : "—"}</b></span>
            <span className="nab-jen-pc">Bez DPH <b style={{ color: "#0369a1" }}>{fmtKc(cenaBezFinal)}</b></span>
            <span>S DPH <b style={{ color: "#0f172a", fontSize: 16 }}>{fmtKc(cenaSFinal)}</b></span>
            <nav className="nab-jen-pc" aria-label="Kroky nabídky" style={{ display: "flex", gap: 4, marginLeft: "auto" }}>
              {[["nab-vypocet", "Výpočet"], ["nab-naklad", "Náš náklad"], ["nab-zakaznik", "Pro zákazníka"], activeId && ["nab-historie", "Historie"]].filter(Boolean).map(([id, t]) => (
                <button key={id} type="button" className="nab-krok" onClick={() => naKrok(id)}>{t}</button>
              ))}
            </nav>
            <button type="button" className="nab-krok" onClick={otevritNahled}>📝 Náhled<span className="nab-jen-pc"> pro zákazníka</span></button>
          </div>
        )}
      </div>

      {!customerId && (
        <div style={{ background: "#fffbeb", border: "1px solid #fcd34d", borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "#92400e", textAlign: "left", marginBottom: 12 }}>
          ⚠️ Nabídka nemá zákazníka — v nabídce pak chybí jméno a adresa a e-mail se nepředvyplní. Vyber ho v Údajích{navrhInfo ? " (zakázka v Obchodě zákazníka propojeného nemá)" : ""}.
        </div>
      )}
      {udajeVidet && (
      <div onFocus={() => setUdajeOtevrene(true)} style={{ ...S.card, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, textAlign: "left" }}>
        <div><label style={S.label} htmlFor="nab-u-nazev">Název nabídky</label><input id="nab-u-nazev" style={S.input} value={name} onChange={e => setName(e.target.value)} placeholder="např. FVE Novák 9kWp" /></div>
        <div>
          <label style={S.label} htmlFor="nab-u-typ">Typ zakázky</label>
          <select id="nab-u-typ" style={S.select} value={type} onChange={e => zmenitTyp(e.target.value)}>
            <option value="">— nezadáno —</option>
            {JOB_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label style={S.label} htmlFor="nab-u-zakaznik">Zákazník</label>
          <select id="nab-u-zakaznik" style={{ ...S.select, ...(customerId ? {} : { border: "1px solid #f59e0b", background: "#fffbeb" }) }} value={customerId} onChange={e => setCustomerId(e.target.value)}>
            <option value="">— bez zákazníka —</option>
            {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label style={S.label} htmlFor="nab-u-stav">Stav</label>
          <select id="nab-u-stav" style={S.select} value={status} onChange={e => setStatus(e.target.value)}>
            {["Návrh", "Odesláno", "Schváleno", "Zamítnuto"].map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>
      )}

      {zpusobyTypu(type).length > 1 && (
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
          <span style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>Způsob nacenění</span>
          <span role="radiogroup" aria-label="Způsob nacenění" style={{ display: "inline-flex", border: "1px solid #cbd5e1", borderRadius: 8, overflow: "hidden" }}>
            {zpusobyTypu(type).map((z) => (
              <button key={z} type="button" role="radio" aria-checked={zpusob === z} onClick={() => setData({ ...data, zpusob: z })}
                title={z === "kalkulace" ? "Cenu dává kalkulačka" : z === "naklad" ? "Cena = interní náklad + marže v %" : "Cena = součet sekcí nabídky zapsaných ručně"}
                style={{ border: "none", padding: "5px 11px", fontSize: 12, fontWeight: 700, cursor: zpusobyTypu(type).length > 1 ? "pointer" : "default", fontFamily: "inherit", background: zpusob === z ? "#e0f2fe" : "#fff", color: zpusob === z ? "#0369a1" : "#475569" }}>
                {z === "kalkulace" && type === "REA" ? "Pravidla firmy" : z === "kalkulace" && type === "SRV" ? "Úkony servisu" : z === "kalkulace" ? "Kalkulačka FVE" : ZPUSOBY[z]}
              </button>
            ))}
          </span>
      </div>
      )}

      <div id="nab-vypocet" style={kotva} />
      {/* VERZE NABÍDKY — klient chce víc variant (jiná baterie, bez wallboxu…) */}
      {activeId && (() => {
        const aktivni = quotes.find(q => q.id === activeId);
        const skupina = verzeNabidky(aktivni);
        return (
          <div style={{ ...S.card, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "10px 14px" }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#1A1A1A" }}>Verze nabídky:</span>
            {skupina.length <= 1 && <span style={{ fontSize: 12, color: "#64748b" }}>zatím jen jedna — když klient chce jinou variantu, založ novou verzi.</span>}
            {skupina.length > 1 && skupina.map(q => {
              const ted = q.id === activeId;
              return (
                <button key={q.id} type="button" aria-current={ted ? "true" : undefined} onClick={() => { if (!ted) openQuote(q); }}
                  title={`${q.name} · ${fmtKc(computeQuoteTotals(q.data, q.type).cilovaCena)} bez DPH`}
                  style={{ border: "1px solid " + (ted ? "#0369a1" : "#cbd5e1"), background: ted ? "#0369a1" : "#fff", color: ted ? "#fff" : "#334155",
                    borderRadius: 8, padding: "4px 10px", fontSize: 12, fontWeight: 700, cursor: ted ? "default" : "pointer", fontFamily: "inherit" }}>
                  V{q.verze || 1} · {fmtKc(computeQuoteTotals(q.data, q.type).cilovaCena)}
                  <span style={{ marginLeft: 6, fontWeight: 600, color: ted ? "#e0f2fe" : statusColor(q.status) }}>{q.status}</span>
                </button>
              );
            })}
            {skupina.length > 1 && (() => {
              const zak = customers.find(c => c.id === aktivni?.customer_id)?.name;
              return (
                <span style={{ display: "inline-flex", gap: 6, marginLeft: "auto" }}>
                  <button type="button" style={{ ...S.btnGhost, padding: "5px 12px", fontSize: 12 }} onClick={() => stahnoutPorovnani(skupina, "pdf", { zakaznik: zak })}
                    title="Porovnání variant vedle sebe (uložené podoby) — otevře tisk, ulož jako PDF">⬇ Porovnání PDF</button>
                  <button type="button" style={{ ...S.btnGhost, padding: "5px 12px", fontSize: 12 }} onClick={() => stahnoutPorovnani(skupina, "word", { zakaznik: zak })}
                    title="Porovnání variant jako dokument Wordu">⬇ Word</button>
                </span>
              );
            })()}
            <button type="button" style={{ ...S.btnGhost, padding: "5px 12px", fontSize: 12, marginLeft: skupina.length > 1 ? 0 : "auto" }} disabled={saving} onClick={novaVerze}
              title="Kopie téhle nabídky jako další verze se stejným zákazníkem a číslem s příponou -V2, -V3…">➕ Nová verze</button>
          </div>
        );
      })()}

      {/* FVE KALKULAČKA — u FVE i FVR (rozšíření stávající instalace) přesně
          podle Excelu; u SRV (servis stávající FVE) slouží k popisu
          servisované soustavy a vygenerování servisní nabídky (Word) */}
      <div ref={kalkRef} style={kotva} />
      {(type === "FVE" || type === "FVR" || type === "FVO" || type === "SRV") && (
        <FveCalculator {...propsVariant}
          otevritNabidku={fveNahled}
          autoKoncept={hovorKrok === "nahled"}
          onAutoKoncept={() => setHovorKrok(null)}
          onOtevritPostu={onOtevritPostu}
          value={data.fve}
          onChange={(fve) => setData({ ...data, fve })}
          poznamky={data.notes || ""}
          onPoznamky={(notes) => setData((d) => ({ ...d, notes }))}
          currentUser={currentUser}
          S={S}
          quoteName={name}
          customerName={customers.find((c) => c.id === Number(customerId))?.name}
          customerAddress={String(data.zakaznik.adresa || "").trim() || obchodAdresa || customers.find((c) => c.id === Number(customerId))?.address}
          customerEmail={(() => { const c = customers.find((x) => x.id === Number(customerId)); return c?.email || c?.email_contact || ""; })()}
          cisloNabidky={quotes.find((q) => q.id === activeId)?.cislo}
          vystaveno={quotes.find((q) => q.id === activeId)?.vystaveno}
          odeslane={activeId ? odeslane : []}
          onOdeslano={oznacitOdeslano}
          jobType={type}
          uZakaznika={uZakaznika}
          onSave={save}
          poznamkyLeadu={poznamkyObchod.length ? poznamkyObchod : navrhInfo?.info}
          onNahled={otevritNahled}
          onSleva={() => naKrok("nab-zakaznik")}
          onRozsireni={type === "FVE" ? prepnoutNaRozsireni : undefined}
          cenaVNabidce={data.zakaznik}
          slevaNabidky={data.zakaznik.sleva}
          onUseAsTarget={({ cenaBezDph, cenaSDph: sDphKalk, dphPct: dphKalk, naklad }) => setData({ ...data, zakaznik: {
            ...data.zakaznik, cilovaCena: String(cenaBezDph), cenaSDph: String(sDphKalk), dph: dphKalk,
            ...(naklad != null ? { nakladKalkulace: String(naklad) } : {}),
          } })}
        />
      )}

      {type === "REA" && zpusob === "kalkulace" && (
        <ReaKalkulacka value={data.rea || null} onChange={(rea) => setData((d) => ({ ...d, rea }))} currentUser={currentUser} S={S}
          onDoSekci={(sekce) => setData((d) => ({ ...d, zakaznik: { ...d.zakaznik, sekce } }))} />
      )}

      {/* INTERNÍ NACENĚNÍ — po MD (u FVE/FVR ne: práce, náklad i MD jsou v kalkulaci výše) */}
      <div id="nab-naklad" style={kotva} />
      {!nakladZKalkulace && (
      <div style={S.card}>
        <button type="button" aria-expanded={nakladOtevreno} onClick={() => setNakladOtevren(!nakladOtevreno)}
          style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", textAlign: "left", marginBottom: nakladOtevreno ? 4 : 0 }}>
          <span style={{ fontWeight: 700, color: "#1A1A1A", flex: 1 }}>🧮 Interní nacenění — náš náklad po MD (člověko-dnech){!nakladOtevreno && <span style={{ fontWeight: 600, color: "#64748b", fontSize: 13 }}> · {fmtKc(celkemNaklad)}{celkemMd ? ` · ${Math.round(celkemMd * 100) / 100} MD` : ""}</span>}</span>
          <i className="ti ti-chevron-down" aria-hidden="true" style={{ transition: "transform .15s", transform: nakladOtevreno ? "none" : "rotate(-90deg)" }}></i>
        </button>
        {nakladOtevreno && (<>
        {type === "REA" && kalkulacni && (
          <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "6px 10px", fontSize: 12, color: "#1e3a8a", marginBottom: 10 }}>
            U realizace pro firmu je tady náš náklad (lidé, dny, doprava, materiál) — cena je odměna z kalkulace výše, marže = odměna − tento náklad.
          </div>
        )}
        {type === "SRV" && (
          <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "6px 10px", fontSize: 12, color: "#1e3a8a", marginBottom: 10 }}>
            U servisu je tady náklad (lidé, dny, doprava, materiál) — cena je součet úkonů v kalkulaci výše, marže = cena − tento náklad.
          </div>
        )}
        <div style={{ fontSize: 12, color: "#475569", marginBottom: 14 }}>Počet MD (dní) a počet lidí se u každého řádku píší ručně — appka je vynásobí (2 dny × 3 lidi = 6 MD) a tím se počítá práce (MD × sazba). Doprava se násobí jen počtem dní (stejná cesta bez ohledu na počet lidí). Materiál se nenásobí vůbec — je to vždy celková částka za řádek. U řádků s jednotkou „Bod" nebo „Hodina" se práce počítá jako množství × příslušná sazba, bez násobení počtem lidí. Jen pro vnitřní potřebu — zákazník tohle nevidí.</div>
        <div style={{ display: "flex", gap: 14, marginBottom: 14, flexWrap: "wrap" }}>
          <div style={{ maxWidth: 160 }}>
            <label style={S.label}>Sazba (Kč / MD)</label><input type="number" style={S.input} value={data.interni.sazbaMd} onChange={e => setData({ ...data, interni: { ...data.interni, sazbaMd: e.target.value } })} />
          </div>
          <div style={{ maxWidth: 160 }}>
            <label style={S.label}>Sazba (Kč / bod)</label><input type="number" style={S.input} value={data.interni.sazbaBod} onChange={e => setData({ ...data, interni: { ...data.interni, sazbaBod: e.target.value } })} />
          </div>
          <div style={{ maxWidth: 160 }}>
            <label style={S.label}>Sazba (Kč / hodina)</label><input type="number" style={S.input} value={data.interni.sazbaHod} onChange={e => setData({ ...data, interni: { ...data.interni, sazbaHod: e.target.value } })} />
          </div>
        </div>
        <InterniTabulka
          radky={data.interni.radky}
          setRadky={radky => setData({ ...data, interni: { ...data.interni, radky } })}
          sazbaMd={sazbaMd}
          sazbaBod={sazbaBod}
          sazbaHod={sazbaHod}
        />
        <PolozkyTabulka
          polozky={data.interni.polozky}
          setPolozky={polozky => setData({ ...data, interni: { ...data.interni, polozky } })}
          sazbaMd={sazbaMd}
          historicke={historickePolozky}
        />
        <div style={{ marginTop: 14, display: "flex", gap: 20, flexWrap: "wrap", fontSize: 13 }}>
          <div><span style={{ color: "#475569" }}>Celkem MD: </span><b style={{ color: "#a78bfa" }}>{Math.round(celkemMd * 100) / 100}</b></div>
          <div><span style={{ color: "#475569" }}>Doprava: </span><b>{fmtKc(celkemDoprava)}</b></div>
          <div><span style={{ color: "#475569" }}>Práce + položky: </span><b>{fmtKc(celkemPrace)}</b></div>
          <div><span style={{ color: "#475569" }}>Materiál: </span><b>{fmtKc(celkemMaterial)}</b></div>
          <div><span style={{ color: "#475569" }}>Celkem interní náklad: </span><b style={{ color: "#f87171" }}>{fmtKc(celkemNaklad)}</b></div>
        </div>
        </>)}
      </div>
      )}

      {/* NABÍDKA PRO ZÁKAZNÍKA — po sekcích */}
      <div id="nab-zakaznik" style={kotva} />
      <div style={S.card}>
        <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 4 }}>📋 Nabídka pro zákazníka — po sekcích</div>
        <div style={{ fontSize: 12, color: "#475569", marginBottom: 14 }}>To, co uvidí zákazník: vlastní pojmenované sekce a jejich cena, bez vnitřního rozpisu hodin a nákladů.</div>
        {kalkulacni ? (
          <div style={{ fontSize: 12, color: "#1e3a8a", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: "8px 12px", marginBottom: 14 }}>
            Cenu počítá kalkulace výše ({type === "SRV" ? "součet úkonů" : type === "REA" ? "odměna podle pravidel firmy" : "náklad + marže"}) a propisuje se sem sama:
            {" "}<b>{fmtKc(cilovaCena)} bez DPH</b> · DPH {dphPct} % · <b>{fmtKc(cenaSDph)} s DPH</b>.
          </div>
        ) : pevna ? (
          <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 12, marginBottom: 6, alignItems: "end" }}>
            <div>
              <label style={S.label}>Sazba DPH v nabídce</label>
              <select style={S.select} value={dphPct} onChange={e => setData({ ...data, zakaznik: { ...data.zakaznik, dph: Number(e.target.value) } })}>
                {SAZBY_DPH.map(d => <option key={d.v} value={d.v}>{d.label}</option>)}
              </select>
            </div>
            <div style={{ fontSize: 12, color: "#475569", paddingBottom: 12 }}>
              Pevná cena = součet sekcí níže: <b>{fmtKc(cilovaCena)} bez DPH</b>, + DPH {dphPct} % = <b>{fmtKc(cenaSDph)} s DPH</b>.
              {cilovaCena <= 0 && <span style={{ color: "#b91c1c" }}> Zapiš sekce s částkami.</span>}
            </div>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "160px 240px 1fr", gap: 12, marginBottom: 6, alignItems: "end" }}>
            <div>
              <label style={S.label}>Marže (% k nákladu)</label>
              <input type="number" min="0" step="1" style={S.input} value={data.zakaznik.marzePct ?? ""} placeholder={String(marzeZadana)}
                onChange={e => setData({ ...data, zakaznik: { ...data.zakaznik, marzePct: e.target.value } })} />
            </div>
            <div>
              <label style={S.label}>Sazba DPH v nabídce</label>
              <select style={S.select} value={dphPct} onChange={e => setData({ ...data, zakaznik: { ...data.zakaznik, dph: Number(e.target.value) } })}>
                {SAZBY_DPH.map(d => <option key={d.v} value={d.v}>{d.label}</option>)}
              </select>
            </div>
            <div style={{ fontSize: 12, color: "#475569", paddingBottom: 12 }}>
              Náklad {fmtKc(celkemNaklad)} + marže {String(marzeZadana).replace(".", ",")} % = <b>{fmtKc(cilovaCena)} bez DPH</b>, + DPH {dphPct} % = <b>{fmtKc(cenaSDph)} s DPH</b>.
              {celkemNaklad <= 0 && <span style={{ color: "#b91c1c" }}> Nejdřív vyplň interní nacenění výše.</span>}
            </div>
          </div>
        )}
        {/* DODATEČNÁ SLEVA — nad hotovou cenou, zákazník ji v nabídce uvidí jako řádek slevy */}
        {(() => {
          const sl = data.zakaznik.sleva || { zpusob: "kc", hodnota: "", popisek: "", duvod: "" };
          const nastav = (patch) => setData({ ...data, zakaznik: { ...data.zakaznik, sleva: { ...sl, ...patch } } });
          const zapnuta = data.zakaznik.sleva != null;
          return (
            <div style={{ background: zapnuta ? "#fff7ed" : "#f8fafc", border: "1px solid " + (zapnuta ? "#fdba74" : "#e2e8f0"), borderRadius: 10, padding: "10px 12px", marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: "#1A1A1A" }}>🏷️ Dodatečná sleva{slevaInfo && <span style={{ fontWeight: 600, color: "#c2410c" }}> — {textSlevy(sl, slevaInfo)}, cena po slevě <b>{fmtKc(cenaBezFinal)}</b> bez DPH / <b>{fmtKc(cenaSFinal)}</b> s DPH</span>}</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button type="button" style={{ ...S.btnGhost, padding: "4px 10px", fontSize: 12 }} aria-expanded={upravaMarze != null}
                    title="Zadej, na jakou marži můžeš jít — sleva se dopočítá"
                    onClick={() => setUpravaMarze(v => (v == null ? (marzePct != null ? String(marzePct) : "") : null))}>📊 Upravit marži</button>
                  {zapnuta
                    ? <button type="button" style={{ ...S.btnGhost, padding: "4px 10px", fontSize: 12 }} onClick={() => { const z = { ...data.zakaznik }; delete z.sleva; setData({ ...data, zakaznik: z }); }}>Zrušit slevu</button>
                    : <button type="button" style={{ ...S.btnGhost, padding: "4px 10px", fontSize: 12 }} onClick={() => nastav({})}>+ Přidat slevu</button>}
                  {Number(akce?.slevaKc) > 0 && akce?.nazev && (
                    <button type="button" style={{ ...S.btn("#c2410c"), padding: "4px 10px", fontSize: 12 }}
                      title="Vloží aktuální akci jako slevu s DPH — v nabídce se původní cena přeškrtne"
                      onClick={() => nastav({ zpusob: "kcS", hodnota: String(akce.slevaKc), popisek: akce.nazev, akceText: akce.text || "", duvod: sl.duvod || `akce ${akce.nazev}` })}>
                      🎁 Použít akci: {akce.nazev} −{fmtKc(Number(akce.slevaKc))}
                    </button>
                  )}
                  {currentUser?.role === "admin" && (
                    <button type="button" style={{ ...S.btnGhost, padding: "4px 10px", fontSize: 12 }} onClick={() => setAkceForm(akceForm ? null : { nazev: "", slevaKc: "", text: "", ...(akce || {}) })}>⚙️ Aktuální akce</button>
                  )}
                </div>
              </div>
              {akceForm && (
                <div style={{ background: "#fff", border: "1px solid #fdba74", borderRadius: 8, padding: 10, marginTop: 10 }}>
                  <div style={{ fontSize: 12, color: "#9a3412", marginBottom: 8 }}>Aktuální akce pro všechny nabídky — měníš ji během roku. Do nabídky se vloží tlačítkem 🎁, už vložené nabídky se nezmění. Prázdná částka = žádná akce.</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 140px 2fr auto", gap: 10, alignItems: "end" }}>
                    <div><label style={S.label}>Název akce</label><input style={S.input} value={akceForm.nazev} placeholder="např. Vánoční sleva" onChange={e => setAkceForm({ ...akceForm, nazev: e.target.value })} /></div>
                    <div><label style={S.label}>Sleva Kč s DPH</label><input type="number" min="0" step="1000" style={S.input} value={akceForm.slevaKc} placeholder="25000" onChange={e => setAkceForm({ ...akceForm, slevaKc: e.target.value })} /></div>
                    <div><label style={S.label}>Podmínka pro zákazníka</label><input style={S.input} value={akceForm.text} placeholder="např. Aktuální akce při podpisu smlouvy do konce roku." onChange={e => setAkceForm({ ...akceForm, text: e.target.value })} /></div>
                    <button type="button" style={S.btn("#c2410c")} onClick={ulozAkci}>Uložit akci</button>
                  </div>
                </div>
              )}
              {/* ÚPRAVA MARŽE: cílová marže (přirážka k nákladu) → sleva, která na ni cenu srazí */}
              {upravaMarze != null && (() => {
                const cil = upravaMarze === "" ? null : Number(String(upravaMarze).replace(",", "."));
                const cenaCil = cil != null && Number.isFinite(cil) ? Math.round(nakladNabidky * (1 + cil / 100)) : null;
                const slevaKc = cenaCil != null ? cilovaCena - cenaCil : null;
                const marzePred = nakladNabidky > 0 ? Math.round(((cilovaCena - nakladNabidky) / nakladNabidky) * 1000) / 10 : null;
                return (
                  <div style={{ background: "#fff", border: "1px solid #cbd5e1", borderRadius: 8, padding: "10px 12px", marginTop: 10, display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
                    {nakladNabidky <= 0 ? (
                      <div style={{ color: "#b45309" }}>Nabídka zatím nemá náklad{nakladZKalkulace ? " z kalkulace" : " (vyplň interní nacenění)"} — marži není z čeho počítat.</div>
                    ) : <>
                      <div style={{ color: "#475569" }}>
                        Náklad <b>{fmtKc(nakladNabidky)}</b> · cena bez slevy <b>{fmtKc(cilovaCena)}</b> (marže {String(marzePred).replace(".", ",")} %)
                        {slevaInfo && <> · teď po slevě <b>{fmtKc(cenaBezFinal)}</b> (marže {String(marzePct).replace(".", ",")} %)</>}
                      </div>
                      <div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" }}>
                        <div style={{ width: 150 }}>
                          <label style={S.label} htmlFor="nb-marze-cil">Marže po slevě (%)</label>
                          <input id="nb-marze-cil" type="number" step="0.5" style={S.input} value={upravaMarze} autoFocus onChange={e => setUpravaMarze(e.target.value)} />
                        </div>
                        <div style={{ flex: 1, minWidth: 200, paddingBottom: 8, color: slevaKc != null && slevaKc < 0 ? "#b45309" : "#1A1A1A" }}>
                          {cenaCil == null ? "Zadej marži, na kterou můžeš jít."
                            : slevaKc < 0 ? `Marže ${String(cil).replace(".", ",")} % je vyšší než cena bez slevy — sleva není potřeba.`
                              : <>Cena po slevě <b>{fmtKc(cenaCil)}</b> bez DPH · sleva <b>{fmtKc(slevaKc)}</b> ({String(Math.round((slevaKc / cilovaCena) * 1000) / 10).replace(".", ",")} %)
                                {cil < 0 && <span style={{ color: "#b91c1c" }}> — pod nákladem, ztráta!</span>}</>}
                        </div>
                        <button type="button" style={S.btn("#0369a1")} disabled={cenaCil == null || slevaKc < 0}
                          onClick={() => { nastav({ zpusob: "kc", hodnota: String(slevaKc) }); setUpravaMarze(null); }}>
                          Použít jako slevu
                        </button>
                        <button type="button" style={S.btnGhost} onClick={() => setUpravaMarze(null)}>Zavřít</button>
                      </div>
                      <div style={{ fontSize: 11, color: "#64748b" }}>Marže = přirážka k nákladu, stejně jako v řetězci ceny dole. Sleva se zapíše v Kč bez DPH; text pro zákazníka a důvod doplň níž.</div>
                    </>}
                  </div>
                );
              })()}
              {zapnuta && (
                <div style={{ display: "grid", gridTemplateColumns: "150px 130px 1fr 1fr", gap: 10, marginTop: 10, alignItems: "end" }}>
                  <div>
                    <label style={S.label} htmlFor="nb-sleva-zpusob">Sleva v</label>
                    <select id="nb-sleva-zpusob" style={S.select} value={sl.zpusob || "kc"} onChange={e => nastav({ zpusob: e.target.value })}>
                      <option value="kc">Kč bez DPH</option>
                      <option value="kcS">Kč s DPH</option>
                      <option value="pct">% z ceny</option>
                    </select>
                  </div>
                  <div>
                    <label style={S.label} htmlFor="nb-sleva-hodnota">{sl.zpusob === "pct" ? "Kolik %" : "Kolik Kč"}</label>
                    <input id="nb-sleva-hodnota" type="number" min="0" step={sl.zpusob === "pct" ? "0.5" : "100"} style={S.input} value={sl.hodnota ?? ""} onChange={e => nastav({ hodnota: e.target.value })} />
                  </div>
                  <div>
                    <label style={S.label} htmlFor="nb-sleva-popisek">Text v nabídce</label>
                    <input id="nb-sleva-popisek" style={S.input} value={sl.popisek ?? ""} placeholder="Sleva" onChange={e => nastav({ popisek: e.target.value })} />
                  </div>
                  <div>
                    <label style={S.label} htmlFor="nb-sleva-duvod">Důvod (interní)</label>
                    <input id="nb-sleva-duvod" style={S.input} value={sl.duvod ?? ""} placeholder="např. sousedé, věrný zákazník, dorovnání konkurence" onChange={e => nastav({ duvod: e.target.value })} />
                  </div>
                  <div style={{ gridColumn: "1 / 3" }}>
                    <label style={S.label} htmlFor="nb-sleva-do">Sleva platí do <span style={{ textTransform: "none" }}>(prázdné = podle platnosti nabídky)</span></label>
                    <input id="nb-sleva-do" type="date" style={S.input} value={sl.platiDo ?? ""} onChange={e => nastav({ platiDo: e.target.value })} />
                  </div>
                  <div style={{ gridColumn: "3 / -1" }}>
                    <label style={S.label} htmlFor="nb-sleva-akce">Podmínka akce pro zákazníka <span style={{ textTransform: "none" }}>— vyplněné = pod cenou se ukáže štítek akce</span></label>
                    <input id="nb-sleva-akce" style={S.input} value={sl.akceText ?? ""} placeholder="např. Aktuální akce při podpisu smlouvy do konce roku." onChange={e => nastav({ akceText: e.target.value })} />
                  </div>
                </div>
              )}
              {zapnuta && marze < 0 && <div style={{ fontSize: 12, color: "#b91c1c", marginTop: 8 }}>⚠️ Po slevě je cena pod nákladem ({fmtKc(nakladNabidky)}) — zakázka by byla ztrátová.</div>}
            </div>
          );
        })()}
        {sekcova && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12, marginBottom: 14 }}>
            <div>
              <label style={S.label}>Místo realizace <span style={{ textTransform: "none" }}>— prázdné = adresa zákazníka</span></label>
              <input style={S.input} value={data.zakaznik.adresa ?? ""} placeholder={obchodAdresa || customers.find(c => c.id === Number(customerId))?.address || "např. Zábřeh, Krumpach 12"}
                onChange={e => setData({ ...data, zakaznik: { ...data.zakaznik, adresa: e.target.value } })} />
            </div>
          </div>
        )}
        <SekceTabulka sekce={data.zakaznik.sekce} setSekce={sekce => setData({ ...data, zakaznik: { ...data.zakaznik, sekce } })} />
        <div style={{ marginTop: 12, fontSize: 13 }}>
          <span style={{ color: "#475569" }}>Součet sekcí: </span><b>{fmtKc(sekceSuma)}</b>
          <span style={{ marginLeft: 10, color: Math.abs(sekceRozdil) < 1 ? "#34d399" : "#f59e0b" }}>
            {Math.abs(sekceRozdil) < 1 ? "✓ sedí na cenu bez DPH"
              : sekceRozdil > 0 ? `⚠️ zbývá rozdělit ${fmtKc(sekceRozdil)} (sekce se zadávají bez DPH)`
                : `⚠️ sekce jsou o ${fmtKc(-sekceRozdil)} víc než cena bez DPH`}
          </span>
          {Math.abs(sekceRozdil) >= 1 && sekceSuma > 0 && cilovaCena > 0 && (
            <button style={{ ...S.btnGhost, padding: "3px 10px", fontSize: 12, marginLeft: 10 }}
              title="Přepočítá částky sekcí ve stejném poměru tak, aby dohromady dávaly cenu bez DPH"
              onClick={() => {
                const sekce = data.zakaznik.sekce;
                let zbyva = cilovaCena;
                const nove = sekce.map((x, i) => {
                  if (i === sekce.length - 1) return { ...x, castka: String(zbyva) };
                  const c = Math.round((Number(x.castka) || 0) / sekceSuma * cilovaCena);
                  zbyva -= c;
                  return { ...x, castka: String(c) };
                });
                setData({ ...data, zakaznik: { ...data.zakaznik, sekce: nove } });
              }}>⚖️ Dorovnat sekce na cenu</button>
          )}
        </div>
        {sekcova && (() => {
          const vychozi = seznamyPodleTypu(type);
          const zahrnutoItems = data.zakaznik.zahrnutoItems || vychozi.zahrnutoItems;
          const nezahrnutoItems = data.zakaznik.nezahrnutoItems || vychozi.nezahrnutoItems;
          return (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 16, background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 14 }}>
              <SeznamVCene nadpis="V ceně JE zahrnuto" polozky={zahrnutoItems}
                onChange={polozky => setData({ ...data, zakaznik: { ...data.zakaznik, zahrnutoItems: polozky, nezahrnutoItems } })} />
              <SeznamVCene nadpis="V ceně NENÍ zahrnuto" polozky={nezahrnutoItems}
                onChange={polozky => setData({ ...data, zakaznik: { ...data.zakaznik, zahrnutoItems, nezahrnutoItems: polozky } })} />
            </div>
          );
        })()}
        {sekcova && (
          <div style={{ marginTop: 14 }}>
            <button style={S.btn("#0369a1")} onClick={() => setNahledOtevren(v => !v)}>📝 {nahledOtevren ? "Skrýt náhled nabídky" : "Náhled nabídky pro zákazníka"}</button>
          </div>
        )}
        {sekcova && nahledOtevren && (
          <div ref={nahledRef}>
            <NahledSekcove {...propsVariant} obchodAdresa={obchodAdresa}
              type={type} data={data} setData={setData} cilovaCena={cilovaCena} dphPct={dphPct} sleva={slevaInfo}
              customer={customers.find(c => c.id === Number(customerId))}
              quote={quotes.find(q => q.id === activeId)} currentUser={currentUser}
              odeslane={activeId ? odeslane : []} onOdeslano={oznacitOdeslano} onSave={save} onOtevritPostu={onOtevritPostu}
            />
          </div>
        )}
      </div>

      {(!type || sekcova) && <div style={S.card}>
        <label style={S.label}>Poznámka k nabídce — zobrazí se zákazníkovi</label>
        <textarea style={{ ...S.input, minHeight: 70, resize: "vertical", fontFamily: "inherit" }} value={data.notes} onChange={e => setData({ ...data, notes: e.target.value })} />
      </div>}

      {/* HISTORIE A INFORMACE — co se s nabídkou dělo + ručně zapsané informace */}
      <div id="nab-historie" style={kotva} />
      {activeId && !(uZakaznika && kalkulacni) && (
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 4 }}>📜 Historie a informace k nabídce</div>
          <div style={{ fontSize: 12, color: "#475569", marginBottom: 10 }}>Změny stavu, ceny, slevy, verze a odeslání se zapisují samy. Sem připiš, co klient chtěl nebo co se domluvilo — zákazník to nevidí.</div>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <input aria-label="Nová informace k nabídce" style={{ ...S.input, flex: 1 }} value={novaInfo} placeholder="např. Klient volal — chce variantu s menší baterií a bez wallboxu"
              onChange={e => setNovaInfo(e.target.value)} onKeyDown={e => { if (e.key === "Enter") pridatInfo(); }} />
            <button type="button" style={S.btn("#0369a1")} disabled={!novaInfo.trim()} onClick={pridatInfo}>Zapsat</button>
          </div>
          {historie.filter(h => h.quote_id === activeId).length === 0
            ? <div style={{ fontSize: 13, color: "#64748b" }}>Zatím žádné záznamy — první se zapíšou při uložení.</div>
            : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 320, overflowY: "auto" }}>
                {historie.filter(h => h.quote_id === activeId).map(h => {
                  const ikona = { poznamka: "💬", stav: "🔄", cena: "💰", sleva: "🏷️", verze: "🗂️", odeslano: "📤" }[h.typ] || "✏️";
                  return (
                    <div key={h.id} style={{ display: "flex", gap: 10, fontSize: 13, padding: "6px 10px", borderRadius: 8, background: h.typ === "poznamka" ? "#eff6ff" : "#f8fafc", border: "1px solid " + (h.typ === "poznamka" ? "#bfdbfe" : "#e2e8f0") }}>
                      <span aria-hidden="true">{ikona}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ color: "#1A1A1A" }}>{h.text}</div>
                        <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>{new Date(h.created_at).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}{h.kdo ? ` · ${h.kdo}` : ""}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
        </div>
      )}

      <div style={{ ...S.card, background: "#f8fafc" }}>
        {!(uZakaznika && kalkulacni) && <div style={{ marginBottom: 14 }}>
          <RetezecCeny naklad={nakladNabidky} marzeKc={marze} marzePct={marzePct} cenaBez={cenaBezFinal} dphPct={dphPct} cenaS={cenaSFinal}
            poznamka={[
              nakladZKalkulace ? "Náklad a marže z kalkulace FVE výše." : type === "SRV" ? "Cena = součet úkonů servisu, náklad = interní nacenění." : "Marže je přirážka k nákladu. Všechny částky kromě poslední jsou bez DPH.",
              slevaInfo && `Ceny jsou po slevě ${textSlevy(data.zakaznik.sleva, slevaInfo)} — před slevou ${fmtKc(cilovaCena)} bez DPH, marže ${fmtKc(cilovaCena - nakladNabidky)}.`,
            ].filter(Boolean).join(" ")} />
        </div>}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button style={S.btn("#34d399")} onClick={save} disabled={saving}>{saving ? "Ukládám…" : "💾 Uložit nabídku"}</button>
          {/* Nabídka pro zákazníka: u FVE/FVR/SRV náhled v kalkulačce, u HRM/ELK
              náhled u sekcí; starý jednoduchý tisk jen u nabídky bez typu */}
          {sekcova && (
            <button style={S.btn("#0369a1")} onClick={() => { setNahledOtevren(true); setTimeout(() => nahledRef.current?.scrollIntoView({ behavior: "smooth" }), 50); }}>
              📝 Náhled nabídky pro zákazníka
            </button>
          )}
          {!type && <button style={S.btnGhost} onClick={printQuote}>🖨️ Nabídka pro zákazníka</button>}
          {!(uZakaznika && kalkulacni) && <button style={S.btnGhost} onClick={printInterni}>📊 Interní přehled (MD)</button>}
          {activeId && <button style={S.btn("#F5C518")} disabled={converting} onClick={convertToDeal}>{converting ? "Předávám…" : "➡️ Předat do Průběhu zakázek"}</button>}
        </div>
        {!type && <div style={{ fontSize: 12, color: "#b45309", marginTop: 10 }}>Vyber nahoře typ zakázky — podle něj se připraví nabídka pro zákazníka s číslem, podmínkami a evidencí odeslání.</div>}
        {(type === "FVE" || type === "FVR" || type === "FVO" || type === "SRV") && <div style={{ fontSize: 12, color: "#475569", marginTop: 10 }}>Nabídku pro zákazníka otevřeš tlačítkem „📝 Náhled nabídky pro zákazníka“ v kalkulaci nahoře.</div>}
      </div>
    </div>
  );
}
