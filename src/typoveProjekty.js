// ─── Typové projekty (Back office → Projekt) ─────────────────────────────────
// Každý typový projekt = čistá šablona výkresu (PDF bez zákazníka a s prázdným
// razítkem, public/projekty/*.pdf) + pole, která se do ní dopíšou: parametry
// zakázky (panely, bojler…) a razítko. Editor (EditorProjektu.jsx) ukazuje živý
// náhled a „Vygenerovat projekt“ uloží PDF. Další projekty = další položka
// v TYPOVE_PROJEKTY se stejnou strukturou.

const mesicRok = (d = new Date()) => `${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
const iniciály = (jmeno) => String(jmeno || "").trim().split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + ".").join("");

export const TYPOVE_PROJEKTY = [
  {
    id: "FVE ohřev vody — A-Z WATER INVERTER",
    typy: ["FVO"],
    popis: "Přehledové schéma fotovoltaického ohřevu TUV: střídač A-Z WATER INVERTER (1f), rozvaděč R-DC1T1-16P+BPAC (DC jistič B16, SPD T1+T2, přepínač SÍŤ/AUTO/FVE přes 0 — galvanicky odděleno), topná patrona, blokace relé KA1 z HDO",
    sablona: "/projekty/fve-ohrev-vody.pdf",
    soubor: "Schema_FVE_ohrev_vody",
    // Parametry zakázky (mění obsah výkresu)
    parametry: [
      { id: "panely_pocet", label: "Počet panelů", typ: "number", vychozi: (c) => c.panelyKs || 6 },
      { id: "panel_typ", label: "Typ panelu", vychozi: (c) => c.panelTyp || "AIKO 450Wp" },
      { id: "bojler", label: "Typ bojleru / ohřívače", vychozi: () => "Topná Patrona" },
    ],
    // Razítko (vše jde upravit)
    razitko: [
      { id: "zakaznik", label: "Zákazník", vychozi: (c) => [c.adresa, c.jmeno].filter(Boolean).join(", ") },
      { id: "cislo_zak", label: "Číslo zakázky", vychozi: (c) => c.cisloZak || "" },
      { id: "datum", label: "Datum", vychozi: () => mesicRok() },
      { id: "projektant", label: "Projektant", vychozi: (c) => c.projektant || "Roman Jurenka" },
      { id: "vypracoval", label: "Vypracoval", vychozi: (c) => c.projektant || "Roman Jurenka" },
      { id: "kontroloval", label: "Kontroloval", vychozi: () => "" },
      { id: "podpis", label: "Podpis (iniciály)", vychozi: (c) => iniciály(c.projektant || "Roman Jurenka") },
      { id: "nazev1", label: "Název — řádek 1", vychozi: () => "Přehledové schéma" },
      { id: "nazev2", label: "Název — řádek 2", vychozi: () => "Technologie FOTOVOLTAICKÉHO ohřevu TUV" },
      { id: "nazev3", label: "Název výkresu", vychozi: () => "Schéma fotovoltaického ohřevu do TUV" },
      { id: "nazev4", label: "Označení", vychozi: () => "R-DC1T1-16P+BPAC" },
      { id: "stupen", label: "Stupeň dokumentace", vychozi: () => "RDS" },
      { id: "format", label: "Formátů", vychozi: () => "1 A4" },
      { id: "meritko", label: "Měřítko", vychozi: () => "-" },
      { id: "cislo_prilohy", label: "Č. přílohy", vychozi: () => "1" },
    ],
    // Kam se co píše (body PDF, levý dolní roh = 0,0; max = šířka políčka → písmo se zmenší)
    pole: [
      { text: (h) => (h.panely_pocet || h.panel_typ ? `${h.panely_pocet || ""}x${h.panel_typ || ""}` : ""), x: 74, y: 468.5, size: 3.7, max: 70 },
      { text: (h) => h.bojler, x: 358, y: 199, size: 3.72, max: 70 },
      { text: (h) => (h.zakaznik ? `Zákazník: ${h.zakaznik}` : ""), x: 638.5, y: 138.5, size: 5.58, max: 142 },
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

// Kontext pro výchozí hodnoty: zákazník, adresa realizace, číslo zakázky, panely z nabídky.
export function kontextProjektu({ zakaznik, z, kodZakazky, quote, projektant }) {
  const panel = quote?.data?.fve?.panel;
  return {
    jmeno: zakaznik?.name || zakaznik?.company || "",
    adresa: z?.misto_adresa || zakaznik?.address || "",
    cisloZak: kodZakazky || quote?.cislo || "",
    panelyKs: Number(panel?.qty) || null,
    panelTyp: panel?.name ? String(panel.name).replace(/(\d{3})\s*wp?\b/i, "$1Wp").toUpperCase().replace(/WP$/, "Wp") : "",
    projektant,
  };
}

const cache = {};
const nacti = (url) => (cache[url] ||= fetch(url).then((r) => { if (!r.ok) throw new Error(`Soubor ${url} nenalezen`); return r.arrayBuffer(); }));

// Vygeneruje PDF projektu (Uint8Array) — šablona + dopsaná pole písmem DejaVu Sans.
export async function vygenerovatProjektPdf(projekt, hodnoty) {
  const [{ PDFDocument, rgb }, fontkit, sablona, pismo] = await Promise.all([
    import("pdf-lib"), import("@pdf-lib/fontkit").then((m) => m.default || m), nacti(projekt.sablona), nacti("/fonts/DejaVuSans.ttf"),
  ]);
  const doc = await PDFDocument.load(sablona);
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(pismo, { subset: true });
  const strana = doc.getPages()[0];
  for (const pole of projekt.pole) {
    const t = String(pole.text(hodnoty) ?? "").trim();
    if (!t) continue;
    let size = pole.size;
    const w = font.widthOfTextAtSize(t, size);
    if (pole.max && w > pole.max) size = (size * pole.max) / w;
    strana.drawText(t, { x: pole.x, y: pole.y, size, font, color: rgb(0, 0, 0) });
  }
  doc.setTitle(`${hodnoty.nazev3 || projekt.id}${hodnoty.zakaznik ? " — " + hodnoty.zakaznik : ""}`);
  doc.setProducer("ProudOS"); doc.setCreator("ProudOS");
  return doc.save();
}
