// ─── Pravidla mezi kroky pro Chod aplikace ───────────────────────────────────
// Kontroly se zjišťují ze stejné funkce, která posun hlídá v Průběhu
// (kontrolyZakazky): pustí se na prázdnou zakázku a vypíše se, co jí vadí.
// Co se děje při posunu samotném, odpovídá posunDal / presun v Prubeh.jsx.
import { FAZE, nazevFaze, pravidlo, sekceById, ukolyPro } from "./prubehFaze.js";
import { kontrolyZakazky, MIN_FOTEK } from "./prubehKontroly.js";

// Upozornění, která závisí na konkrétních datech, takže na prázdné zakázce nevyjdou.
const NAVIC = {
  obhlidka: () => [`Z obhlídky jsou méně než ${MIN_FOTEK["Obhlídka"]} fotky.`],
  jednani: () => ["Zákazník nabídku zamítl. Pak je potřeba ji upravit, nebo zakázku označit jako prohranou."],
  smlouva: () => ["Smlouva je vygenerovaná, ale podepsaná ještě není nahraná."],
  montaz: (f, typ) => (ukolyPro(f, typ).some((u) => u.fotky === "Po montáži") ? [`Hotové dílo má méně než ${MIN_FOTEK["Po montáži"]} fotek.`] : []),
  vyuctovani: () => ["Není vyfakturovaná celá cena zakázky.", "Zakázka nemá cenu, takže to nejde ověřit."],
  archiv: () => ["Některá faktura zakázky není zaplacená."],
};
const BLOKUJE_NAVIC = new Set(["jednani"]);

const kontrolyKroku = (f, typ) => {
  const jine = FAZE.filter((x) => x.id !== f.id).map((x) => x.id); // kontroly ostatních kroků sem nepatří
  const z = { typ, faze: f.id, preskocene: jine };
  return [null, { status: "Návrh", data: {} }].flatMap((quote) => kontrolyZakazky(z, { quote, fotky: [], zakaznik: null }))
    .filter((x) => x.uroven !== "ok");
};
const texty = (a) => [...new Set(a)];

// kroky = kroky daného typu zakázky v pořadí; f = krok, ze kterého se odchází.
export function pravidlaPosunu(kroky, f, typ) {
  const n = (x) => nazevFaze(x, typ);
  const v = (sekce) => kroky.filter((x) => x.sekce === sekce);
  const vRade = kroky.slice(kroky.indexOf(f) + 1).find((x) => x.sekce === f.sekce);
  const uz = v("uz")[0], maRe = v("re").length > 0;
  let kam, cile = [], poPosunu = [];
  if (vRade) { kam = n(vRade); cile = [vRade]; }
  else if (f.sekce === "ob") {
    cile = [v("bo")[0], v("re")[0]].filter(Boolean);
    kam = cile.map(n).join(" a ");
    poPosunu = ["Založí zakázku v Ekonomice zakázek a přidělí jí číslo, pokud ho ještě nemá.", ...(cile.length > 1 ? ["Back office a realizace od té chvíle běží souběžně, každé má svůj krok, termín a člověka."] : [])];
  } else if (f.sekce === "bo") {
    kam = uz ? n(uz) : "uzavření"; cile = uz ? [uz] : [];
    if (maRe) poPosunu = ["Příprava je hotová a back office čeká, až skončí realizace.", `Pokud už realizace skončila, pokračuje se rovnou krokem ${kam}.`];
  } else if (f.sekce === "re") {
    kam = uz ? n(uz) : "uzavření"; cile = uz ? [uz] : [];
    poPosunu = ["Zapíše datum předání, od kterého běží záruka, pokud ještě není vyplněné.", "Když má back office hotovou přípravu, přejde na něj zakázka k uzavření. Jinak nejdřív dokončí přípravu."];
  } else { kam = "zakázka uzavřená"; poPosunu = ["Zakázka se uzavře a přesune do archivu.", "V Ekonomice zakázek dostane stav Fakturována."]; }

  const nalezy = kontrolyKroku(f, typ), navic = NAVIC[f.id]?.(f, typ) || [];
  const blokuje = texty([...nalezy.filter((x) => x.blokuje).map((x) => x.text), ...(BLOKUJE_NAVIC.has(f.id) ? navic : [])]);
  const upozorni = texty([...nalezy.filter((x) => !x.blokuje).map((x) => x.text), ...(BLOKUJE_NAVIC.has(f.id) ? [] : navic)]);

  if (vRade?.id === "montaz" && v("bo").some((x) => x.id === "zaloha")) upozorni.push("Záloha ještě není zaplacená.");

  if (cile.length) {
    for (const c of cile) {
      if (pravidlo(c, typ) === "o") poPosunu.push(`Zeptá se, jestli je krok ${n(c)} u této zakázky potřeba. Když ne, přeskočí ho.`);
    }
    poPosunu.push(`Nastaví termín podle běžné doby: ${cile.map((c) => `${n(c)} ${c.dny} ${c.dny === 1 ? "den" : c.dny < 5 ? "dny" : "dní"}`).join(", ")}.`);
    poPosunu.push(`Pošle oznámení tomu, kdo je na řadě (${texty(cile.map((c) => sekceById[c.sekce].nazev.split(" · ")[0])).join(", ")}), pokud je u zakázky určený a není to ten, kdo ji posunul.`);
  }
  poPosunu.push("Posun zapíše do historie zakázky.");

  const vyjimky = ["Krok jde přeskočit tlačítkem „Přeskočit krok“. Je nutné napsat důvod, který se uloží do historie."];
  if (["poptavka", "obhlidka", "nabidka", "jednani"].includes(f.id)) vyjimky.push("Rychlá tlačítka v Leadech a zakázkách posunou zakázku i bez těchto kontrol.");
  return { nazev: `${n(f)} → ${kam}`, mezikroky: ukolyPro(f, typ), blokuje, upozorni, poPosunu, vyjimky };
}
