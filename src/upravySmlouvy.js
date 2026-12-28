// ─── Úpravy znění smlouvy nad Word šablonou ──────────────────────────────────
// Připomínka ke smlouvě nese seznam úprav [{ puvodni, nove }]: celý odstavec
// šablony a jeho nové znění. Úpravy se vloží do šablony ještě před vyplněním,
// takže značky ({cenaSDph}…) fungují i v novém textu a zbytek smlouvy se nemění.
// Když odstavec v šabloně není (šablona se mezitím změnila), skončí chybou —
// nikdy nevznikne smlouva, ve které úprava potichu chybí.

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const SOUBOR = "word/document.xml";

const srovnat = (s) => String(s || "").replace(/\s+/g, " ").trim();
const maPredka = (el, jmeno) => { for (let p = el.parentNode; p; p = p.parentNode) if (p.localName === jmeno) return true; return false; };
const textOdstavce = (p) => [...p.getElementsByTagNameNS(W, "t")].map((t) => t.textContent).join("");
const odstavce = (doc) => [...doc.getElementsByTagNameNS(W, "p")].filter((p) => !p.getElementsByTagNameNS(W, "p").length && !maPredka(p, "txbxContent"));
const nacist = (zip) => new DOMParser().parseFromString(zip.file(SOUBOR).asText(), "application/xml");

// Víceřádkový odstavec zarovnat vlevo — v bloku by se řádky před zalomením roztáhly.
const ZA_JC = ["textDirection", "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr", "sectPr", "pPrChange"];
function zarovnatVlevo(doc, p) {
  let ppr = [...p.childNodes].find((n) => n.localName === "pPr");
  if (!ppr) { ppr = doc.createElementNS(W, "w:pPr"); p.insertBefore(ppr, p.firstChild); }
  [...ppr.childNodes].filter((n) => n.localName === "jc").forEach((n) => ppr.removeChild(n));
  const jc = doc.createElementNS(W, "w:jc");
  jc.setAttributeNS(W, "w:val", "left");
  ppr.insertBefore(jc, [...ppr.childNodes].find((n) => ZA_JC.includes(n.localName)) || null);
}

// Neprázdné odstavce šablony (k výběru a pro Eivu).
export const odstavceSablony = (zip) => odstavce(nacist(zip)).map((p) => srovnat(textOdstavce(p))).filter(Boolean);

export function vlozitUpravy(zip, upravy) {
  if (!upravy?.length) return;
  const doc = nacist(zip);
  const vsechny = odstavce(doc);
  for (const u of upravy) {
    const hledat = srovnat(u.puvodni);
    const nalezene = vsechny.filter((p) => srovnat(textOdstavce(p)) === hledat);
    if (!hledat || nalezene.length !== 1) {
      throw new Error(`Úpravu nejde vložit: odstavec „${hledat.slice(0, 70)}…“ ${nalezene.length ? "je ve smlouvě víckrát" : "v šabloně smlouvy není"}.`);
    }
    const p = nalezene[0];
    const vzhled = p.getElementsByTagNameNS(W, "r")[0]?.getElementsByTagNameNS(W, "rPr")[0]?.cloneNode(true);
    [...p.childNodes].filter((n) => n.localName !== "pPr").forEach((n) => p.removeChild(n));
    const r = doc.createElementNS(W, "w:r");
    if (vzhled) r.appendChild(vzhled);
    const radky = String(u.nove || "").trim().split(/\r?\n/);
    if (radky.length > 1) zarovnatVlevo(doc, p);
    radky.forEach((radek, i) => {
      if (i) r.appendChild(doc.createElementNS(W, "w:br"));
      const t = doc.createElementNS(W, "w:t");
      t.setAttribute("xml:space", "preserve");
      t.textContent = radek;
      r.appendChild(t);
    });
    p.appendChild(r);
  }
  zip.file(SOUBOR, new XMLSerializer().serializeToString(doc));
}
