// Kopie z src/vymeraStrechy.js (Eiva je bez buildu). Při změně uprav obojí; shodu hlídá e2e/vymera.spec.js.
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
