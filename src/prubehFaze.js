// Průběh zakázky: Obchod → Back office (příprava) → Realizace → Back office
// (uzavření). Tady jsou jen data a čisté funkce — fáze, jejich úkoly, které
// úkoly tvoří bránu do další sekce a které fáze platí pro který typ zakázky.
// Komponenta je v Prubeh.jsx, uložený stav v tabulce zakazky_prubeh.

export const SEKCE = [
  { id: "ob", nazev: "Obchod", sloupec: "ob", barva: "#0369a1", svetla: "#e0f2fe", tmava: "#075985", role: "Obchodník" },
  { id: "bo", nazev: "Back office · příprava", sloupec: "bo", barva: "#b45309", svetla: "#fef3c7", tmava: "#92400e", role: "Kancelář" },
  { id: "re", nazev: "Realizace", sloupec: "re", barva: "#15803d", svetla: "#dcfce7", tmava: "#166534", role: "Technik" },
  { id: "uz", nazev: "Back office · uzavření", sloupec: "bo", barva: "#b45309", svetla: "#fef3c7", tmava: "#92400e", role: "Kancelář" },
];
export const sekceById = Object.fromEntries(SEKCE.map((s) => [s.id, s]));

// typy: "v" = vždy, "o" = jen někdy (appka se zeptá), "-" = přeskočí se.
// Nezadaný typ = "v". nazevTyp = jiný název fáze pro daný typ zakázky.
// dny = běžná doba fáze; po ní zakázka svítí „déle než obvykle“ a podle ní
// se předvyplní termín dalšího kroku. Admin je může upravit (Nastavení fází).
const ZAKLAD_FAZI = [
  { id: "poptavka", sekce: "ob", nazev: "Poptávka", nazevTyp: { REA: "Objednávka", TKF: "Objednávka", PRJ: "Objednávka" }, ukoly: [
    { id: "kontakt", text: "Kontakt a adresa zapsané" },
    { id: "pozadavek", text: "Vyjasněno, co zákazník chce" },
  ] },
  // fotky: u úkolu je tlačítko Nahrát fotky (hodnota = kategorie fotky).
  // udaje: u úkolu je formulář technických údajů odběrného místa.
  // smlouva: u úkolu je tlačítko Vygenerovat smlouvu.
  { id: "obhlidka", sekce: "ob", nazev: "Obhlídka", nazevTyp: { SRV: "Diagnostika" }, typy: { REA: "-", TKF: "-", PRJ: "o" }, ukoly: [
    { id: "provedena", text: "Obhlídka / diagnostika provedená" },
    { id: "podklady", text: "Fotky a zaměření uložené", fotky: "Obhlídka" },
    { id: "udaje", text: "Technické údaje (EAN, jistič, fáze)", udaje: true, auto: "udajeVyplnene" },
  ] },
  { id: "nabidka", sekce: "ob", nazev: "Nabídka", typy: { REA: "-", TKF: "o", PRJ: "o" }, ukoly: [
    { id: "nacenena", text: "Nabídka naceněná", auto: "nabidkaPropojena" },
    { id: "odeslana", text: "Nabídka odeslaná zákazníkovi", auto: "nabidkaOdeslana" },
  ] },
  { id: "jednani", sekce: "ob", nazev: "Jednání", typy: { REA: "-", TKF: "-", PRJ: "-" }, ukoly: [
    { id: "odpoved", text: "Zákazník se k nabídce vyjádřil", auto: "nabidkaRozhodnuta" },
  ] },
  { id: "smlouva", sekce: "ob", nazev: "Smlouva", nazevTyp: { SRV: "Objednávka" }, typy: { REA: "-", TKF: "-", PRJ: "-" }, ukoly: [
    { id: "podpis", text: "Smlouva / objednávka podepsaná", brana: true, smlouva: true },
  ] },

  { id: "zaloha", sekce: "bo", nazev: "Záloha", typy: { SRV: "o", REA: "-", TKF: "-", PRJ: "o" }, ukoly: [
    { id: "faktura", text: "Zálohová faktura vystavená", zalohovaFaktura: true },
    { id: "zaplacena", text: "Záloha zaplacená", brana: true },
  ] },
  // Projekt: FVE mají typové projekty (vybere se jeden), hromosvod a elektroinstalace vždy individuální projekt.
  { id: "dokumentace", sekce: "bo", nazev: "Projekt", typy: { FVR: "o", SRV: "-", REA: "-", TKF: "-", PRJ: "-" }, ukoly: [
    { id: "typovy", text: "Typový projekt vybraný", jenTypy: ["FVE", "FVR", "FVO"], typovyProjekt: true },
    { id: "ind_zadan", text: "Individuální projekt zadaný projektantovi", jenTypy: ["HRM", "ELK"] },
    { id: "ind_hotovy", text: "Individuální projekt hotový", jenTypy: ["HRM", "ELK"] },
    { id: "projekt", text: "Projekt / schéma zapojení hotové", krome: ["FVE", "FVR", "FVO", "HRM", "ELK"] },
  ] },
  { id: "distributor", sekce: "bo", nazev: "Distributor", typy: { FVR: "o", FVO: "o", SRV: "-", HRM: "-", ELK: "o", REA: "-", TKF: "-", PRJ: "-" }, ukoly: [
    // auto "m_…" = úkol se odškrtne sám, když je vyplněný úřední milník (milnikyZakazky.js)
    { id: "zadost", text: "Žádost u distributora podaná", auto: "m_zadost_pripojeni", pripojeniKrome: ["egd_s", "egd_bez"] },
    { id: "souhlas", text: "Souhlas distributora", brana: true, auto: "m_sop_prijata", pripojeniKrome: ["egd_s", "egd_bez"] },
    // EG.D s přetoky (výrobna do 100 kW na NN): žádost a smlouva o připojení PŘED instalací
    { id: "egd_zadost", text: "EG.D: žádost o připojení výrobny podaná (sop.distribuce24.cz – jednopólové schéma, souhlas vlastníka D34)", auto: "m_zadost_pripojeni", pripojeni: ["egd_s"] },
    { id: "egd_sop", text: "EG.D: smlouva o připojení podepsaná a vrácená (návrh do 15 prac. dnů, vrátit do 30 dnů)", brana: true, auto: "m_sop_prijata", pripojeni: ["egd_s"] },
    // EG.D bez přetoků (zjednodušené připojení mikrozdroje): žádost až PO instalaci, před ní jen ověření
    { id: "egd_impedance", text: "EG.D bez přetoků: impedance smyčky změřená revizním technikem před instalací (do 0,47 Ω; zdroj do 10 A do 0,75 Ω)", brana: true, pripojeni: ["egd_bez"] },
    { id: "egd_podminky", text: "EG.D bez přetoků: ověřeno – výkon do 10,8 kW, do 16 A na fázi, střídač max. 11 kW, technicky zamezen přetok do sítě", brana: true, pripojeni: ["egd_bez"] },
  ] },
  { id: "dotace", sekce: "bo", nazev: "Dotace", typy: { FVE: "o", FVR: "o", FVO: "o", SRV: "-", HRM: "-", ELK: "-", REA: "-", TKF: "-", PRJ: "-" }, ukoly: [
    { id: "zadost", text: "Žádost o dotaci podaná", auto: "m_dotace_podana" },
  ] },
  { id: "material", sekce: "bo", nazev: "Materiál a termín", nazevTyp: { SRV: "Termín", REA: "Termín a materiál", TKF: "Termín" }, typy: { PRJ: "-" }, ukoly: [
    { id: "objednan", text: "Materiál objednaný (nebo skladem)", brana: true, material: true, krome: ["TKF"] },
    { id: "podklady", text: "Podklady k elektrárně (projekt, schéma, výrobní čísla, přístup do monitoringu)", jenTypy: ["TKF"] },
    { id: "termin", text: "Termín potvrzený zákazníkem / objednatelem", brana: true },
    { id: "tym", text: "Tým naplánovaný" },
  ] },

  // Projekce (PRJ): 3D návrh FVE / hromosvodu, statika, elektro projekt — služba
  // k zakázce nebo samostatná zakázka. Dělá se v kanceláři (back office).
  { id: "zpracovani", sekce: "bo", nazev: "Zpracování projekce", vychozi: "-", typy: { PRJ: "v" }, ukoly: [
    { id: "podklady", text: "Podklady od objednatele převzaté (fotky, rozměry, výkresy, technické údaje)" },
    { id: "navrh", text: "Návrh / výpočet / výkres zpracovaný (3D návrh, Statika, Elektro CAD)" },
    { id: "kontrola", text: "Zkontrolované a podepsané projektantem", brana: true },
  ] },

  { id: "priprava", sekce: "re", nazev: "Příprava", typy: { TKF: "-", PRJ: "-" }, ukoly: [
    { id: "vydan", text: "Materiál vydaný / naložený" },
    { id: "lide", text: "Lidé a doprava zajištění" },
  ] },
  // Montáž je jeden krok; u FVE a hromosvodu se dělí na části (cast), které
  // dělají různé party v libovolném pořadí: FVE střecha + elektro, hromosvod
  // střecha (jímací soustava) + uzemnění. jenTypy / krome = pro které typy
  // zakázky úkol platí (ostatní typy mají jednoduchou Montáž).
  { id: "montaz", sekce: "re", nazev: "Montáž", nazevTyp: { SRV: "Servis" }, typy: { TKF: "-", PRJ: "-" }, ukoly: [
    { id: "hotovo", text: "Práce na místě dokončené", krome: ["FVE", "FVO", "FVR", "HRM"] },
    { id: "fotky", text: "Fotky z realizace uložené", fotky: "Po montáži", krome: ["FVE", "FVO", "FVR", "HRM"] },
    // FVE (i ohřev vody a rozšíření)
    { id: "strecha", cast: "strecha", text: "Konstrukce a panely na střeše namontované", jenTypy: ["FVE", "FVO", "FVR"] },
    { id: "strecha_fotky", cast: "strecha", text: "Fotky ze střechy uložené", fotky: "Střecha", jenTypy: ["FVE", "FVO", "FVR"] },
    { id: "elektro", cast: "elektro", text: "Elektroinstalace hotová (střídač, rozvaděče, kabeláž)", jenTypy: ["FVE", "FVO", "FVR"] },
    { id: "elektro_fotky", cast: "elektro", text: "Fotky elektra a hotového díla uložené", fotky: "Po montáži", jenTypy: ["FVE", "FVO", "FVR"] },
    // Hromosvod
    { id: "jimaci", cast: "strecha", text: "Jímací soustava a svody namontované", jenTypy: ["HRM"] },
    { id: "jimaci_fotky", cast: "strecha", text: "Fotky ze střechy uložené", fotky: "Střecha", jenTypy: ["HRM"] },
    { id: "zemnic", cast: "uzemneni", text: "Zemnič uložený a propojený se svody", jenTypy: ["HRM"] },
    { id: "mereni", cast: "uzemneni", text: "Zemní odpor změřený", jenTypy: ["HRM"] },
    { id: "uzemneni_fotky", cast: "uzemneni", text: "Fotky uzemnění a hotového díla uložené", fotky: "Uzemnění", jenTypy: ["HRM"] },
  ] },
  // Technická kontrola FVE (TKF): měření a zkušební zpráva dle ČSN EN 62446-1
  // — formulář „Technická kontrola FVE“ v záložce Formuláře zakázky.
  { id: "kontrola", sekce: "re", nazev: "Kontrola na místě", vychozi: "-", typy: { TKF: "v" }, ukoly: [
    { id: "vizualni", text: "Vizuální kontrola pole, konstrukce, kabeláže a rozvaděčů" },
    { id: "mereni", text: "Měření stringů (Voc, Isc, polarita, izolační odpor) a spojitosti PE" },
    { id: "technologie", text: "Střídače a baterie zkontrolované (chyby, SOH, BMS)" },
    { id: "termo", text: "Termovizní kontrola (pokud se dělá)" },
    { id: "fotky", text: "Fotky technologie a panelů uložené", fotky: "Kontrola FVE" },
  ] },
  { id: "zprava", sekce: "re", nazev: "Zkušební zpráva", vychozi: "-", typy: { TKF: "v" }, ukoly: [
    { id: "vyplnena", text: "Zkušební zpráva vyplněná (Formuláře → Technická kontrola FVE)" },
    { id: "zaver", text: "Závěr a doporučení / zjištěné závady zapsané" },
    { id: "ulozena", text: "Zpráva uložená do Dokumentů (PDF / Word)", brana: true },
  ] },
  { id: "zprovozneni", sekce: "re", nazev: "Zprovoznění", typy: { SRV: "-", HRM: "-", REA: "o", TKF: "-", PRJ: "-" }, ukoly: [
    { id: "test", text: "Zprovozněno a otestováno" },
  ] },
  { id: "revize", sekce: "re", nazev: "Revize", typy: { SRV: "o", REA: "o", TKF: "o", PRJ: "-" }, ukoly: [
    { id: "zprava", text: "Revizní zpráva hotová", brana: true, auto: "m_revize" },
  ] },
  { id: "predani", sekce: "re", nazev: "Předání", typy: { TKF: "-", PRJ: "-", REA: "-" }, ukoly: [ // REA: předává se objednateli (fáze Odeslání objednateli), ne zákazníkovi
    { id: "protokol", text: "Předávací protokol podepsaný", brana: true },
    { id: "zaskoleni", text: "Zákazník seznámený s obsluhou" },
  ] },

  { id: "pripojeni", sekce: "uz", nazev: "Připojení", typy: { FVR: "o", SRV: "-", HRM: "-", ELK: "o", REA: "-", TKF: "-", PRJ: "-" }, ukoly: [
    { id: "ppp", text: "Uvedeno do provozu u distributora", auto: "m_pretoky", pripojeniKrome: ["egd_s", "egd_bez"] },
    // EG.D bez přetoků: žádost po instalaci → smlouva → subjekt zúčtování → elektroměr (bez UTP a KPO)
    { id: "egd_bez_zadost", text: "EG.D: žádost o zjednodušené připojení podaná po instalaci (Distribuce24) – technická zpráva s nastavením ochran a jednopólové schéma, výchozí revize s impedancí, Instalační dokument A1, protokol PPDS P4 střídače", auto: "m_zadost_pripojeni", pripojeni: ["egd_bez"] },
    { id: "egd_bez_sop", text: "EG.D: smlouva o připojení podepsaná a vrácená (přijde do 10 prac. dnů, vrátit do 30 dnů)", brana: true, auto: "m_sop_prijata", pripojeni: ["egd_bez"] },
    { id: "egd_bez_sz", text: "Subjekt zúčtování pro dodávkový EAN zajištěný (i při nulovém rezervovaném výkonu)", pripojeni: ["egd_bez"] },
    { id: "egd_bez_elm", text: "Elektroměr vyměněný EG.D", brana: true, auto: "m_pretoky", pripojeni: ["egd_bez"] },
    // EG.D s přetoky: subjekt zúčtování → žádost o UTP → KPO → elektroměr
    { id: "egd_sz", text: "Subjekt zúčtování / výkup přetoků sjednaný (do té doby zamezit dodávce do sítě)", pripojeni: ["egd_s"] },
    { id: "egd_utp", text: "EG.D: žádost o umožnění trvalého provozu (UTP) podaná – ppp.distribuce24.cz nebo D50, do 12 měsíců od termínu v SoP (revize, Instalační dokument A1, protokol o nastavení ochran)", pripojeni: ["egd_s"] },
    { id: "egd_kpo", text: "EG.D: Konečné provozní oznámení (KPO) přijaté", brana: true, pripojeni: ["egd_s"] },
    { id: "egd_elm", text: "Elektroměr vyměněný – výrobna v trvalém provozu", brana: true, auto: "m_pretoky", pripojeni: ["egd_s"] },
  ] },
  // Jen u realizace na objednávku (REA): objednatel dostane fotky, předávací
  // protokol a uzavírací e-mail (tlačítko Připravit uzavírací e-mail).
  { id: "odeslani", sekce: "uz", nazev: "Odeslání objednateli", vychozi: "-", typy: { REA: "v" }, ukoly: [
    { id: "fotky", text: "Fotky z realizace odeslané objednateli" },
    { id: "protokol", text: "Předávací protokol odeslaný objednateli" },
    { id: "email", text: "Uzavírací e-mail odeslaný", brana: true, email: true },
  ] },
  { id: "odeslani_zpravy", sekce: "uz", nazev: "Odeslání zprávy", vychozi: "-", typy: { TKF: "v" }, ukoly: [
    { id: "zprava", text: "Zkušební zpráva a fotky odeslané objednateli / zákazníkovi", brana: true },
    { id: "zavady", text: "Nabídka na odstranění závad připravená (pokud byly zjištěné)" },
  ] },
  { id: "predani_projekce", sekce: "uz", nazev: "Předání projekce", vychozi: "-", typy: { PRJ: "v" }, ukoly: [
    { id: "odeslano", text: "Dokumentace odeslaná objednateli (PDF / výkresy / soupis)", brana: true },
    { id: "ulozeno", text: "Uloženo do Dokumentů zakázky" },
  ] },
  { id: "vyuctovani", sekce: "uz", nazev: "Vyúčtování", ukoly: [
    // u REA tlačítko Nacenění realizace (Excel / ceník podle skutečnosti) → faktura
    { id: "faktura", text: "Konečná faktura vystavená", naceneniRea: true, dofakturace: true },
    { id: "zaplaceno", text: "Doplatek zaplacený", brana: true },
  ] },
  { id: "archiv", sekce: "uz", nazev: "Archiv", ukoly: [
    { id: "dokumenty", text: "Dokumenty uložené" },
    { id: "servis", text: "Servisní / revizní termín naplánovaný", krome: ["TKF", "PRJ"] },
    { id: "pristi", text: "Příští technická kontrola naplánovaná", jenTypy: ["TKF"] },
  ] },
];
const BEZNE_DNY = { poptavka: 2, obhlidka: 7, nabidka: 5, jednani: 14, smlouva: 7, zaloha: 7, dokumentace: 7, distributor: 30, dotace: 14, material: 14, priprava: 2, montaz: 5, zprovozneni: 2, revize: 7, predani: 3, odeslani: 2, pripojeni: 30, kontrola: 2, zprava: 3, zpracovani: 7, predani_projekce: 2, odeslani_zpravy: 2, vyuctovani: 14, archiv: 7 };
ZAKLAD_FAZI.forEach((f) => { f.dny = BEZNE_DNY[f.id] || 7; });

// Platná konfigurace = základ + úpravy admina (app_settings, klíč NASTAVENI_KEY):
// { faze: { [id]: { dny, typy: {FVE:"v"|"o"|"-"}, ukoly: [{id, text, brana, auto}] } } }.
// FAZE a fazeById se přestaví na místě, ať je všude stejná platná verze.
export const NASTAVENI_KEY = "prubeh_nastaveni";
export const FAZE = [];
export const fazeById = {};
export const zakladFaze = (id) => ZAKLAD_FAZI.find((f) => f.id === id);
export function pouzijNastaveni(nastaveni) {
  const upr = nastaveni?.faze || {};
  const nove = ZAKLAD_FAZI.map((f) => {
    const u = upr[f.id] || {};
    // Úkoly upravené adminem si ponechají tlačítka a formuláře ze základu (podle id).
    const ukoly = Array.isArray(u.ukoly) && u.ukoly.length
      ? u.ukoly.filter((x) => String(x.text || "").trim()).map((x) => {
        const z = f.ukoly.find((b) => b.id === x.id);
        return z ? { fotky: z.fotky, udaje: z.udaje, smlouva: z.smlouva, email: z.email, material: z.material, naceneniRea: z.naceneniRea, zalohovaFaktura: z.zalohovaFaktura, dofakturace: z.dofakturace, cast: z.cast, jenTypy: z.jenTypy, krome: z.krome, pripojeni: z.pripojeni, pripojeniKrome: z.pripojeniKrome, ...x, auto: x.auto || z.auto } : x;
      })
      : f.ukoly;
    return {
      ...f,
      dny: Number(u.dny) > 0 ? Number(u.dny) : f.dny,
      typy: { ...(f.typy || {}), ...(u.typy || {}) },
      ukoly,
    };
  });
  FAZE.length = 0;
  FAZE.push(...nove);
  Object.keys(fazeById).forEach((k) => delete fazeById[k]);
  nove.forEach((f) => { fazeById[f.id] = f; });
}
pouzijNastaveni(null);
export const PRAVIDLA_TYPU = [["v", "vždy"], ["o", "někdy"], ["-", "ne"]];
export const PRVNI_FAZE = "poptavka";

export const TYPY = [
  { id: "FVE", label: "FVE — Fotovoltaika" },
  { id: "FVR", label: "FVR — FVE rozšíření" },
  { id: "FVO", label: "FVO — FVE ohřev vody" },
  { id: "REA", label: "REA — Realizace na objednávku" },
  { id: "HRM", label: "HRM — Hromosvody" },
  { id: "ELK", label: "ELK — Elektroinstalace" },
  { id: "SRV", label: "SRV — Servis" },
  { id: "TKF", label: "TKF — Technická kontrola FVE" },
  { id: "PRJ", label: "PRJ — Projekce (3D návrh, statika, elektro projekt)" },
];
// Starší zakázky mají typ volným textem ("FVE instalace") — převést na kód.
export const normalizujTyp = (t) => {
  const s = String(t || "").toUpperCase();
  return TYPY.find((x) => s.startsWith(x.id))?.id || (s.includes("FVE") ? "FVE" : "");
};

// Odkud poptávka přišla (sloupec zdroj) + podrobnost v kampan (název kampaně, kdo doporučil…).
export const ZDROJE = [
  { id: "facebook", label: "Facebook", kratky: "Facebook", barva: "#1877F2", svetla: "#e7f0fe" },
  { id: "instagram", label: "Instagram", kratky: "Instagram", barva: "#c13584", svetla: "#fce7f3" },
  { id: "web", label: "Formulář webu", kratky: "Web", barva: "#0f766e", svetla: "#ccfbf1" },
  { id: "fve_hlidani", label: "FVE hlídání", kratky: "FVE hlídání", barva: "#b45309", svetla: "#fef3c7" },
  { id: "doporuceni", label: "Doporučení", kratky: "Doporučení", barva: "#7c3aed", svetla: "#ede9fe" },
  { id: "jine", label: "Jiné", kratky: "Jiné", barva: "#475569", svetla: "#f1f5f9" },
];
export const zdrojById = Object.fromEntries(ZDROJE.map((z) => [z.id, z]));

// Kdo je na tahu (sloupec duvod_cekani): prázdné = my (firma), jinak na koho čekáme.
// kratky = štítek v seznamu a v okně zakázky.
export const DUVODY_CEKANI = [
  { id: "zakaznik", label: "Čeká na zákazníka", kratky: "Zákazník" },
  { id: "distributor", label: "Čeká na distributora", kratky: "Distributor" },
  { id: "material", label: "Čeká na dodavatele (materiál)", kratky: "Dodavatel" },
  { id: "podklady", label: "Chybí podklady", kratky: "Podklady" },
  { id: "jine", label: "Čeká na něco jiného", kratky: "Jiné" },
];
export const nazevDuvodu = (id) => DUVODY_CEKANI.find((d) => d.id === id)?.label || "";
export const naTahuMy = (z) => !z.duvod_cekani;
export const naTahuKratky = (z) => (naTahuMy(z) ? "My" : DUVODY_CEKANI.find((d) => d.id === z.duvod_cekani)?.kratky || "Jiné");

// Plánované člověko-dny (MD) z nabídky: u FVE/FVR z kalkulace (elektro +
// střecha + instalatér), jinak z interního nacenění (dny × lidi u řádků v MD
// + samostatné položky; řádky po bodech/hodinách do MD nepočítají).
export function planovaneMd(qd, typ) {
  if (!qd) return 0;
  if (typ === "FVE" || typ === "FVR" || typ === "FVO") {
    const f = qd.fve || {};
    return (Number(f.mdElektro) || 0) + (Number(f.mdStrecha) || 0) + (Number(f.mdInstalater) || 0);
  }
  const i = qd.interni || {};
  const zRadku = (i.radky || []).reduce((s, r) => (r.jednotka === "bod" || r.jednotka === "hod"
    ? s : s + (Number(r.pocetMd) || 0) * (Number(r.pocetLidi) || 1)), 0);
  return zRadku + (i.polozky || []).reduce((s, p) => s + (Number(p.md) || 0), 0);
}

export const nazevFaze = (f, typ) => (f?.nazevTyp?.[typ]) || f?.nazev || "";
// vychozi = pravidlo pro typy, které fáze nevyjmenovává (např. fáze jen pro REA).
export const pravidlo = (f, typ) => (f.typy && f.typy[typ]) || f.vychozi || "v";

// Platí fáze pro tuhle zakázku? "-" nikdy; "o" jen když ji zakázka potřebuje
// nebo o ní ještě nerozhodla (pak se na ni appka zeptá); přeskočené ne.
export function fazePlati(f, z) {
  const p = pravidlo(f, z.typ);
  if (p === "-") return false;
  if ((z.preskocene || []).includes(f.id)) return false;
  return true;
}
// Volitelná fáze, o které se ještě nerozhodlo → zeptat se.
export const fazeKRozhodnuti = (f, z) => pravidlo(f, z.typ) === "o"
  && !(z.preskocene || []).includes(f.id) && !(z.potrebne || []).includes(f.id);

export const platneFaze = (z) => FAZE.filter((f) => fazePlati(f, z));
export const fazeSekce = (z, sekceId) => platneFaze(z).filter((f) => f.sekce === sekceId);

// ── Souběžná oddělení ──
// Po obchodu běží kancelář (bo) a realizace (re) souběžně, každá ve své fázi
// (zakazky_prubeh.oddeleni, logika v oddeleniZakazky.js). Materiál a termín
// patří back office (objednává kancelář), stejně jako uzavření (připojení, vyúčtování, archiv), na
// které back office čeká, až realizace skončí. Řádek „pohled oddělení“ (z._odd) má ve faze
// fázi daného oddělení — dalsiFaze / predchoziFaze pak chodí jen po ní.
export const CEKA = "__ceka";       // oddělení čeká (na obchod / na dokončení realizace)
export const HOTOVO = "__hotovo";   // oddělení má hotovo
export const oddFaze = (f) => (!f ? null : f.sekce === "ob" ? "ob" : f.sekce === "re" ? "re" : "bo");
export const FAZE_CEKA_RE = { id: CEKA, sekce: "bo", nazev: "Čeká na dokončení realizace", ukoly: [], dny: 999 };
export const FAZE_RE_HOTOVO = { id: HOTOVO, sekce: "re", nazev: "Realizace hotová", ukoly: [], dny: 999 };

export function dalsiFaze(z) {
  const i = FAZE.findIndex((f) => f.id === z.faze);
  if (z._odd) {
    const dalsi = FAZE.slice(i + 1).find((f) => oddFaze(f) === z._odd && fazePlati(f, z)) || null;
    if (z._odd === "re" && !dalsi) return FAZE_RE_HOTOVO;
    if (z._odd === "bo" && dalsi?.sekce === "uz" && fazeById[z.faze]?.sekce !== "uz" && z._st?.re?.faze !== HOTOVO) return FAZE_CEKA_RE;
    return dalsi;
  }
  return FAZE.slice(i + 1).find((f) => fazePlati(f, z)) || null;
}
export function predchoziFaze(z) {
  const i = FAZE.findIndex((f) => f.id === z.faze);
  return FAZE.slice(0, Math.max(0, i)).reverse().find((f) => fazePlati(f, z) && (!z._odd || oddFaze(f) === z._odd)) || null;
}

// Úkoly fáze, které platí pro daný typ zakázky (jenTypy / krome).
// Režim připojení výrobny (Podklady → Odběrné místo): „egd_s“ / „egd_bez“, jinak null.
// Podle něj se ve fázích Distributor a Připojení ukážou kroky EG.D s přetoky / bez přetoků.
export function rezimPripojeni(z) {
  const o = z?.podklady?.odberne || {};
  if (!/EG\.?D/i.test(String(o.distribuce || ""))) return null;
  if (/^Bez/i.test(String(o.pretoky || ""))) return "egd_bez";
  if (/^S /i.test(String(o.pretoky || ""))) return "egd_s";
  return null;
}
// druhý parametr: zakázka (typ + režim připojení), u starších volání jen typ
export const ukolyPro = (faze, zNeboTyp) => {
  const typ = typeof zNeboTyp === "object" ? zNeboTyp?.typ : zNeboTyp;
  const rezim = typeof zNeboTyp === "object" ? rezimPripojeni(zNeboTyp) : null;
  return (faze?.ukoly || []).filter((u) => (!u.jenTypy || u.jenTypy.includes(typ)) && !(u.krome || []).includes(typ)
    && (!u.pripojeni || u.pripojeni.includes(rezim)) && !(u.pripojeniKrome || []).includes(rezim));
};

// Části montáže (úkoly s „cast“) — dělají je různé party v libovolném pořadí.
export const CASTI_MONTAZE = {
  strecha: { nazev: "Střecha", ikona: "🏠", nazevTyp: { HRM: "Střecha — jímací soustava" } },
  elektro: { nazev: "Elektro", ikona: "⚡" },
  uzemneni: { nazev: "Uzemnění", ikona: "⏚" },
};
export const nazevCasti = (id, typ) => CASTI_MONTAZE[id]?.nazevTyp?.[typ] || CASTI_MONTAZE[id]?.nazev || id;

// Úkol je hotový ručně (hotove_ukoly) nebo automaticky z propojené nabídky.
export function ukolHotovy(z, faze, ukol, auto = {}) {
  if (ukol.auto && auto[ukol.auto]) return true;
  return !!(z.hotove_ukoly || {})[`${faze.id}.${ukol.id}`];
}
export const fazeHotova = (z, faze, auto) => ukolyPro(faze, z).every((u) => ukolHotovy(z, faze, u, auto));
// Termín podle běžné doby fáze (od vstupu do fáze).
export function terminFaze(faze, odIso) {
  const d = odIso ? new Date(odIso) : new Date();
  d.setDate(d.getDate() + (Number(faze?.dny) || 7));
  return d.toLocaleDateString("sv-SE");
}
export const prvniNehotovy = (z, faze, auto) => ukolyPro(faze, z).find((u) => !ukolHotovy(z, faze, u, auto)) || null;

// Brána = úkoly označené "brana" ve fázích sekce, kde zakázka právě je.
export function branaSekce(z, auto) {
  const sekce = fazeById[z.faze]?.sekce;
  return fazeSekce(z, sekce).flatMap((f) => ukolyPro(f, z).filter((u) => u.brana)
    .map((u) => ({ text: u.text, hotovo: ukolHotovy(z, f, u, auto) })));
}
export const NAZEV_BRANY = { ob: "Brána do back office", bo: "Brána do realizace", re: "Brána k uzavření", uz: "Uzavření zakázky" };

// Postup v jedné sekci pro přehled: null = sekce ještě nezačala,
// "hotovo" = sekce za námi, jinak { poradi, celkem, nazev }.
export function postupSekce(z, sekceIds) {
  const aktualni = fazeById[z.faze];
  const poradiSekci = ["ob", "bo", "re", "uz"];
  const ia = poradiSekci.indexOf(aktualni?.sekce);
  const vSekci = sekceIds.includes(aktualni?.sekce);
  if (z.stav === "uzavrena") return "hotovo";
  if (vSekci) {
    const fz = fazeSekce(z, aktualni.sekce);
    const idx = fz.findIndex((f) => f.id === z.faze);
    return { poradi: idx + 1, celkem: fz.length, nazev: nazevFaze(aktualni, z.typ), sekce: aktualni.sekce };
  }
  const posledni = Math.max(...sekceIds.map((s) => poradiSekci.indexOf(s)));
  const prvni = Math.min(...sekceIds.map((s) => poradiSekci.indexOf(s)));
  if (ia > posledni) return "hotovo";
  if (ia < prvni) return null;
  // mezi (Back office · příprava hotová, zakázka v realizaci)
  return "hotovo";
}

// Stav starých zakázek (contracts.status) a obchodních případů → fáze.
export const FAZE_ZE_STAVU_ZAKAZKY = { "Nová": "zaloha", "Aktivní": "montaz", "Probíhá": "montaz", "Dokončena": "vyuctovani", "Fakturována": "archiv" };
export const FAZE_ZE_STAGE = { "Nový": "poptavka", "Jednání": "obhlidka", "Nabídka": "nabidka", "Vyhráno": "smlouva" };
// Fáze → stav staré zakázky, ať ostatní obrazovky (reporty, seznam zakázek) sedí.
export const STAV_ZAKAZKY_ZE_SEKCE = { bo: "Nová", re: "Probíhá", uz: "Dokončena" };
export const STAGE_Z_FAZE = { poptavka: "Nový", obhlidka: "Jednání", nabidka: "Nabídka", jednani: "Nabídka", smlouva: "Nabídka" };
