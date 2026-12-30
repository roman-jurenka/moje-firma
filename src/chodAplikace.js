// ─── Data pro Chod aplikace (ChodAplikace.jsx) ───────────────────────────────
// Fáze a jejich úkoly se berou živě z prubehFaze.js; tady je jen to, co v nich
// není: kde se krok dělá, kam se ukládá výsledek a co udělá aplikace sama.
// sekce = id záložek z menu (NAV v App.jsx).

export const KROKY = {
  poptavka: { sekce: ["obchod", "facebook", "posta"], ulozi: [["Kontakt", "Zákazníci"], ["Domluva se zákazníkem", "Poznámky u zakázky"]], samo: ["Poptávky z Facebooku a webu se založí samy", "Zákazník dostane poděkování"] },
  obhlidka: { sekce: ["obchod", "fotoupload", "calendar"], ulozi: [["Fotky", "Fotky zakázky, druh Obhlídka"], ["EAN, jistič, fáze", "Technické údaje u zakázky"]], samo: ["Úkol s technickými údaji se po vyplnění odškrtne sám"] },
  nabidka: { sekce: ["pricing", "posta"], ulozi: [["Nabídka a její verze", "Nacenění"], ["Odeslaný e-mail", "Pošta"]], samo: ["Cena se spočítá z ceníku", "Po odeslání z aplikace se úkol odškrtne sám"] },
  jednani: { sekce: ["pricing", "obchod"], ulozi: [["Rozhodnutí", "Stav nabídky v Nacenění"], ["Obsah hovoru", "Poznámky u zakázky"]], samo: ["Schválená nebo zamítnutá nabídka krok odškrtne"] },
  smlouva: { sekce: ["obchod"], ulozi: [["Smlouva", "Dokumenty zakázky na OneDrivu"]], samo: ["Smlouva se vyplní ze zakázky", "Po podpisu vznikne číslo zakázky a zakázka přejde back office i realizaci"] },
  zaloha: { sekce: ["backoffice", "invoices"], ulozi: [["Zálohová faktura a platba", "Fakturace"]], samo: ["Faktura se předvyplní z ceny zakázky"] },
  dokumentace: { sekce: ["backoffice", "elektrocad", "navrh3d"], ulozi: [["Vybraný projekt a jeho údaje", "U zakázky, část Projekt"], ["Hotové PDF", "Dokumenty zakázky (nahrává se ručně)"]], samo: ["Typový projekt se vygeneruje ze zadaných údajů"] },
  distributor: { sekce: ["backoffice"], ulozi: [["Datum podání a souhlasu", "Termíny u zakázky"], ["Smlouva o připojení", "Dokumenty zakázky"]], samo: ["Po zapsání data se úkol odškrtne sám"] },
  dotace: { sekce: ["backoffice"], ulozi: [["Podání, schválení a vyplacení", "Termíny u zakázky"], ["Formulář NZÚ", "Dokumenty zakázky"]], samo: ["Po zapsání data podání se úkol odškrtne sám"] },
  material: { sekce: ["backoffice", "warehouse", "calendar"], ulozi: [["Objednaný materiál", "U zakázky, část Materiál"], ["Termín a lidé", "Kalendář"]], samo: ["Termín se zapíše do kalendáře a lidé dostanou oznámení"] },
  zpracovani: { sekce: ["navrh3d", "statika", "elektrocad"], ulozi: [["Návrhy a výkresy", "Dokumenty zakázky"]], samo: [] },
  priprava: { sekce: ["realizace", "warehouse"], ulozi: [["Vydaný materiál", "Sklad a náklady zakázky"]], samo: ["Výdej ze skladu se započítá do nákladů zakázky"] },
  montaz: { sekce: ["realizace", "fotoupload", "attendance"], ulozi: [["Fotky", "Fotky zakázky podle druhu"], ["Hodiny", "Docházka"]], samo: ["Hodiny a jízdy se započítají do nákladů zakázky", "Bez signálu se zápis uloží v telefonu a odešle později"] },
  kontrola: { sekce: ["tkf", "fotoupload"], ulozi: [["Naměřené hodnoty", "Technické kontroly"], ["Fotky", "Fotky zakázky"]], samo: [] },
  zprava: { sekce: ["tkf"], ulozi: [["Zkušební zpráva", "Dokumenty zakázky"]], samo: ["Zpráva se vygeneruje do PDF i Wordu"] },
  zprovozneni: { sekce: ["realizace"], ulozi: [["Protokol o nastavení ochran", "Dokumenty zakázky"], ["Výrobní čísla", "Výrobní čísla u zakázky"]], samo: [] },
  revize: { sekce: ["realizace"], ulozi: [["Revizní zpráva", "Dokumenty zakázky"], ["Datum revize", "Termíny u zakázky"]], samo: ["Po zapsání data revize se úkol odškrtne sám"] },
  predani: { sekce: ["realizace"], ulozi: [["Předávací protokol", "Dokumenty zakázky"]], samo: ["Protokol se vyplní ze zakázky", "Po předání se zakázka vrátí back office k uzavření"] },
  pripojeni: { sekce: ["backoffice"], ulozi: [["Datum povolení přetoků", "Termíny u zakázky"], ["Instalační dokument", "Dokumenty zakázky"]], samo: ["Formuláře pro ČEZ a EG.D se předvyplní"] },
  odeslani: { sekce: ["backoffice", "posta"], ulozi: [["Odeslaný e-mail", "Pošta"]], samo: ["Uzavírací e-mail se připraví, odešle ho člověk"] },
  odeslani_zpravy: { sekce: ["backoffice", "posta"], ulozi: [["Odeslaný e-mail", "Pošta"]], samo: [] },
  predani_projekce: { sekce: ["backoffice", "posta"], ulozi: [["Dokumentace", "Dokumenty zakázky"]], samo: [] },
  vyuctovani: { sekce: ["invoices", "contracts"], ulozi: [["Konečná faktura a platba", "Fakturace"], ["Náklady a zisk", "Ekonomika zakázek"]], samo: ["Zaplacená záloha se z faktury odečte"] },
  archiv: { sekce: ["backoffice", "calendar"], ulozi: [["Dokumenty a fotky", "OneDrive zakázky"], ["Další revize nebo servis", "Kalendář (zapisuje se ručně)"]], samo: ["Soubory se v noci přesunou na OneDrive"] },
};

// ── Propojení aplikace ── sloupec 0 = vstupy, 1 = práce, 2 = zakázka, 3 = výstupy
export const SLOUPCE = ["Odkud to přichází", "Kde se s tím pracuje", "Zakázka", "Co z toho vznikne"];
export const UZLY = [
  { id: "facebook", s: 0, nazev: "Facebook reklamy", ikona: "ti-brand-facebook", nav: "facebook", popis: "Poptávky z reklamních formulářů.", kdy: "hned, pojistka každých 15 minut" },
  { id: "web", s: 0, nazev: "Formulář webu", ikona: "ti-world", popis: "Poptávky z webu a z FVE hlídání.", kdy: "hned, pojistka každou hodinu" },
  { id: "email", s: 0, nazev: "Firemní e-mail", ikona: "ti-at", popis: "Schránka firmy, zprávy od zákazníků i úřadů.", kdy: "každé 2 minuty" },
  { id: "teren", s: 0, nazev: "Lidé v terénu", ikona: "ti-device-mobile", popis: "Montéři zapisují z telefonu práci, fotky a účtenky." },
  { id: "gps", s: 0, nazev: "GPS v autech", ikona: "ti-map-pin", popis: "Trasy firemních aut.", kdy: "2× denně" },
  { id: "doklady", s: 0, nazev: "Faktury od dodavatelů", ikona: "ti-file-download", popis: "Doklady z e-mailu nebo vyfocené telefonem." },
  { id: "banka", s: 0, nazev: "Výpis z banky", ikona: "ti-building-bank", popis: "Soubor z banky, nahrává ho člověk." },
  { id: "monitoring", s: 0, nazev: "Monitoring elektráren", ikona: "ti-solar-panel", nav: "elektrarny", popis: "Kontrola, jestli elektrárny vyrábí. Zatím umí SolaX.", kdy: "1× denně" },

  { id: "posta", s: 1, nazev: "Pošta", ikona: "ti-mail", nav: "posta", popis: "Čtení a odesílání firemních e-mailů přímo v aplikaci." },
  { id: "zakaznici", s: 1, nazev: "Zákazníci", ikona: "ti-users", nav: "customers", popis: "Kontakty a historie komunikace." },
  { id: "naceneni", s: 1, nazev: "Nacenění", ikona: "ti-calculator", nav: "pricing", popis: "Kalkulačka, varianty nabídek a jejich odeslání." },
  { id: "projekce", s: 1, nazev: "Projekce", ikona: "ti-schema", nav: "elektrocad", popis: "Elektro CAD, 3D návrh, statika a typové projekty." },
  { id: "sklad", s: 1, nazev: "Sklad", ikona: "ti-package", nav: "warehouse", popis: "Zásoby a výdej materiálu na zakázky." },
  { id: "dochazka", s: 1, nazev: "Docházka", ikona: "ti-clock", nav: "attendance", popis: "Odpracované hodiny, schválení a podklady pro mzdy." },
  { id: "jizdy", s: 1, nazev: "Kniha jízd", ikona: "ti-car", nav: "knjiga", popis: "Jízdy přiřazené k zakázkám." },
  { id: "fronta", s: 1, nazev: "Přijaté doklady", ikona: "ti-inbox", nav: "invoices", popis: "Doklady čekají, až je někdo přiřadí k zakázce nebo k autu." },

  { id: "prubeh", s: 2, nazev: "Průběh zakázek", ikona: "ti-route", nav: "prubeh", hlavni: true, popis: "Srdce aplikace. Každá zakázka tu má svůj krok, úkoly, termín a člověka. Obchod, back office a realizace jsou pohledy na stejné zakázky." },
  { id: "kalendar", s: 2, nazev: "Kalendář", ikona: "ti-calendar", nav: "calendar", popis: "Termíny obhlídek a montáží, kdo kam jede." },
  { id: "ekonomika", s: 2, nazev: "Ekonomika zakázek", ikona: "ti-file-invoice", nav: "contracts", hlavni: true, popis: "Cena, materiál, práce a doprava každé zakázky. Z toho vychází zisk." },

  { id: "dokumenty", s: 3, nazev: "Dokumenty a fotky", ikona: "ti-folder", nav: "fotoupload", popis: "Smlouvy, protokoly, projekty a fotky zakázky.", kdy: "na OneDrive každou noc" },
  { id: "faktury", s: 3, nazev: "Vydané faktury", ikona: "ti-receipt", nav: "invoices", popis: "Zálohové a konečné faktury, platby a upomínky." },
  { id: "oznameni", s: 3, nazev: "Oznámení do telefonu", ikona: "ti-bell-ringing", nav: "hlaseni", popis: "Nové úkoly, předané zakázky, zítřejší výjezdy a ranní souhrn.", kdy: "každých 5 minut" },
  { id: "servis", s: 3, nazev: "Servis", ikona: "ti-tool", nav: "servis", popis: "Hlášení závad, výjezdy a servisní zprávy." },
  { id: "prehledy", s: 3, nazev: "Finance a reporty", ikona: "ti-chart-line", nav: "reports", popis: "Příjmy, výdaje a výsledky firmy." },
  { id: "instagram", s: 3, nazev: "Instagram", ikona: "ti-brand-instagram", nav: "instagram", popis: "Příspěvky z fotek hotových realizací." },
];
// [odkud, kam, co se předá, jde to samo?]
export const VAZBY = [
  ["facebook", "prubeh", "Založí se nová poptávka", true],
  ["web", "prubeh", "Založí se nová poptávka", true],
  ["email", "posta", "Načtou se nové zprávy", true],
  ["teren", "dochazka", "Příchod, odchod a popis práce", false],
  ["teren", "dokumenty", "Fotky ze zakázky", false],
  ["teren", "fronta", "Vyfocená účtenka nebo faktura", false],
  ["gps", "jizdy", "Stáhnou se trasy aut", true],
  ["doklady", "fronta", "Doklad čeká na přiřazení", false],
  ["banka", "faktury", "Platby se nabídnou ke spárování, člověk je potvrdí", false],
  ["monitoring", "servis", "Ze závady člověk založí servis", false],
  ["posta", "zakaznici", "E-maily jsou vidět u zákazníka", true],
  ["zakaznici", "prubeh", "Kontakt a adresa k zakázce", true],
  ["prubeh", "naceneni", "Z poptávky se připraví nabídka", false],
  ["naceneni", "posta", "Nabídka odejde e-mailem", false],
  ["naceneni", "prubeh", "Stav nabídky odškrtne úkoly", true],
  ["projekce", "dokumenty", "Projekt nebo výkres se uloží k zakázce", false],
  ["sklad", "ekonomika", "Vydaný materiál jako náklad", true],
  ["dochazka", "ekonomika", "Hodiny jako náklad", true],
  ["jizdy", "ekonomika", "Doprava jako náklad", true],
  ["fronta", "ekonomika", "Přiřazený doklad jako náklad", false],
  ["prubeh", "ekonomika", "Po podpisu smlouvy vznikne číslo zakázky", true],
  ["prubeh", "kalendar", "Potvrzený termín", true],
  ["prubeh", "dokumenty", "Smlouva, protokol a formuláře", false],
  ["prubeh", "faktury", "Zálohová a konečná faktura", false],
  ["prubeh", "oznameni", "Zakázka je teď u tebe", true],
  ["prubeh", "servis", "Servis hotové zakázky", false],
  ["kalendar", "oznameni", "Zítřejší výjezd", true],
  ["faktury", "prehledy", "Příjmy a neuhrazené faktury", true],
  ["ekonomika", "prehledy", "Náklady a zisk", true],
  ["dokumenty", "instagram", "Fotky pro příspěvek", false],
];
export const uzelById = Object.fromEntries(UZLY.map((u) => [u.id, u]));
