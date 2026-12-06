// ─── Jednotné hlášky místo systémového alert() ─────────────────────────────
// Appka má přes 200 volání alert(). V mobilní appce i v prohlížeči vyskočí
// šedé systémové okno, které vypadá v každém prohlížeči jinak a blokuje
// celou obrazovku. Tady se alert() jednou globálně přesměruje na hlášku
// v barvách appky: nahoře pod lištou (dole zakrývala Uložit ve formulářích), sama zmizí, chyby zůstanou
// déle a zavřou se klepnutím. Volání alert() v modulech se měnit nemusí.
//
// confirm() zůstává systémový: kód na něj čeká synchronně (if (!confirm())
// return), takže ho nejde nahradit bez úpravy každého místa zvlášť.

const CHYBA = /nepoda|chyb|error|selhal|nelze|nejde|neplatn|není možné|failed/i;
const MAX_NAJEDNOU = 3;

let kontejner = null;

function zajistitKontejner() {
  if (kontejner && document.body.contains(kontejner)) return kontejner;
  kontejner = document.createElement("div");
  kontejner.className = "hlasky";
  kontejner.setAttribute("role", "status");
  kontejner.setAttribute("aria-live", "polite");
  document.body.appendChild(kontejner);
  return kontejner;
}

export function hlaska(zprava, { typ } = {}) {
  const text = zprava == null ? "" : String(zprava);
  if (!text.trim()) return;
  const druh = typ || (CHYBA.test(text) ? "chyba" : "info");
  const k = zajistitKontejner();
  while (k.children.length >= MAX_NAJEDNOU) k.firstChild.remove();

  const el = document.createElement("div");
  el.className = `hlaska hlaska-${druh}`;
  el.setAttribute("role", druh === "chyba" ? "alert" : "status");
  const ikona = document.createElement("i");
  ikona.className = `ti ${druh === "chyba" ? "ti-alert-triangle" : "ti-info-circle"}`;
  ikona.setAttribute("aria-hidden", "true");
  const obsah = document.createElement("div");
  obsah.className = "hlaska-text";
  obsah.textContent = text;
  const zavrit = document.createElement("button");
  zavrit.type = "button";
  zavrit.className = "hlaska-zavrit";
  zavrit.setAttribute("aria-label", "Zavřít hlášku");
  zavrit.textContent = "×";
  el.append(ikona, obsah, zavrit);

  const pryc = () => {
    if (!el.isConnected) return;
    el.classList.add("hlaska-odchod");
    setTimeout(() => el.remove(), 200);
  };
  el.addEventListener("click", pryc);
  k.appendChild(el);
  // Chyba se musí dát v klidu přečíst; delší text zůstane déle.
  const doba = druh === "chyba" ? 12000 : Math.min(8000, 3500 + text.length * 40);
  setTimeout(pryc, doba);
}

export function spustitHlasky() {
  if (typeof window === "undefined" || window.__hlaskySpusteny) return;
  window.__hlaskySpusteny = true;
  window.alert = (zprava) => hlaska(zprava);
}
