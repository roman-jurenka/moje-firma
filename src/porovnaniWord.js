// Porovnání variant jako dokument Wordu (.docx) se záhlavím a zápatím firmy na každé straně.
// Skládá se přímo (PizZip), protože starší „HTML uložené jako .doc“ neumí obrázky ani záhlaví.
import PizZip from "pizzip";
import { FIRMA_ZAPATI, FIRMA_WEB } from "./nabidkaTisk.js";

const x = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const MM = 36000;               // 1 mm v jednotkách obrázků (EMU)
const tw = (mm) => Math.round(mm * 56.6929); // 1 mm ve dvacetinách bodu
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const text = (t, { tucne, velikost = 10, barva = "1A1A1A" } = {}) =>
  `<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${tucne ? "<w:b/>" : ""}<w:color w:val="${barva}"/><w:sz w:val="${velikost * 2}"/></w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
const odstavec = (obsah, { za = 0, vlastnosti = "" } = {}) => `<w:p><w:pPr>${vlastnosti}<w:spacing w:before="0" w:after="${za}"/></w:pPr>${obsah}</w:p>`;

// Obrázek přes celou šířku stránky za textem; y = vzdálenost od horního okraje v mm
const obrazek = (id, y, vyska, orez = "") => `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${id}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${Math.round(y * MM)}</wp:posOffset></wp:positionV><wp:extent cx="${210 * MM}" cy="${Math.round(vyska * MM)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="Obrázek ${id}" descr="Jurenka Elektro"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="Obrázek ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/>${orez}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${210 * MM}" cy="${Math.round(vyska * MM)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;

async function nactiObrazek(cesta) {
  const r = await fetch(cesta);
  if (!r.ok) throw new Error(`Nepodařilo se načíst obrázek ${cesta}.`);
  return r.arrayBuffer();
}

/** @param {{ nadpis, podnadpis, sloupce: {nazev, cislo}[], radky: {label, hodnoty, druh, lisi}[], poznamka }} p */
export async function porovnaniDocx(p) {
  const [hlavicka, paticka] = await Promise.all([nactiObrazek("/nabidka/hlavicka.png"), nactiObrazek("/nabidka/paticka.png")]);
  const n = p.sloupce.length, sirkaL = n > 3 ? 32 : 40, sirka = (180 - sirkaL) / n, pismo = n > 3 ? 8.5 : 10;
  const bunka = (obsah, sir, { pozadi, horni } = {}) => `<w:tc><w:tcPr><w:tcW w:w="${tw(sir)}" w:type="dxa"/>${horni ? '<w:tcBorders><w:top w:val="single" w:sz="12" w:space="0" w:color="16324F"/></w:tcBorders>' : ""}${pozadi ? `<w:shd w:val="clear" w:color="auto" w:fill="${pozadi}"/>` : ""}</w:tcPr>${obsah}</w:tc>`;
  const radek = (bunky, hlava) => `<w:tr><w:trPr><w:cantSplit/>${hlava ? "<w:tblHeader/>" : ""}</w:trPr>${bunky}</w:tr>`;
  const tabulka = `<w:tbl><w:tblPr><w:tblW w:w="${tw(180)}" w:type="dxa"/><w:tblBorders><w:bottom w:val="single" w:sz="4" w:space="0" w:color="D9E2EC"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="D9E2EC"/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${tw(sirkaL)}"/>${p.sloupce.map(() => `<w:gridCol w:w="${tw(sirka)}"/>`).join("")}</w:tblGrid>`
    + radek(bunka(odstavec(""), sirkaL, { pozadi: "16324F" }) + p.sloupce.map((s) => bunka(odstavec(text(s.nazev, { tucne: true, velikost: 11, barva: "FFFFFF" })) + (s.cislo ? odstavec(text(s.cislo, { velikost: 8, barva: "D7E3EE" })) : ""), sirka, { pozadi: "16324F" })).join(""), true)
    + p.radky.map((r) => {
      const v = { pozadi: r.lisi ? "FFF8E6" : r.druh ? "F4F8FC" : "", horni: r.prvniCena };
      return radek(bunka(odstavec(text(r.label, { tucne: true, velikost: pismo, barva: "5B6472" })), sirkaL, v)
        + r.hodnoty.map((h) => bunka(odstavec(text(h, { tucne: !!r.druh || r.lisi, velikost: r.druh === "cenaS" ? pismo + 2 : pismo, barva: r.druh ? "16324F" : "1A1A1A" })), sirka, v)).join(""));
    }).join("") + "</w:tbl>";
  const dokument = `${XML}<w:document ${NS}><w:body>`
    + odstavec(text("POROVNÁNÍ VARIANT", { tucne: true, velikost: 9, barva: "B9690F" }), { za: 40 })
    + odstavec(text(p.nadpis, { tucne: true, velikost: 19, barva: "16324F" }), { za: 60 })
    + odstavec(text(p.podnadpis, { velikost: 9.5, barva: "5B6472" }), { za: 200 })
    + tabulka + odstavec(text(p.poznamka, { velikost: 8.5, barva: "5B6472" }), { vlastnosti: "" }).replace('w:before="0"', 'w:before="160"')
    + `<w:sectPr><w:headerReference w:type="default" r:id="rId1"/><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="${tw(210)}" w:h="${tw(297)}"/><w:pgMar w:top="${tw(44)}" w:right="${tw(15)}" w:bottom="${tw(28)}" w:left="${tw(15)}" w:header="${tw(5)}" w:footer="${tw(3)}" w:gutter="0"/></w:sectPr></w:body></w:document>`;

  const zapati = FIRMA_ZAPATI.map((r, i) => odstavec(text(r, { tucne: i === 0, velikost: 8, barva: "FFFFFF" }) + (i === 0 ? `<w:r><w:tab/></w:r>${text(FIRMA_WEB, { tucne: true, velikost: 8, barva: "FFFFFF" })}` : ""),
    { vlastnosti: `<w:tabs><w:tab w:val="right" w:pos="${tw(180)}"/></w:tabs>` })).join("").replace("</w:pPr>", `</w:pPr>${obrazek(2, 275, 22, '<a:srcRect t="18600" b="18600"/>')}`);
  const vztah = (id, typ, cil) => `<Relationship Id="${id}" Type="${REL}/${typ}" Target="${cil}"/>`;
  const vztahy = (r) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${r}</Relationships>`;

  const zip = new PizZip();
  const CT = "application/vnd.openxmlformats-officedocument.wordprocessingml";
  zip.file("[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="${CT}.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="${CT}.header+xml"/><Override PartName="/word/footer1.xml" ContentType="${CT}.footer+xml"/></Types>`);
  zip.file("_rels/.rels", vztahy(vztah("rId1", "officeDocument", "word/document.xml")));
  zip.file("word/document.xml", dokument);
  zip.file("word/_rels/document.xml.rels", vztahy(vztah("rId1", "header", "header1.xml") + vztah("rId2", "footer", "footer1.xml")));
  zip.file("word/header1.xml", `${XML}<w:hdr ${NS}>${odstavec(obrazek(1, 0, 210 * 460 / 2481))}</w:hdr>`);
  zip.file("word/_rels/header1.xml.rels", vztahy(vztah("rId1", "image", "media/hlavicka.png")));
  zip.file("word/footer1.xml", `${XML}<w:ftr ${NS}>${zapati}</w:ftr>`);
  zip.file("word/_rels/footer1.xml.rels", vztahy(vztah("rId1", "image", "media/paticka.png")));
  zip.file("word/media/hlavicka.png", hlavicka);
  zip.file("word/media/paticka.png", paticka);
  return zip.generate({ type: "blob", mimeType: `${CT}.document`, compression: "DEFLATE" });
}
