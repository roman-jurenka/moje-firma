// ─── E-mail k nabídce FVE podle pravidel Jurenka elektro (projekt „email|JE“) ──
// Krátce a věcně, čísla v odrážkách, sleva zdůrazněná na třech místech.
// Formátování textu (**, !!, ~~, ++, odrážky, [[rámeček]]) převádí na HTML
// supabase/functions/posta/format.js. Podpis ani patičku nepíšeme — vloží se firemní.
import { rozdelAdresu } from "./formulareZakazky.js";

export const TELEFON_JE = "+420 702 172 622";

const fmtKc = (n) => `${Math.round(Number(n) || 0).toLocaleString("cs-CZ")} Kč`;
const fmtCislo = (n) => Number(n || 0).toLocaleString("cs-CZ", { maximumFractionDigits: 2 });
const fmtDatum = (d) => `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;

// Nejčastější česká křestní jména — podle nich se pozná, které slovo je příjmení.
const KRESTNI = new Set(("jan jiří petr josef pavel martin tomáš jaroslav miroslav zdeněk václav michal karel milan vladimír lukáš david jakub ladislav stanislav roman ondřej radek marek daniel vojtěch antonín filip adam františek matěj aleš libor dušan luboš radim patrik vlastimil oldřich bohumil jindřich ivan richard rostislav robert igor viktor zbyněk vít štěpán dominik kamil hynek emil vratislav bořivoj otakar "
  + "marie jana eva hana anna lenka kateřina lucie věra alena petra jaroslava veronika martina ludmila jitka helena zuzana michaela ivana monika tereza markéta jarmila barbora vlasta pavla klára dana kristýna marcela andrea irena jiřina simona eliška zdeňka božena renata nikola miroslava gabriela iveta radka blanka olga dagmar romana šárka magdalena libuše denisa adéla vladimíra milada jindřiška stanislava")
  .split(" "));
const FIRMA = /\b(s\.?\s?r\.?\s?o\.?|a\.?\s?s\.?|spol\.|v\.?\s?o\.?\s?s\.?|z\.?\s?s\.?|družstvo|obec|město|svj|sdružení)\b/i;

// 5. pád mužského příjmení (Novák → Nováku, Svoboda → Svobodo, Beneš → Beneši).
function vokativ(p) {
  if (/[ýí]$/.test(p)) return p;
  if (/a$/.test(p)) return p.slice(0, -1) + "o";
  if (/ek$/.test(p)) return p.slice(0, -2) + "ku";
  if (/[khg]$/.test(p)) return p + "u";
  if (/ec$/.test(p)) return p.slice(0, -2) + "če";
  if (/[šžčřcjď]$/.test(p)) return p + "i";
  if (/[dtnrlmpbvszf]$/.test(p)) return p + "e";
  return p;
}

// { jmeno: "Jan Novák", osloveni: "Dobrý den, pane Nováku,", jistota }
export function rozpoznatJmeno(cele) {
  const s = String(cele || "").replace(/\s+/g, " ").trim();
  if (!s || FIRMA.test(s)) return { jmeno: s, osloveni: "Dobrý den,", jistota: false };
  const slova = s.split(" ").filter((w) => !/^(ing|mgr|bc|mudr|judr|phdr|rndr|doc|prof)\.?,?$/i.test(w));
  if (slova.length < 2) return { jmeno: s, osloveni: "Dobrý den,", jistota: false };
  const iKrestni = slova.findIndex((w) => KRESTNI.has(w.toLowerCase()));
  const krestni = iKrestni >= 0 ? slova[iKrestni] : slova[0];
  const prijmeni = iKrestni >= 0 ? slova.filter((_, i) => i !== iKrestni).join(" ") : slova.slice(1).join(" ");
  const zena = /á$/i.test(prijmeni) || (iKrestni >= 0 && /a$/i.test(krestni) && !/^(nikola)$/i.test(krestni));
  const osloveni = zena ? `Dobrý den, paní ${prijmeni},` : `Dobrý den, pane ${prijmeni.split(" ").map(vokativ).join(" ")},`;
  return { jmeno: `${krestni} ${prijmeni}`, osloveni, jistota: iKrestni >= 0 };
}

// Termín slevy z textu akce: datum (31. 12. 2026) nebo „do konce roku“.
export function terminSlevy(sleva, vystaveno) {
  const text = `${sleva?.akceText || ""} ${sleva?.duvod || ""} ${sleva?.popisek || ""}`;
  const rok = (vystaveno || new Date()).getFullYear();
  const m = text.match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})?/);
  if (m) return new Date(Number(m[3] || rok), Number(m[2]) - 1, Number(m[1]));
  if (/konce roku|konec roku|do silvestra/i.test(text)) return new Date(rok, 11, 31);
  return null;
}

// Do kdy platí sleva: datum zadané u slevy, jinak z textu akce, jinak platnost nabídky (stejně jako v PDF).
export function terminSlevyNabidky({ sleva, vystaveno, platiDo }) {
  const m = String(sleva?.platiDo || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : terminSlevy(sleva, vystaveno) || platiDo || null;
}

// „Lipová 12, Testov“; obec bez ulic jen „Testov 12“
export function adresaDoVety(adresa) {
  const a = rozdelAdresu(adresa);
  return !a.ulice || a.ulice === a.obec ? [a.obec, a.cp].filter(Boolean).join(" ") : [[a.ulice, a.cp].filter(Boolean).join(" "), a.obec].join(", ");
}

// Upsell — co se ke klientovi hodí a v sestavě není
export function coNabidnout({ typ, specRadky = [], bateriKwh = 0 }) {
  if (typ === "FVO") return [];
  const ma = (re) => specRadky.some((r) => re.test(`${r.label} ${r.hodnota}`) && !(Number(r.ks) === 0 && r.ks !== ""));
  return [
    !ma(/wallbox|elektromobil|nabíje/i) && "Wallbox pro nabíjení elektromobilu ze slunce – i jako příprava do budoucna.",
    !ma(/regulace|bojler|TUV|ohřev/i) && "Regulace ohřevu vody – přebytky ze střechy ohřejí vodu v bojleru místo prodeje do sítě za pár korun.",
    bateriKwh > 0 && bateriKwh < 15 && "Větší baterie – víc energie na večer a noc a delší záloha při výpadku.",
    !(bateriKwh > 0) && "Baterie – uloží přebytky na večer a noc a umožní zálohu při výpadku sítě.",
  ].filter(Boolean);
}

const najdi = (radky, re) => radky.find((r) => re.test(r.label));
const ks = (r) => (Number(r?.ks) > 1 ? `${r.ks}× ` : "");

/**
 * @returns {{ predmet: string, text: string, kontrola: string[] }}
 */
export function emailNabidkyJE(d) {
  const {
    customerName, adresa, cisloNabidky, typ, vykonKwp = 0, bateriKwh = 0, specRadky = [], rocniVyroba = "",
    zalohaOkruhy = "", cenaSDph, dphPct, sleva = null, dotaceKc = 0, platiDo = null, vystaveno = null,
    zalohaPct = null, zalohaKdy = "", doplatekKdy = "", zahrnuto = [], nezahrnuto = [], zaruky = [],
    terminText = "", prilohy = [],
  } = d;
  const kontrola = [];
  const { jmeno, osloveni, jistota } = rozpoznatJmeno(customerName);
  if (!customerName) kontrola.push("Chybí jméno zákazníka — doplň oslovení.");
  else if (!jistota) kontrola.push(`Zkontroluj oslovení („${osloveni}“) — jméno se nepodařilo spolehlivě rozpoznat.`);

  const adresaKratce = adresaDoVety(adresa);
  if (!adresaKratce) kontrola.push("Chybí adresa domu.");

  const ohrev = typ === "FVO";
  const co = typ === "FVR" ? "rozšíření FVE" : ohrev ? "FVE pro ohřev vody" : "FVE";
  const vykon = vykonKwp > 0 ? `${typ === "FVR" ? "+" : ""}${fmtCislo(vykonKwp)} kWp` : "";
  const predmet = [jmeno, adresaKratce, `nabídka ${co}${vykon ? ` ${vykon}` : ""}${bateriKwh > 0 ? ` s baterií ${fmtCislo(bateriKwh)} kWh` : ""}`]
    .filter(Boolean).join(" – ");

  // Sleva
  const termin = sleva ? terminSlevyNabidky({ sleva, vystaveno, platiDo }) : null;
  const terminTxt = termin ? fmtDatum(termin) : "[doplnit termín slevy]";
  const nazevSlevy = sleva ? `${sleva.popisek} ${fmtKc(sleva.s)}` : "";
  if (sleva && !termin) kontrola.push(`U slevy „${sleva.popisek}“ chybí termín, do kdy platí — vyplň u slevy „Sleva platí do“.`);
  if (sleva && termin && platiDo && fmtDatum(termin) !== fmtDatum(platiDo)) {
    kontrola.push(`Platnost nabídky (${fmtDatum(platiDo)}) a termín slevy (${fmtDatum(termin)}) se liší.`);
  }

  const T = [];
  T.push(osloveni, "");
  T.push(`posílám Vám cenovou nabídku č. ${cisloNabidky || "[číslo]"} na ${typ === "FVR" ? "rozšíření fotovoltaické elektrárny" : ohrev ? "fotovoltaický ohřev vody" : "fotovoltaickou elektrárnu"}${adresaKratce ? ` pro Váš dům na adrese ${adresaKratce}` : ""}.`
    + (sleva ? ` Při podpisu smlouvy do ${terminTxt} pro Vás navíc platí !!${nazevSlevy}!!.` : ""));
  T.push("");

  // Navržené řešení
  // víc střech = víc řádků panelů; do e-mailu jdou dohromady v jedné odrážce
  const radkyPanelu = specRadky.filter((r) => /panel/i.test(r.label) && !/konstrukc/i.test(r.label));
  const panely = radkyPanelu[0];
  const stridac = najdi(specRadky, /^Střídač/i);
  const baterie = najdi(specRadky, /^Baterie/i);
  const backup = najdi(specRadky, /back.?up|záložní/i);
  const odr = [];
  if (vykon || panely) odr.push(`Výkon: ${[vykon, radkyPanelu.map((r) => `${ks(r)}${r.hodnota}`).join(" + ")].filter(Boolean).join(" – ")}`);
  if (stridac) odr.push(`Střídač: ${ks(stridac)}${stridac.hodnota}`);
  if (baterie) odr.push(`Baterie: ${ks(baterie)}${baterie.hodnota}`);
  if (backup || zalohaOkruhy) odr.push(`Záloha při výpadku sítě: ${zalohaOkruhy || backup.hodnota}`);
  for (const r of specRadky) {
    if ([...radkyPanelu, stridac, baterie, backup].includes(r) || /výkon FVE|roční výnos|Konstrukce|^Cena/i.test(r.label) || !r.hodnota || r.hodnota === "[doplnit]") continue;
    if (Number(r.ks) === 0 && r.ks !== "") continue;
    odr.push(`${r.label}: ${ks(r)}${r.hodnota}`);
  }
  if (rocniVyroba) odr.push(`Roční výroba: přibližně ${rocniVyroba}`);
  if (odr.length) {
    T.push("**Navržené řešení:**", ...odr.map((x) => `• ${x}`), "");
  }
  if (panely) kontrola.push("Výpočet střechy: pokud ho máš, doplň do e-mailu zdůvodnění počtu panelů. Když chybí, dej vědět.");

  // Co sestava přinese
  const prinos = ohrev
    ? "Přebytky ze slunce ohřejí vodu v bojleru, takže ohřev vody bude většinu roku prakticky zdarma."
    : `Sestava pokryje velkou část spotřeby domu ze slunce${bateriKwh > 0 ? ", baterie uloží přebytky na večer a noc" : ""}${backup || zalohaOkruhy ? " a při výpadku sítě udrží dům v provozu" : ""}.`;
  T.push(`${prinos} Systém jde později rozšířit, například o další bateriový modul nebo nabíječku elektromobilu.`, "");

  // Cena
  T.push("**Cena:**");
  if (sleva) {
    T.push("[[rámeček]]",
      `!!${nazevSlevy}!!`,
      `Při podpisu smlouvy do ${terminTxt} Vám z ceny odečteme ${fmtKc(sleva.s)}.`,
      `Původní cena: ~~${fmtKc(sleva.zakladS)}~~`,
      `++Cena po slevě: ${fmtKc(cenaSDph)} včetně DPH ${dphPct} %++`,
      platiDo ? `Cenu držíme do ${fmtDatum(platiDo)}, slevu je potřeba potvrdit podpisem smlouvy do ${terminTxt}.` : `Slevu je potřeba potvrdit podpisem smlouvy do ${terminTxt}.`,
      "[[/rámeček]]");
  } else {
    T.push(`++${fmtKc(cenaSDph)} včetně DPH ${dphPct} %++`);
    if (platiDo) T.push(`Cenu držíme do ${fmtDatum(platiDo)}.`);
  }
  if (dotaceKc > 0) T.push(`Po odečtení dotace Nová zelená úsporám (${fmtKc(dotaceKc)}) Vás elektrárna vyjde na **${fmtKc(cenaSDph - dotaceKc)}**.`);
  T.push("");

  // Platby
  T.push("**Platební podmínky:**");
  if (zalohaPct == null) { T.push("• [doplnit platby]"); kontrola.push("V nabídce chybí výše zálohy."); }
  else if (zalohaPct === 0) T.push(`• ${fmtKc(cenaSDph)} – ${doplatekKdy || "po předání"}`);
  else {
    const zal = Math.round((cenaSDph * zalohaPct) / 100);
    T.push(`• Záloha ${zalohaPct} % (${fmtKc(zal)}) – ${zalohaKdy || "po podpisu smlouvy"}`,
      `• Doplatek ${100 - zalohaPct} % (${fmtKc(cenaSDph - zal)}) – ${doplatekKdy || "po předání"}`);
  }
  T.push("");

  // Co cena zahrnuje / nezahrnuje
  if (zahrnuto.length) T.push("**Cena zahrnuje:**", ...zahrnuto.map((x) => `• ${x}`), "");
  if (nezahrnuto.length) T.push("**Cena nezahrnuje:**", ...nezahrnuto.map((x) => `• ${x}`), "");

  // Záruky a termín
  const zt = [...zaruky.filter((z) => z.hodnota).map((z) => `${z.label}: ${z.hodnota}`)];
  if (terminText) zt.push(`Termín realizace: ${terminText}`);
  else kontrola.push("V nabídce chybí termín realizace.");
  if (zt.length) T.push("**Záruky a termín realizace:**", ...zt.map((x) => `• ${x}`), "");

  // Přílohy
  if (prilohy.length) T.push("**V příloze posílám:**", ...prilohy.map((x) => `• ${x}`), "");

  const nabidnout = coNabidnout(d);
  if (nabidnout.length) T.push("**Mohlo by Vás také zajímat:**", ...nabidnout.map((x) => `• ${x}`), "Stačí napsat a připravím Vám k tomu cenu.", "");
  kontrola.push("Upsell: projdi e-maily klienta, jestli nezmínil něco dalšího (elektromobil, tepelné čerpadlo, bazén…), a případně doplň.");

  // Závěr
  T.push(`Pokud Vám nabídka vyhovuje, stačí odpovědět na tento e-mail a pošlu Vám návrh smlouvy.${
    sleva ? ` Připomínám, že !!${nazevSlevy}!! je potřeba potvrdit podpisem smlouvy do ${terminTxt}.` : ""
  } S dotazy mi klidně zavolejte na ${TELEFON_JE}.`);
  T.push("");
  T.push("Do 2 dnů se Vám sám ozvu, abychom nabídku spolu probrali a zodpověděl jsem případné dotazy.");

  return { predmet, text: T.join("\n"), kontrola };
}
