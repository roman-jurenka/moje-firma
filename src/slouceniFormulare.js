// ─── Slučování vyplněného formuláře při souběžném zápisu ────────────────────
// Formulář může vyplňovat víc zařízení najednou (mobil, tablet, počítač) a
// data do něj zapisuje i Claude přímo do databáze. Při uložení se proto
// porovná stav při otevření (zaklad), lokální úpravy (moje) a aktuální stav
// v databázi (server): z lokálních hodnot se zapíše jen to, co se na tomto
// zařízení opravdu změnilo, ostatní zůstává podle databáze.
// Když stejné pole změnily obě strany, vyhraje zařízení, které ukládá.

const jeObjekt = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

export function stejne(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => stejne(x, b[i]));
  if (jeObjekt(a) && jeObjekt(b)) {
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && stejne(a[k], b[k]));
  }
  return false;
}

// Fotky a podobné seznamy: položky se poznají podle obsahu (data), přidané
// z obou stran se sečtou, smazané na kterékoli straně zmizí.
const klicPolozky = (x) => (jeObjekt(x) && typeof x.data === "string" ? x.data : null);

function sloucitSeznamPodleKlice(zaklad, moje, server) {
  const kz = new Set(zaklad.map(klicPolozky));
  const km = new Map(moje.map((x) => [klicPolozky(x), x]));
  const ks = new Map(server.map((x) => [klicPolozky(x), x]));
  const vysledek = [];
  // pořadí podle serveru, pak nové lokální
  for (const [k, s] of ks) {
    if (km.has(k)) vysledek.push(sloucit(zaklad.find((x) => klicPolozky(x) === k), km.get(k), s));
    else if (!kz.has(k)) vysledek.push(s); // přidané jinde
    // jinak: smazané na tomto zařízení
  }
  for (const [k, m] of km) if (!ks.has(k) && !kz.has(k)) vysledek.push(m); // přidané tady
  return vysledek;
}

function sloucitSeznam(zaklad, moje, server) {
  const z = Array.isArray(zaklad) ? zaklad : [];
  if ([...z, ...moje, ...server].length && [...z, ...moje, ...server].every((x) => klicPolozky(x) !== null)) {
    return sloucitSeznamPodleKlice(z, moje, server);
  }
  // Řádky (stringy, střídače, měřicí body…): po indexech. Když na tomto
  // zařízení řádky ubyly, platí lokální seznam (smazání je záměr).
  if (moje.length < z.length) return moje;
  const n = Math.max(moje.length, server.length);
  const vysledek = [];
  for (let i = 0; i < n; i++) {
    if (i >= moje.length) vysledek.push(server[i]);
    else if (i >= server.length) vysledek.push(moje[i]);
    else vysledek.push(sloucit(z[i], moje[i], server[i]));
  }
  return vysledek;
}

export function sloucit(zaklad, moje, server) {
  if (server === undefined) return moje;
  if (stejne(moje, zaklad)) return server; // tady beze změny → platí databáze
  if (stejne(server, zaklad) || stejne(server, moje)) return moje; // změna jen tady
  if (Array.isArray(moje) && Array.isArray(server)) return sloucitSeznam(zaklad, moje, server);
  if (jeObjekt(moje) && jeObjekt(server)) {
    const z = jeObjekt(zaklad) ? zaklad : {};
    const vysledek = {};
    for (const k of new Set([...Object.keys(server), ...Object.keys(moje)])) {
      if (!(k in moje)) { if (!(k in z)) vysledek[k] = server[k]; continue; } // smazané tady
      vysledek[k] = sloucit(z[k], moje[k], server[k]);
    }
    return vysledek;
  }
  return moje; // obě strany změnily totéž pole → vyhrává ukládající zařízení
}
