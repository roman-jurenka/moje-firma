// Poptávka z formuláře jurenkaelektro.cz (Ninja Forms) dorazí do Pošty jako e-mail „Dorazila nová zpráva!“
// s tabulkou popisek | hodnota. Tady se z tabulky stanou údaje poptávky. Čisté funkce kvůli testům.

export const PREDMET = "Dorazila nová zpráva!";

const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'", "#039": "'" };
const text = (h) => String(h || "")
  .replace(/<br\s*\/?>\s*/gi, "\n").replace(/<[^>]+>/g, "")
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (cely, k) => {
    if (ENTITY[k.toLowerCase()]) return ENTITY[k.toLowerCase()];
    const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : /^#\d/.test(k) ? parseInt(k.slice(1), 10) : NaN;
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : cely;
  }).trim();

// Je to opravdu e-mail z formuláře? Na adresu odesílatele se nespoléháme, tu určuje poštovní doplněk webu.
export const jeFormular = (m) => String(m?.predmet || "").trim() === PREDMET
  && /@jurenkaelektro\.cz>?$/i.test(String(m?.message_id || "").trim())
  && /<td[^>]*>\s*Telefon/i.test(String(m?.html || ""));

export function zFormulare(html) {
  const pole = {};
  for (const [, k, v] of String(html || "").matchAll(/<tr>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi)) {
    pole[text(k).replace(/[.:\s]+$/, "").toLowerCase()] = text(v);
  }
  const h = (...klice) => klice.map((k) => pole[k]).find(Boolean) || "";
  return {
    jmeno: h("jméno a příjmení") || [h("jméno"), h("příjmení")].filter(Boolean).join(" "),
    predvolba: (h("předvolba").match(/\+\d{1,3}/) || ["+420"])[0],
    telefon: h("telefon", "telefonní číslo"),
    email: h("e-mail", "email").toLowerCase(),
    adresa: [h("adresa instalace"), h("psč")].filter(Boolean).join(", "),
    poznamka: h("doplňující zpráva", "zpráva"),
  };
}
