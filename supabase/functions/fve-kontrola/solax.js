// SolaX Developer API (developer.solaxcloud.com): seznam elektráren účtu a jejich stav.
// Klíče aplikace účtu jsou v secretech SOLAX_CLIENT_ID_<UCET> a SOLAX_CLIENT_SECRET_<UCET>. Aplikaci stačí
// čtecí služby Information Access a Data Monitoring. Nasdílené elektrárny rozhraní nevrací, jen vlastní.
// Text chyby od SolaXu se nikdy neukládá ani nevypisuje, může v něm být přístupový token; jen číslo chyby.

const URL_API = "https://openapi-eu.solaxcloud.com";
const ROZESTUP = 700; // limit SolaXu je 100 volání za minutu
export const DOMACI = 1, FIREMNI = 4; // businessType

const CHYBY = {
  10400: "neplatné Client ID nebo Secret", 10401: "neplatné Client ID nebo Secret", 10402: "přístup vypršel",
  10403: "aplikace nemá povolené čtecí služby", 10405: "vyčerpaný počet dotazů", 10406: "příliš mnoho dotazů, zkus to za chvíli",
  10500: "k zařízení chybí oprávnění", 10505: "k zařízení chybí oprávnění", 10506: "k elektrárně chybí oprávnění", 11500: "SolaX je přetížený, zkus to za chvíli",
};
export const STAVY_STRIDACE = {
  100: "čeká", 101: "kontrola", 102: "normální", 103: "PORUCHA", 104: "TRVALÁ PORUCHA", 105: "aktualizace",
  106: "kontrola zálohy", 107: "ostrovní provoz", 109: "nečinný", 110: "pohotovost",
};

export class ChybaSolax extends Error {
  constructor(kod) { super(`SolaX: ${CHYBY[kod] || `chyba ${kod}`}`); this.kod = kod; }
}

// Jeden účet: token, rozestup mezi dotazy, stránkování.
export function klient(id, secret, { fetch: f = fetch, cekej = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let token = null, posledni = 0;
  const volat = async (cesta, init) => {
    const zbyva = posledni + ROZESTUP - Date.now();
    if (zbyva > 0) await cekej(zbyva);
    posledni = Date.now();
    let r;
    try { r = await f(URL_API + cesta, { ...init, signal: AbortSignal.timeout(20000) }); }
    catch { throw new Error("SolaX neodpovídá"); }
    const j = await r.json().catch(() => null);
    if (!j) throw new ChybaSolax(r.status);
    return j;
  };
  const prihlasit = async () => {
    const j = await volat("/openapi/auth/oauth/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: "client_credentials" }).toString(),
    });
    if (j.code !== 0 || !j.result?.access_token) throw new ChybaSolax(j.code);
    token = j.result.access_token;
  };
  const cti = async (cesta, parametry) => {
    if (!token) await prihlasit();
    const url = `/openapi/v2/${cesta}?${new URLSearchParams(parametry)}`;
    let j = await volat(url, { headers: { Authorization: `bearer ${token}` } });
    if (j.code === 10402) { await prihlasit(); j = await volat(url, { headers: { Authorization: `bearer ${token}` } }); }
    if (j.code !== 10000) throw new ChybaSolax(j.code);
    return j.result;
  };
  const vsechny = async (cesta, parametry, maxStran = 50) => {
    const out = [];
    for (let s = 1; s <= maxStran; s++) {
      const r = await cti(cesta, { ...parametry, pageNo: s });
      out.push(...(r?.records || []));
      if (s >= Number(r?.pages || 1)) break;
    }
    return out;
  };
  return { cti, vsechny };
}

// Elektrárny účtu k výběru. Účet nemusí mít právo na oba druhy, stačí jeden.
export async function seznam(k) {
  const out = [];
  let chyba = null, proslo = false;
  for (const typ of [DOMACI, FIREMNI]) {
    try {
      const r = await k.vsechny("plant/page_plant_info", { businessType: typ });
      proslo = true;
      out.push(...r.map((p) => ({ sn: String(p.plantId), nazev: String(p.plantName || p.plantId).trim(), business_type: typ, vykon_kwp: Number(p.pvCapacity) || null })));
    } catch (e) {
      if (!(e instanceof ChybaSolax) || [10400, 10401, 10405, 10406, 11500].includes(e.kod)) throw e;
      chyba = e;
    }
  }
  if (!proslo) throw chyba;
  return out.sort((a, b) => a.nazev.localeCompare(b.nazev, "cs"));
}

const cislo = (v) => (v === null || v === undefined || v === "" || isNaN(v) ? null : Number(v));
const soucet = (a) => { const c = a.filter((x) => x !== null); return c.length ? Math.round(c.reduce((s, x) => s + x, 0) * 100) / 100 : null; };
const cas = (t) => { if (!t) return null; const s = String(t).trim().replace(" ", "T"); const d = new Date(/(Z|[+-]\d\d:?\d\d)$/.test(s) ? s : s + "Z"); return isNaN(d) ? null : d; };

// Čas od SolaXu bez pásma nepřepočítáváme, uloží se tak, jak přišel (casText).
const casChyby = (t) => (!t ? {} : /(Z|[+-]\d\d:?\d\d)$/.test(String(t).trim()) ? { cas: cas(t)?.toISOString() ?? null } : { casText: String(t).trim().slice(0, 19) });

// Vyhodnocení elektrárny: porucha > nekomunikuje > výstraha > nevyrábí > v pořádku.
// detail.chyby = všechny nalezené chyby: { text, kod, sn, cas | casText (kdy vznikla), casPopis }.
export function vyhodnotit({ typ, stridace, data, baterie = [], alarmy = [], alarmyNacteny = true }, ted = Date.now()) {
  const nasob = typ === FIREMNI ? 1000 : 1; // firemní elektrárny hlásí výkon v kW
  const vykon = (d) => cislo(d.totalActivePower) ?? soucet([d.acPower1, d.acPower2, d.acPower3].map(cislo));
  const vyroba = (d) => cislo(d.MPPTTotalInputPower) ?? soucet(Object.entries(d.mpptMap || {}).filter(([n]) => /^mppt\d+power$/i.test(n)).map(([, v]) => cislo(v)));
  const casy = data.map((d) => cas(d.dataTime)).filter(Boolean);
  const pv = soucet(data.map(vyroba)), ac = soucet(data.map(vykon));
  const detail = {
    stridacu: stridace.length, stav: data.map((d) => cislo(d.deviceStatus)).filter((x) => x !== null).map((x) => STAVY_STRIDACE[x] || `stav ${x}`).join(", ") || null,
    vykon_w: pv !== null ? Math.round(pv * nasob) : ac !== null ? Math.round(ac * nasob) : null,
    dnes_kwh: soucet(data.map((d) => cislo(d.dailyYield))), celkem_kwh: soucet(data.map((d) => cislo(d.totalYield))),
    soc: cislo(baterie.find((b) => cislo(b.batterySOC) !== null)?.batterySOC),
    nahrano: casy.length ? new Date(Math.min(...casy)).toISOString() : null, vystrahy_nacteny: alarmyNacteny,
  };
  const nalezy = [];
  const pridat = (stav, chyba) => nalezy.push({ stav, chyba });
  if (!stridace.length) pridat("nekomunikuje", { text: "V SolaXu u elektrárny není žádný střídač" });
  for (const s of stridace) {
    const d = data.find((x) => String(x.deviceSn) === s.sn) || (stridace.length === 1 ? data[0] : null);
    const kod = cislo(d?.deviceStatus), posledni = cas(d?.dataTime), cp = { cas: posledni?.toISOString() ?? null, casPopis: "poslední data" };
    if (kod === 103 || kod === 104) pridat("porucha", { text: kod === 103 ? "Porucha střídače" : "Trvalá porucha střídače", kod, sn: s.sn });
    if (s.onlineStatus === 0) pridat("nekomunikuje", { text: "Střídač je offline", sn: s.sn, ...cp });
    else if (!posledni) pridat("nekomunikuje", { text: "Střídač neposílá data", sn: s.sn });
    else if (ted - posledni.getTime() > 6 * 3600_000) pridat("nekomunikuje", { text: `Střídač neposílá data už ${Math.round((ted - posledni.getTime()) / 3600_000)} h`, sn: s.sn, ...cp });
  }
  for (const a of alarmy) pridat("vystraha", a);
  if (!nalezy.some((n) => n.stav === "nekomunikuje") && detail.dnes_kwh === 0 && !detail.vykon_w) pridat("nevyrabi", { text: "Nulová výroba (dnes 0 kWh, výkon 0 W)" });
  const poradi = ["porucha", "nekomunikuje", "vystraha", "nevyrabi"];
  nalezy.sort((a, b) => poradi.indexOf(a.stav) - poradi.indexOf(b.stav));
  detail.chyby = nalezy.map((n) => n.chyba);
  if (nalezy.length) return { stav: nalezy[0].stav, text: detail.chyby.map(popisChyby).join("; "), detail };
  return { stav: "ok", text: detail.dnes_kwh === null ? "střídač běží" : `dnes ${detail.dnes_kwh} kWh`, detail };
}

export const popisChyby = (c) => c.text + (c.kod ? ` (kód ${c.kod})` : "");

// „Zjištěno“ = první test, který chybu našel. U trvající chyby se přenáší z minulého testu.
export function doplnitZjisteno(chyby, predchozi, ted = new Date().toISOString()) {
  const klic = (c) => [c.kod || c.text.replace(/\d+/g, "#"), c.sn || "", c.cas && c.casPopis !== "poslední data" ? c.cas : c.casText || ""].join("|");
  const drive = new Map((predchozi || []).map((c) => [klic(c), c.zjisteno]));
  return chyby.map((c) => ({ ...c, zjisteno: drive.get(klic(c)) || ted }));
}

export async function zkontrolovat(k, { plantId, typ }) {
  const zaklad = { businessType: typ };
  const stridace = (await k.vsechny("device/page_device_info", { ...zaklad, deviceType: 1, plantId }, 5)).map((s) => ({ sn: String(s.deviceSn), onlineStatus: cislo(s.onlineStatus) }));
  const sn = stridace.map((s) => s.sn), data = [], baterie = [];
  for (let i = 0; i < sn.length; i += 10) {
    const snList = sn.slice(i, i + 10).join(",");
    data.push(...((await k.cti("device/realtime_data", { ...zaklad, deviceType: 1, snList })) || []));
    // baterie a výstrahy jsou navíc: když je účet nesmí číst, kontrola střídače platí dál
    baterie.push(...((await k.cti("device/realtime_data", { ...zaklad, deviceType: 2, requestSnType: 1, snList }).catch(() => [])) || []));
  }
  const al = sn.length ? await k.cti("alarm/page_alarm_info", { ...zaklad, plantId, alarmState: 1, pageNo: 1 }).catch(() => null) : null;
  const alarmy = (al?.records || []).slice(0, 10).map((a) => ({
    text: String(a.alarmName || "Výstraha bez názvu").trim().slice(0, 80), kod: String(a.errorCode ?? "").trim().slice(0, 20) || null,
    sn: a.deviceSn ? String(a.deviceSn) : null, ...casChyby(a.alarmStartTime),
  }));
  return vyhodnotit({ typ, stridace, data, baterie, alarmy, alarmyNacteny: !!al });
}
