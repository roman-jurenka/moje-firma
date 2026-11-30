// Ekonomika FVE pro nabídku: roční výroba, úspora, návratnost a zisk za 25 let.
// Model: výroba klesá degradací panelů, cena elektřiny roste o zadané % ročně.
// Vlastní spotřeba šetří plnou cenu elektřiny, přetoky se prodávají za výkupní cenu.

export const EKO_VYCHOZI = {
  zapnuto: true,
  vynos: 1000,        // kWh z 1 kWp za rok
  cena: 6.5,          // Kč/kWh vč. distribuce a DPH
  vlastni: null,      // % vlastní spotřeby; null = podle baterie (s baterií 70 %, bez 40 %)
  vykup: 1,           // Kč/kWh za přetoky
  rust: 3,            // % ročně
  degradace: 0.4,     // % ročně
  roky: 25,
  uver: false,        // bezúročný úvěr NZÚ
  uverKc: null,       // null = investice
};

const cislo = (v, z) => {
  const n = Number(String(v ?? "").replace(",", ".").replace(/\s/g, ""));
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? z : n;
};

export function parametryEko(ulozene = {}, maBaterii = false) {
  const p = { ...EKO_VYCHOZI, ...ulozene };
  return {
    zapnuto: p.zapnuto !== false,
    vynos: cislo(p.vynos, EKO_VYCHOZI.vynos),
    cena: cislo(p.cena, EKO_VYCHOZI.cena),
    vlastni: cislo(p.vlastni, maBaterii ? 70 : 40),
    vykup: cislo(p.vykup, EKO_VYCHOZI.vykup),
    rust: cislo(p.rust, EKO_VYCHOZI.rust),
    degradace: cislo(p.degradace, EKO_VYCHOZI.degradace),
    roky: Math.min(30, Math.max(5, Math.round(cislo(p.roky, 25)))),
    uver: !!p.uver,
    uverKc: cislo(p.uverKc, null),
  };
}

/**
 * @param {object} p        parametry z parametryEko
 * @param {number} kwp      instalovaný výkon
 * @param {number} investice cena pro zákazníka vč. DPH po dotaci
 */
export function vypocetEko(p, kwp, investice) {
  if (!(kwp > 0) || !(investice > 0)) return null;
  const vyroba1 = kwp * p.vynos;
  const roky = [];
  let kum = -investice;
  let navratnost = null;
  for (let y = 1; y <= p.roky; y++) {
    const vyroba = vyroba1 * Math.pow(1 - p.degradace / 100, y - 1);
    const cena = p.cena * Math.pow(1 + p.rust / 100, y - 1);
    const vykup = p.vykup * Math.pow(1 + p.rust / 100, y - 1);
    const uspora = vyroba * ((p.vlastni / 100) * cena + (1 - p.vlastni / 100) * vykup);
    const pred = kum;
    kum += uspora;
    if (navratnost === null && kum >= 0) navratnost = y - 1 + -pred / uspora;
    roky.push({ rok: y, vyroba, uspora, kum });
  }
  const uverKc = p.uver ? Math.round(p.uverKc ?? investice) : 0;
  const splatky = p.uver && uverKc > 0
    ? [10, 15].map((let_) => ({ let: let_, mesic: Math.round(uverKc / (let_ * 12)) }))
    : [];
  return {
    vyroba1: Math.round(vyroba1),
    uspora1: Math.round(roky[0].uspora),
    usporaMesic1: Math.round(roky[0].uspora / 12),
    navratnost,                         // roky (desetinné) nebo null, když se nevrátí
    zisk: Math.round(kum),
    roky,
    investice: Math.round(investice),
    uverKc,
    splatky,
  };
}

export const fmtRoky = (r, max = 25) => (r == null ? `více než ${max} let` : `${r.toLocaleString("cs-CZ", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} let`);
