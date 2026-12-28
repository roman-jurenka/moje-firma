// ─── Připomínky k zakázkám: stavy, typy a popisy ─────────────────────────────
export const TYPY_PRIPOMINEK = [
  { id: "smlouva", nazev: "Změna smlouvy" },
  { id: "nabidka", nazev: "Změna nabídky" },
  { id: "termin", nazev: "Termín" },
  { id: "jine", nazev: "Jiný požadavek" },
];
export const STAVY_PRIPOMINEK = {
  nova: { nazev: "Čeká na zpracování", barva: "#475569" },
  ke_schvaleni: { nazev: "Ke schválení", barva: "#b45309" },
  vraceno: { nazev: "Vráceno k úpravě", barva: "#7c3aed" },
  doplnit: { nazev: "Chybí údaj", barva: "#b42318" },
  schvaleno: { nazev: "Schváleno", barva: "#1e7a3c" },
  zamitnuto: { nazev: "Zamítnuto", barva: "#64748b" },
};
export const uzavrena = (p) => ["schvaleno", "zamitnuto"].includes(p.stav);

// Souhrn otevřených připomínek na řádek vlastností zakázky.
export function popisPripominek(otevrene) {
  if (!otevrene.length) return "žádné otevřené";
  const pocet = (stav) => otevrene.filter((p) => p.stav === stav).length;
  return [[pocet("ke_schvaleni"), "ke schválení"], [pocet("doplnit"), "chybí údaj"], [pocet("nova") + pocet("vraceno"), "čeká na zpracování"]]
    .filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(" · ");
}
