// Porovnání variant (verzí) jedné nabídky — tabulka vedle sebe pro klienta.
// Stahuje se jako PDF (tisk do PDF) nebo jako Word (.docx) se záhlavím a zápatím firmy,
// a jde přiložit k e-mailu s nabídkou.
import { kwpZNazvu, zeVsechStrech } from "./strechyFve.js";
import { konecnaCenaNabidky } from "./slevaNabidky.js";
import { dokumentNaStranky } from "./nabidkaTisk.js";
import { sestava } from "./emailVarianty.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const kc = (n) => (n == null || !isFinite(n) ? "—" : `${Math.round(n).toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} Kč`);
const kcNebo = (c) => (c > 0 ? kc(c) : "—"); // nulová (neuložená) cena se zákazníkovi neukazuje
// O kolik je varianta dražší/levnější než první — zákazník to nemusí počítat
const rozdilCen = (ceny, verze) => {
  if (ceny.length < 2 || !ceny.every((c) => c > 0) || new Set(ceny.map(Math.round)).size < 2) return [];
  return [[`Rozdíl proti variantě ${verze}`, ceny.map((c, i) => { const d = Math.round(c) - Math.round(ceny[0]); return i === 0 ? "—" : d === 0 ? "stejná cena" : `${d > 0 ? "+" : "−"}${kc(Math.abs(d))}`; }), "cena"]];
};
const ks = (x) => Number(x?.qty) || 0;

// Výkon FVE v kWp z počtu panelů a Wp v názvu („Aiko 500wp“).
export function vykonKwp(fve) {
  const kwp = kwpZNazvu(fve);
  return kwp > 0 ? `${kwp.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} kWp` : "";
}

// prázdná závorka na konci názvu z ceníku se zákazníkovi neukazuje
const nazevBez = (s) => String(s || "").replace(/\s*\(\s*\)/g, "");
const zeStrech = (fve, druh) => zeVsechStrech(fve, druh).map((x) => `${x.qty}× ${nazevBez(x.name)}`).join(" + ");
const polozka = (x) => (ks(x) > 0 && x?.name ? `${ks(x)}× ${nazevBez(x.name)}` : "");

export function radkyPorovnani(varianty) {
  const fve = varianty.some((q) => q.data?.fve);
  const ceny = varianty.map((q) => {
    const c = konecnaCenaNabidky(q.data);
    return { bez: c.bez, s: c.s || Math.round(c.bez * (1 + (c.dph || 21) / 100)), dph: c.dph };
  });
  const radky = [];
  if (fve) {
    radky.push(["Výkon elektrárny", varianty.map((q) => vykonKwp(q.data?.fve))]);
    radky.push(["Panely", varianty.map((q) => zeStrech(q.data?.fve, "panel"))]);
    radky.push(["Střídač", varianty.map((q) => polozka(q.data?.fve?.stridac))]);
    radky.push(["Baterie", varianty.map((q) => { const f = q.data?.fve; const b = polozka(f?.baterie); return b ? b + (ks(f?.bms) > 0 ? " + BMS" : "") : "bez baterie"; })]);
    radky.push(["Back-up", varianty.map((q) => polozka(q.data?.fve?.backup))]);
    radky.push(["Wallbox", varianty.map((q) => polozka(q.data?.fve?.wallbox))]);
    radky.push(["Regulace", varianty.map((q) => polozka(q.data?.fve?.regulace))]);
    radky.push(["Ohřev vody", varianty.map((q) => polozka(q.data?.fve?.bojler))]);
    radky.push(["Konstrukce", varianty.map((q) => zeStrech(q.data?.fve, "konstrukce"))]);
    const dalsi = varianty.map((q) => (q.data?.fve?.customRows || []).filter((r) => r.sekce === "material" && r.name && ks(r) > 0).map((r) => `${ks(r)}× ${r.name}`).join(", "));
    if (dalsi.some(Boolean)) radky.push(["Další vybavení", dalsi]);
  } else {
    const nazvy = [...new Set(varianty.flatMap((q) => (q.data?.zakaznik?.sekce || []).map((s) => s.nazev).filter(Boolean)))];
    nazvy.forEach((n) => radky.push([n, varianty.map((q) => { const s = (q.data?.zakaznik?.sekce || []).find((x) => x.nazev === n); return s ? (Number(s.castka) ? kc(Number(s.castka)) : "ano") : "—"; })]));
  }
  // vynechat řádky, kde nemá nic žádná varianta
  const plne = radky.filter(([, h]) => h.some((v) => v && v !== "—"));
  plne.push(["Cena bez DPH", ceny.map((c) => kcNebo(c.bez)), "cena"]);
  plne.push([`Cena s DPH`, ceny.map((c) => kcNebo(c.s)), "cenaS"]);
  plne.push(...rozdilCen(ceny.map((c) => c.s), varianty[0]?.verze || 1));
  return plne;
}

const VEDLE_SEBE = "Varianty nabídky vedle sebe";
const slozit = ({ sloupce, radky, zakaznik, nazev, cislo }) => {
  const prvniCena = radky.findIndex((r) => r[2]);
  return {
    nadpis: VEDLE_SEBE, zakaznik, nazev, cislo,
    podnadpis: [zakaznik ? `Pro: ${zakaznik}` : nazev, `Vystaveno ${new Date().toLocaleDateString("cs-CZ")}`].filter(Boolean).join(" · "),
    sloupce,
    radky: radky.map(([label, h, druh], i) => {
      const hodnoty = h.map((v) => v || "—");
      return { label, hodnoty, druh: druh || "", prvniCena: i === prvniCena, lisi: !druh && new Set(hodnoty).size > 1 };
    }),
    poznamka: "Žlutě jsou řádky, ve kterých se varianty liší. Podrobnosti každé varianty jsou v její nabídce. Stačí nám napsat číslo varianty, kterou chcete.",
  };
};

// Z uložených nabídek (tlačítka u verzí nabídky)
export const porovnaniZNabidek = (varianty, { zakaznik } = {}) => slozit({
  zakaznik, radky: radkyPorovnani(varianty),
  sloupce: varianty.map((q) => ({ nazev: `Varianta ${q.verze || 1}`, cislo: q.cislo || "" })),
  nazev: String(varianty[0]?.name || "Nabídka").replace(/ – verze \d+$/, ""), cislo: String(varianty[0]?.cislo || "").replace(/-V\d+$/, ""),
});

// Z hotových nabídek připravených k odeslání (stejná data jako v PDF a v textu e-mailu)
export function porovnaniZPodkladu(podklady, { zakaznik } = {}) {
  const v = [...podklady].sort((a, b) => a.verze - b.verze);
  const sestavy = v.map(sestava);
  const radky = [
    ["Výkon", v.map((d) => (d.vykonKwp > 0 ? `${d.vykonKwp.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} kWp` : ""))],
    ...[...new Set(sestavy.flatMap((s) => [...s.keys()]))].map((k) => [k, sestavy.map((s) => s.get(k) || "")]),
    ["Roční výroba", v.map((d) => d.rocniVyroba || "")],
  ].filter(([, h]) => h.some(Boolean));
  if (v.some((d) => d.sleva)) {
    radky.push(["Původní cena s DPH", v.map((d) => kc(d.sleva ? d.sleva.zakladS : d.cenaSDph)), "cena"]);
    radky.push(["Sleva s DPH", v.map((d) => (d.sleva ? `−${kc(d.sleva.s)}` : "")), "cena"]);
  }
  radky.push(["Cena bez DPH", v.map((d) => kcNebo(d.cenaBezDph)), "cena"], ["Cena s DPH", v.map((d) => kcNebo(d.cenaSDph)), "cenaS"]);
  radky.push(...rozdilCen(v.map((d) => d.cenaSDph), v[0]?.verze || 1));
  if (v.some((d) => d.dotaceKc > 0)) radky.push(["Po odečtení dotace", v.map((d) => kc(d.cenaSDph - (d.dotaceKc || 0))), "cenaS"]);
  return slozit({ zakaznik, radky, nazev: "", cislo: "", sloupce: v.map((d) => ({ nazev: `Varianta ${d.verze}`, cislo: d.cisloNabidky })) });
}

// Stránky A4 se stejným záhlavím a zápatím jako nabídka
export function htmlPorovnani(p, { tisk = false } = {}) {
  const obsah = `<div class="nb-nadpis-maly">POROVNÁNÍ VARIANT</div><div class="nb-titul">${esc(p.nadpis)}</div><div class="nb-meta">${esc(p.podnadpis)}</div>`
    + `<div class="nb-sekce"><table class="nb-tab nb-porov${p.sloupce.length > 3 ? " uzka" : ""}"><thead><tr><th></th>${p.sloupce.map((s) => `<th>${esc(s.nazev)}${s.cislo ? `<small>${esc(s.cislo)}</small>` : ""}</th>`).join("")}</tr></thead><tbody>`
    + p.radky.map((r) => `<tr class="${[r.druh, r.prvniCena && "cena1", r.lisi && "lisi"].filter(Boolean).join(" ")}"><td class="nb-porov-l">${esc(r.label)}</td>${r.hodnoty.map((h) => `<td>${esc(h)}</td>`).join("")}</tr>`).join("")
    + `</tbody></table></div><p class="nb-meta" style="margin-top:3mm">${esc(p.poznamka)}</p>`;
  return dokumentNaStranky({ titulek: esc(["Porovnání variant", p.cislo, p.zakaznik || p.nazev].filter(Boolean).join(" – ")), obsah, tisk });
}

export async function stahnoutPorovnani(varianty, format, opts = {}) {
  const p = porovnaniZNabidek(varianty, opts);
  if (format === "word") {
    try {
      const { porovnaniDocx } = await import("./porovnaniWord.js");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await porovnaniDocx(p));
      a.download = `${["Porovnání variant", p.cislo, p.nazev].filter(Boolean).join(" ").replace(/[/\\?%*:|"<>]/g, "_")}.docx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) { alert("Porovnání se nepodařilo vytvořit: " + (e?.message || e)); }
    return;
  }
  const w = window.open("", "_blank");
  if (!w) { alert("Prohlížeč zablokoval nové okno — povol vyskakovací okna pro tuto stránku."); return; }
  w.document.write(htmlPorovnani(p, { tisk: true }));
  w.document.close();
}
