// ─── JPS: hybridní FVE se zálohou objektu (automatika R-GW40) ────────────────
// Parametrické jednopólové schéma na 2 listech A3: list 1 přehled (HDS, RE, HDR,
// R-GW40, DC rozváděč, střídač), list 2 DC rozváděč R-FVE-DC2T1-IKA s výpočtem.
// Zapojení R-GW40 a DC rozváděče podle výkresů A-Z TRADERS. Kreslí se stejnými
// značkami jako Elektro CAD, takže jde list otevřít a doladit i v něm.
//
// Do výkresu patří jen technický obsah. Co chybí nebo nesedí, vrací
// kontrolaFullBackup() a ukáže to editor, nikdy se to nepíše do schématu.

const cislo = (v) => Number(String(v ?? "").replace(/\s/g, "").replace(",", ".")) || 0;
const cz = (x, d = 1) => x.toFixed(d).replace(".", ",");
const ano = (v) => String(v || "").toLowerCase() === "ano";
const text = (v) => String(v ?? "").trim();

// Katalogové hodnoty se předvyplní jen k typu, ke kterému opravdu patří.
const jeAiko490 = (c) => !c.panelTyp || (/aiko/i.test(c.panelTyp) && /490/.test(c.panelTyp));
const jeX3H15 = (c) => !c.stridac || /X3-HYB-15/i.test(c.stridac);
const kPanelu = (v) => (c) => (jeAiko490(c) ? v : "");
const kStridaci = (v) => (c) => (jeX3H15(c) ? v : "");

const MERENI = ["nepřímé", "přímé"], ANO_NE = ["ano", "ne"], STOP = ["kontakt střídače", "svorky R-GW40", "není"];

export const PARAMETRY_FULLBACKUP = [
  { id: "panel_nazev", label: "Panel — typ", vychozi: (c) => c.panelTyp || "AIKO 490Wp" },
  { id: "panel_wp", label: "Výkon panelu (Wp)", typ: "number", vychozi: (c) => c.panelWp || 490 },
  { id: "string1", label: "String 1 — panelů", typ: "number", vychozi: (c) => c.panelyKs || 18 },
  { id: "string2", label: "String 2 — panelů (0 = nezapojen)", typ: "number", min: 0, vychozi: () => 0 },
  { id: "p_uoc", label: "Uoc panelu (V)", vychozi: kPanelu("41,10") },
  { id: "p_umpp", label: "Umpp panelu (V)", vychozi: kPanelu("34,70") },
  { id: "p_isc", label: "Isc panelu (A)", vychozi: kPanelu("14,88") },
  { id: "p_impp", label: "Impp panelu (A)", vychozi: kPanelu("14,13") },
  { id: "p_koef", label: "Teplotní koeficient Uoc (%/°C)", vychozi: kPanelu("-0,22") },
  { id: "pojistka", label: "Pojistky stringu gPV (A)", vychozi: () => "15" },
  { id: "kabel_dc", label: "Kabel od panelů", vychozi: () => "SOLAR 1x6" },
  { id: "stridac", label: "Střídač", vychozi: (c) => c.stridac || "SolaX X3-HYB-15.0-P" },
  { id: "s_vykon", label: "Střídač — výkon / max. proud AC", vychozi: kStridaci("15 kVA, max. 16,5 kVA / 25 A") },
  { id: "s_iac", label: "Střídač — max. proud AC (A)", vychozi: kStridaci("25") },
  { id: "s_umax", label: "Střídač — max. napětí DC (V)", vychozi: kStridaci("1000") },
  { id: "s_mppt", label: "Střídač — rozsah MPPT (V)", vychozi: kStridaci("110–950") },
  { id: "s_isc", label: "Střídač — max. Isc na MPPT (A)", vychozi: kStridaci("25") },
  { id: "s_impp", label: "Střídač — max. proud MPPT (A)", vychozi: kStridaci("20") },
  { id: "kabel_ac", label: "Kabely střídač ↔ R-GW40", vychozi: () => "CYKY-J 5x6" },
  { id: "baterie", label: "Baterie (prázdné = není osazena)", vychozi: (c) => [c.baterieKs && c.baterieModul ? `${c.baterieKs}×` : "", c.baterieModul].filter(Boolean).join(" ") },
  { id: "distributor", label: "Distributor", vychozi: () => "ČEZ Distribuce" },
  { id: "hl_jistic", label: "Hlavní jistič", vychozi: () => "" , placeholder: "např. B25/3" },
  { id: "mereni", label: "Měření distributora", volby: MERENI, vychozi: () => "přímé" },
  { id: "mtp", label: "Převodníky MTP (u nepřímého měření)", vychozi: () => "", placeholder: "např. 100/5 A, tř. 0,5S, 5 VA" },
  { id: "hdo", label: "HDO s povelem pro střídač", volby: ANO_NE, vychozi: () => "ano" },
  { id: "smartmeter", label: "Smart meter", vychozi: kStridaci("M3-40 (SolaX)") },
  { id: "hdr", label: "Popis domovního rozváděče", vychozi: () => "", placeholder: "výrobce, typ, In, krytí" },
  { id: "privod", label: "Jistič přívodu do R-GW40", vychozi: () => "B40/3" },
  { id: "nezalohovane", label: "Nezálohované vývody (nejvýš 3, oddělit ;)", vychozi: () => "", placeholder: "FA1 B16/3 Wallbox; FA2 B16/3 Kotel" },
  { id: "zalohovane", label: "Zálohované vývody (nejvýš 8, oddělit ;)", vychozi: () => "", placeholder: "FA3 B16/1 Zásuvky; FA4 B10/1 Světla" },
  { id: "stop", label: "STOP tlačítko", volby: STOP, vychozi: () => "kontakt střídače" },
];

// „FA1 B16/3 Wallbox; FA2 …“ → [{ ozn, jisteni, nazev }]
export function rozdelVyvody(t) {
  return text(t).split(/[;\n]/).map((x) => x.trim()).filter(Boolean).map((x) => {
    const [ozn, ...zb] = x.split(/\s+/);
    const jisteni = /^[A-D]?\d+(\/\d)?$/i.test(zb[0] || "") ? zb.shift() : "";
    return { ozn, jisteni, nazev: zb.join(" ") };
  });
}

function spocti(h) {
  const n = [cislo(h.string1), cislo(h.string2)];
  const uoc = cislo(h.p_uoc), umpp = cislo(h.p_umpp), koef = Math.abs(cislo(h.p_koef)) / 100;
  const [mpMin, mpMax] = text(h.s_mppt).split(/[–—-]/).map(cislo);
  return {
    n, wp: cislo(h.panel_wp), kwp: ((n[0] + n[1]) * cislo(h.panel_wp)) / 1000, uoc, umpp, koef,
    isc: cislo(h.p_isc), impp: cislo(h.p_impp), poj: cislo(h.pojistka),
    uocS: (k) => k * uoc, umppS: (k) => k * umpp, uoc20: (k) => (koef ? k * uoc * (1 + koef * 45) : 0),
    umax: cislo(h.s_umax), sIsc: cislo(h.s_isc), sImpp: cislo(h.s_impp), sIac: cislo(h.s_iac), mpMin, mpMax,
  };
}

// Upozornění pro editor (do výkresu se nepíšou).
export function kontrolaFullBackup(h) {
  const v = spocti(h), o = [];
  const chybi = [["p_uoc", "Uoc panelu"], ["p_umpp", "Umpp panelu"], ["p_isc", "Isc panelu"], ["p_impp", "Impp panelu"], ["p_koef", "teplotní koeficient"], ["s_umax", "max. napětí střídače"], ["s_mppt", "rozsah MPPT"], ["s_isc", "max. Isc střídače"], ["s_impp", "max. proud MPPT"], ["s_iac", "max. proud AC střídače"], ["hl_jistic", "hlavní jistič"]].filter(([id]) => !text(h[id])).map(([, t]) => t);
  if (chybi.length) o.push(`Doplň: ${chybi.join(", ")}.`);
  if (!v.n[0]) o.push("String 1 nemá žádné panely.");
  if (h.mereni === "nepřímé" && !text(h.mtp)) o.push("U nepřímého měření doplň převodníky MTP.");
  v.n.forEach((k, i) => {
    if (!k) return;
    if (v.umax && v.uoc20(k) > v.umax) o.push(`String ${i + 1}: Uoc při −20 °C ${cz(v.uoc20(k))} V je nad maximem střídače ${v.umax} V.`);
    if (v.mpMax && v.umpp && (v.umppS(k) < v.mpMin || v.umppS(k) > v.mpMax)) o.push(`String ${i + 1}: Umpp ${cz(v.umppS(k))} V je mimo rozsah MPPT.`);
  });
  if (v.sIsc && v.isc > v.sIsc) o.push("Isc panelu je nad maximem vstupu střídače.");
  if (v.sImpp && v.impp > v.sImpp) o.push("Impp panelu je nad maximem MPPT, střídač výkon omezí.");
  if (v.poj && v.isc && v.poj < v.isc * 1.25) o.push(`Pojistka ${v.poj} A má proti Isc ${cz(v.isc, 2)} A malou rezervu.`);
  if (text(h.baterie) && v.sIac > 20) o.push("Jističe FAFVE a FAZ v R-GW40 jsou B20: s baterií omez výkon střídače na 20 A.");
  if (!text(h.baterie)) o.push("Bez baterie záloha při výpadku nefunguje.");
  if (!/goodwe|^gw/i.test(text(h.stridac))) o.push("R-GW40 je navržen pro GoodWe, vhodnost pro tento střídač potvrdí A-Z TRADERS.");
  if (h.stop !== "svorky R-GW40") o.push("Svorky STOP v R-GW40 (2–3 a 4–5) musí být propojené.");
  if (rozdelVyvody(h.nezalohovane).length > 3) o.push("Nezálohované vývody: zakreslí se jen první 3.");
  if (rozdelVyvody(h.zalohovane).length > 8) o.push("Zálohované vývody: zakreslí se jen prvních 8.");
  return o;
}

// Název vývodu do úzkého sloupce: nejvýš 3 řádky
function radkyNazvu(t, max) {
  const r = [""];
  for (const s of text(t).split(/\s+/).filter(Boolean)) {
    const i = r.length - 1;
    if (r[i] && (r[i] + " " + s).length > max && r.length < 3) r.push(s); else r[i] = (r[i] + " " + s).trim();
  }
  return r.filter(Boolean);
}

export function listyFullBackup(h, zaklad) {
  let n = 0;
  const JEDNOPOL = ["stykac", "odpinac", "jistic", "pojistka"];
  const P = (typ, x, y, v = {}) => ({ id: "p" + ++n, typ, x, y, rot: 0, v: JEDNOPOL.includes(typ) ? { poly: 1, ...v } : v });
  const W = (b, o = {}) => ({ id: "w" + ++n, b, styl: "faze", ...o });
  const T = (x, y, t, vy = 2, a = "l") => ({ id: "t" + ++n, x, y, h: vy, t, a, rot: 0 });
  const R = (x, y, w, vy, o = {}) => ({ id: "r" + ++n, x, y, w, h: vy, nazev: "", ...o });
  const blok = (x, y, radky, vy = 2, k = 3.1) => radky.filter(Boolean).map((t, i) => T(x, y + i * k, t, vy));
  const tri = (x, y) => [-1.6, 0, 1.6].map((d) => W([[x - 1.3, y + d + 1], [x + 1.3, y + d - 1]], { styl: "ovladani" }));

  const v = spocti(h);
  const strungy = v.n.map((k, i) => ({ k, i })).filter((s) => s.k > 0);
  const baterie = text(h.baterie), hdo = ano(h.hdo), neprime = h.mereni === "nepřímé";
  const nezal = rozdelVyvody(h.nezalohovane).slice(0, 3), zal = rozdelVyvody(h.zalohovane).slice(0, 8);
  const razitko = {
    investor: text(h.zakaznik), adresa: text(h.adresa), cisloZak: text(h.cislo_zak), stupen: text(h.stupen), datum: text(h.datum), meritko: "–",
    projektant: text(h.projektant), vypracoval: text(h.vypracoval), kontroloval: text(h.kontroloval), zkratka: "", kopie: "", formatu: "2 A3",
  };
  const list = (o) => ({ ...zaklad, format: "A3", ...o });

  // ── list 1: přehled ──
  const xNez = nezal.length === 3 ? [24, 41, 58] : [28, 54];
  const xZal = zal.length < 2 ? [184] : zal.map((_, i) => 122 + i * Math.min(18, 112 / (zal.length - 1)));
  const xStr = [320, 360];
  const prvky = [
    P("pojistka", 30, 28, { ozn: "FU", popis: "HDS" }),
    P("jistic", 30, 66, { ozn: "QF1", popis: ["hl. jistič", text(h.hl_jistic)].filter(Boolean).join("\n") }),
    neprime ? P("elektromer", 50, 85, { ozn: "PJ1", popis: "4Q, nepřímé\nměření" }) : P("elektromer", 30, 90, { ozn: "PJ1", popis: "4Q měření" }),
    P("odpinac", 30, 157, { ozn: "Q", popis: "hl. vypínač" }),
    P("elektromer", 62, 146, { ozn: "PJ2", ly: -3, popis: ["Smart Meter", text(h.smartmeter)].filter(Boolean).join("\n") }),
    P("jistic", 62, 166, { ozn: "FA-M", popis: "B6/3" }),
    ...nezal.map((x, i) => P("jistic", xNez[i], 188, { ozn: x.ozn, ly: 1.5, popis: x.jisteni })),
    P("jistic", 75, 188, { ozn: "FA-FVE", ly: 1.5, popis: text(h.privod) }),
    P("odpinac", 112, 166, { ozn: "Q01", popis: "IS-40/3" }),
    P("svodic", 130, 162, { ozn: "FV/AC", popis: "SPBT12-280/4\nT1+T2" }),
    P("stykac", 112, 122, { ozn: "KM", ly: -2, popis: "Z-SCH230/40-40" }),
    P("jistic", 150, 132, { ozn: "FA", popis: "B6/3" }),
    P("rele", 150, 115, { ozn: "KAV", ly: -4, popis: "HRN-55" }),
    P("jistic", 172, 132, { ozn: "FAHDO", popis: "B6/1" }),
    P("rele", 172, 115, { ozn: "KMHDO", ly: 7, popis: "relé" }),
    P("jistic", 200, 82, { ozn: "FARD", popis: "B40/3" }),
    P("jistic", 232, 80, { ozn: "FAFVE", popis: "B20/3" }),
    P("stykac", 232, 102, { ozn: "KM1", popis: "Z-SCH230/25-40" }),
    P("jistic", 232, 135, { ozn: "FAZ", popis: "B20/3" }),
    P("stykac", 232, 153, { ozn: "KM2", popis: "Z-SCH230/25-40" }),
    ...zal.map((x, i) => P("jistic", xZal[i], 211, { ozn: x.ozn, popis: x.jisteni })),
    P("stridac", 340, 133, { skrytPopis: true }),
    P("uzemneni", 269, 206, { ozn: "HOP" }),
  ];
  const vodice = [
    W([[18, 18], [74, 18]], { styl: "pripojnice" }), W([[30, 18], [30, 28]]), W([[30, 44], [30, 66]]), W([[30, 82], [30, 90]]),
    W([[30, neprime ? 97 : 108], [30, 147]]), ...tri(30, 130),
    // HDR
    W([[16, 140], [97, 140], [97, 192], [258, 192], [258, 241], [16, 241], [16, 140]], { styl: "n" }),
    W([[30, 153], [30, 157]]), W([[30, 173], [30, 184]]), W([[35, 150], [50, 150], [50, 155], [57, 155]], { styl: "ovladani" }),
    W([[62, 164], [62, 166]]), W([[62, 182], [62, 184]]), W([[22, 184], [90, 184]], { styl: "pripojnice" }),
    ...nezal.flatMap((_, i) => [W([[xNez[i], 184], [xNez[i], 188]]), W([[xNez[i], 204], [xNez[i], 214]])]),
    W([[75, 184], [75, 188]]), W([[75, 204], [75, 212], [112, 212], [112, 182]]), ...tri(112, 200),
    W([[67, 155], [98.5, 155], [98.5, 190], [265, 190], [265, 150], [300, 150]], { styl: "ovladani" }),
    // R-GW40
    W([[112, 166], [112, 138]]), W([[112, 122], [112, 75]]), W([[112, 160], [130, 160], [130, 162]]),
    W([[112, 152], [172, 152], [172, 148]]), W([[150, 152], [150, 148]]), W([[150, 132], [150, 128]]), W([[172, 132], [172, 128]]),
    W([[112, 75], [236, 75]], { styl: "pripojnice" }),
    W([[200, 75], [200, 82]]), W([[200, 98], [200, 208]]), ...tri(200, 180),
    W([[232, 75], [232, 80]]), W([[232, 96], [232, 102]]), W([[232, 118], [232, 124], [300, 124]]),
    W([[300, 175], [232, 175], [232, 169]]), W([[232, 151], [232, 153]]), W([[232, 135], [232, 130], [216, 130], [216, 75]]),
    ...tri(262, 124), ...tri(262, 175),
    W([[146.5, 121.5], [141, 121.5], [141, 130], [110.5, 130]], { styl: "mech" }), W([[153.5, 121.5], [166.8, 121.5], [166.8, 110], [230.5, 110]], { styl: "mech" }),
    // ochranný vodič a příslušenství střídače
    W([[384, 98], [269, 98], [269, 206]], { styl: "pe" }), W([[130, 177], [130, 185]], { styl: "pe" }), W([[104, 185], [269, 185]], { styl: "pe" }), W([[300, 181], [269, 181]], { styl: "pe" }),
    W([[376, 142], [385, 142]], baterie ? {} : { styl: "n" }),
    // zálohovaná přípojnice
    W([[118, 208], [250, 208]], { styl: "pripojnice" }),
    ...(zal.length ? zal.flatMap((_, i) => [W([[xZal[i], 208], [xZal[i], 211]]), W([[xZal[i], 227], [xZal[i], 230]])]) : [130, 152, 174, 216, 238].map((x) => W([[x, 208], [x, 224]]))),
  ];
  const ramecky = [
    R(16, 24, 68, 26), R(16, 58, 77, 66), R(25, 147, 10, 6, { styl: "plna" }), R(100, 56, 162, 132), R(300, 52, 96, 50), R(300, 108, 76, 78, { styl: "plna" }), R(385, 126, 28, 32, { styl: baterie ? "plna" : "carka" }),
  ];
  const texty = [
    T(180, 16, `JEDNOPÓLOVÉ SCHÉMA – FVE ${cz(v.kwp, 2)} kWp`, 4.6, "c"), T(180, 23, [text(h.stridac), "rozváděče A-Z TRADERS"].filter(Boolean).join(", "), 3, "c"),
    T(18, 15.5, [text(h.distributor), "síť nn 3/PEN ~50 Hz 230/400 V, TN-C"].filter(Boolean).join(" – "), 1.9),
    T(46, 29, "HDS – předávací místo", 2.1), T(33, 56.8, "RE – elektroměrový rozváděč", 2.2),
    T(30, 150.9, "CT", 2, "c"), T(33, 137.5, "HDR – hlavní domovní rozváděč", 2.2),
    ...nezal.flatMap((x, i) => radkyNazvu(x.nazev, 10).map((t, j) => T(xNez[i], 217.5 + j * 2.7, t, 1.8, "c"))),
    ...(nezal.length ? [T(20, 229, `NEZÁLOHOVANÉ VÝVODY (${nezal.map((x) => x.ozn).join(", ")})`, 2.1), T(20, 232.4, "při výpadku sítě bez napětí", 1.9)] : []),
    T(20, 238.2, text(h.hdr), 1.9),
    T(120, 204.5, "ZÁLOHOVANÉ VÝVODY – přes R-GW40", 2.3),
    ...(zal.length ? zal.flatMap((x, i) => radkyNazvu(x.nazev, 11).map((t, j) => T(xZal[i], 233 + j * 2.6, t, 1.6, "c"))) : [T(184, 230, "stávající vývody domovního rozváděče", 2, "c")]),
    T(102, 54.5, "R-GW40  (A-Z TRADERS, IKA-3/54-ST, IP65/20, 400/230 V, 40 A)", 2.4),
    T(270, 55, "R-FVE-DC2T1-IKA", 2.4), T(270, 58.5, "A-Z TRADERS", 1.9), T(270, 61.5, "1000 V DC", 1.9),
    T(303, 128, "GRID", 2.1), T(303, 131.5, "rozpadové místo", 1.9), T(303, 179, "EPS (back-up)", 2.1), T(303, 149, "RS-485", 1.9), T(362, 146, "BAT", 1.9),
    T(304, 120, ["GU1", text(h.stridac)].join("  "), 2.8), T(314, 162, text(h.s_vykon), 1.9),
    T(314, 165.5, text(h.s_mppt) ? `MPPT ${text(h.s_mppt)} V${v.umax ? `, max. ${v.umax} V` : ""}` : "", 1.9),
    T(399, 131, "GB", 2.8, "c"), T(399, 136, "BATERIE", 2.1, "c"),
    ...(baterie ? radkyNazvu(baterie, 15).map((t, i) => T(399, 141 + i * 3.4, t, 1.9, "c")) : [T(399, 140, "NENÍ OSAZENA", 2.1, "c"), T(399, 144, "(příprava)", 1.9, "c")]),
    T(281, 122.5, text(h.kabel_ac), 1.9, "c"), T(281, 173.5, text(h.kabel_ac), 1.9, "c"),
  ];
  if (neprime) {
    ramecky.push(R(25, 90, 10, 7, { styl: "plna" }));
    vodice.push(W([[35, 93.5], [45, 93.5]], { styl: "ovladani" }));
    texty.push(T(30, 94.4, "MTP", 2, "c"), T(33, 109, ["MTP", text(h.mtp)].join(" "), 2.1), T(33, 112.5, "úředně ověřené", 1.9));
  }
  if (hdo) {
    prvky.push(P("jistic", 82, 68, { ozn: "FA100", popisVlevo: true }), P("hdo", 82, 92, { skrytPopis: true }));
    vodice.push(W([[30, 62], [82, 62], [82, 68]]), W([[82, 84], [82, 92]]),
      W([[82, 108], [82, 112], [96, 112], [96, 66], [172, 66], [172, 115]], { styl: "ovladani", popis: "povel HDO" }),
      W([[175.5, 121.5], [186, 121.5], [186, 70], [276, 70], [276, 157], [300, 157]], { styl: "ovladani", popis: "KMHDO, sv. 7–8 → DRM" }));
    texty.push(T(303, 156, "DRM", 1.9));
  }
  if (h.stop !== "není") {
    ramecky.push(R(385, 165, 28, 16, { styl: "plna" }));
    texty.push(T(399, 170.5, "STOP", 2.8, "c"), T(399, 174.5, "tlačítko", 1.9, "c"), T(399, 178, h.stop === "svorky R-GW40" ? "R-GW40, sv. 2–5" : "přes R-GW40", 1.9, "c"));
    if (h.stop !== "svorky R-GW40") { vodice.push(W([[376, 173], [385, 173]], { styl: "ovladani" })); texty.push(T(374, 174, "STOP", 1.9, "r")); }
  }
  for (const { k, i } of strungy) {
    const x = xStr[i];
    prvky.push(P("fv", x, 16, { ozn: `FV${i + 1}`, popis: `${k}× ${v.wp} Wp\n${cz((k * v.wp) / 1000, 2)} kWp` }), P("pojistka", x, 58, { ozn: `QFU${i + 1}`, popis: `2× gPV ${text(h.pojistka)} A` }), P("svodic", x + 12, 79, { ozn: `FV-DC${i + 1}`, ly: 3, popis: "T1+T2" }));
    vodice.push(W([[x, 24], [x, 58]], { popis: text(h.kabel_dc) ? `2× ${text(h.kabel_dc)}` : "" }), W([[x, 74], [x, 108]]), W([[x, 77], [x + 12, 77], [x + 12, 79]]), W([[x + 12, 94], [x + 12, 98]], { styl: "pe" }));
    texty.push(T(x, 112, `PV${i + 1} / MPPT ${i + 1}`, 1.9, "c"));
  }
  if (strungy.length === 1) texty.push(T(368, 60, `sekce ${2 - strungy[0].i}: nezapojena`, 1.9, "c"));
  texty.push(
    T(14, 247, "Technické údaje", 2.6), ...blok(14, 251.5, [
      `Panely: ${v.n[0] + v.n[1]}× ${text(h.panel_nazev)} = ${cz(v.kwp, 2)} kWp`,
      ...strungy.map(({ k, i }) => `String ${i + 1}: ${k} ks${v.umpp ? `, Umpp ${cz(v.umppS(k))} V` : ""}${v.uoc20(k) ? `, Uoc ${cz(v.uoc20(k))} V (−20 °C)` : ""}`),
      v.isc && v.impp ? `Impp ${cz(v.impp, 2)} A, Isc ${cz(v.isc, 2)} A${v.sIsc ? ` (vstup max. ${v.sIsc} A)` : ""}` : "",
      `Hlavní jistič: ${[text(h.hl_jistic), `${neprime ? "nepřímé" : "přímé"} měření`].filter(Boolean).join(", ")}`,
      `Baterie: ${baterie || "není osazena (příprava)"}`,
      "Smart meter měří celý objekt (CT před hl. vypínačem)",
    ]),
    T(92, 247, "Nastavení ochran (příl. 4 PPDS)", 2.6), ...blok(92, 251.5, ["U>>>   1,20 Un    0,1 s", "U>>    1,15 Un    5 s", "U>     1,11 Un    10min. průměr", "U<     0,70 Un    2,7 s", "U<<    0,45 Un    0,2 s", "f>     51,5 Hz    0,1 s", "f<     47,5 Hz    0,1 s", "Opětovné připojení po 20 min", "Funkce P(f), P(U), Q(U)"]),
    T(155, 247, "Funkce R-GW40", 2.6), ...blok(155, 251.5, [
      "Síť OK: KM a KM1 sepnuty, KM2 rozepnut.", "Výpadek: KAV odpojí KM a KM1, relé", "KM BACKUP dovolí sepnout KM2 a vývody", "za FARD napájí výstup EPS střídače.", "KM a KM2 nesmí být sepnuty současně.",
      ...(hdo ? ["HDO: kontakt KMHDO (sv. 7–8) dává", "střídači povel k omezení výkonu."] : []),
      ...(h.stop === "svorky R-GW40" ? ["STOP: odpadne KM1 i KM2, střídač je", "odpojen od sítě i od zálohy."] : h.stop === "není" ? [] : ["STOP: vede přes R-GW40 na kontakt", "střídače a zastaví střídač."]),
    ]),
  );
  const l1 = list({
    id: "jps-fullbackup-1", nazev: "JPS FVE hybrid – full back-up", prvky, vodice, ramecky, texty: texty.filter((t) => t.t),
    razitko: { ...razitko, druhVykresu: "Jednopólové schéma", podnazev: text(h.podnazev), nazevVykresu: "Jednopólové schéma FVE", kod: "R-FVE-DC2T1-IKA, R-GW40", priloha: "1", cast: "1/2" },
  });

  // ── list 2: DC rozváděč ──
  n = 0;
  const d = { prvky: [], vodice: [], ramecky: [], texty: [] };
  const dc = text(h.kabel_dc);
  [120, 255].forEach((x, i) => {
    const k = v.n[i], a = x - 8, b = x + 8;
    d.prvky.push(P("pojistka", a, 100, { skrytPopis: true }), P("pojistka", b, 100, { ozn: `QFU-DC${i + 1}`, popis: `pojistkový odpínač 2p\nCHPV2U, 1000 V DC\n2× gPV ${text(h.pojistka)} A, 10x38` }), P("svodic", x + 32, 136, { ozn: `FV-DC${i + 1}`, popis: "SPPVT12-10-2+PE\nT1+T2, 1000 V DC" }));
    d.vodice.push(W([[a, 116], [a, 190]], { popis: k && dc ? `(+) ${dc}` : "", ly: 30 }), W([[b, 116], [b, 190]], { popis: k && dc ? `(−) ${dc}` : "", ly: 30 }), W([[a, 128], [x + 30, 128], [x + 30, 140]]), W([[b, 132], [x + 34, 132], [x + 34, 140]]), W([[x + 32, 151], [x + 32, 162]], { styl: "pe" }));
    if (!k) { d.texty.push(T(x, 80, `SEKCE ${i + 1} – REZERVA`, 2.6, "c"), T(x, 84.5, "nezapojeno", 2.2, "c"), T(x, 196, "volné", 2.4, "c")); return; }
    d.vodice.push(W([[a, 72], [a, 100]], { popis: dc ? `(+) ${dc}` : "", ly: -5 }), W([[b, 72], [b, 100]], { popis: dc ? `(−) ${dc}` : "", ly: -5 }), W([[x - 30, 55], [x - 42, 55], [x - 42, 162]], { styl: "pe", popis: "pospojení rámů panelů" }));
    d.ramecky.push(R(x - 30, 36, 68, 36, { nazev: `STRING ${i + 1}` }));
    d.texty.push(...blok(x - 27, 42, [
      `${k}× ${v.wp} Wp = ${cz((k * v.wp) / 1000, 2)} kWp`, text(h.panel_nazev),
      v.umpp && v.impp ? `Umpp ${cz(v.umppS(k))} V, Impp ${cz(v.impp, 2)} A` : "", v.uoc ? `Uoc ${cz(v.uocS(k))} V (STC)` : "",
      v.uoc20(k) ? `Uoc ${cz(v.uoc20(k))} V při −20 °C` : "", v.isc ? `Isc ${cz(v.isc, 2)} A` : "", "Rámy panelů vodivě pospojit s nosníky.",
    ], 2.2, 3.8), T(a, 196, "+", 4, "c"), T(b, 196, "−", 4, "c"), T(x, 204, `GU1 – PV${i + 1} / MPPT ${i + 1}`, 3, "c"));
  });
  d.prvky.push(P("uzemneni", 350, 170, { ozn: "HOP" }));
  d.vodice.push(W([[70, 162], [350, 162], [350, 170]], { styl: "pe" }));
  d.ramecky.push(R(68, 90, 262, 84, { nazev: "R-FVE-DC2T1-IKA", nazevA: "r", popis: "Výrobce: A-Z TRADERS s.r.o.\nIKA-1/18-ST, IP65\n1000 V DC\nochrana: dvojitá izolace,\npospojování" }));
  d.texty.push(T(210, 18, "STEJNOSMĚRNÁ ČÁST – R-FVE-DC2T1-IKA", 4.6, "c"), T(14, 247, "Výpočet napětí a proudů", 2.6), ...blok(14, 252, [
    v.uoc && v.umpp && v.isc && v.impp ? `Panel ${text(h.panel_nazev)}: Uoc ${cz(v.uoc, 2)} V, Umpp ${cz(v.umpp, 2)} V, Isc ${cz(v.isc, 2)} A, Impp ${cz(v.impp, 2)} A${v.koef ? `, koef. Uoc −${cz(v.koef * 100, 2)} %/°C` : ""}` : "",
    ...strungy.map(({ k, i }) => (v.uoc20(k) ? `String ${i + 1}: Uoc při −20 °C = ${k} × ${cz(v.uoc, 2)} × (1 + ${cz(v.koef, 4)} × 45) = ${cz(v.uoc20(k))} V${v.umax ? ` (max. střídače ${v.umax} V)` : ""}, Umpp ${cz(v.umppS(k))} V` : "")),
    text(h.s_mppt) ? `Rozsah MPPT střídače ${text(h.s_mppt)} V${v.sImpp ? `, max. proud MPPT ${v.sImpp} A` : ""}${v.sIsc ? `, max. Isc ${v.sIsc} A` : ""}` : "",
    text(h.pojistka) ? `Pojistky stringu: gPV ${text(h.pojistka)} A, 1000 V DC, 10x38` : "",
    "Každý string má vlastní MPPT, zpětný proud z jiného stringu nehrozí.",
  ], 2.2, 3.9));
  const l2 = list({
    id: "jps-fullbackup-2", nazev: "JPS FVE hybrid – DC rozváděč", ...d,
    razitko: { ...razitko, druhVykresu: "Schéma DC rozváděče", podnazev: "Stejnosměrná část FVE", nazevVykresu: "Schéma DC rozváděče", kod: "R-FVE-DC2T1-IKA", priloha: "2", cast: "2/2" },
  });
  return [l1, l2];
}

// Vzorový výkres pro Elektro CAD (výchozí parametry, prázdný zákazník)
export function vzorFullBackup(zaklad, i) {
  const h = Object.fromEntries(PARAMETRY_FULLBACKUP.map((p) => [p.id, p.vychozi({})]));
  const r = zaklad.razitko || {};
  return listyFullBackup({ ...h, datum: r.datum, stupen: r.stupen, projektant: r.projektant, vypracoval: r.vypracoval, podnazev: PODNAZEV_FULLBACKUP }, zaklad)[i];
}
export const PODNAZEV_FULLBACKUP = "Hybridní FVE se zálohou objektu";
