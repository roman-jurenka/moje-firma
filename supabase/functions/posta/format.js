// ─── Jednoduché formátování textu e-mailu (sdílí edge funkce posta i appka) ───
// Text zůstává čitelný a jde upravit v obyčejném poli; při odeslání se převede na HTML.
//   **tučně**        ~~přeškrtnuté~~
//   !!červeně tučně!!  (zdůraznění slevy)
//   ++větší tučně++    (cena po slevě v rámečku)
//   řádky začínající „• “ nebo „- “ → odrážky
//   [[rámeček]] … [[/rámeček]] → barevný rámeček (tabulka, aby barvy vydržely v poště)

const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const CERVENA = "#c0392b";
const RAMECEK_ZAC = /^\s*\[\[r[aá]me[cč]ek\]\]\s*$/i;
const RAMECEK_KON = /^\s*\[\[\/r[aá]me[cč]ek\]\]\s*$/i;
const ODRAZKA = /^\s*[•\-–]\s+/;

export const maFormatovani = (text) => /\*\*[^*\n]+\*\*|!![^!\n]+!!|~~[^~\n]+~~|\+\+[^+\n]+\+\+|\[\[r[aá]me[cč]ek\]\]/i.test(String(text || ""));

function radekHtml(r, velkyNadpis = false) {
  let h = esc(r);
  h = h.replace(/!!([^!\n]+)!!/g, (_, x) => `<span style="color:${CERVENA};${velkyNadpis ? "font-size:18px;" : ""}"><strong>${x}</strong></span>`);
  h = h.replace(/\+\+([^+\n]+)\+\+/g, '<span style="font-size:16px;"><strong>$1</strong></span>');
  h = h.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  h = h.replace(/~~([^~\n]+)~~/g, '<span style="text-decoration:line-through;">$1</span>');
  return h;
}

// Text → HTML těla e-mailu (bez obalu a podpisu).
export function textNaHtml(text) {
  const radky = String(text ?? "").replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  while (i < radky.length) {
    const r = radky[i];
    if (RAMECEK_ZAC.test(r)) {
      const obsah = [];
      i++;
      while (i < radky.length && !RAMECEK_KON.test(radky[i])) obsah.push(radky[i++]);
      i++; // konec rámečku
      const vnitrek = obsah.filter((x) => x.trim()).map((x, j) => radekHtml(x, j === 0 && /^\s*!!.*!!\s*$/.test(x))).join("<br />");
      out.push(`<table style="border-collapse:collapse;margin:8px 0;" cellpadding="0" cellspacing="0"><tbody><tr><td style="background-color:#fff4e5;border-left:5px solid #e8710a;padding:12px 16px;">${vnitrek}</td></tr></tbody></table>`);
      continue;
    }
    if (ODRAZKA.test(r)) {
      const body = [];
      while (i < radky.length && ODRAZKA.test(radky[i])) body.push(radky[i++].replace(ODRAZKA, ""));
      out.push(`<ul style="margin:4px 0 12px 0;padding-left:22px;">${body.map((b) => `<li style="margin:2px 0;">${radekHtml(b)}</li>`).join("")}</ul>`);
      continue;
    }
    out.push(r.trim() ? `${radekHtml(r)}<br />` : "<br />");
    i++;
  }
  // za seznamem a rámečkem není potřeba prázdný řádek navíc
  return out.join("").replace(/(<\/ul>|<\/table>)<br \/>/g, "$1").replace(/<br \/>(<ul|<table)/g, "$1");
}

// Text pro textovou verzi e-mailu (bez značek).
export function textBezZnacek(text) {
  return String(text ?? "")
    .split("\n").filter((r) => !RAMECEK_ZAC.test(r) && !RAMECEK_KON.test(r)).join("\n")
    .replace(/!!([^!\n]+)!!/g, "$1").replace(/\+\+([^+\n]+)\+\+/g, "$1")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/~~([^~\n]+)~~/g, "$1");
}
