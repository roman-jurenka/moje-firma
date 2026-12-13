import { seznamyPodleTypu } from "./nabidkaTexty.js";
// ─── Výchozí konfigurace a šablony FVE kalkulačky ───────────────────────────
// Odděleno od FveCalculator.jsx, protože ten soubor smí exportovat jen
// komponentu (Fast Refresh / react-refresh/only-export-components) — tohle
// jsou čistá data a funkce sdílené i mimo kalkulačku (např. Pricing.jsx u
// typu "FVR — FVE rozšíření").

export const PRAZDNA_FVE = () => ({
  preset: "optimal",
  kraj: "ostatni",
  dotaceOn: true,
  dotaceZaklad: "Dotace Hybridní střídač",
  panel: { name: "Canadian Solar 455 Wp", qty: 12 },
  konstrukce: { name: "Šikmá střecha", qty: 12 },
  stridac: { name: "GW6,5K-ET", qty: 1 },
  zaruka: false,
  baterie: { name: "HV Energy Storage System - Titan GS-HV-3.74", qty: 3 },
  bms: { name: "BMS - Energy Storage System - Titan", qty: 1 },
  rozvadecDc: { name: "Rozvaděč DC - 1 string (DC1 nebo A1)", qty: 1 },
  ostatniFixed: { name: "Ostatní elektro materiál (M4, 50m DC, 10m AC)", qty: 1 },
  backup: { name: "Rozvaděč Back-up - okruhy (M5+P3F)", qty: 1 },
  wallbox: { name: "Bez Back-up", qty: 0 },
  regulace: { name: "Bez regulace", qty: 0 },
  bojler: { name: "Bez bojleru", qty: 0 },
  customRows: [],
  mdElektro: 3, mdStrecha: 2, mdInstalater: 0,
  svcDotace: 1, svcDs: 1, svcDopravaKm: 200, svcRevize: 1,
  elmr: "Úprava ELMR ČEZ 1: základní",
  zakladniProvize: 6400,
  plovouciProvizePct: null, // null = ještě nedotčeno, dopočte se z marže
  marze: 0.45, dph: 0.12, sleva: 0,
  cisloOP: "",          // číslo obchodního případu do nabídky pro zákazníka (RJ-XX-XX-XXXX)
  adresaInstalace: "",  // prázdné = použije se jméno zákazníka
  rocniVynosOverride: "", // prázdné = dopočte se odhadem z výkonu FVE
  // Co je / není v ceně — přesně podle firemní šablony, každou položku lze
  // pro konkrétní nabídku odškrtnout nebo přidat vlastní.
  zahrnutoItems: [
    { id: "z1", text: "Dodávka FVE a všech komponent", checked: true },
    { id: "z2", text: "Instalace FVE", checked: true },
    { id: "z3", text: "Odborná montáž panelů", checked: true },
    { id: "z4", text: "Provedení elektroinstalačních prací", checked: true },
    { id: "z5", text: "Revize systému", checked: true },
    { id: "z6", text: "Vyřízení připojení k distribuční síti", checked: true },
    { id: "z7", text: "Konečné zprovoznění a předání FVE", checked: true },
    { id: "z8", text: "Back-up kompletní záloha domu s přepínačem", checked: true },
    { id: "elmr", text: "Úprava odběrného místa (elektroměrový sloupek) dle požadavků distribuční společnosti", checked: true },
  ],
  nezahrnutoItems: [
    { id: "n2", text: "Výkopové práce", checked: true },
    { id: "n3", text: "Zasekání kabelů do stěn — kabely vedeme v lištách", checked: true },
  ],
});

// BMS ke zvolené baterii (názvy podle ceníku). Baterie bez záznamu BMS v ceníku nemá.
const BMS_K_BATERII = [
  [/Titan GS-HV/i, /Storage System - Titan/i],
  [/Force H3/i, /Force H3/i],
  [/Force H2/i, /Force H2/i],
  [/Pylontech - H48050/i, /BMS - Pylontech H48050/i],
  [/HV SYL/i, /SYL - HV BMS/i],
  [/Solax T-BAT-SYS-HV-S3[.]6/i, /Solax SYS-HV-S3[.]6/i],
  [/Solax Triple.*5,8/i, /Solax T58/i],
  [/Dyness Tower S3/i, /Dyness Tower S3/i],
  [/Dyness Tower PRO/i, /Dyness Tower PRO/i],
  [/Dyness Stack/i, /Dyness Stack/i],
  [/Deye HV BOS/i, /Deye HV BOS/i],
  [/Growatt APX 14/i, /APX 1000140/i],
];
// Po změně baterie (patch = { name } nebo { qty }) srovná i BMS. Ručně zvolené
// BMS zůstává, dokud se nezmění typ baterie. Rozšíření o modul „Slave“ BMS nepotřebuje.
export function zmenBaterii(cfg, patch, seznamBms, jobType) {
  const baterie = { ...cfg.baterie, ...patch };
  const ma = Number(baterie.qty) > 0;
  const bms = cfg.bms || { name: "Bez BMS", qty: 0 };
  const vyber = () => {
    const par = jobType === "FVR" && /Slave/i.test(baterie.name) ? null : BMS_K_BATERII.find(([b]) => b.test(baterie.name));
    const vhodne = par ? (seznamBms || []).filter((x) => par[1].test(x.name)) : [];
    const x = vhodne.find((y) => Number(y.cena) > 0) || vhodne[0];
    if (x && x.name === bms.name) return { ...bms, qty: ma ? Number(bms.qty) || 1 : 0 };
    return { ...bms, name: x?.name || "Bez BMS", cenaKs: "", qty: x && ma ? 1 : 0 };
  };
  if ("name" in patch) return { ...cfg, baterie, bms: vyber() };
  if (ma === Number(cfg.baterie?.qty) > 0) return { ...cfg, baterie };
  if (!ma) return { ...cfg, baterie, bms: { ...bms, qty: 0 } };
  return { ...cfg, baterie, bms: /^Bez /.test(bms.name) ? vyber() : { ...bms, qty: Number(bms.qty) || 1 } };
}

// Odrážka o úpravě odběrného místa je na straně podle kalkulace: s úpravou
// ELMR „v ceně“, s „Bez úpravy“ „není v ceně“. Starších nabídek se netýká.
export function srovnejElmr(cfg) {
  const vCene = !!cfg.elmr && !/^bez /i.test(cfg.elmr);
  const [odkud, kam] = vCene ? ["nezahrnutoItems", "zahrnutoItems"] : ["zahrnutoItems", "nezahrnutoItems"];
  const it = (cfg[odkud] || []).find((x) => x.id === "elmr");
  return it ? { ...cfg, [odkud]: cfg[odkud].filter((x) => x !== it), [kam]: [...(cfg[kam] || []), it] } : cfg;
}

// Reálné výchozí kusovníky šablon — přesně podle listů LIGHT/BASIC/OPTIMAL/
// PREMIUM/E-MOBILITA/SERVIS v Excelu.
const PRESETY = {
  // Nejčastější sestava firmy — s ní se otevře každá nová nabídka FVE
  standard: { panel: ["AIKO 490 Wp", 14], konstrukce: ["Šikmá střecha", 14], stridac: ["GW10K-ET G2 - AFCI", 1], baterie: ["pylontech -Force H3, 5,12kwh", 2], bms: ["BMS Pylotech force H3", 1], rozvadecDc: ["Rozvaděč DC - 2 string (DC2 nebo A2)", 1], backup: ["Rozvaděč FullBack - automatický ()", 1], regulace: ["Bez regulace", 0], mdElektro: 3, mdStrecha: 2, marze: 0.30, dph: 0.12 },
  light: { panel: ["Canadian Solar 455 Wp", 8], konstrukce: ["Šikmá střecha", 8], stridac: ["GW3600D-NS", 1], baterie: ["Bez baterie", 0], bms: ["Bez BMS", 0], regulace: ["AZrouter - 1x slave", 1], mdElektro: 2, mdStrecha: 2, marze: 0.45, dph: 0.12 },
  basic: { panel: ["Canadian Solar 455 Wp", 8], konstrukce: ["Šikmá střecha", 8], stridac: ["GW3648D-ES", 1], baterie: ["LV Pylontech - US3000C", 2], bms: ["Bez BMS", 0], backup: ["Rozvaděč Back-up - okruhy (M5+P3F)", 1], regulace: ["Bez regulace", 0], mdElektro: 3, mdStrecha: 2, marze: 0.45, dph: 0.12 },
  optimal: { panel: ["Canadian Solar 455 Wp", 12], konstrukce: ["Šikmá střecha", 12], stridac: ["GW6,5K-ET", 1], baterie: ["HV Energy Storage System - Titan GS-HV-3.74", 3], bms: ["BMS - Energy Storage System - Titan", 1], backup: ["Rozvaděč Back-up - okruhy (M5+P3F)", 1], regulace: ["Bez regulace", 0], mdElektro: 3, mdStrecha: 2, marze: 0.45, dph: 0.12 },
  premium: { panel: ["Canadian Solar 455 Wp", 16], konstrukce: ["Šikmá střecha", 16], stridac: ["GW8K-ET", 1], baterie: ["HV Energy Storage System - Titan GS-HV-3.74", 3], bms: ["BMS - Energy Storage System - Titan", 1], rozvadecDc: ["Rozvaděč DC - 2 string (DC2 nebo A2)", 1], backup: ["Rozvaděč Back-up - okruhy (M5+P3F)", 1], regulace: ["Bez regulace", 0], mdElektro: 3, mdStrecha: 4, marze: 0.40, dph: 0.12 },
  emobilita: { panel: ["Canadian Solar 455 Wp", 20], konstrukce: ["Šikmá střecha", 20], stridac: ["GW10K-ET", 1], baterie: ["HV Energy Storage System - Titan GS-HV-3.74", 3], bms: ["BMS - Energy Storage System - Titan", 1], rozvadecDc: ["Rozvaděč DC - 2 string (DC2 nebo A2)", 1], backup: ["Bez Back-up", 1], wallbox: ["AZcharger wallbox", 1], regulace: ["AZrouter - pouze master", 1], mdElektro: 4, mdStrecha: 4, marze: 0.40, dph: 0.12 },
  servis: { panel: ["Bez panelů", 0], konstrukce: ["Bez konstrukce", 0], stridac: ["Bez střídače", 0], baterie: ["Bez baterie", 0], bms: ["Bez BMS", 0], backup: ["Bez Back-up", 0], wallbox: ["Bez Back-up", 0], regulace: ["Bez regulace", 0], mdElektro: 0, mdStrecha: 0, marze: 0.45, dph: 0.21 },
};

// Položky kalkulace, které patří jen k nové instalaci FVE. U servisu a
// rozšíření se dřív omylem přebíraly z PRAZDNA_FVE (dotace, připojení k DS,
// úprava ELMR, 200 km dopravy, revize, provize 6 400 Kč…) a nafukovaly cenu.
export const POLOZKY_NOVE_INSTALACE = {
  dotaceOn: false, svcDotace: 0, svcDs: 0, svcDopravaKm: 0, svcRevize: 0,
  elmr: "Bez úpravy", zakladniProvize: 0,
};
// Popis pro upozornění v kalkulaci: které z těch položek má nabídka zapnuté.
export function zapnutePolozkyNoveInstalace(cfg) {
  const c = cfg || {};
  return [
    c.dotaceOn && "dotace",
    Number(c.svcDotace) > 0 && "vyřízení dotace",
    Number(c.svcDs) > 0 && "vyřízení připojení k DS",
    Number(c.svcDopravaKm) > 0 && `doprava ${c.svcDopravaKm} km`,
    Number(c.svcRevize) > 0 && "revize",
    c.elmr && c.elmr !== "Bez úpravy" && "úprava ELMR",
    Number(c.zakladniProvize) > 0 && "základní provize OZ",
  ].filter(Boolean);
}

export const applyPreset = (cfg, key) => {
  const p = PRESETY[key];
  if (!p) return { ...cfg, preset: key };
  const next = { ...cfg, preset: key, marze: p.marze, dph: p.dph, mdElektro: p.mdElektro, mdStrecha: p.mdStrecha };
  if (p.panel) next.dalsiStrechy = []; // sestava má panely jen na jedné střeše
  if (p.panel) next.panel = { name: p.panel[0], qty: p.panel[1] };
  if (p.konstrukce) next.konstrukce = { name: p.konstrukce[0], qty: p.konstrukce[1] };
  if (p.stridac) next.stridac = { name: p.stridac[0], qty: p.stridac[1] };
  if (p.baterie) next.baterie = { name: p.baterie[0], qty: p.baterie[1] };
  if (p.bms) next.bms = { name: p.bms[0], qty: p.bms[1] };
  if (p.rozvadecDc) next.rozvadecDc = { name: p.rozvadecDc[0], qty: p.rozvadecDc[1] };
  if (p.backup) next.backup = { name: p.backup[0], qty: p.backup[1] };
  if (p.wallbox) next.wallbox = { name: p.wallbox[0], qty: p.wallbox[1] };
  if (p.regulace) next.regulace = { name: p.regulace[0], qty: p.regulace[1] };
  return next;
};

// Výchozí kalkulace pro servis (SRV) a rozšíření (FVR): prázdná sestava,
// bez položek nové instalace a s vlastním seznamem "co je / není v ceně".
// Co je u konkrétní zakázky potřeba (doprava, revize, práce…), se přidá ručně.
export function vychoziSluzba(jobType) {
  const cfg = applyPreset(PRAZDNA_FVE(), "servis");
  return {
    ...cfg,
    ...POLOZKY_NOVE_INSTALACE,
    rozvadecDc: { ...cfg.rozvadecDc, qty: 0 },
    ostatniFixed: { ...cfg.ostatniFixed, qty: 0 },
    ...seznamyPodleTypu(jobType),
  };
}

// „Jen baterie / rozšíření stávající FVE“: kalkulace rozšíření, ze které zůstane
// zvolená baterie s BMS, přirážka, DPH a adresa. Panely, střídač, práce a služby
// jsou na nule — doplní se, co se opravdu přidává.
export function rozsireniZKalkulace(cfg) {
  const { baterie, bms, marze, dph, adresaInstalace, cisloOP } = cfg || {};
  const zachovat = Object.fromEntries(Object.entries({ baterie, bms, marze, dph, adresaInstalace, cisloOP }).filter(([, v]) => v !== undefined));
  return { ...vychoziSluzba("FVR"), preset: "custom", ...zachovat };
}

// S čím se otevře kalkulace nové nabídky, do které ještě nikdo nesáhl
export const vychoziKalkulace = (jobType) => (jobType === "FVR" || jobType === "SRV" ? vychoziSluzba(jobType)
  : jobType === "FVE" ? { ...applyPreset(PRAZDNA_FVE(), "standard"), dotaceOn: false, svcDotace: 0 } : PRAZDNA_FVE());
