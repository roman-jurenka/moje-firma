// ─── Výměra střechy z fotky z dronu — výpočty bez vykreslování ───────────────
// Fotka z DJI v sobě nese výšku nad místem vzletu, náklon a směr kamery a polohu.
// Uživatel (nebo Eiva) označí na fotce 4 rohy plochy. U každého rohu známe výšku
// (okap / hřeben), takže paprsek z kamery protne vodorovnou rovinu v jednom bodě
// a z bodů vyjdou skutečné délky v rovině střechy.
// Stejný soubor používá aplikace i hodinová úloha (scripts/vymera-strechy.mjs).
// Délky v metrech, úhly ve stupních. Body na fotce jsou v poměru 0–1 k jejímu rozměru.

import { rozsahU, vychoziNavrh, rozmerZDelkyStrechy, plochyStrechy } from "./navrh3dGeometrie.js";

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const UHLOPRICKA_35 = Math.hypot(36, 24);

export const ROHY = ["Okap vlevo", "Okap vpravo", "Hřeben vpravo", "Hřeben vlevo"];
export const VYCHOZI_BODY = [[0.25, 0.7], [0.75, 0.7], [0.75, 0.3], [0.25, 0.3]];
export const PANELY = [
  { id: "aiko490", nazev: "AIKO 490 Wp", sirka: 1.134, vyska: 1.762, wp: 490 },
  { id: "aiko500", nazev: "AIKO 500 Wp", sirka: 1.134, vyska: 1.954, wp: 500 },
  { id: "aiko550", nazev: "AIKO 550 Wp", sirka: 1.134, vyska: 1.954, wp: 550 },
];
export const VYCHOZI_NASTAVENI = {
  vyskaHrebene: null,       // m nad místem vzletu
  sklon: 35,
  panel: PANELY[0],
  orientace: "vysku",       // "vysku" | "sirku"
  mezera: 0.02,             // mezi panely na držák
  okraj: 0.05,              // u krajů na příchyt a krytku
  odHrebene: 0.3,
  naklonPlocha: 15,         // plochá střecha: náklon panelů
  rozestupPlocha: 0.9,      // plochá střecha: volné místo mezi řadami
  skutecnyOkap: null,       // délka okapu změřená pásmem — srovná měřítko
  rucne: null,              // { okap, hreben, spad } — bez fotky
};
export const jePlocha = (n) => Number(n.sklon) < 5;

// ── Údaje z fotky (EXIF + XMP) ──
function exif(dv) {
  if (dv.byteLength < 4 || dv.getUint16(0) !== 0xffd8) return {};
  for (let p = 2; p + 4 < dv.byteLength;) {
    const znacka = dv.getUint16(p);
    if ((znacka & 0xff00) !== 0xff00 || znacka === 0xffda) break;
    const delka = dv.getUint16(p + 2);
    if (znacka === 0xffe1 && dv.getUint32(p + 4) === 0x45786966) return tiff(dv, p + 10);
    p += 2 + delka;
  }
  return {};
}
function tiff(dv, z) {
  const le = dv.getUint16(z) === 0x4949;
  const u16 = (o) => dv.getUint16(z + o, le), u32 = (o) => dv.getUint32(z + o, le);
  const VEL = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const ifd = (o) => {
    const out = {};
    for (let i = 0, n = u16(o); i < n; i++) {
      const e = o + 2 + i * 12, typ = u16(e + 2), pocet = u32(e + 4);
      const kde = (VEL[typ] || 1) * pocet > 4 ? u32(e + 8) : e + 8;
      if (typ === 2) { let s = ""; for (let k = 0; k < pocet && k < 64; k++) { const c = dv.getUint8(z + kde + k); if (!c) break; s += String.fromCharCode(c); } out[u16(e)] = s.trim(); continue; }
      const jedna = (k) => (typ === 3 ? u16(kde + k * 2) : typ === 4 ? u32(kde + k * 4) : typ === 5 || typ === 10 ? u32(kde + k * 8) / (u32(kde + k * 8 + 4) || 1) : dv.getUint8(z + kde + k));
      out[u16(e)] = pocet > 1 && pocet < 8 ? Array.from({ length: pocet }, (_, k) => jedna(k)) : jedna(0);
    }
    return out;
  };
  const a = ifd(u32(4)), b = a[0x8769] ? ifd(a[0x8769]) : {}, g = a[0x8825] ? ifd(a[0x8825]) : {};
  const stupne = (x, s) => (Array.isArray(x) ? (x[0] + x[1] / 60 + x[2] / 3600) * (/[SW]/.test(s || "") ? -1 : 1) : null);
  return { model: a[0x0110] || null, orientace: a[0x0112] || 1, f35: b[0xa405] || null, zoom: b[0xa404] || null, sirka: b[0xa002] || null, vyska: b[0xa003] || null, lat: stupne(g[2], g[1]), lon: stupne(g[4], g[3]) };
}
// buffer = ArrayBuffer PŮVODNÍHO souboru; zmenšením přes canvas údaje zmizí
export function udajeZFotky(buffer) {
  let e = {};
  try { e = exif(new DataView(buffer)); } catch { /* poškozený EXIF — zbude XMP */ }
  const text = new TextDecoder("latin1").decode(new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 400000)));
  const xmp = (klic) => {
    const m = text.match(new RegExp(`drone-dji:${klic}(?:="|>)\\s*([+-]?[\\d.]+)`, "i"));
    return m ? Number(m[1]) : null;
  };
  const vyska = xmp("RelativeAltitude");
  return {
    model: e.model || null, sirka: e.sirka || null, vyska: e.vyska || null, f35: e.f35 || null,
    zoom: e.zoom && e.zoom > 1.01 ? e.zoom : null, otoceni: e.orientace || 1,
    vyskaLetu: vyska && vyska > 1 ? vyska : null,
    naklon: xmp("GimbalPitchDegree"), smer: xmp("GimbalYawDegree") ?? xmp("FlightYawDegree"),
    lat: xmp("GpsLatitude") || e.lat || null, lon: xmp("GpsLongitude") || xmp("GpsLongtitude") || e.lon || null,
  };
}
export const chybiUdaje = (m) => [!m?.vyskaLetu && "výška letu", !m?.f35 && "ohnisko", m?.naklon == null && "náklon kamery", !m?.lat && "poloha"].filter(Boolean);

// ── Kamera ──
// Místní soustava: počátek pod dronem v úrovni vzletu, x = vpravo na fotce, y = dopředu, z = nahoru.
function kamera(m) {
  const w = m.sirka || 4, h = m.vyska || 3;
  const f = ((m.f35 || 24) * (m.zoom || 1) * Math.hypot(w, h)) / UHLOPRICKA_35;
  const p = rad(Math.max(-90, Math.min(-20, m.naklon ?? -90)));
  return { w, h, f, H: m.vyskaLetu || 30, vpred: [0, Math.cos(p), Math.sin(p)], nahoru: [0, -Math.sin(p), Math.cos(p)] };
}
const paprsek = (k, [bx, by]) => {
  const x = (bx - 0.5) * k.w, y = (0.5 - by) * k.h;
  return [x, k.vpred[1] * k.f + k.nahoru[1] * y, k.vpred[2] * k.f + k.nahoru[2] * y];
};
function naVysku(k, b, z) {
  const d = paprsek(k, b);
  if (d[2] >= -1e-6) throw new Error("Bod míří nad obzor — označ rohy střechy.");
  const t = (z - k.H) / d[2];
  return [d[0] * t, d[1] * t, z];
}
const mezi = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const odecti = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const soucin = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const delka = (a) => Math.hypot(...a);
const nasob = (a, k) => a.map((x) => x * k);

// Rohy v prostoru: hřeben známe, výšku okapu dopočítáme tak, aby vyšel zadaný sklon.
function rohyVProstoru(m, body, n) {
  const k = kamera(m), Hh = Number(n.vyskaHrebene);
  if (!(Hh >= 0) || n.vyskaHrebene == null || n.vyskaHrebene === "") throw new Error("Chybí výška hřebene.");
  if (Hh >= k.H - 2) throw new Error("Hřeben je výš než dron — zkontroluj výšku hřebene.");
  const t = jePlocha(n) ? 0 : Math.tan(rad(Number(n.sklon)));
  const rohy = (Ho) => [naVysku(k, body[0], Ho), naVysku(k, body[1], Ho), naVysku(k, body[2], Hh), naVysku(k, body[3], Hh)];
  // vodorovná vzdálenost okap–hřeben kolmo na okap
  const vodorovne = (r) => {
    const u = odecti(r[1], r[0]), l = Math.hypot(u[0], u[1]) || 1, d = odecti(mezi(r[2], r[3]), mezi(r[0], r[1]));
    return Math.abs(u[0] * d[1] - u[1] * d[0]) / l;
  };
  let lo = Hh - 15, hi = Hh;
  for (let i = 0; i < 50; i++) { const s = (lo + hi) / 2; if (Hh - s > t * vodorovne(rohy(s))) lo = s; else hi = s; }
  return { k, r: rohy((lo + hi) / 2), vyskaOkapu: (lo + hi) / 2 };
}

// Rohy plochy → místní soustava u (podél okapu), v (po spádu nahoru).
function doRoviny(r) {
  const U = nasob(odecti(r[1], r[0]), 1 / (delka(odecti(r[1], r[0])) || 1));
  const d = odecti(mezi(r[2], r[3]), r[0]);
  const v = odecti(d, nasob(U, soucin(d, U)));
  const V = nasob(v, 1 / (delka(v) || 1));
  return { U, V, poly: r.map((b) => { const q = odecti(b, r[0]); return [soucin(q, U), soucin(q, V)]; }) };
}

// Zeměpisná poloha bodu místní soustavy
function poloha(m, [x, y]) {
  const s = rad(m.smer || 0);
  const vychod = x * Math.cos(s) + y * Math.sin(s), sever = y * Math.cos(s) - x * Math.sin(s);
  return { lat: m.lat + sever / 111320, lon: m.lon + vychod / (111320 * Math.cos(rad(m.lat))) };
}
// Kde na mapě leží označená plocha (pro výšky z ČÚZK)
export function polohaPlochy(m, body, n = {}) {
  if (!m?.lat || !m?.lon) return null;
  const k = kamera(m), z = Math.min(Number(n.vyskaHrebene) || 7, k.H - 3);
  const r = body.map((b) => naVysku(k, b, z));
  return { rohy: r.map((b) => poloha(m, b)), hreben: poloha(m, mezi(r[2], r[3])), stred: poloha(m, mezi(mezi(r[0], r[1]), mezi(r[2], r[3]))) };
}

// ── Rozložení panelů ──
const pocetPanelu = (rady) => rady.reduce((s, r) => s + r.panely.length, 0);
function rady(poly, n, orientace, prekazky) {
  const plocha = jePlocha(n), { sirka, vyska } = n.panel;
  const pw = orientace === "sirku" ? vyska : sirka, ph = orientace === "sirku" ? sirka : vyska;
  const hl = plocha ? ph * Math.cos(rad(n.naklonPlocha)) : ph;
  const krok = hl + (plocha ? n.rozestupPlocha : n.mezera);
  const vs = poly.map((q) => q[1]), okraj = n.okraj;
  const horni = Math.max(...vs) - (plocha ? okraj : Math.max(okraj, n.odHrebene));
  const out = [];
  for (let v = Math.min(...vs) + okraj; v + hl <= horni + 1e-6; v += krok) {
    const a = rozsahU(poly, v), b = rozsahU(poly, v + hl);
    if (!a || !b) continue;
    const lo = Math.max(a[0], b[0]) + okraj, hi = Math.min(a[1], b[1]) - okraj;
    const pocet = Math.floor((hi - lo + n.mezera + 1e-6) / (pw + n.mezera));
    if (pocet < 1) continue;
    const u0 = lo + (hi - lo - (pocet * pw + (pocet - 1) * n.mezera)) / 2;
    const panely = Array.from({ length: pocet }, (_, i) => ({ u: u0 + i * (pw + n.mezera), v, w: pw, h: hl }))
      .filter((p) => !prekazky.some((o) => p.u < o.u + o.w + okraj && p.u + p.w > o.u - okraj && p.v < o.v + o.h + okraj && p.v + p.h > o.v - okraj));
    if (panely.length) out.push({ v, orientace, panely });
  }
  return out;
}

// Trapéz z ručně zadaných délek
const polyRucne = ({ okap, hreben, spad }) => {
  const o = Number(okap), h = Number(hreben) || o, s = Number(spad);
  if (!(o > 0) || !(s > 0)) throw new Error("Zadej délku okapu a délku ve spádu.");
  return [[0, 0], [o, 0], [(o + h) / 2, s], [(o - h) / 2, s]];
};
const r2 = (x) => Math.round(x * 100) / 100;

// Celý výpočet. prekazky = [{ a: [x, y], b: [x, y] }] — protilehlé rohy na fotce.
export function spocitej({ meta, body, prekazky = [], nastaveni }) {
  const n = { ...VYCHOZI_NASTAVENI, ...nastaveni };
  for (const k of ["sklon", "mezera", "okraj", "odHrebene", "naklonPlocha", "rozestupPlocha"]) n[k] = Number(n[k]);
  const upozorneni = [];
  let poly, prek = [], vyskaOkapu = null, azimut = null, k0 = 1;
  if (n.rucne) poly = polyRucne(n.rucne);
  else {
    if (!meta?.vyskaLetu && !(Number(n.skutecnyOkap) > 0)) throw new Error("Fotka nemá uloženou výšku letu. Zadej skutečnou délku okapu, nebo nahraj původní soubor.");
    const m = meta || {};
    const { k, r, vyskaOkapu: vo } = rohyVProstoru(m, body, n);
    const rov = doRoviny(r);
    poly = rov.poly; vyskaOkapu = vo;
    // překážky: průsečík paprsku s rovinou střechy
    const N = [rov.U[1] * rov.V[2] - rov.U[2] * rov.V[1], rov.U[2] * rov.V[0] - rov.U[0] * rov.V[2], rov.U[0] * rov.V[1] - rov.U[1] * rov.V[0]];
    const naRovinu = (b) => {
      const d = paprsek(k, b), t = soucin(odecti(r[0], [0, 0, k.H]), N) / soucin(d, N);
      const q = odecti([d[0] * t, d[1] * t, k.H + d[2] * t], r[0]);
      return [soucin(q, rov.U), soucin(q, rov.V)];
    };
    prek = prekazky.map((o) => { const a = naRovinu(o.a), b = naRovinu(o.b); return { u: Math.min(a[0], b[0]), v: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }; });
    if (Number(n.skutecnyOkap) > 0) {
      k0 = Number(n.skutecnyOkap) / poly[1][0];
      poly = poly.map((q) => nasob(q, k0));
      prek = prek.map((o) => ({ u: o.u * k0, v: o.v * k0, w: o.w * k0, h: o.h * k0 }));
      if (meta?.vyskaLetu && Math.abs(k0 - 1) > 0.05) upozorneni.push(`Délka okapu z fotky se od změřené liší o ${Math.round(Math.abs(k0 - 1) * 100)} %. Zkontroluj výšku hřebene a rohy.`);
    }
    const dolu = odecti(mezi(r[0], r[1]), mezi(r[2], r[3]));
    if (m.smer != null && !jePlocha(n)) azimut = Math.round((((m.smer + deg(Math.atan2(dolu[0], dolu[1]))) % 360) + 360) % 360);
    const chybi = chybiUdaje(m);
    if (chybi.length) upozorneni.push(`Ve fotce chybí: ${chybi.join(", ")}. Výsledek je jen orientační.`);
    if ((m.naklon ?? -90) > -60) upozorneni.push("Fotka je hodně zešikma. Přesnější je snímek kolmo shora.");
    if (m.zoom) upozorneni.push("Fotka je s digitálním přiblížením, měřítko nemusí sedět.");
  }
  const okap = poly[1][0] - poly[0][0], hreben = Math.hypot(poly[2][0] - poly[3][0], poly[2][1] - poly[3][1]), spad = (poly[2][1] + poly[3][1]) / 2;
  if (!(okap > 0.5) || !(spad > 0.5) || poly[2][0] <= poly[3][0]) throw new Error("Rohy nejsou ve správném pořadí: okap vlevo, okap vpravo, hřeben vpravo, hřeben vlevo.");
  const navysku = rady(poly, n, "vysku", prek), nasirku = rady(poly, n, "sirku", prek);
  const rozlozeni = n.orientace === "sirku" ? nasirku : navysku;
  const panelu = pocetPanelu(rozlozeni);
  // rezerva: o kolik delší spád by dal další řadu a co udělá chyba 3 %
  const sChybou = (q) => pocetPanelu(rady(poly.map((b) => nasob(b, q)), n, n.orientace, prek.map((o) => ({ u: o.u * q, v: o.v * q, w: o.w * q, h: o.h * q }))));
  return {
    okap: r2(okap), hreben: r2(hreben), spad: r2(spad), plocha: r2(((okap + hreben) / 2) * spad),
    sklon: n.sklon, vyskaHrebene: n.rucne ? null : r2(Number(n.vyskaHrebene)), vyskaOkapu: vyskaOkapu == null ? null : r2(vyskaOkapu), azimut, meritko: Math.round(k0 * 1000) / 1000,
    panelu, kwp: r2((panelu * n.panel.wp) / 1000), panel: n.panel.nazev, orientace: n.orientace,
    naVysku: pocetPanelu(navysku), naSirku: pocetPanelu(nasirku), rozmezi: [Math.min(sChybou(0.97), panelu), Math.max(sChybou(1.03), panelu)],
    poly: poly.map((q) => q.map(r2)), prekazky: prek.map((o) => ({ u: r2(o.u), v: r2(o.v), w: r2(o.w), h: r2(o.h) })),
    rady: rozlozeni.map((x) => ({ orientace: x.orientace, panely: x.panely.map((p) => [r2(p.u), r2(p.v), r2(p.w), r2(p.h)]) })),
    upozorneni,
  };
}

// ── 3D návrh (tabulka navrhy_3d) ──
// Dům se zjednoduší na sedlovou / plochou střechu; měřená plocha je přední.
export function navrhZVymery(v, nastaveni, { id, nazev, zakaznik = "", contractId = null, vytvoril = null }) {
  const n = { ...VYCHOZI_NASTAVENI, ...nastaveni }, plocha = jePlocha(n), presah = plocha ? 0 : 0.5;
  let d = { ...vychoziNavrh(), id, nazev, zakaznik, contractId, strecha: plocha ? "plocha" : "sedlova", sklon: plocha ? 0 : Number(n.sklon), presah,
    azimutPredni: v.azimut == null ? 180 : (Math.round(v.azimut / 45) * 45) % 360, // výběr v 3D návrhu je po 45°
    panel: { sirka: n.panel.sirka, vyska: n.panel.vyska, wp: n.panel.wp }, okrajFve: Number(n.okraj), mezeraFve: Number(n.mezera), ...(vytvoril ? { vytvoril } : {}) };
  d = { ...d, ...rozmerZDelkyStrechy(d, "okap", v.okap) };
  d = { ...d, ...rozmerZDelkyStrechy(d, "krokev", v.spad) };
  d.delka = r2(d.delka); d.sirka = r2(d.sirka);
  const okap = v.vyskaOkapu == null ? 4 : v.vyskaOkapu + presah * Math.tan(rad(d.sklon));
  d.vyskaOkapu = r2(Math.max(2, okap));
  const f = plochyStrechy(d)[0], u0 = (Math.max(...f.poly2d.map((q) => q[0])) - v.okap) / 2;
  d.fve = [];
  v.rady.forEach((rada, i) => {
    let beh = null;
    rada.panely.forEach(([u, vv, w]) => {
      if (beh && Math.abs(u - (beh.konec + d.mezeraFve)) < 0.03) { beh.sloupce++; beh.konec = u + w; return; }
      beh = { id: `f${i}${d.fve.length}vym`, plocha: 0, u: r2(u + u0), v: vv, radky: 1, sloupce: 1, orientace: rada.orientace, naklon: plocha ? n.naklonPlocha : 0, konec: u + w };
      d.fve.push(beh);
    });
  });
  // stejně široké řady nad sebou = jedno pole
  const krok = (p) => (p.orientace === "sirku" ? n.panel.sirka : n.panel.vyska) + d.mezeraFve;
  d.fve = d.fve.reduce((pole, p) => {
    const q = { ...p }; delete q.konec;
    const pod = !plocha && pole.find((x) => x.sloupce === q.sloupce && Math.abs(x.u - q.u) < 0.02 && Math.abs(x.v + x.radky * krok(x) - q.v) < 0.03);
    if (pod) pod.radky++; else pole.push(q);
    return pole;
  }, []);
  d.prekazky = v.prekazky.map((o, i) => ({ id: `o${i}vym`, typ: "jina", plocha: 0, u: r2(o.u + u0), v: o.v, sirka: o.w, hloubka: o.h, vyska: 0.5 }));
  return d;
}

// ── Výšky z ČÚZK (povrch DMP OK a terén DMR 5G) ──
const SLUZBA = "https://ags.cuzk.gov.cz/arcgis2/rest/services";
export const odkazVysky = (vrstva, { lat, lon }) => `${SLUZBA}/${vrstva}/ImageServer/identify?geometry={x:${lon.toFixed(6)},y:${lat.toFixed(6)},spatialReference:{wkid:4326}}&geometryType=esriGeometryPoint&f=json`;
async function vzorky(vrstva, body) {
  const telo = new URLSearchParams({ geometryType: "esriGeometryMultipoint", returnFirstValueOnly: "true", f: "json",
    geometry: JSON.stringify({ points: body.map((b) => [b.lon, b.lat]), spatialReference: { wkid: 4326 } }) });
  const o = await (await fetch(`${SLUZBA}/${vrstva}/ImageServer/getSamples`, { method: "POST", body: telo, signal: AbortSignal.timeout(20000) })).json();
  if (o.error) throw new Error(o.error.message || "služba neodpovídá");
  const h = new Array(body.length).fill(null);
  for (const s of o.samples || []) { const x = parseFloat(s.value); if (Number.isFinite(x)) h[s.locationId] = x; }
  return h;
}
export function vyhodnotVysky(mriz, povrch, teren) {
  const t = teren.filter((x) => x != null).sort((a, b) => a - b);
  const p = mriz.map((b, i) => ({ ...b, h: povrch[i] })).filter((b) => b.h != null);
  if (!t.length || p.length < 6) throw new Error("Pro toto místo výšky zatím nejsou.");
  const zem = t[Math.floor(t.length / 2)], vysky = p.map((b) => b.h).sort((a, b) => a - b);
  const vyskaHrebene = vysky[Math.min(vysky.length - 1, Math.floor(vysky.length * 0.95))] - zem;
  // sklon: proložení výšek podle polohy po spádu (s = 0 okap, 1 hřeben) uprostřed plochy
  const q = p.filter((b) => b.s > 0.15 && b.s < 0.85), m = (f) => q.reduce((a, b) => a + f(b), 0) / q.length;
  let sklon = null;
  if (q.length >= 6) { const ms = m((b) => b.s), mh = m((b) => b.h); const sm = m((b) => (b.s - ms) * (b.h - mh)) / (m((b) => (b.s - ms) ** 2) || 1); sklon = Math.round(deg(Math.atan(Math.max(0, sm) / (q[0].run || 1)))); }
  return { vyskaHrebene: r2(vyskaHrebene), sklon };
}
export async function vyskyZCuzk(meta, body, nastaveni) {
  const mapa = polohaPlochy(meta, body, nastaveni);
  if (!mapa) throw new Error("Fotka nemá uloženou polohu.");
  const [a, b, c, d] = mapa.rohy, mx = (x) => x * 111320 * Math.cos(rad(a.lat)), my = (x) => x * 111320;
  const run = Math.hypot(mx((c.lon + d.lon - a.lon - b.lon) / 2), my((c.lat + d.lat - a.lat - b.lat) / 2));
  const mriz = [];
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 8; j++) {
    const s = i / 10, u = 0.06 + (j / 8) * 0.88, l = (k) => a[k] + (d[k] - a[k]) * s, p = (k) => b[k] + (c[k] - b[k]) * s;
    mriz.push({ s, run, lat: l("lat") + (p("lat") - l("lat")) * u, lon: l("lon") + (p("lon") - l("lon")) * u });
  }
  const [povrch, teren] = await Promise.all([vzorky("dmp", mriz), vzorky("dmr5g", mriz)]);
  return vyhodnotVysky(mriz, povrch, teren);
}
