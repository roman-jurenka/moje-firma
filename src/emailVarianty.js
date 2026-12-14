// ─── E-mail s více variantami nabídky ───────────────────────────────────────
// Zákazník dostane jeden e-mail: ceny variant pod sebou a hned za nimi v čem se
// liší. Rozdíly se berou z hotových nabídek (stejná data jako v PDF), nic se nepíše ručně.
import { TELEFON_JE, rozpoznatJmeno, adresaDoVety, terminSlevyNabidky, coNabidnout } from "./emailNabidkyJE.js";

const fmtKc = (n) => `${Math.round(Number(n) || 0).toLocaleString("cs-CZ")} Kč`;
const fmtCislo = (n) => Number(n || 0).toLocaleString("cs-CZ", { maximumFractionDigits: 2 });
const fmtDatum = (d) => `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
const FVE = ["FVE", "FVO", "FVR"];
const CHYBI = "není součástí";
const seznam = (p) => (p.length < 2 ? p.join("") : `${p.slice(0, -1).join(", ")} a ${p[p.length - 1]}`);
const stejne = (p) => new Set(p).size <= 1;
const podleVerze = (v) => [...v].sort((a, b) => a.verze - b.verze);
// „ve 2 variantách“, „v 5 variantách“
const veVariantach = (n) => `${n >= 2 && n <= 4 ? "ve" : "v"} ${n} variantách`;

// „varianta 1 – A; varianty 2 a 3 – B“ (stejné hodnoty se spojí)
function poVariantach(varianty, hodnoty) {
  const skupiny = [];
  hodnoty.forEach((h, i) => {
    const s = skupiny.find((x) => x.h === h);
    if (s) s.cisla.push(varianty[i].verze); else skupiny.push({ h, cisla: [varianty[i].verze] });
  });
  return skupiny.map((s) => `${s.cisla.length > 1 ? "varianty" : "varianta"} ${seznam(s.cisla)} – ${s.h}`).join("; ");
}

// Řádky sestavy jedné nabídky: { "Baterie": "2× Force H3…" }; víc střech se spojí do jednoho řádku.
export function sestava(v) {
  const out = new Map();
  for (const r of v.specRadky || []) {
    const hodnota = String(r.hodnota || "").trim(), ks = String(r.ks ?? "").trim();
    if (/^Cena|roční výnos|výkon FVE/i.test(r.label) || hodnota === "[doplnit]" || (!hodnota && !ks) || (ks !== "" && Number(ks) === 0)) continue;
    const druh = /konstrukc/i.test(r.label) ? "Konstrukce" : /panel/i.test(r.label) ? "Panely" : r.label;
    const text = [ks && (Number(ks) !== 1 || !hodnota) ? (hodnota ? `${ks}×` : ks) : "", hodnota].filter(Boolean).join(" ");
    out.set(druh, out.has(druh) ? `${out.get(druh)} + ${text}` : text);
  }
  if (v.zalohaOkruhy) out.set("Co běží při výpadku sítě", v.zalohaOkruhy);
  if (!FVE.includes(v.typ)) {
    for (const u of v.ukony || []) {
      const nazev = String(u.nazev || "").trim();
      if (nazev) out.set(nazev, Number(u.cena) ? `${fmtKc(u.cena)} bez DPH` : "je součástí");
    }
  }
  return out;
}

const cenaPoDotaci = (v) => v.cenaSDph - (v.dotaceKc || 0);

/** Rozdíly a společné vlastnosti variant (seřazených podle čísla). */
export function porovnejVarianty(varianty) {
  const rozdily = [], spolecne = [];
  const pridat = (nazev, hodnoty) => {
    const h = hodnoty.map((x) => x || CHYBI);
    if (h.every((x) => x === CHYBI)) return;
    if (stejne(h)) spolecne.push(`${nazev}: ${h[0]}`);
    else rozdily.push(`**${nazev}:** ${poVariantach(varianty, h)}`);
  };
  pridat("Výkon", varianty.map((v) => (v.vykonKwp > 0 ? `${v.typ === "FVR" ? "+" : ""}${fmtCislo(v.vykonKwp)} kWp` : "")));
  const sestavy = varianty.map(sestava);
  for (const druh of new Set(sestavy.flatMap((s) => [...s.keys()]))) pridat(druh, sestavy.map((s) => s.get(druh)));
  pridat("Roční výroba", varianty.map((v) => (v.rocniVyroba ? `přibližně ${v.rocniVyroba}` : "")));

  // rozdíl v záloze při výpadku už je v sestavě, podruhé ho nevypisovat
  const maZalohu = rozdily.some((r) => /back.?up|záložní|výpadku/i.test(r));
  const navic = (klic, nazev) => {
    const vsude = (varianty[0][klic] || []).filter((x) => varianty.every((v) => (v[klic] || []).includes(x)));
    const casti = varianty.map((v) => {
      const extra = (v[klic] || []).filter((x) => !vsude.includes(x) && !(maZalohu && /^(back.?up|zálož)/i.test(x)));
      return extra.length ? `varianta ${v.verze} – ${extra.join(", ")}` : "";
    }).filter(Boolean);
    if (casti.length) rozdily.push(`**${nazev}:** ${casti.join("; ")}`);
    return vsude;
  };
  const zahrnuto = navic("zahrnuto", "Navíc v ceně");
  const nezahrnuto = navic("nezahrnuto", "Není v ceně");

  const zaruky = [];
  for (const label of new Set(varianty.flatMap((v) => (v.zaruky || []).map((z) => z.label)))) {
    const h = varianty.map((v) => (v.zaruky || []).find((z) => z.label === label)?.hodnota || CHYBI);
    if (stejne(h)) zaruky.push(`${label}: ${h[0]}`);
    else rozdily.push(`**Záruka – ${label}:** ${poVariantach(varianty, h)}`);
  }
  const terminy = varianty.map((v) => v.terminText || "");
  if (!stejne(terminy)) rozdily.push(`**Termín realizace:** ${poVariantach(varianty, terminy.map((t) => t || "domluvíme"))}`);
  else if (terminy[0]) zaruky.push(`Termín realizace: ${terminy[0]}`);

  const vecnych = rozdily.length;
  const cenove = (nazev, ceny) => {
    const min = Math.min(...ceny);
    rozdily.push(stejne(ceny) ? `**${nazev}:** stejná, ${fmtKc(min)}`
      : `**${nazev}:** ${varianty.map((v, i) => `varianta ${v.verze} – ${fmtKc(ceny[i])}${ceny[i] > min ? ` (o ${fmtKc(ceny[i] - min)} více)` : ""}`).join("; ")}`);
  };
  cenove("Cena včetně DPH", varianty.map((v) => v.cenaSDph));
  if (varianty.some((v) => v.dotaceKc > 0)) cenove("Cena po odečtení dotace", varianty.map(cenaPoDotaci));
  return { rozdily, spolecne, zahrnuto, nezahrnuto, zaruky, vecnych };
}

// „Varianta 1 – 6,86 kWp, baterie 10,24 kWh“
function nazevVarianty(v) {
  const popis = FVE.includes(v.typ) ? [
    v.vykonKwp > 0 ? `${v.typ === "FVR" ? "+" : ""}${fmtCislo(v.vykonKwp)} kWp` : "",
    v.bateriKwh > 0 ? `baterie ${fmtCislo(v.bateriKwh)} kWh` : v.typ === "FVE" ? "bez baterie" : "",
  ].filter(Boolean).join(", ") : "";
  return `Varianta ${v.verze}${popis ? ` – ${popis}` : ""}`;
}

function radkyCen(varianty) {
  const T = [];
  for (const v of varianty) {
    const termin = v.sleva ? terminSlevyNabidky(v) : null;
    T.push(`**${nazevVarianty(v)}** (nabídka č. ${v.cisloNabidky})`);
    if (v.sleva) T.push(`Původní cena: ~~${fmtKc(v.sleva.zakladS)}~~, !!${v.sleva.popisek} ${fmtKc(v.sleva.s)}!!${termin ? ` při podpisu smlouvy do ${fmtDatum(termin)}` : ""}`);
    T.push(`++${v.sleva ? "Cena po slevě: " : ""}${fmtKc(v.cenaSDph)} včetně DPH ${v.dphPct} %++`);
    if (v.dotaceKc > 0) T.push(`Po odečtení dotace Nová zelená úsporám (${fmtKc(v.dotaceKc)}): **${fmtKc(cenaPoDotaci(v))}**`);
    T.push("");
  }
  return T;
}

const kontrolaVariant = (varianty, p) => [
  ...(p.vecnych ? [] : ["Varianty se liší nejvýš cenou, jinak jsou stejné. Uprav některou z nich, nebo pošli jen jednu."]),
  ...varianty.filter((v) => v.chybejici?.length).map((v) => `Varianta ${v.verze}: chybí ${v.chybejici.join(", ")}.`),
  ...varianty.filter((v) => v.sleva && !terminSlevyNabidky(v)).map((v) => `Varianta ${v.verze}: u slevy chybí, do kdy platí.`),
  ...varianty.filter((v) => v.ulozenaCena > 0 && Math.abs(v.ulozenaCena - v.cenaSDph) > 1)
    .map((v) => `Varianta ${v.verze}: cena se od uložení změnila (${fmtKc(v.ulozenaCena)} → ${fmtKc(v.cenaSDph)}, nejspíš nový ceník). Otevři ji a ulož.`),
];

/**
 * E-mail pro elektrárny (pravidla JE). `vstup` = stejné podklady jako pro emailNabidkyJE + verze.
 * @returns {{ predmet: string, text: string, kontrola: string[] }}
 */
export function emailVariantJE(vstup, prilohy = []) {
  const varianty = podleVerze(vstup);
  const prvni = varianty[0];
  const p = porovnejVarianty(varianty);
  const kontrola = [];
  const { jmeno, osloveni, jistota } = rozpoznatJmeno(prvni.customerName);
  if (!prvni.customerName) kontrola.push("Chybí jméno zákazníka — doplň oslovení.");
  else if (!jistota) kontrola.push(`Zkontroluj oslovení („${osloveni}“) — jméno se nepodařilo spolehlivě rozpoznat.`);
  const adresa = adresaDoVety(prvni.adresa);
  if (!adresa) kontrola.push("Chybí adresa domu.");
  kontrola.push(...kontrolaVariant(varianty, p));

  const typ = stejne(varianty.map((v) => v.typ)) ? prvni.typ : "FVE";
  const pocet = veVariantach(varianty.length);
  const predmet = [jmeno, adresa, `nabídka ${typ === "FVR" ? "rozšíření FVE" : typ === "FVO" ? "FVE pro ohřev vody" : "FVE"} ${pocet}`].filter(Boolean).join(" – ");

  const T = [osloveni, "",
    `podle Vašeho přání posílám cenovou nabídku na ${typ === "FVR" ? "rozšíření fotovoltaické elektrárny" : typ === "FVO" ? "fotovoltaický ohřev vody" : "fotovoltaickou elektrárnu"}${adresa ? ` pro Váš dům na adrese ${adresa}` : ""} ${pocet}, ať si můžete vybrat.`,
    "", ...radkyCen(varianty),
    "**V čem se varianty liší:**", ...p.rozdily.map((x) => `• ${x}`), ""];
  if (p.spolecne.length) T.push("**Co mají varianty společné:**", ...p.spolecne.map((x) => `• ${x}`), "");

  T.push("**Platební podmínky:**");
  for (const v of varianty) {
    const zal = Math.round((v.cenaSDph * (v.zalohaPct || 0)) / 100);
    if (v.zalohaPct == null) T.push(`• Varianta ${v.verze}: [doplnit platby]`);
    else if (v.zalohaPct === 0) T.push(`• Varianta ${v.verze}: ${fmtKc(v.cenaSDph)} – ${v.doplatekKdy || "po předání"}`);
    else T.push(`• Varianta ${v.verze}: záloha ${v.zalohaPct} % (${fmtKc(zal)}) – ${v.zalohaKdy || "po podpisu smlouvy"}, doplatek ${100 - v.zalohaPct} % (${fmtKc(v.cenaSDph - zal)}) – ${v.doplatekKdy || "po předání"}`);
  }
  T.push("");
  if (p.zahrnuto.length) T.push("**Cena všech variant zahrnuje:**", ...p.zahrnuto.map((x) => `• ${x}`), "");
  if (p.nezahrnuto.length) T.push("**Cena nezahrnuje:**", ...p.nezahrnuto.map((x) => `• ${x}`), "");
  if (p.zaruky.length) T.push("**Záruky a termín realizace:**", ...p.zaruky.map((x) => `• ${x}`), "");
  if (prilohy.length) T.push("**V příloze posílám:**", ...prilohy.map((x) => `• ${x}`), "");

  // doporučit jen to, co není v žádné z variant
  const doporuceni = varianty.map(coNabidnout).reduce((a, b) => a.filter((x) => b.includes(x)));
  if (doporuceni.length) T.push("**Mohlo by Vás také zajímat:**", ...doporuceni.map((x) => `• ${x}`), "Stačí napsat a připravím Vám k tomu cenu.", "");

  const platnosti = varianty.map((v) => (v.platiDo ? fmtDatum(v.platiDo) : ""));
  if (platnosti.every(Boolean)) T.push(stejne(platnosti) ? `Ceny držíme do ${platnosti[0]}.` : `Ceny držíme: ${poVariantach(varianty, platnosti.map((x) => `do ${x}`))}.`);
  T.push(`Stačí odpovědět na tento e-mail, která varianta Vám vyhovuje, a pošlu Vám návrh smlouvy. Když budete chtít něco zkombinovat nebo upravit, napište a nabídku přepočítám. S dotazy mi klidně zavolejte na ${TELEFON_JE}.`, "",
    "Do 2 dnů se Vám sám ozvu, abychom varianty spolu probrali a zodpověděl jsem případné dotazy.");
  return { predmet, text: T.join("\n"), kontrola };
}

/** Ostatní typy: e-mail podle šablony, na místo řádku s cenou přijdou ceny variant a rozdíly. */
export function doplnVariantyDoTextu(text, radekSCenou, vstup) {
  const varianty = podleVerze(vstup);
  const p = porovnejVarianty(varianty);
  const blok = [`Nabídku posíláme ${veVariantach(varianty.length)}:`, "", ...radkyCen(varianty), "**V čem se varianty liší:**", ...p.rozdily.map((x) => `• ${x}`), "", "Napište nám prosím, která varianta Vám vyhovuje."];
  const radky = text.split("\n");
  const i = radky.findIndex((r) => r.trim() && r === radekSCenou);
  if (i >= 0) radky.splice(i, 1, ...blok); else radky.push("", ...blok);
  return { text: radky.join("\n"), kontrola: kontrolaVariant(varianty, p) };
}
