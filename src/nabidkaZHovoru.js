// ─── Nabídka z hovoru: z volného textu sestava z ceníku a údaje zákazníka ───
// Pravidla, žádná umělá inteligence a nic se nikam neposílá. Co se z textu
// nepozná, zůstane výchozí a vypíše se v „pozor“, ať to člověk zkontroluje.
import { PRAZDNA_FVE } from "./fvePresets.js";

// Bez diakritiky a malými; délka zůstává stejná, pozice sedí na původní text.
const norm = (s) => String(s || "").normalize("NFC").replace(/[^\n]/gu, (z) => { const a = z.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); return a.length === z.length ? a : z; });
const cislo = (s) => Number(String(s).replace(",", "."));

const SLOVA = { jeden: 1, jedna: 1, jednu: 1, dva: 2, dve: 2, tri: 3, ctyri: 4, pet: 5, sest: 6, sedm: 7, osm: 8, devet: 9, deset: 10, jedenact: 11, dvanact: 12, trinact: 13, ctrnact: 14, patnact: 15, sestnact: 16, sedmnact: 17, osmnact: 18, devatenact: 19, dvacet: 20, tricet: 30 };
const N = "(\\d+(?:[.,]\\d+)?)";

const jeKladne = (t, re) => {
  const m = re.exec(t);
  if (!m) return false;
  return !/(^|\s)(bez|nechce|nechteji|nepotrebuje|nema zajem o)\s+(\S+\s+){0,1}$/.test(t.slice(Math.max(0, m.index - 35), m.index));
};

// ── Střídače z ceníku: značka, výkon, hybridní / síťový, napětí baterie ──
export function infoStridace(name) {
  const n = String(name);
  let m = /^GW([\d,]+)(K?)\w*-(ET|ES|XS|NS|SS|DT|SDT|MT|HT)\b/.exec(n);
  if (m) return { znacka: "goodwe", kw: m[2] ? cislo(m[1]) : Math.round(cislo(m[1]) / 100) / 10, hybrid: m[3] === "ET" || m[3] === "ES", napeti: m[3] === "ES" ? "LV" : "HV", faze: /^(ES|XS|NS|SS)$/.test(m[3]) ? 1 : 3 };
  m = /^Solax .*?(?:X3|X1|ULTRA)[^\d]*([\d,]+)/.exec(n.replace(/^Solax G4 /, "Solax "));
  if (m) return { znacka: "solax", kw: cislo(m[1]), hybrid: !/MINI/.test(n), napeti: "HV", faze: /X1/.test(n) ? 1 : 3 };
  m = /^Deye (LV|HV) (\d+) kW/.exec(n);
  if (m) return { znacka: "deye", kw: Number(m[2]), hybrid: true, napeti: m[1], faze: 3 };
  m = /^HW .*?- (\d+)K/.exec(n);
  if (m) return { znacka: "huawei", kw: Number(m[1]), hybrid: /hybrid/.test(n), napeti: "HV", faze: 3 };
  m = /^SolarEdge SE([\d.]+)K/.exec(n);
  if (m) return { znacka: "solaredge", kw: Number(m[1]), hybrid: false, faze: 3 };
  return null;
}

// Baterie: [hledané slovo v textu, položka v ceníku, BMS, min. kusů, max. kusů]
const BATERIE = {
  titan: [/titan/, /Titan GS-HV/, /Storage System - Titan/, 2, 5],
  h3: [/force h ?3/, /Force H3/i, /force H3/i, 2, 7],
  h2: [/force h ?2/, /Force H2/i, /force H2/i, 2, 4],
  h48050: [/h ?48050/, /H48050/, /Pylontech H48050/, 4, 10],
  us3000: [/us ?3000|pylontech/, /US3000C/, null, 1, 16],
  stack: [/dyness/, /Stack100/, /Dyness Stack/, 4, 15],
  solax: [/baterie solax|solax bateri/, /HV-S3[.]6/, /Solax SYS-HV-S3[.]6/, 2, 13],
  deye: [/baterie deye|deye bateri/, /BOS-G Pro/, /Deye HV BOS/, 4, 12],
};
const kwhBaterie = (x) => Number(x?.kwh) || cislo((/([\d.,]+) ?kwh/i.exec(x?.name || "") || [])[1] || 0);

export function rozeberHovor(puvodni, cenik, zakaznici = []) {
  const text = String(puvodni || "").normalize("NFC").replace(/\s+zavin[aá][cč]\s+/gi, "@")
    .replace(/(@[\w-]+)\s+te[cč]ka\s+(\w{2,4})/gi, "$1.$2");
  // Číslovky slovem („dvanáct panelů“) jen pro rozbor sestavy
  const t = ` ${norm(text).replace(/\b[a-z]+\b/g, (s) => SLOVA[s] ?? s)} `;
  const pozor = [];
  const c = (k) => cenik[k] || [];
  const maCenu = (x) => Number(x?.cena) > 0;
  const prvni = (k, re) => { const s = c(k).filter((x) => re.test(x.name)); return s.find(maCenu) || s[0]; };
  const cfg = { ...PRAZDNA_FVE(), preset: "custom" };
  const dej = (klic, polozka, qty, nahradni) => { cfg[klic] = { name: polozka?.name || nahradni, qty: polozka ? qty : 0 }; };

  // ── Co zákazník chce ──
  const bojlerZminka = /bojler|ohrivac|ohrev\w* (teple )?vod/.test(t);
  const bateriePrani = jeKladne(t, /bateri|uloziste|akumulator/);
  const typ = /ohrev\w* (teple )?vod|fotoohrev|water inverter/.test(t) && !bateriePrani && !/elektrarn/.test(t) ? "FVO" : "FVE";
  if (/rozsir/.test(t)) pozor.push("V textu je rozšíření stávající FVE — tohle připraví novou instalaci. Rozšíření založ raději ručně (typ FVR).");
  if (/servis|porucha|nefunguje|oprav[ai]/.test(t)) pozor.push("V textu je servis nebo oprava — tohle připraví novou instalaci.");

  // ── Panely ──
  const znackaPanelu = [["aiko", /aiko/i], ["longi", /longi/i], ["canadian", /canadian/i], ["kanadsk", /canadian/i], ["aeg", /^AEG/], ["trina", /trina/i], ["ja solar", /JA Solar/]].find(([s]) => t.includes(s));
  const wpM = new RegExp("\\b([3-6]\\d0|\\d{2}5) ?(?:wp|w\\b|watt?\\w*)").exec(t);
  let panely = c("panely").filter((x) => Number(x.wp) > 0 && (!znackaPanelu || znackaPanelu[1].test(x.name)));
  const presne = wpM && panely.filter((x) => Number(x.wp) === Number(wpM[1]));
  if (wpM && !presne.length) pozor.push(`Panel ${wpM[1]} Wp v ceníku není — zkontroluj vybraný panel.`);
  if (presne?.length) panely = presne;
  // Bez značky (nebo jen „Aiko“) se u FVE nabízí firemní standard AIKO 490
  const aiko490 = typ === "FVE" && !presne?.length && (!znackaPanelu || znackaPanelu[0] === "aiko") && panely.find((x) => /^AIKO 490/.test(x.name));
  const panel = aiko490 || panely.find((x) => !znackaPanelu && !presne?.length && x.name === cfg.panel.name) || panely.find(maCenu) || panely[0];
  const ksM = new RegExp(`\\b(\\d{1,3}) ?(?:ks |kus\\w* )?(?:[a-z]+ ){0,2}panel`).exec(t) || /panelu? (?:asi |tak |cca )?(\d{1,3})\b(?! ?w)/.exec(t);
  const kwpM = new RegExp(`${N} ?(?:kwp|kw ?p\\b|kilowat\\w* ?(?:peak|pik|spic)\\w*)`).exec(t)
    || new RegExp(`${N} ?(?:kw|kilowat\\w*) (?:[a-z]+ )?(?:fotovolt|elektrarn|fve)`).exec(t)
    || new RegExp(`(?:fotovolt\\w*|elektrarn\\w*|fve) (?:[a-z]+ ){0,2}${N} ?(?:kw\\b|kilowat)`).exec(t);
  let ks = ksM ? Number(ksM[1]) : kwpM && panel ? Math.ceil((cislo(kwpM[1]) * 1000) / panel.wp - 0.05) : 0;
  if (!ks) { ks = typ === "FVO" ? 8 : 12; pozor.push(`Počet panelů ani výkon v textu není — dal jsem ${ks} panelů.`); }
  dej("panel", panel, ks, cfg.panel.name);
  const kwp = ((Number(panel?.wp) || 0) * ks) / 1000;

  // ── Střecha ──
  const strecha = /pozemn|na zemi|na zahrad/.test(t) ? /Pozemn/ : /(rovn|ploch)\w* (\w+ )?strech|strech\w* (je )?(rovn|ploch)/.test(t) ? (/plech/.test(t) ? /Rovn.*plech/ : /Rovn.*do 4/) : /cern\w* profil/.test(t) ? /ikm.*ern/ : /^.ikm. st.echa$/;
  dej("konstrukce", prvni("konstrukce", strecha), ks, "Bez konstrukce");
  if (!/strech|task|plech|pozemn|na zemi|na zahrad/.test(t)) pozor.push("Střecha v textu není — počítám se šikmou.");

  // ── Baterie (zmínka o spotřebě v kWh se nebere) ──
  let kwh = 0;
  for (const m of t.matchAll(new RegExp(`${N} ?(?:kwh|kilowat\\w* ?hodin\\w*)`, "g"))) {
    const okoli = t.slice(Math.max(0, m.index - 40), m.index + m[0].length + 20);
    if (cislo(m[1]) <= 100 && !/spotreb|rocne|za rok|denne/.test(okoli)) { kwh = cislo(m[1]); break; }
  }
  const batKsM = /\b(\d{1,2}) ?(?:ks |kus\w* )?bateri/.exec(t) || /bateri\w* (\d{1,2}) ?(?:ks|kus)/.exec(t);
  const bezBaterie = /bez bateri|baterii? nechce|nechce bateri/.test(t);
  const sBaterii = !bezBaterie && (bateriePrani || kwh > 0);
  const hybrid = sBaterii || /hybrid/.test(t);

  // ── Střídač ──
  const znacka = ["goodwe", "solax", "deye", "huawei", "solaredge"].find((z) => t.replace(/good ?w[ei]+/g, "goodwe").replace(/sol[ao]x|so ?lax/g, "solax").replace(/solar edge/g, "solaredge").includes(z)) || "goodwe";
  const kwStr = new RegExp(`stridac\\w*[^.;\\n]{0,25}?${N} ?(?:kw\\b|kilowat)`).exec(t) || new RegExp(`${N} ?(?:kw|kilowat\\w*) (?:[a-z]+ )?stridac`).exec(t)
    || new RegExp(`(?:good ?we|solax|deye|huawei|solar ?edge) ${N} ?(?:kw\\b|kilowat)`).exec(t);
  const cil = kwStr ? cislo(kwStr[1]) : kwp * 0.95;
  const jednofaz = /(jedno|1) ?faz/.test(t);
  const stridace = c("stridace").map((x) => ({ x, i: infoStridace(x.name) })).filter((s) => s.i && s.i.znacka === znacka && s.i.hybrid === hybrid);
  const vhodne = (s) => stridace.filter(({ i }) => i.kw >= cil - 0.05 && (s ? (i.faze === 1) === jednofaz : true)).sort((a, b) => maCenu(b.x) - maCenu(a.x) || a.i.kw - b.i.kw || /AFCI/.test(b.x.name) - /AFCI/.test(a.x.name));
  const str = /water inverter/.test(t) ? { x: prvni("stridace", /water inverter/i), i: null }
    : typ === "FVO" && znacka === "goodwe" && cil <= 3.6 && !kwStr ? { x: prvni("stridace", /3600D-NS/), i: { znacka, hybrid: false } }
      : vhodne(true)[0] || vhodne(false)[0] || null;
  dej("stridac", str?.x, 1, "Bez střídače");
  if (!str?.x) pozor.push(`Střídač ${znacka} ${hybrid ? "hybridní" : "síťový"} pro ${kwp.toFixed(1).replace(".", ",")} kWp v ceníku není — vyber ho ručně.`);

  // ── Baterie a BMS podle střídače ──
  if (sBaterii) {
    const si = str?.i;
    const rec = Object.entries(BATERIE).filter(([k]) => k !== "us3000" || si?.napeti === "LV").find(([, b]) => b[0].test(t))?.[1]
      || (si?.napeti === "LV" ? BATERIE.us3000 : { solax: BATERIE.solax, deye: BATERIE.deye, goodwe: BATERIE.h3 }[si?.znacka]);
    const bat = rec && prvni("baterie", rec[1]);
    if (bat) {
      const modul = kwhBaterie(bat) || 1;
      let n = batKsM && !kwh ? Number(batKsM[1]) : Math.round((kwh || Math.max(kwp, 5)) / modul);
      if (!kwh && !batKsM) pozor.push("Velikost baterie v textu není — zvolil jsem ji podle výkonu panelů.");
      // „Jedna baterie“ v řeči znamená celé úložiště, ne jeden modul
      if (n < rec[3]) { pozor.push(`${bat.name}: nejméně ${rec[3]} moduly, upravil jsem počet.`); n = rec[3]; }
      if (n > rec[4]) pozor.push(`${bat.name}: ${n} modulů je víc než ${rec[4]} na jednu věž — zkontroluj zapojení.`);
      dej("baterie", bat, n, "Bez baterie");
      if (rec[2]) dej("bms", prvni("bms", rec[2]), 1, "Bez BMS"); else dej("bms", null, 0, "Bez BMS");
      if (!(Number(bat.kwh) > 0)) pozor.push(`${bat.name} nemá v ceníku kapacitu v kWh — v nabídce a dotaci se nezapočítá.`);
      const ocek = si?.napeti === "LV" ? BATERIE.us3000[1] : null;
      if (ocek && !ocek.test(bat.name)) pozor.push("Vybraná baterie je vysokonapěťová, střídač nízkonapěťový — nejdou dohromady.");
    } else {
      dej("baterie", null, 0, "Bez baterie"); dej("bms", null, 0, "Bez BMS");
      pozor.push("K tomuhle střídači neumím vybrat baterii — vyber ji ručně.");
    }
  } else {
    dej("baterie", null, 0, "Bez baterie"); dej("bms", null, 0, "Bez BMS");
    if (!bezBaterie && typ === "FVE") pozor.push("Baterie v textu není — nabídka je bez baterie.");
  }

  // ── Back-up („záloha 50 %“ je platba, ne back-up) ──
  const backupRe = /back ?-?up|bekap|fullback|zaloh(?:a|u|ou|ovan\w*|ovat|uje)? (?!\d|%|procent|plat|faktur)|vypad/;
  const backup = typ === "FVE" && jeKladne(t, backupRe);
  const bkp = backup && sBaterii ? prvni("ostatni", /cel\w* (dum|barak|domu|domacnost)|fullback/.test(t) ? (/automat/.test(t) ? /FullBack.*automat/ : /FullBack.*p.ep.na/) : /zasuvk/.test(t) ? /Back-up - 2x230 V [+] okruh [(]Z/ : /Back-up - okruhy [(]M5/) : null;
  dej("backup", bkp, 1, "Bez Back-up");
  if (backup && !sBaterii) pozor.push("Back-up bez baterie nejde — nechal jsem ho vypnutý.");

  // ── Wallbox, přebytky, bojler ──
  const wb = jeKladne(t, /wallbox|w[ao]l+ ?box|v[ao]l+ ?box|nabijeck|nabijeci stanic/);
  dej("wallbox", wb ? prvni("ostatni", /enelion/.test(t) ? /Enelion/ : znacka === "solax" ? (/22/.test(t) ? /X3-HAC.*22 kW [(]PXH/ : /X3-HAC.*11 kW [(]PXH/) : /^AZcharger/) : null, 1, "Bez Back-up");
  const stavajici = /(stavajici\w*|soucasn\w*|svuj|vlastni|uz ma\w*) (\w+ )?(bojler|ohrivac)|(bojler|ohrivac)\w* (uz )?(ma\b|maji|zustane|stavajici)/.test(t);
  const litry = /\b(125|160|200) ?(?:l\b|litr)/.exec(t);
  const novy = bojlerZminka && !stavajici && (!!litry || /nov\w* (\w+ )?(bojler|ohrivac)|vcetne bojler|s bojler/.test(t));
  const boj = novy ? prvni("bojlery", new RegExp(`^OKCE ${litry?.[1] || 160} l,? 2`)) : null;
  dej("bojler", boj, 1, "Bez bojleru");
  if (boj) { cfg.mdInstalater = 1; pozor.push("Nový bojler: přidal jsem 1 den instalatérských prací."); }
  else if (bojlerZminka) pozor.push("Bojler: počítám se stávajícím, nový v ceně není.");
  const reg = !/water inverter/.test(t) && (bojlerZminka || /az ?-?router|prebytk|regulac/.test(t));
  dej("regulace", reg ? prvni("regulace", /1x slave/) : null, 1, "Bez regulace");

  // ── Rozvaděč, dny práce, marže (podle firemních sestav LIGHT až E-MOBILITA) ──
  if (ks > 12) dej("rozvadecDc", prvni("rozvadec_dc", /2 string/), 1, cfg.rozvadecDc.name);
  cfg.mdElektro = ks > 20 ? 4 + Math.ceil((ks - 20) / 10) : ks > 16 || wb ? 4 : sBaterii ? 3 : 2;
  cfg.mdStrecha = ks > 20 ? Math.ceil(ks / 5) : ks > 14 ? 4 : 2;
  cfg.marze = typ === "FVE" ? 0.3 : ks > 12 ? 0.4 : 0.45; // FVE stejně jako sestava STANDARD
  if (/\b(firm[aeuy]|hal[auye]|provozovn|s[.] ?r[.] ?o|podnikatel)/.test(t)) { cfg.dph = 0.21; pozor.push("V textu je firma nebo hala — DPH 21 %. U rodinného domu změň na 12 %."); }

  // ── Dotace, doprava, elektroměr ──
  cfg.dotaceOn = jeKladne(t, /dotac/) && !/dotac\w* (nechce|neresi|ne\b)/.test(t);
  cfg.svcDotace = cfg.dotaceOn ? 1 : 0;
  cfg.dotaceZaklad = hybrid ? "Dotace Hybridní střídač" : "Dotace Síťový střídač";
  const kmM = new RegExp(`${N} ?(?:km\\b|kilometr)`).exec(t);
  if (kmM) {
    const tamZpet = /tam i? ?a? ?zp(et|atky)|celkem|obe cesty/.test(t.slice(kmM.index, kmM.index + 45));
    cfg.svcDopravaKm = Math.round(cislo(kmM[1]) * (tamZpet ? 1 : 2));
    if (!tamZpet) pozor.push(`Doprava: ${kmM[1]} km beru jako jednu cestu, počítám ${cfg.svcDopravaKm} km tam i zpět.`);
  } else pozor.push(`Vzdálenost v textu není — doprava je výchozích ${cfg.svcDopravaKm} km tam i zpět.`);
  if (/eg[.]? ?d\b|egd/.test(t)) cfg.elmr = prvni("elmr", /EG.D 1/)?.name || cfg.elmr;

  // ── Zákazník ──
  const email = (/[\w.+-]+@[\w-]+(?:[.][\w-]+)+/.exec(text) || [""])[0].toLowerCase();
  const telM = /(?:[+]?420[ ]?)?\b[2-7]\d{2}[ ]?\d{3}[ ]?\d{3}\b/.exec(text.replace(email, " "));
  const phone = telM ? telM[0].replace(/\s/g, "").replace(/^[+]?420(?=\d{9}$)/, "").replace(/(\d{3})(?=\d)/g, "$1 ") : "";
  const J = "\\p{Lu}[\\p{Ll}]+";
  const jm = new RegExp(`(?:[Pp]an[aíe]?|[Zz]ákazní(?:k|ce)|[Jj]méno|[Jj]menuje se|[Vv]olala?(?: mi)?)[: ]+(?:pan[aíe]? )?(${J}(?: ${J})?)`, "u").exec(text);
  const adM = /(?:adresa(?: instalace)?|bydli(?:ste)?|misto (?:instalace|realizace)|instalace (?:je |bude )?(?=v ))(?: je)?[: ]+(?:(?:v|ve|na) )?([^.;\n]{3,80}?)(?=[.;\n]|,? (?:tel|mail|e-mail|chce|chteji|email|a chce)|$)/.exec(norm(text));
  const adPoz = adM ? adM.index + adM[0].length - adM[1].length : -1;
  const zak = { name: jm?.[1] || "", phone, email, address: adM ? text.slice(adPoz, adPoz + adM[1].length).replace(/[\s,]+$/, "") : "" };
  const cifry = (s) => String(s || "").replace(/\D/g, "").slice(-9);
  const shoda = zakaznici.find((z) => !z.archived && ((email && [z.email, z.email_contact].some((e) => String(e || "").toLowerCase() === email)) || (cifry(phone).length === 9 && cifry(z.phone) === cifry(phone))))
    || (zak.name.includes(" ") ? zakaznici.find((z) => !z.archived && norm(z.name) === norm(zak.name)) : null);

  return { typ, cfg, zakaznik: zak, zakaznikId: shoda ? String(shoda.id) : "", pozor };
}

// Řádky sestavy pro kontrolu: [klíč v cfg, popis, kategorie ceníku, filtr]
export const RADKY_SESTAVY = [
  ["panel", "Panely", "panely"],
  ["konstrukce", "Střecha", "konstrukce"],
  ["stridac", "Střídač", "stridace"],
  ["baterie", "Baterie", "baterie"],
  ["bms", "BMS", "bms"],
  ["backup", "Back-up", "ostatni", /back-?up|FullBack|SmartGuard/i],
  ["wallbox", "Wallbox", "ostatni", /charger|wallbox|EV |HAC|^Bez/i],
  ["regulace", "Regulace přebytků", "regulace"],
  ["bojler", "Bojler", "bojlery"],
];
export const bezCenySestavy = (cfg, cenik) => [...RADKY_SESTAVY, ["rozvadecDc", "", "rozvadec_dc"], ["ostatniFixed", "", "ostatni"]].map(([k, , kat]) => {
  const r = cfg[k];
  if (!(Number(r?.qty) > 0) || /^Bez /.test(r.name)) return null;
  const x = (cenik[kat] || []).find((y) => y.name === r.name);
  return Number(x?.cena) > 0 || /^Bez /.test(x?.name || "") ? null : r.name;
}).filter(Boolean);
