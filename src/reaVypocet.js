// Výpočet odměny realizace (REA) podle pravidel firmy — viz ReaKalkulacka.jsx

export const REA_FIRMY_KEY = "rea_firmy";
export const REA_CASTI = [
  { id: "strecha", nazev: "Střecha" },
  { id: "elektro", nazev: "Elektro" },
  { id: "doprava", nazev: "Doprava" },
  { id: "material", nazev: "Materiál" },
  { id: "ostatni", nazev: "Ostatní" },
];
export const cisloRea = (v) => { const x = Number(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(x) ? x : 0; };
const n = cisloRea;

// Cenové hladiny: sazba podle množství — platí hladina s nejvyšším „od“ ≤ množství
// (celé množství se počítá touto sazbou). Bez hladin platí základní sazba.
export function sazbaRadku(r) {
  const m = n(r.mnozstvi);
  const hl = (r.hladiny || []).filter((h) => String(h.od ?? "") !== "" && String(h.sazba ?? "") !== "").sort((a, b) => n(a.od) - n(b.od));
  let sazba = n(r.sazba);
  for (const h of hl) if (m >= n(h.od)) sazba = n(h.sazba);
  return sazba;
}

// Hodinová sazba podle druhu práce (např. Realizace 600 Kč/h, Servis 500 Kč/h)
export const hodSazbaRea = (rea) => { const l = rea?.hodinoveSazby || []; return n((l.find((d) => d.id === rea?.druhId) || l[0])?.sazba); };
// Koeficient pracnosti podle typu střechy — násobí hodiny řádků části Střecha
export const koefStrechyRea = (rea) => { const s = (rea?.strechy || []).find((x) => x.id === rea?.strechaId); return s && String(s.koef ?? "") !== "" ? n(s.koef) : 1; };

// Výpočet odměny: řádky podle pravidel firmy + individuální položky
// (zapsané ručně u konkrétní zakázky). Příplatky v % a minimum se počítají
// z práce; materiál se účtuje samostatně a přičte se až na konci.
export function vypocetRea(rea) {
  const radky = (rea?.radky || []).map((r) => {
    let castka = 0;
    if (r.typ === "jednotka") castka = n(r.mnozstvi) * sazbaRadku(r);
    else if (r.typ === "hodiny") { // normohodiny: množství × hodin na jednotku (× koeficient střechy) × hodinová sazba
      const hodiny = Math.round(n(r.mnozstvi) * sazbaRadku(r) * (r.cast === "strecha" ? koefStrechyRea(rea) : 1) * 100) / 100;
      return { ...r, hodiny, castka: hodiny * hodSazbaRea(rea) };
    }
    else if (r.typ === "pasmo") castka = n(r.mnozstvi) > 0 ? sazbaRadku(r) : 0; // pevná částka podle pásma množství
    else if (r.typ === "pausal") castka = r.zapnuto ? n(r.sazba) : 0;
    return { ...r, castka };
  });
  const vlastni = (rea?.vlastni || []).filter((v) => String(v.nazev || "").trim() || n(v.castka)).map((v) => ({ ...v, castka: n(v.castka) }));
  const zaklad = radky.reduce((s, r) => s + r.castka, 0) + vlastni.reduce((s, v) => s + v.castka, 0);
  radky.forEach((r) => { if (r.typ === "procento" && r.zapnuto) r.castka = zaklad * n(r.sazba) / 100; });
  let prace = radky.reduce((s, r) => s + r.castka, 0) + vlastni.reduce((s, v) => s + v.castka, 0);
  const minimum = n(rea?.minimum);
  const doMinima = minimum > 0 && prace > 0 && prace < minimum ? minimum - prace : 0;
  prace += doMinima;
  const material = n(rea?.material);
  const casti = {};
  const pricti = (cast, k) => { if (k) casti[cast || "ostatni"] = (casti[cast || "ostatni"] || 0) + k; };
  radky.forEach((r) => pricti(r.cast, r.castka));
  vlastni.forEach((v) => pricti(v.cast, v.castka));
  pricti("ostatni", doMinima);
  pricti("material", material);
  const hodiny = Math.round(radky.reduce((s, r) => s + (r.hodiny || 0), 0) * 100) / 100;
  return { hodiny, celkem: Math.round((prace + material) * 100) / 100, prace: Math.round(prace * 100) / 100, material, casti, radky, vlastni, doMinima };
}

// Kopie pravidel firmy do nabídky (zachová zadaná množství, individuální položky a materiál)
export const prevzitPravidla = (firma, predchozi) => { const stare = predchozi?.radky || []; return {
  firmaId: firma.id,
  firmaNazev: firma.nazev,
  minimum: firma.minimum ?? "",
  hodinoveSazby: firma.hodinoveSazby || [],
  druhId: (firma.hodinoveSazby || []).some((d) => d.id === predchozi?.druhId) ? predchozi.druhId : firma.hodinoveSazby?.[0]?.id || "",
  strechy: firma.strechy || [],
  strechaId: (firma.strechy || []).some((x) => x.id === predchozi?.strechaId) ? predchozi.strechaId : firma.strechy?.[0]?.id || "",
  vlastni: predchozi?.vlastni || [],
  material: predchozi?.material ?? "",
  radky: (firma.pravidla || []).map((p) => {
    const s = stare.find((x) => x.pravidloId === p.id);
    return { id: Math.random().toString(36).slice(2, 9), pravidloId: p.id, nazev: p.nazev, typ: p.typ, jednotka: p.jednotka, sazba: p.sazba, cast: p.cast, hladiny: ["jednotka", "pasmo", "hodiny"].includes(p.typ) ? (p.hladiny || []) : [],
      mnozstvi: s?.mnozstvi ?? "", zapnuto: s ? !!s.zapnuto : p.typ === "pausal" && p.vychoziZapnuto !== false };
  }),
}; };
