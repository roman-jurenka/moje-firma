// Jeden výpočet příjmů, nákladů a zisku pro celou appku (Přehled firmy i Reporty),
// ať se čísla na různých stránkách neliší.
//  • příjmy = zaplacené vydané faktury v období
//  • náklady = firemní náklady + náklady zakázek (práce, materiál, doprava) + přijaté faktury,
//    vše v období; k tomu náklad materiálu z dodacích listů
//  • prodej materiálu z dodacích listů = prodejní cena toho materiálu (dodací listy nemají
//    datum, proto se počítají celé)
//  • zisk = příjmy + prodej z dodacích listů − náklady; marže = zisk / (příjmy + prodej DL)
export function financniSouhrn({ invoices = [], costs = [], costEntries = [], dnMaterialCost = 0, dnMaterialClient = 0, vObdobi = () => true }) {
  const prijmy = invoices.filter((i) => i.status === "Zaplacena" && (i.invoice_type || "vydaná") === "vydaná" && vObdobi(i.issued))
    .reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const nakladyFirma = costs.filter((c) => vObdobi(c.date)).reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const nakladyZakazky = costEntries.filter((e) => vObdobi(e.date)).reduce((s, e) => s + (Number(e.amount_cost) || 0), 0) + (Number(dnMaterialCost) || 0);
  const nakladyPrijate = invoices.filter((i) => i.invoice_type === "přijatá" && i.status !== "Storno" && vObdobi(i.issued))
    .reduce((s, i) => s + (Number(i.amount) || 0) + (Number(i.tax) || 0), 0);
  const naklady = nakladyFirma + nakladyZakazky + nakladyPrijate;
  const prodejDL = Number(dnMaterialClient) || 0;
  const vynosy = prijmy + prodejDL;
  const zisk = vynosy - naklady;
  const marze = vynosy > 0 ? Math.round((zisk / vynosy) * 100) : 0;
  return { prijmy, nakladyFirma, nakladyZakazky, nakladyPrijate, naklady, prodejDL, vynosy, zisk, marze };
}
