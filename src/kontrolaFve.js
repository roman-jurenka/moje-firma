// ─── Technická kontrola FVE (zkušební zpráva FV pole) ───────────────────────
// Podle ČSN EN 62446-1+A1 a vzoru „Zkušební zpráva fotovoltaického (PV) pole“,
// který používá SULKO. Na rozdíl od vzoru má každý string vlastní blok pod
// sebou, navíc izolační odpor, naměřený Isc, spojitost ochranného vodiče po
// měřicích bodech, baterie s výrobními čísly, termokameru a fotodokumentaci.
// Výstup: PDF (HTML → html2canvas → jsPDF, po stránkách) a Word (.docx).

export const dnesCz = () => { const d = new Date(); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`; };

export const novyString = (modul = "") => ({ modul, ks: "", vocStc: "", iscStc: "", ochranaTyp: "", ochranaHodnoty: "", rozvodTyp: "sériový", fazeMm: "6", zemMm: "16", vocMer: "", iscMer: "", polarita: false, izolU: "", izolPlus: "", izolMinus: "" });
export const novyStridac = (model = "", sn = "") => ({ model, sn, funguje: "" });
export const novaBaterie = (model = "", sn = "") => ({ model, kwh: "", sn, soh: "", bms: false, funguje: false });
export const novyBod = (misto = "") => ({ misto, ohm: "", vyhovuje: false });

export const ZAVERY = [["vyhovuje", "Vyhovuje a je bezpečný k provozu"], ["vyhrady", "Vyhovuje s výhradami"], ["nevyhovuje", "Nevyhovuje"]];

// Navržené fotky (sloty) — technik může přidat i vlastní
export const FOTO_SKUPINY = [
  { id: "technologie", nazev: "Foto technologie", sloty: ["Střídač + štítek", "Baterie", "DC rozvaděč", "AC rozvaděč", "Odpojovač pole", "Výstražné štítky", "Termosnímek technologie"] },
  { id: "panely", nazev: "Foto panelů", sloty: ["Celkový pohled na pole", "Konstrukce, kotvení", "Kabeláž pod panely", "Termosnímek panelů", "Detail závady"] },
];

// Předvyplnění ze zakázky a výrobních čísel
export function predvyplnitKontrolu(ctx) {
  const { z, zakaznik: zk = {}, sn = [], technik = "" } = ctx;
  const stridace = sn.filter((x) => x.druh === "stridac");
  const baterie = sn.filter((x) => x.druh === "baterie");
  const panely = sn.filter((x) => x.druh === "panel");
  return {
    hlavicka: /sulko/i.test(`${zk.company || ""} ${zk.name || ""} ${z?.zhotovitel || ""}`) ? "sulko" : "firma",
    adresa: [zk.company || zk.name, z?.misto_adresa || zk.address].filter(Boolean).join(", "),
    popis: "Pravidelná kontrola FVE", datum: dnesCz(), technik,
    pristroj: "", ozareni: "", teplota: "",
    stringy: [novyString(panely[0]?.nazev || "")],
    odpojovacHodnoty: "", odpojovacUmisteni: "", odpojovacFunkce: "",
    stridace: stridace.length ? stridace.map((s) => novyStridac(s.nazev || "", s.sn || "")) : [novyStridac()],
    baterie: baterie.map((b) => novaBaterie(b.nazev || "", b.sn || "")),
    baterieStridac: "", baterieUmisteni: "",
    spojitostBod: "HOP / PE přípojnice v rozvaděči", spojitostKomp: false,
    body: [novyBod("Konstrukce pole 1"), novyBod("DC rozvaděč, svodiče přepětí"), ...(stridace.length ? stridace : [{}]).map((_, i) => novyBod(`Střídač ${i + 1} – PE`))],
    termo: "", komentar: "", zaver: "", pristiKontrola: "",
    fotky: [],
  };
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ano = (b) => (b ? "✓" : "");

// Obsah zprávy jako řádky tabulek — společné pro PDF i Word
export function blokyKontroly(h) {
  const b = [];
  b.push({ nadpis: "Základní údaje", radky: [
    ["Adresa instalace", h.adresa, "Datum", h.datum],
    ["Popis zkoušené práce", h.popis, "Jméno", h.technik],
    ["Měřicí přístroj, v. č.", h.pristroj, "Ozáření / teplota", [h.ozareni && `${h.ozareni} W/m²`, h.teplota && `${h.teplota} °C`].filter(Boolean).join(" · ")],
  ] });
  (h.stringy || []).forEach((s, i) => b.push({ nadpis: `String ${i + 1}`, radky: [
    ["Modul", s.modul, "Množství (ks)", s.ks],
    ["Voc (stc) (V)", s.vocStc, "Isc (stc) (A)", s.iscStc],
    ["Nadproud. ochrana – typ", s.ochranaTyp, "In (A) / Un DC (V) / kA", s.ochranaHodnoty],
    ["Rozvod – typ", s.rozvodTyp, "Fáze / zem (mm²)", [s.fazeMm, s.zemMm].filter(Boolean).join(" / ")],
    ["Voc naměřené (V)", s.vocMer, "Kontrola polarity", ano(s.polarita)],
    ["Isc / Iprov. naměřené (A)", s.iscMer, "Izol. zkušební napětí (V)", s.izolU],
    ["Izol. + proti zemi (MΩ)", s.izolPlus, "Izol. − proti zemi (MΩ)", s.izolMinus],
  ] }));
  b.push({ nadpis: "Odpojovač pole", radky: [["In (A) / Un (V)", h.odpojovacHodnoty], ["Umístění", h.odpojovacUmisteni], ["Kontrola funkce", h.odpojovacFunkce]] });
  b.push({ nadpis: "Střídač", hlava: ["č.", "Výrobce a model", "Výrobní číslo", "Správně funguje"], sirky: [6, 44, 34, 16],
    tabulka: (h.stridace || []).map((s, i) => [String(i + 1), s.model, s.sn, s.funguje]) });
  if ((h.baterie || []).length || h.baterieStridac || h.baterieUmisteni) {
    b.push({ nadpis: "Baterie", hlava: ["č.", "Výrobce a model", "Kapacita (kWh)", "Výrobní číslo", "SOH (%)", "Bez chyb BMS", "Funguje"], sirky: [5, 27, 12, 26, 10, 10, 10],
      tabulka: (h.baterie || []).map((x, i) => [String(i + 1), x.model, x.kwh, x.sn, x.soh, ano(x.bms), ano(x.funguje)]),
      pod: [["Připojeno ke střídači", h.baterieStridac], ["Umístění, větrání, teplota", h.baterieUmisteni]] });
  }
  b.push({ nadpis: "Spojitost ochranného vodiče a pospojování", hlava: ["Měřicí bod", "Odpor (Ω)", "Vyhovuje"], sirky: [56, 22, 22],
    nad: [["Vztažný bod", h.spojitostBod], ["Zkušební proud · polarita", (h.body || []).some((x) => !prazdne(x.ohm)) ? `≥ 200 mA · obě polarity${h.spojitostKomp ? " · šňůry vykompenzovány ✓" : ""}` : ""]],
    tabulka: (h.body || []).map((x) => [x.misto, x.ohm, ano(x.vyhovuje)]) });
  b.push({ nadpis: "Celková kontrola", radky: [
    ["Termokamera", h.termo], ["Komentáře, závady", h.komentar],
    ["Závěr", h.zaver ? ZAVERY.map(([k, t]) => `${h.zaver === k ? "☒" : "☐"} ${t}`).join("   ") : ""],
    ["Příští kontrola", h.pristiKontrola],
  ] });
  return b.map(bezPrazdnych).filter(Boolean);
}

// Co není vyplněné, do zprávy (PDF, Word, náhled) nepatří: prázdné položky,
// řádky, sloupce tabulek i celé bloky se vynechají.
const prazdne = (v) => v == null || String(v).trim() === "";
function bezPrazdnych(b) {
  if (b.tabulka) {
    // řádek má smysl, jen když je vyplněné něco kromě čísla / názvu bodu
    let tabulka = b.tabulka.filter((r) => r.slice(1).some((c) => !prazdne(c)));
    let { hlava, sirky } = b;
    if (tabulka.length) {
      const sloupce = hlava.map((_, i) => i === 0 || tabulka.some((r) => !prazdne(r[i])));
      const vyber = (a) => a.filter((_, i) => sloupce[i]);
      hlava = vyber(hlava); tabulka = tabulka.map(vyber);
      const s = vyber(sirky), suma = s.reduce((a, c) => a + c, 0);
      sirky = s.map((x) => (x * 100) / suma);
    }
    const nad = (b.nad || []).filter(([, v]) => !prazdne(v));
    const pod = (b.pod || []).filter(([, v]) => !prazdne(v));
    if (!tabulka.length && !nad.length && !pod.length) return null;
    return { ...b, hlava, sirky, tabulka, nad, pod };
  }
  const radky = b.radky.map((r) => {
    const pary = [];
    for (let i = 0; i < r.length; i += 2) if (!prazdne(r[i + 1])) pary.push(r[i], r[i + 1]);
    return pary;
  }).filter((r) => r.length);
  return radky.length ? { ...b, radky } : null;
}

// ── Záhlaví a zápatí podle firmy, pro kterou se kontrola dělá ──
export const HLAVICKY = [["firma", "Naše firma"], ["sulko", "SULKO s.r.o."]];
const SULKO = { radky: [["SULKO s.r.o.", "Československé armády 981/41", "789 01 Zábřeh - Czech Republic"], ["Tel. +420 800 155 156", "E-mail sulko@sulko.cz"], ["IČ 47976969", "DIČ/VAT CZ47976969"]], web: "WWW.SULKO.CZ" };

const nactiObrazek = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

// Záhlaví a zápatí jako obrázky 2000 px (šířka A4) — stejné pro PDF i Word
const grafikaCache = {};
export async function grafikaHlavicky(typ, firma = {}) {
  const klic = typ + JSON.stringify(firma);
  if (grafikaCache[klic]) return grafikaCache[klic];
  const W = 2000, H = 190;
  const platno = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); return [c, x]; };
  const [zc, zx] = platno(), [pc, px] = platno();
  if (typ === "sulko") {
    const logo = await nactiObrazek("/formulare/sulko-logo.png");
    // záhlaví: přechod modrá → zelená, bílé logo vpravo
    const g = zx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "#007DBA"); g.addColorStop(1, "#4EA757");
    zx.fillStyle = g; zx.fillRect(0, 0, W, H);
    const lh = 62, lw = (logo.width / logo.height) * lh;
    const t = document.createElement("canvas"); t.width = lw; t.height = lh;
    const tx = t.getContext("2d"); tx.drawImage(logo, 0, 0, lw, lh);
    const d = tx.getImageData(0, 0, lw, lh);
    for (let i = 0; i < d.data.length; i += 4) { const svetlost = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = Math.max(0, Math.min(255, (235 - svetlost) * 1.6)); }
    tx.putImageData(d, 0, 0);
    zx.drawImage(t, W - lw - 90, 48);
    zx.fillStyle = "rgba(255,255,255,.85)"; zx.font = "22px Arial"; zx.textAlign = "right"; zx.fillText("spolehlivá okna", W - 92, 140);
    // zápatí: logo, adresa ve sloupcích, web, zelená linka dole
    px.drawImage(logo, 150, 62, (logo.width / logo.height) * 46, 46);
    px.fillStyle = "#4b5563"; px.font = "21px Arial";
    [420, 900, 1240].forEach((x0, i) => SULKO.radky[i].forEach((r, j) => px.fillText(r, x0, 72 + j * 28)));
    px.fillStyle = "#1f6fb2"; px.font = "bold 24px Arial"; px.fillText(SULKO.web, 1600, 82);
    px.fillStyle = "#31977B"; px.fillRect(0, H - 22, W, 22);
  } else {
    zx.fillStyle = "#0E3B5E"; zx.fillRect(0, H - 10, W, 10);
    zx.fillStyle = "#0E3B5E"; zx.font = "bold 44px Arial"; zx.fillText(firma.firmaNazev || "", 140, 92);
    zx.fillStyle = "#4b5563"; zx.font = "24px Arial";
    zx.fillText([firma.firmaUlice, firma.firmaMesto].filter(Boolean).join(", ") + (firma.firmaIco ? `  ·  IČO ${firma.firmaIco}` : ""), 140, 136);
    px.fillStyle = "#0E3B5E"; px.fillRect(0, 0, W, 6);
    px.fillStyle = "#4b5563"; px.font = "22px Arial"; px.textAlign = "center";
    px.fillText([firma.firmaNazev, [firma.firmaUlice, firma.firmaMesto].filter(Boolean).join(", ")].filter(Boolean).join("  ·  "), W / 2, 80);
    px.fillText([firma.firmaTelefon && `Tel. ${firma.firmaTelefon}`, firma.firmaEmail, firma.firmaWeb].filter(Boolean).join("  ·  "), W / 2, 116);
  }
  return (grafikaCache[klic] = { zahlavi: zc.toDataURL("image/png"), zapati: pc.toDataURL("image/png"), w: W, h: H });
}

// ── HTML (pro PDF) ──
export function htmlKontroly(h) {
  const td = "border:1px solid #9aa3ad;padding:4px 6px;vertical-align:top";
  const lbl = `${td};color:#475569;background:#f8fafc`;
  const tab = (inner) => `<table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:10px;font-size:11.5px">${inner}</table>`;
  const hl = (t, cols) => `<tr><td colspan="${cols}" style="${td};background:#e8ecf1;font-weight:700;color:#0E3B5E">${esc(t)}</td></tr>`;
  const casti = blokyKontroly(h).map((b) => {
    if (b.tabulka) {
      const cols = b.hlava.length;
      const nad = (b.nad || []).map(([k, v]) => `<tr><td style="${lbl}">${esc(k)}</td><td colspan="${cols - 1}" style="${td}">${esc(v)}</td></tr>`).join("");
      const hlava = !b.tabulka.length ? "" : `<tr>${b.hlava.map((x, i) => `<td style="${lbl};font-weight:700;width:${b.sirky[i]}%">${esc(x)}</td>`).join("")}</tr>`;
      const radky = b.tabulka.map((r) => `<tr>${r.map((c) => `<td style="${td}">${esc(c)}</td>`).join("")}</tr>`).join("");
      const pod = (b.pod || []).map(([k, v]) => { const l = cols > 2 ? 2 : 1; return `<tr><td colspan="${l}" style="${lbl}">${esc(k)}</td><td colspan="${cols - l}" style="${td}">${esc(v)}</td></tr>`; }).join("");
      return tab(hl(b.nadpis, cols) + nad + hlava + radky + pod);
    }
    const ctyri = b.radky.some((r) => r.length === 4);
    const radky = b.radky.map((r) => r.length === 4
      ? `<tr><td style="${lbl};width:22%">${esc(r[0])}</td><td style="${td};width:28%">${esc(r[1])}</td><td style="${lbl};width:22%">${esc(r[2])}</td><td style="${td}">${esc(r[3])}</td></tr>`
      : `<tr><td style="${lbl};width:22%">${esc(r[0])}</td><td colspan="${ctyri ? 3 : 1}" style="${td};white-space:pre-wrap">${esc(r[1])}</td></tr>`).join("");
    return tab(hl(b.nadpis, ctyri ? 4 : 2) + radky);
  }).join("");
  const fotky = FOTO_SKUPINY.map((g) => {
    const f = (h.fotky || []).filter((x) => x.skupina === g.id && x.data);
    if (!f.length) return "";
    return `<div style="font-weight:700;color:#0E3B5E;margin:6px 0">${esc(g.nazev)}</div><div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">${f.map((x) => `<div class="foto" style="width:236px"><img src="${x.data}" style="width:236px;height:177px;object-fit:cover;border:1px solid #ddd;border-radius:3px"/><div style="font-size:11px;color:#475569">${esc(x.popis)}</div></div>`).join("")}</div>`;
  }).join("");
  return `<div style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;padding:6px 40px 10px;font-size:12px;line-height:1.4">
  <div style="margin-bottom:12px"><div style="font-size:21px;font-weight:700;color:#0E3B5E">Zkušební zpráva fotovoltaického (PV) pole</div><div style="color:#555">Technická kontrola FVE dle ČSN EN 62446-1+A1</div></div>
  ${casti}
  ${fotky ? `<div style="font-size:14px;font-weight:700;color:#0E3B5E;margin:12px 0 4px">Fotodokumentace</div>${fotky}` : ""}
  <div class="podpis" style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:26px">
    <div style="font-size:12px">${[h.technik && `Kontrolu provedl: <b>${esc(h.technik)}</b>`, h.datum && `Dne: ${esc(h.datum)}`].filter(Boolean).join("<br>")}</div>
    <div style="width:240px;border-top:1px solid #333;text-align:center;padding-top:4px;font-size:11px;color:#444">podpis technika</div>
  </div>
</div>`;
}

export async function pdfKontroly(h, firma) {
  const [{ jsPDF }, h2c, graf] = await Promise.all([import("jspdf"), import("html2canvas"), grafikaHlavicky(h.hlavicka, firma)]);
  const el = document.createElement("div");
  Object.assign(el.style, { position: "fixed", left: "-10000px", top: "0", width: "794px", background: "#fff" });
  el.innerHTML = htmlKontroly(h);
  document.body.appendChild(el);
  try {
    const canvas = await h2c.default(el, { scale: 2, backgroundColor: "#ffffff" });
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const pruh = (210 * graf.h) / graf.w; // výška záhlaví i zápatí v mm
    const nahore = pruh + 6, dole = pruh + 8;
    const obsahMm = 297 - nahore - dole;
    const stranaPx = Math.floor(canvas.width * (obsahMm / 210));
    // stránky lámat jen mezi řádky tabulek a fotkami, ne přes ně
    const k = canvas.height / el.offsetHeight, top0 = el.getBoundingClientRect().top;
    const hranice = [...el.querySelectorAll("tr, .foto, table, .podpis")].map((e) => Math.round((e.getBoundingClientRect().bottom - top0) * k)).sort((a, b) => a - b);
    const zlomy = [0];
    while (canvas.height - zlomy[zlomy.length - 1] > stranaPx) {
      const od = zlomy[zlomy.length - 1];
      const vhodne = hranice.filter((b) => b > od + stranaPx * 0.5 && b <= od + stranaPx);
      zlomy.push(vhodne.length ? vhodne[vhodne.length - 1] : od + stranaPx);
    }
    zlomy.push(canvas.height);
    const stran = zlomy.length - 1;
    for (let i = 0; i < stran; i++) {
      const y = zlomy[i];
      const c = document.createElement("canvas");
      c.width = canvas.width; c.height = zlomy[i + 1] - y;
      c.getContext("2d").drawImage(canvas, 0, y, canvas.width, c.height, 0, 0, canvas.width, c.height);
      if (i > 0) doc.addPage();
      doc.addImage(graf.zahlavi, "PNG", 0, 0, 210, pruh);
      doc.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, nahore, 210, (c.height / canvas.width) * 210);
      doc.addImage(graf.zapati, "PNG", 0, 297 - pruh, 210, pruh);
      doc.setFontSize(8); doc.setTextColor(120);
      doc.text(`${i + 1} / ${stran}`, 200, 297 - pruh - 2, { align: "right" });
    }
    return doc.output("blob");
  } finally {
    document.body.removeChild(el);
  }
}

// ── Word (.docx) ──
const x = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const run = (t, { b, sz, barva } = {}) => `<w:r><w:rPr>${b ? "<w:b/>" : ""}${barva ? `<w:color w:val="${barva}"/>` : ""}${sz ? `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>` : ""}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
const odst = (t, o = {}) => `<w:p>${o.zarov ? `<w:pPr><w:jc w:val="${o.zarov}"/></w:pPr>` : ""}${String(t ?? "").split("\n").map((r, i) => (i ? "<w:r><w:br/></w:r>" : "") + run(r, o)).join("")}</w:p>`;
const SIRKA = 9638; // šířka textu A4 s okraji 1,7 cm (twips)
const bunka = (t, w, { pozadi, b, span = 1 } = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}${pozadi ? `<w:shd w:val="clear" w:color="auto" w:fill="${pozadi}"/>` : ""}</w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20"/></w:pPr>${String(t ?? "").split("\n").map((r, i) => (i ? "<w:r><w:br/></w:r>" : "") + run(r, { b, sz: 17 })).join("")}</w:p></w:tc>`;
const tbl = (grid, radky) => `<w:tbl><w:tblPr><w:tblW w:w="${SIRKA}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="9AA3AD"/>`).join("")}</w:tblBorders><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${radky.map((r) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r}</w:tr>`).join("")}</w:tbl>${odst("", { sz: 8 })}`;
const LBL = "F1F5F9", HL = "E8ECF1";

function docxTelo(h, obrazky) {
  const telo = [];
  telo.push(odst("Zkušební zpráva fotovoltaického (PV) pole", { b: true, sz: 32, barva: "0E3B5E" }));
  telo.push(odst("Technická kontrola FVE dle ČSN EN 62446-1+A1", { sz: 19, barva: "555555" }));
  for (const b of blokyKontroly(h)) {
    if (b.tabulka) {
      const grid = b.sirky.map((p) => Math.round((SIRKA * p) / 100));
      const cols = grid.length, celk = SIRKA;
      const rest = (od) => grid.slice(od).reduce((a, c) => a + c, 0);
      const r = [bunka(b.nadpis, celk, { pozadi: HL, b: true, span: cols })];
      for (const [k, v] of b.nad || []) r.push(bunka(k, grid[0], { pozadi: LBL }) + bunka(v, rest(1), { span: cols - 1 }));
      if (b.tabulka.length) r.push(b.hlava.map((t, i) => bunka(t, grid[i], { pozadi: LBL, b: true })).join(""));
      for (const row of b.tabulka) r.push(row.map((t, i) => bunka(t, grid[i])).join(""));
      const l = cols > 2 ? 2 : 1;
      for (const [k, v] of b.pod || []) r.push(bunka(k, celk - rest(l), { pozadi: LBL, span: l }) + bunka(v, rest(l), { span: cols - l }));
      telo.push(tbl(grid, r));
    } else {
      const ctyri = b.radky.some((r) => r.length === 4);
      const grid = ctyri ? [2120, 2700, 2120, 2698] : [2120, 7518];
      const r = [bunka(b.nadpis, SIRKA, { pozadi: HL, b: true, span: grid.length })];
      for (const row of b.radky) {
        r.push(row.length === 4
          ? bunka(row[0], grid[0], { pozadi: LBL }) + bunka(row[1], grid[1]) + bunka(row[2], grid[2], { pozadi: LBL }) + bunka(row[3], grid[3])
          : bunka(row[0], grid[0], { pozadi: LBL }) + bunka(row[1], SIRKA - grid[0], { span: grid.length - 1 }));
      }
      telo.push(tbl(grid, r));
    }
  }
  if (obrazky.length) {
    telo.push(odst("Fotodokumentace", { b: true, sz: 26, barva: "0E3B5E" }));
    for (const g of FOTO_SKUPINY) {
      const f = obrazky.filter((o) => o.skupina === g.id);
      if (!f.length) continue;
      telo.push(odst(g.nazev, { b: true, sz: 21 }));
      // dvě fotky vedle sebe v tabulce bez okrajů
      const w = Math.floor(SIRKA / 2);
      const radky = [];
      for (let i = 0; i < f.length; i += 2) {
        radky.push([f[i], f[i + 1]].map((o) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${o ? `<w:p><w:pPr><w:jc w:val="center"/></w:pPr>${obrazekXml(o)}</w:p>${odst(o.popis, { sz: 16, zarov: "center" })}` : "<w:p/>"}</w:tc>`).join(""));
      }
      telo.push(`<w:tbl><w:tblPr><w:tblW w:w="${SIRKA}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="${w}"/><w:gridCol w:w="${w}"/></w:tblGrid>${radky.map((r) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r}</w:tr>`).join("")}</w:tbl>`);
    }
  }
  telo.push(odst(""));
  if (h.technik) telo.push(odst(`Kontrolu provedl: ${h.technik}`));
  if (h.datum) telo.push(odst(`Dne: ${h.datum}`));
  telo.push(odst(""));
  telo.push(odst("……………………………………", { zarov: "right" }));
  telo.push(odst("podpis technika", { sz: 16, zarov: "right" }));
  return telo.join("");
}

function obrazekXml(o) {
  const emu = (mm) => Math.round(mm * 36000);
  const maxW = 80, maxH = 60;
  const k = Math.min(maxW / (o.w || 4), maxH / (o.h || 3));
  const cx = emu((o.w || 4) * k), cy = emu((o.h || 3) * k);
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${o.n}" name="Foto${o.n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${o.n}" name="foto${o.n}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdFoto${o.n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

const dataUrlNaBajty = (d) => { const b = atob(String(d).split(",")[1] || ""); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

const NS = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"`;
// obrázek přes celou šířku stránky, ukotvený ke stránce (nahoře / dole)
function pruhXml(id, rid, cy, odShora) {
  const cx = 7560000; // 210 mm
  return `<w:p><w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${id}" behindDoc="1" locked="1" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${odShora}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="Pruh${id}"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="pruh${id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r></w:p>`;
}

export async function wordKontroly(h, firma = {}) {
  const [{ default: PizZip }, graf] = await Promise.all([import("pizzip"), grafikaHlavicky(h.hlavicka, firma)]);
  const obrazky = (h.fotky || []).filter((f) => f.data && /^data:image\/jpe?g/.test(f.data)).map((f, i) => ({ ...f, n: i + 1 }));
  const cy = Math.round((7560000 * graf.h) / graf.w);
  const pruhTw = Math.round(cy / 635); // EMU → twips
  const header = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}>${pruhXml(9001, "rIdPruh", cy, 0)}</w:hdr>`;
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">Strana </w:t></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve"> z </w:t></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p>${pruhXml(9002, "rIdPruh", cy, 10692000 - cy)}</w:ftr>`;
  const rel = (cil) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdPruh" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${cil}"/></Relationships>`;
  const okraj = pruhTw + 340;
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${NS}><w:body>${docxTelo(h, obrazky)}<w:sectPr><w:headerReference w:type="default" r:id="rIdHdr"/><w:footerReference w:type="default" r:id="rIdFtr"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${okraj}" w:right="964" w:bottom="${okraj}" w:left="964" w:header="0" w:footer="${pruhTw + 60}" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="19"/><w:szCs w:val="19"/><w:lang w:val="cs-CZ"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="252" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
  const zip = new PizZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdHdr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rIdFtr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>${obrazky.map((o) => `<Relationship Id="rIdFoto${o.n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/foto${o.n}.jpg"/>`).join("")}</Relationships>`);
  zip.file("word/document.xml", document);
  zip.file("word/styles.xml", styles);
  for (const o of obrazky) zip.file(`word/media/foto${o.n}.jpg`, dataUrlNaBajty(o.data));
  zip.file("word/header1.xml", header);
  zip.file("word/footer1.xml", footer);
  zip.file("word/_rels/header1.xml.rels", rel("zahlavi.png"));
  zip.file("word/_rels/footer1.xml.rels", rel("zapati.png"));
  zip.file("word/media/zahlavi.png", dataUrlNaBajty(graf.zahlavi));
  zip.file("word/media/zapati.png", dataUrlNaBajty(graf.zapati));
  return zip.generate({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

// Fotka z mobilu → zmenšený JPEG jako data URL (uloží se přímo k formuláři)
export async function fotkaNaData(file, maxDim = 1200) {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * k), hh = Math.round(bitmap.height * k);
  const c = document.createElement("canvas");
  c.width = w; c.height = hh;
  c.getContext("2d").drawImage(bitmap, 0, 0, w, hh);
  bitmap.close?.();
  return { data: c.toDataURL("image/jpeg", 0.72), w, h: hh };
}

// ── Stav vyplnění zprávy: co je hotové a co ještě chybí (modul Technické kontroly) ──
const vyplneno = (x) => x !== undefined && x !== null && String(x).trim() !== "" && x !== false;
export function stavKontroly(h) {
  if (!h) return { hotovo: 0, celkem: 1, chybi: ["Zpráva zatím není založená"] };
  const polozky = []; // [název, hotovo]
  const skupina = (nazev, seznam) => { const ok = seznam.filter(Boolean).length; polozky.push([nazev, ok, seznam.length]); };
  skupina("Základní údaje (datum, technik, přístroj, ozáření, teplota)", ["datum", "technik", "pristroj", "ozareni", "teplota"].map((k) => vyplneno(h[k])));
  const st = h.stringy || [];
  skupina("Měření stringů (Voc, Isc, polarita)", st.map((s) => vyplneno(s.vocMer) && vyplneno(s.iscMer) && s.polarita));
  skupina("Izolační odpor stringů", st.map((s) => vyplneno(s.izolU) && vyplneno(s.izolPlus) && vyplneno(s.izolMinus)));
  skupina("Odpojovač pole – kontrola funkce", [vyplneno(h.odpojovacFunkce)]);
  skupina("Výrobní čísla střídačů", (h.stridace || []).map((s) => vyplneno(s.sn)));
  skupina("Funkce střídačů", (h.stridace || []).map((s) => vyplneno(s.funguje)));
  if ((h.baterie || []).length) {
    skupina("Výrobní čísla baterií", h.baterie.map((b) => vyplneno(b.sn)));
    skupina("Baterie – SOH a BMS", h.baterie.map((b) => vyplneno(b.soh) && b.bms));
  }
  skupina("Spojitost PE – měřicí body", (h.body || []).map((b) => vyplneno(b.ohm)));
  skupina("Termokamera", [vyplneno(h.termo)]);
  skupina("Fotodokumentace", [(h.fotky || []).some((f) => f.data)]);
  skupina("Závěr", [vyplneno(h.zaver)]);
  const celkem = polozky.reduce((a, [, , n]) => a + n, 0) || 1;
  const hotovo = polozky.reduce((a, [, ok]) => a + ok, 0);
  const chybi = polozky.filter(([, ok, n]) => n > 0 && ok < n).map(([nazev, ok, n]) => (n > 1 ? `${nazev} (${ok}/${n})` : nazev));
  return { hotovo, celkem, chybi };
}
