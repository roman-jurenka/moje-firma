// Zmenšení fotky přes canvas zahodí údaje z původního souboru (výška letu, náklon a směr
// kamery, poloha, datum pořízení). Tady se z originálu přenesou do zmenšeného JPEG.
// Stejný soubor je i v eiva-app/ (Eiva je bez buildu) — shodu hlídá e2e/vymera.spec.js.

const zacina = (b, o, s) => [...s].every((z, i) => b[o + i] === z.charCodeAt(0));

// Bloky APP1 (EXIF a XMP) z hlavičky JPEG
function blokyUdaju(b) {
  const out = [];
  if (b[0] !== 0xff || b[1] !== 0xd8) return out;
  for (let p = 2; p + 4 <= b.length && b[p] === 0xff && b[p + 1] !== 0xda;) {
    const konec = p + 2 + ((b[p + 2] << 8) | b[p + 3]);
    if (konec > b.length || konec < p + 4) break;
    if (b[p + 1] === 0xe1 && (zacina(b, p + 4, "Exif") || zacina(b, p + 4, "http://ns.adobe.com/xap/1.0/"))) out.push(b.slice(p, konec));
    p = konec;
  }
  return out;
}

// Canvas fotku už otočil správně — značka otočení z originálu by ji otočila podruhé.
function srovnejOtoceni(blok) {
  if (!zacina(blok, 4, "Exif") || blok.length < 24) return blok;
  const dv = new DataView(blok.buffer, blok.byteOffset, blok.byteLength), z = 10, le = dv.getUint16(z) === 0x4949;
  const ifd = z + dv.getUint32(z + 4, le);
  if (ifd + 2 > blok.length) return blok;
  for (let i = 0, n = dv.getUint16(ifd, le); i < n && ifd + 14 + i * 12 <= blok.length; i++) {
    const e = ifd + 2 + i * 12;
    if (dv.getUint16(e, le) === 0x0112) dv.setUint16(e + 8, 1, le);
  }
  return blok;
}

// puvodni = File z telefonu / dronu, zmensena = JPEG z canvasu. Při potížích vrátí zmenšenou beze změny.
export async function prenesUdaje(puvodni, zmensena) {
  try {
    if (!zmensena || zmensena === puvodni) return zmensena;
    const bloky = blokyUdaju(new Uint8Array(await puvodni.slice(0, 1000000).arrayBuffer())).map(srovnejOtoceni);
    if (!bloky.length) return zmensena;
    const nova = new Uint8Array(await zmensena.arrayBuffer());
    if (nova[0] !== 0xff || nova[1] !== 0xd8) return zmensena;
    return new Blob([nova.slice(0, 2), ...bloky, nova.slice(2)], { type: "image/jpeg" });
  } catch { return zmensena; }
}
