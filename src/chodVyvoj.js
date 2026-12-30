// ─── Chod aplikace: podklady pro pohled Pro vývoj (vidí jen administrátor) ───
// Co je automatické a jak bloky reagují na sebe. Ověřeno proti databázi
// (triggery, cron) a kódu k datu OVERENO; po změně automatiky uprav i tady.
// blok = id políčka z UZLY (chodAplikace.js).
export const OVERENO = "30. 12. 2026";

export const STAVY = {
  samo: { nazev: "Samo", popis: "aplikace to udělá bez člověka" },
  castecne: { nazev: "Zčásti", popis: "aplikace připraví, člověk potvrdí" },
  rucne: { nazev: "Ručně", popis: "musí to udělat člověk" },
  stoji: { nazev: "Stojí", popis: "mělo by jít samo, ale nefunguje" },
};

// [blok, co, stav, kdy nebo kdo, kde je to v systému, zádrhel (proč to stojí nebo vázne), řešení]
export const AUTOMATY = [
  ["facebook", "Poptávka z Facebooku se založí v Průběhu", "samo", "hned, pojistka každých 15 minut", "funkce meta-leady", ""],
  ["web", "Poptávka z webu se založí v Průběhu", "samo", "hned po příchodu e-mailu, pojistka každou hodinu", "trigger posta_web_poptavka, cron web-poptavky", ""],
  ["prubeh", "Číslo leadu a poděkování zákazníkovi", "samo", "po založení poptávky", "triggery cislo_leadu a lead_odpoved, funkce automatizace", ""],
  ["prubeh", "První telefonát a domluva obhlídky", "rucne", "obchodník", "", ""],
  ["prubeh", "Odškrtávání úkolů podle nabídky, technických údajů, úředních dat a nahraných fotek", "samo", "po uložení", "autoZ v Prubeh.jsx, milnikyZakazky.js", "Zaplacená faktura neodškrtne úkol u zakázky, i když o platbě aplikace ví.", "Po spárování platby odškrtnout úkol samo."],
  ["prubeh", "Posun do dalšího kroku", "castecne", "aplikace zkontroluje, člověk potvrdí", "prubehKontroly.js, posunDal", "Rychlá tlačítka v Leadech posunou zakázku bez kontrol.", "Nechat tak, nebo kontroly přidat i tam."],
  ["prubeh", "Určení člověka za back office a realizaci", "rucne", "vedení", "vlastnik_bo, vlastnik_re", "Dokud není určený, oznámení o předané zakázce nikomu nepřijde.", "Vybrat člověka u zakázky, nebo nastavit výchozího za každé oddělení."],
  ["naceneni", "Výpočet nabídky a Word", "castecne", "aplikace spočítá, obchodník zkontroluje a odešle", "Pricing.jsx, FveCalculator.jsx", ""],
  ["naceneni", "Nabídka odeslaná z aplikace posune zakázku do Jednání", "samo", "po odeslání", "posunoutObchodPoOdeslani v Pricing.jsx", ""],
  ["naceneni", "Stav nabídky, když odešla mimo aplikaci", "rucne", "obchodník", "quotes.status", "Aplikace o odeslání neví, nabídka zůstane jako Návrh a zakázka se neposune.", "Posílat nabídky z aplikace, nebo stav přepnout ručně."],
  ["posta", "Načítání firemní schránky", "samo", "každé 2 minuty", "funkce posta", ""],
  ["posta", "Odpovědi zákazníkům", "castecne", "Eiva připraví návrh, člověk odešle", "posta_koncepty", ""],
  ["dokumenty", "Smlouva, plná moc, protokol a úřední formuláře", "castecne", "vyplní se ze zakázky, člověk zkontroluje", "public/templates, public/formulare", "Hromosvod a elektroinstalace nemají vlastní smlouvu a protokol.", "Doplnit šablony."],
  ["dokumenty", "Přesun souborů na OneDrive", "samo", "každou noc", "funkce onedrive-presun", ""],
  ["projekce", "Uložení projektu a výkresu k zakázce", "rucne", "projektant", "", "Vygenerovaný projekt se jen stáhne do počítače, k zakázce ho musí někdo nahrát.", "Ukládat projekt rovnou k zakázce."],
  ["prubeh", "Žádosti distributorovi a o dotaci", "rucne", "back office na portálech úřadů", "termíny v zakazky_prubeh.milniky", "Portály úřadů nejsou s aplikací propojené, hlídá se jen dlouhé čekání.", ""],
  ["faktury", "Zálohová a konečná faktura", "castecne", "předvyplní se, vystaví ji člověk", "ZalohovaFaktura.jsx, DofakturaceFaktura.jsx", "Úkol se odškrtne jen u faktury vystavené z platebního kalendáře.", "Odškrtnout ho i u faktury vystavené jinde."],
  ["faktury", "Spárování plateb", "castecne", "nahraje se výpis a potvrdí shody", "ParovaniPlateb.jsx", "Banka není napojená přímo, bez nahraného výpisu aplikace o platbě neví.", "Nahrávat výpis pravidelně."],
  ["faktury", "Upomínky", "castecne", "aplikace upozorní a připraví, odešle člověk", "invoicingUtils.js", ""],
  ["fronta", "Načítání přijatých faktur z e-mailu", "stoji", "naplánovaná úloha mimo aplikaci", "funkce faktury-prijem", "Úloha běží na počítači přes prohlížeč. Každý den se spustí, ale zastaví se hned na začátku, ještě než otevře webmail, a po necelé hodině ji počítač ukončí. Nejspíš čeká na povolení, které nemá kdo potvrdit.", "Číst faktury přímo z Pošty, která už v aplikaci je a funguje."],
  ["fronta", "Doplnění řádků z faktur a účtenek", "stoji", "úloha mimo aplikaci, každé 2 dny", "funkce faktury-radky", "Úloha dostává pořád stejné doklady, které už řádky mají, a k ostatním se nedostane. Dotaz na řádky nejspíš naráží na limit 1000 záznamů.", "Opravit dotaz, aby načítal po menších částech."],
  ["fronta", "Přiřazení dokladu k zakázce", "rucne", "kancelář", "invoice_queue", "Dokud doklad nikdo nepřiřadí, chybí v nákladech zakázky.", ""],
  ["sklad", "Objednání materiálu", "rucne", "back office", "", ""],
  ["sklad", "Upozornění na nízkou zásobu", "samo", "v ranním souhrnu", "funkce hlaseni-odeslat", ""],
  ["sklad", "Výdej materiálu jako náklad zakázky", "samo", "po výdeji", "skladovy_pohyb", ""],
  ["kalendar", "Plánování lidí a aut", "rucne", "vedoucí realizace", "calendar_events", ""],
  ["dochazka", "Hodiny jako náklad zakázky", "samo", "každou hodinu", "cron dochazka-zakazky", ""],
  ["dochazka", "Schválení docházky", "rucne", "vedoucí", "schvalit_den", ""],
  ["jizdy", "Jízdy z GPS, přiřazení k zakázce a náklad", "samo", "stažení 2× denně, přepočet hned", "funkce gps-sync, triggery jizdy_*", ""],
  ["oznameni", "Oznámení do telefonu, ranní a večerní souhrny", "samo", "kontrola každých 5 minut", "trigger notifikace_push, funkce hlaseni-odeslat", ""],
  ["prehledy", "Týdenní souhrn vedení", "samo", "pondělí ráno", "funkce automatizace", ""],
  ["prehledy", "Podklady pro účetní", "samo", "5. a 15. den v měsíci", "funkce automatizace, přijaté faktury bere přímo z Pošty", ""],
  ["monitoring", "Kontrola elektráren", "castecne", "1× denně", "funkce fve-kontrola", "Umí jen střídače SolaX. Servis ze závady zakládá člověk.", "Doplnit další značky a založení servisu ze závady."],
  ["servis", "Servisní zpráva", "castecne", "technik vyplní, aplikace vytvoří a odešle", "funkce servis-zprava-odeslat", ""],
  ["servis", "Další revize nebo servis po předání", "rucne", "back office", "", "Termín se nikde nezaloží, musí si na něj někdo vzpomenout.", "Po uzavření zakázky založit termín samo."],
  ["instagram", "Zveřejnění naplánovaného příspěvku", "castecne", "člověk schválí, aplikace zveřejní", "funkce instagram", ""],
  ["email", "Stažení nových zpráv do Pošty", "samo", "každé 2 minuty", "funkce posta", ""],
  ["zakaznici", "Zákazník z poptávky se založí nebo najde podle kontaktu", "samo", "při založení poptávky", "funkce meta-leady a web-poptavka", ""],
  ["teren", "Zápis hodin, fotek a účtenek", "rucne", "montér v telefonu", "", ""],
  ["teren", "Odeslání zápisů po výpadku signálu", "samo", "když se vrátí signál", "offlineQueue.js", ""],
  ["gps", "Stažení tras firemních aut", "samo", "2× denně", "funkce gps-sync", ""],
  ["doklady", "Vyfocený doklad se uloží do fronty", "castecne", "člověk vyfotí, aplikace uloží", "FotoDokladu.jsx", ""],
  ["doklady", "Faktury z e-mailu do fronty", "stoji", "měly by přijít každý večer", "", "Načítání faktur z e-mailu stojí, podrobnosti jsou v bloku Přijaté doklady.", "Do opravy doklady fotit nebo zadávat ručně."],
  ["banka", "Nahrání výpisu", "rucne", "kancelář", "ParovaniPlateb.jsx", "Banka není napojená přímo.", "Nahrávat výpis pravidelně."],
  ["ekonomika", "Založení zakázky s číslem po podpisu smlouvy", "samo", "při posunu ze Smlouvy", "zajistitZakazku v Prubeh.jsx", ""],
  ["ekonomika", "Náklady z docházky, jízd a výdeje ze skladu", "samo", "do hodiny, sklad hned", "contract_cost_entries", ""],
  ["ekonomika", "Náklady z přijatých faktur", "rucne", "po přiřazení dokladu", "invoice_queue", "Nepřiřazené a nenačtené faktury v nákladech chybí, zisk zakázky pak vypadá vyšší.", "Obnovit načítání faktur a přiřazovat doklady průběžně."],
];

// Odkud se pozná, kdy do bloku naposledy něco přišlo: [tabulka, co to je]
export const NAPOSLEDY = {
  facebook: ["meta_leady", "Poslední poptávka z Facebooku"],
  email: ["posta_zpravy", "Poslední stažená zpráva"],
  posta: ["posta_zpravy", "Poslední stažená zpráva"],
  gps: ["gps_jizdy", "Poslední stažená jízda"],
  jizdy: ["gps_jizdy", "Poslední stažená jízda"],
  fronta: ["invoice_queue", "Poslední doklad ve frontě"],
  doklady: ["invoice_queue", "Poslední doklad ve frontě"],
  dokumenty: ["contract_photos", "Poslední nahraná fotka"],
};

// Když se v bloku něco stane, co na to udělají ostatní. stav: samo / castecne / rucne / stoji
export const REAKCE = [
  { blok: "facebook", kdyz: "Přijde nová poptávka z reklamy", pak: [["prubeh", "založí se lead s číslem", "samo"], ["posta", "zákazník dostane poděkování", "samo"], ["oznameni", "obchod dostane upozornění", "samo"]] },
  { blok: "web", kdyz: "Někdo vyplní formulář na webu", pak: [["posta", "zpráva přijde do schránky", "samo"], ["prubeh", "ze zprávy se založí lead", "samo"], ["posta", "zákazník dostane poděkování", "samo"], ["oznameni", "obchod dostane upozornění", "samo"]] },
  { blok: "naceneni", kdyz: "Nabídka se odešle z aplikace", pak: [["posta", "e-mail se uloží do Odeslaných", "samo"], ["prubeh", "odškrtne se úkol o odeslání", "samo"], ["prubeh", "zakázka se posune do Jednání s termínem za 3 pracovní dny", "samo"]] },
  { blok: "naceneni", kdyz: "Nabídka dostane stav Schváleno", pak: [["prubeh", "odškrtne se vyjádření zákazníka", "samo"], ["dokumenty", "dá se vygenerovat smlouva", "castecne"]] },
  { blok: "prubeh", kdyz: "Odškrtne se podpis smlouvy a zakázka se posune", pak: [["ekonomika", "založí se zakázka s číslem", "samo"], ["prubeh", "rozběhne se back office i realizace", "samo"], ["oznameni", "dostanou zprávu lidé určení u zakázky", "castecne"], ["faktury", "zálohová faktura se předvyplní", "castecne"], ["dokumenty", "fotky z obhlídky se připojí k zakázce", "samo"]] },
  { blok: "prubeh", kdyz: "Realizace chce začít montáž bez zaplacené zálohy", pak: [["prubeh", "aplikace se zeptá, jestli ji opravdu pustit", "castecne"], ["prubeh", "potvrzení se zapíše do historie", "samo"]] },
  { blok: "prubeh", kdyz: "Realizace skončí předáním", pak: [["ekonomika", "zapíše se datum předání a běží záruka", "samo"], ["prubeh", "back office pokračuje uzavřením, pokud má hotovou přípravu", "samo"], ["servis", "naplánování další revize", "rucne"]] },
  { blok: "prubeh", kdyz: "Změní se název, zákazník, typ nebo adresa zakázky", pak: [["ekonomika", "údaj se srovná i tam (platí to i obráceně)", "samo"]] },
  { blok: "kalendar", kdyz: "Naplánuje se nebo změní termín", pak: [["oznameni", "večer předem a ráno přijde zpráva, kam se jede", "samo"], ["jizdy", "přepočítá se, ke které zakázce jízda patří", "samo"]] },
  { blok: "dochazka", kdyz: "Montér zapíše hodiny na zakázku", pak: [["ekonomika", "do hodiny přibude náklad na práci", "samo"], ["dochazka", "schválení dne", "rucne"]] },
  { blok: "gps", kdyz: "Stáhnou se trasy aut", pak: [["jizdy", "jízda se spojí se zakázkou podle místa a kalendáře", "samo"], ["ekonomika", "přibude náklad na dopravu", "samo"]] },
  { blok: "sklad", kdyz: "Vydá se materiál na zakázku", pak: [["ekonomika", "přibude náklad na materiál", "samo"], ["sklad", "sníží se zásoba na místě i celkem", "samo"], ["oznameni", "při nízké zásobě to připomene ranní souhrn", "samo"]] },
  { blok: "doklady", kdyz: "Přijde faktura od dodavatele", pak: [["fronta", "načtení z e-mailu", "stoji"], ["fronta", "vyfocený doklad se uloží do fronty", "castecne"], ["ekonomika", "po ručním přiřazení přibude náklad", "samo"]] },
  { blok: "banka", kdyz: "Nahraje se výpis z banky", pak: [["faktury", "nabídnou se shody, člověk potvrdí", "castecne"], ["prubeh", "odškrtnutí zaplacené zálohy", "rucne"]] },
  { blok: "faktury", kdyz: "Vystaví se faktura z platebního kalendáře", pak: [["prubeh", "odškrtne se úkol o vystavení faktury", "samo"], ["prubeh", "odškrtnutí zaplacení", "rucne"]] },
  { blok: "faktury", kdyz: "Faktura je po splatnosti", pak: [["oznameni", "objeví se v ranním souhrnu", "samo"], ["faktury", "připraví se upomínka", "castecne"], ["prehledy", "počítá se do dlužných peněz", "samo"]] },
  { blok: "monitoring", kdyz: "Elektrárna hlásí závadu", pak: [["monitoring", "zapíše se do přehledu elektráren", "samo"], ["servis", "založení servisu", "rucne"]] },
  { blok: "servis", kdyz: "Založí se servis a přiřadí technik", pak: [["oznameni", "technik dostane zprávu", "samo"], ["servis", "servis dostane číslo", "samo"]] },
];

// Stav bloku do mapy: stojí / zádrhel / v pořádku.
export const stavBloku = (blok) => {
  const a = AUTOMATY.filter((x) => x[0] === blok), stoji = a.filter((x) => x[2] === "stoji").length, vazne = a.filter((x) => x[5]).length;
  return stoji ? { id: "stoji", text: stoji === 1 ? "něco stojí" : `stojí ${stoji} věci` }
    : vazne ? { id: "vazne", text: vazne === 1 ? "1 zádrhel" : `${vazne} ${vazne < 5 ? "zádrhele" : "zádrhelů"}` } : { id: "ok", text: "bez zádrhelu" };
};
