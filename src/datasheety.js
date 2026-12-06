// ─── Technické listy (datasheety) k položkám ceníku FVE ─────────────────────
// Listy výrobců jsou v public/datasheety a k položce se přiřadí podle názvu
// (jeden list platí pro celou řadu). Vlastní PDF nahrané v záložce Ceník má
// přednost: soubor je v úložišti „dokumenty-typu“, přiřazení v app_settings.
import { useEffect, useState } from "react";
import { supabase } from "./supabase.js";

const KLIC = "fve_datasheety";
const BUCKET = "dokumenty-typu";

// Jen listy, u kterých sedí model. Co tu není, se dá nahrát v Ceníku.
const LISTY = [
  // panely
  [/^Canadian Solar 455/i, "canadian-455"],
  [/^Canadian Solar 550/i, "canadian-550"],
  [/^AEG 400/i, "aeg-400-ultra-black"],
  [/^AIKO 490/i, "aiko-490"],
  [/MCE60Mw/i, "aiko-550-mce60mw"],
  [/LR7-60HVH/i, "longi-lr7-60hvh"],
  [/LR7-54HVH/i, "longi-lr7-54hvh"],
  // střídače
  [/^GW(3648|5048)D-ES/i, "goodwe-es"],
  [/^GW10K-ET plus/i, "goodwe-et-plus"],
  [/^GW(8|10|15)K-ET G2/i, "goodwe-et-g2"],
  [/^GW(5|6,5|8|10)K-ET$/i, "goodwe-et-5-10"],
  [/^GW(20|25|29,9)K-ET$/i, "goodwe-et-15-30"],
  [/^GW(2000|3000)-XS|^GW(3000|3600)D-NS/i, "goodwe-xs-ns"],
  [/^GW([4568]K|1[025]KT)-DT/i, "goodwe-dt-4-15"],
  [/^GW(17|20|25)KT-DT/i, "goodwe-dt-17-25"],
  [/^GW(3600|5000)S-BP/i, "goodwe-bp"],
  [/^Solax G4 X3 .*PRO/i, "solax-x3-hybrid-g4-pro"],
  [/^Solax X3-ULTRA/i, "solax-x3-ultra"],
  [/^Solax G4 X1 MINI/i, "solax-x1-mini-g4"],
  [/^Solax G4 X1 hybrid/i, "solax-x1-hybrid-g4"],
  [/^Deye LV (6|10|12) kW/i, "deye-lv-5-12"],
  [/^Deye LV (15|20) kW/i, "deye-lv-14-20"],
  [/^Deye HV (10|15|20|25) kW/i, "deye-hv-5-25"],
  [/^Deye HV (30|50) kW/i, "deye-hv-30-50"],
  [/^HW SUN2000 .*(M5|M3|M2) |^HW .*150KTL-MG0|LUNA2000-215/i, "huawei-katalog"],
  // baterie a jejich BMS
  [/US3000C|US2000C/i, "pylontech-us2000c-us3000c"],
  [/H48050/i, "pylontech-h48050"],
  [/Force H2/i, "pylontech-force-h2"],
  [/Force H3/i, "pylontech-force-h3"],
  [/Titan/i, "titan-gs-hv"],
  [/HV-S3[.]6/i, "solax-t-bat-s36"],
  [/Dyness Tower PRO/i, "dyness-tower-pro"],
  [/Dyness Stack/i, "dyness-stack100"],
  [/APX 5[.]0P-B1|APX 980(34-P2|20-P1)/i, "growatt-apx"],
  // řízení, nabíjení, optimizéry
  [/^AZ ?router/i, "azrouter"],
  [/^AZcharger/i, "azcharger-crystal"],
  [/Enelion Stilo/i, "enelion-stilo"],
  [/X3-HAC/i, "solax-ev-g2"],
  [/^SolarEdge S1[02]00/i, "solaredge-s1000-s1200"],
  // bojlery
  [/^OKCE 200 l, 4 kW|^OKCE (125|160|200) l, 2 kW/i, "drazice-okce-2-2kw"],
  [/^OKCE (125|160|200) l|^OKHE/i, "drazice-okce"],
  [/^OKC (125|160|200) NTR/i, "drazice-okc-ntr"],
];

// Položky, ke kterým technický list nepatří (práce, materiál, „Bez …“).
export const bezDatasheetu = (name) => !name || /^(Bez |Jin[ýé]|Šikmá|Rovná|Pozemní|Rozvaděč|Rozvodnice|Ostatní|Přidání|Extra|Fasádní|Lešení|Geda|Nová položka)/i.test(name);

export function najdiDatasheet(name, vlastni = {}) {
  if (bezDatasheetu(name)) return null;
  const v = vlastni[name];
  if (v?.cesta) return { klic: v.cesta, nazev: v.nazev, cesta: v.cesta };
  if (v?.skryto) return null;
  const l = LISTY.find(([re]) => re.test(name));
  return l ? { klic: l[1], nazev: `Datasheet_${l[1]}.pdf`, url: `/datasheety/${l[1]}.pdf` } : null;
}

const nacti = async () => {
  const { data, error } = await supabase.from("app_settings").select("value").eq("key", KLIC).maybeSingle();
  if (error) throw error;
  return data?.value?.mapa || {};
};

export function useDatasheety() {
  const [vlastni, setVlastni] = useState(null);
  useEffect(() => {
    let zruseno = false;
    nacti().then((m) => { if (!zruseno) setVlastni(m); }, () => { if (!zruseno) setVlastni({}); });
    return () => { zruseno = true; };
  }, []);
  // Před zápisem se přiřazení načte znovu, ať se nepřepíše změna od kolegy.
  const uprav = async (name, hodnota) => {
    const mapa = { ...(await nacti()) };
    if (hodnota) mapa[name] = hodnota; else delete mapa[name];
    const { error } = await supabase.from("app_settings").upsert({ key: KLIC, value: { mapa }, updated_at: new Date().toISOString() });
    if (error) throw error;
    setVlastni(mapa);
  };
  const nahraj = async (name, soubor) => {
    if (soubor.type !== "application/pdf") throw new Error("Nahrát jde jen soubor PDF.");
    if (soubor.size > 10 * 1024 * 1024) throw new Error("PDF je větší než 10 MB — do e-mailu by se nevešlo.");
    const cesta = `datasheety/${crypto.randomUUID()}.pdf`;
    const { error } = await supabase.storage.from(BUCKET).upload(cesta, soubor, { contentType: "application/pdf" });
    if (error) throw error;
    await uprav(name, { cesta, nazev: soubor.name });
  };
  return { vlastni: vlastni || {}, nacteno: vlastni !== null, najdi: (name) => najdiDatasheet(name, vlastni || {}), nahraj, uprav };
}

export async function datasheetBlob(ds) {
  if (ds.cesta) {
    const { data, error } = await supabase.storage.from(BUCKET).download(ds.cesta);
    if (error) throw new Error(`${ds.nazev}: ${error.message}`);
    return data;
  }
  const r = await fetch(ds.url);
  // Když soubor chybí, vývojový server vrátí HTML stránku — to není datasheet.
  if (!r.ok || !String(r.headers.get("content-type")).includes("pdf")) throw new Error(`${ds.nazev} se nepodařilo načíst`);
  return r.blob();
}

export async function stahniDatasheet(ds) {
  const url = URL.createObjectURL(await datasheetBlob(ds));
  const a = document.createElement("a");
  a.href = url;
  a.download = ds.nazev;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
