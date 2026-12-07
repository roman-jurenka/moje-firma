// Zkušební ceník FVE: názvy jako v appce, ceny vymyšlené (0 = položka bez ceny).
const K = {
  panely: ["Canadian Solar 455 Wp|1000|455", "Canadian Solar 550 Wp|1200|550", "AEG 400 Wp (ultra black|900|400", "AIKO 490 Wp|1500|490", "Aiko 500wp|1500|500", "Longi 540 Wp - LR7-60HVH|1600|540", "AIKO 3P 550 Wp - MCE60Mw|1700|550", "Bez panelů|0"],
  konstrukce: ["Šikmá střecha|700", "Šikmá střecha - černý profil|800", "Rovná střecha - do 4°|1200", "Rovná střecha - plech|600", "Bez konstrukce|0", "Pozemní instalace - na stojato GSE|0"],
  stridace: ["GW3648D-ES|20000", "GW5048D-ES|25000", "GW5K-ET|30000", "GW6,5K-ET|32000", "GW8K-ET|34000", "GW10K-ET|36000", "GW3000D-NS|9000", "GW3600D-NS|10000", "GW4K-DT|11000", "GW6K-DT|13000", "GW8K-DT|14000", "GW10KT-DT|15000", "Solax G4 X3 10,0 PRO|38000", "Solax G4 X3 15,0 PRO|45000", "Bez střídače|0", "Solax X3-ULTRA 20K (2xMPPT)|0", "Solax G4 X1 hybrid 3,7D|20000", "Deye LV 10 kW hybrid|35000", "Deye LV 12 kW hybrid|37000", "Deye HV 25 kW hybrid|60000", "GW10K-ET G2 - AFCI|34000", "GW15K-ET G2 - AFCI|50000", "GW20K-ET|60000", "HW SUN2000 - 10K-MBL0 hybrid asym|0", "AZ water inverter 2.0 LCD|0"],
  baterie: ["LV Pylontech - US3000C|20000||3.55", "HV Pylontech - Force H2, 3,55 kWh|21000||3.55", "HV Energy Storage System - Titan GS-HV-3.74|19000||3.74", "pylontech -Force H3, 5,12kwh|25000||5.12", "Solax T-BAT-SYS-HV-S3.6 - 3,6 kWh|20000||3.6", "Dyness Stack100 HV - 5,12 kWh|22000||5.12", "Deye HV BOS-G Pro 5.1 - 5,12 kWh|0||5.12"],
  bms: ["BMS - Pylontech force H2|9000", "BMS - Energy Storage System - Titan|8000", "BMS Pylotech force H3|9000", "BMS - Solax SYS-HV-S3.6|9000", "BMS - Dyness Stack (min 4 ks, 5 ks na GW ET15-30)|9000", "BMS - Deye HV BOS (min 4 ks, max 12 ks)|9000"],
  rozvadec_dc: ["Rozvaděč DC - 1 string (DC1 nebo A1)|3000", "Rozvaděč DC - 2 string (DC2 nebo A2)|4000"],
  ostatni: ["Ostatní elektro materiál (M4, 50m DC, 10m AC)|8000", "Rozvaděč Back-up - okruhy (M5+P3F)|5000", "Rozvaděč Back-up - 2x230 V + okruh (Z)|5000", "Rozvaděč FullBack - s přepínačem (B1)|7000", "Rozvaděč FullBack - automatický ()|12000", "Bez Back-up|0", "AZcharger wallbox|15000", "AC wallbox 1 x 22 kW Enelion Stilo|16000", "Solax X3-HAC Smart EV G2 - 11 kW (PXH)|15000"],
  regulace: ["AZrouter - 1x slave|9000", "AZrouter - pouze master|6000", "Bez regulace|0"],
  bojlery: ["OKCE 125 l, 2 kW|9000", "OKCE 160 l, 2 kW|10000", "OKCE 200 l, 2 kW|11000", "Bez bojleru|0"],
  elmr: ["Úprava ELMR ČEZ 1: základní|5000", "Úprava ELMR EG.D 1: základní|5000", "Bez úpravy|0"],
  dotace_zaklad: ["Dotace Síťový střídač|40000", "Dotace Hybridní střídač|60000"],
  prace: ["Elektro práce|5000", "Střecha práce|5000", "Instalatérské práce + materiál|5000"],
  sluzby: ["Vyřízení dotace|3000", "Vyřízení připojení k DS|2000", "Doprava (km z Prahy - Instalace a zpět)|10", "Revize|3000"],
};
let id = 0;
export const CENIK = Object.entries(K).flatMap(([category, r]) => r.map((x, i) => {
  const [name, cena, wp, kwh] = x.split("|");
  return { id: ++id, category, name, cena: Number(cena), wp: wp ? Number(wp) : null, kwh: kwh ? Number(kwh) : null, sort_order: i, active: true };
}));
export const podleKategorie = CENIK.reduce((o, x) => ({ ...o, [x.category]: [...(o[x.category] || []), x] }), {});
