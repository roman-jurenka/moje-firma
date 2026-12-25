// Čisté funkce pro obrazovku Elektrárny (Elektrarny.jsx).
import { barvy } from "./ui.js";

// Účet → část názvu tokenu SOLAX_CLIENT_ID_<ÚČET>: jen velká písmena bez diakritiky, číslice a podtržítko.
export const klicUctu = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");

const POPIS_CASU = { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" };
export const casTestu = (d) => (d ? new Date(d).toLocaleString("cs-CZ", POPIS_CASU) : "zatím neproběhl");

// Chyby posledního testu k vypsání: konkrétní chyba s kódem a střídačem, kdy vznikla a kdy ji test poprvé našel.
export const vypisChyb = (r) => (r.posledni_stav === "ok" ? [] : r.posledni_detail?.chyby || (r.posledni_detail?.text ? [{ text: r.posledni_detail.text }] : [])).map((c) => ({
  text: c.text + (c.kod ? ` (kód ${c.kod})` : ""), stridac: c.sn || "",
  vznik: c.cas ? casTestu(c.cas) + (c.casPopis ? ` (${c.casPopis})` : "") : c.casText ? c.casText.replace(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d:\d\d).*$/, (_, y, m, d, h) => `${+d}. ${+m}. ${y} ${h}`) : "SolaX čas neuvádí",
  zjisteno: c.zjisteno ? casTestu(c.zjisteno) : "",
}));

// Hodnocení testu: OK = vše v pořádku, FAIL = chyba na elektrárně. Když test neproběhl
// (chybí klíče, SolaX neodpovídá) nebo je výsledek starý, není to ani jedno: NEOVĚŘENO.
const CHYBY = { porucha: ["Porucha", 0], nekomunikuje: ["Nekomunikuje", 1], vystraha: ["Výstraha", 2], nevyrabi: ["Nevyrábí", 3] };
const STARE_MS = 36 * 3600_000;
const neovereno = (popis, problem, poradi) => ({ text: "NEOVĚŘENO", popis, barva: barvy.neutralni, problem, poradi });

export function stavElektrarny(r, ted = Date.now()) {
  if (!r.hlidat) return { text: "NEHLÍDÁ SE", popis: "", barva: barvy.neutralni, problem: false, poradi: 7 };
  if (!r.posledni_stav || !r.posledni_kontrola) return neovereno("Čeká na první kontrolu", false, 5);
  if (r.posledni_stav === "chyba_api") return neovereno("Test neproběhl", true, 4);
  if (ted - new Date(r.posledni_kontrola).getTime() > STARE_MS) return neovereno("Poslední test je starší než den a půl", true, 4);
  const chyba = CHYBY[r.posledni_stav];
  if (chyba) return { text: "FAIL", popis: chyba[0], barva: barvy.chyba, problem: true, poradi: chyba[1] };
  return { text: "OK", popis: r.posledni_detail?.vystrahy_nacteny === false ? "V pořádku, výstrahy ze SolaXu se ale nepodařilo načíst" : "Vše v pořádku", barva: barvy.uspech, problem: false, poradi: 6 };
}
