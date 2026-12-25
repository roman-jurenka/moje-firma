// Čisté funkce pro obrazovku Elektrárny (Elektrarny.jsx).
import { barvy } from "./ui.js";

// Účet → část názvu tokenu SOLAX_TOKEN_<ÚČET>: jen velká písmena bez diakritiky, číslice a podtržítko.
export const klicUctu = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "");

// „SN název“ na řádku → [{ sn, nazev }]. Řádek bez čísla modulu se vynechá, opakované číslo se bere jednou.
export function radkyModulu(text) {
  const vysl = new Map();
  for (const r of String(text || "").split(/\r?\n/)) {
    const m = r.trim().match(/^([A-Za-z0-9]{8,24})(?:[\s;,|–-]+(.*))?$/);
    if (m && /\d/.test(m[1]) && !vysl.has(m[1].toUpperCase())) vysl.set(m[1].toUpperCase(), { sn: m[1].toUpperCase(), nazev: (m[2] || "").trim() });
  }
  return [...vysl.values()];
}

const STAVY = {
  porucha: { text: "Porucha", barva: barvy.chyba, problem: true, poradi: 0 },
  nekomunikuje: { text: "Nekomunikuje", barva: barvy.varovani, problem: true, poradi: 1 },
  nevyrabi: { text: "Nevyrábí", barva: barvy.varovani, problem: true, poradi: 2 },
  chyba_api: { text: "Kontrola neproběhla", barva: barvy.neutralni, problem: true, poradi: 3 },
  ok: { text: "V pořádku", barva: barvy.uspech, problem: false, poradi: 5 },
};
export const stavElektrarny = (r) => (!r.hlidat ? { text: "Nehlídá se", barva: barvy.neutralni, problem: false, poradi: 6 }
  : STAVY[r.posledni_stav] || { text: "Čeká na první kontrolu", barva: barvy.neutralni, problem: false, poradi: 4 });
