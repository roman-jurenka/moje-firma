// ─── Další střechy v kalkulaci FVE ──────────────────────────────────────────
// Hlavní střecha zůstává v cfg.panel a cfg.konstrukce. Každá další má vlastní
// panely a konstrukci: cfg.dalsiStrechy = [{ id, nazev, panel, konstrukce }].
// Panely a konstrukci ze všech střech čti přes tyhle funkce, ať se na další
// střechu nezapomene (nabídka, smlouva, materiál, specifikace, porovnání).
const ks = (x) => Number(x?.qty) || 0;
const realna = (x) => ks(x) > 0 && !!x?.name && !/^bez\b/i.test(String(x.name).trim());
const wpZNazvu = (nazev) => Number(String(nazev || "").match(/(\d{3})\s*w/i)?.[1]) || 0;

export const dalsiStrechy = (fve) => (Array.isArray(fve?.dalsiStrechy) ? fve.dalsiStrechy.filter(Boolean) : []);

// „střecha 2“, nebo vlastní název („garáž“)
export const nazevStrechy = (strecha, i) => String(strecha?.nazev || "").trim() || `střecha ${i + 2}`;

// Panely („panel“) nebo konstrukce („konstrukce“) ze všech střech; stejný typ sečtený.
export function zeVsechStrech(fve, druh) {
  const out = [];
  [fve?.[druh], ...dalsiStrechy(fve).map((s) => s[druh])].filter(realna).forEach((x) => {
    const stejna = out.find((y) => y.name === x.name);
    if (stejna) stejna.qty += ks(x);
    else out.push({ name: x.name, qty: ks(x) });
  });
  return out;
}

export const pocetPanelu = (fve) => zeVsechStrech(fve, "panel").reduce((s, x) => s + x.qty, 0);

// Výkon v kWp podle Wp v názvu panelu („AIKO 490 Wp“); 0 = z názvů to nejde poznat.
export const kwpZNazvu = (fve) => zeVsechStrech(fve, "panel").reduce((s, x) => s + x.qty * wpZNazvu(x.name), 0) / 1000;

// Nová střecha: stejné panely a konstrukce jako na hlavní, počet doplní obchodník.
export const novaStrecha = (fve) => ({
  id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  nazev: "",
  panel: { name: fve?.panel?.name || "", qty: "", ...(fve?.panel?.cenaKs ? { cenaKs: fve.panel.cenaKs } : {}) },
  konstrukce: { name: fve?.konstrukce?.name || "", qty: "", ...(fve?.konstrukce?.cenaKs ? { cenaKs: fve.konstrukce.cenaKs } : {}) },
});

// Změna panelu / konstrukce na další střeše. Konstrukce se počítá na panel,
// takže jde s počtem panelů, dokud ji někdo nepřepíše na jiné číslo.
export const zmenStrechu = (strecha, druh, patch) => ({
  ...strecha,
  [druh]: { ...strecha[druh], ...patch },
  ...(druh === "panel" && "qty" in patch && String(strecha.konstrukce?.qty ?? "") === String(strecha.panel?.qty ?? "")
    ? { konstrukce: { ...strecha.konstrukce, qty: patch.qty } } : {}),
});
