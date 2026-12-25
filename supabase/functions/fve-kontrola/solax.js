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

// Vyhodnocení elektrárny: porucha > nekomunikuje > výstraha > nevyrábí > v pořádku.
export function vyhodnotit({ typ, stridace, data, baterie = [], alarmy = [] }, ted = Date.now()) {
  if (!stridace.length) return { stav: "nekomunikuje", text: "v SolaXu u elektrárny není žádný střídač", detail: null };
  const nasob = typ === FIREMNI ? 1000 : 1; // firemní elektrárny hlásí výkon v kW
  const vykon = (d) => cislo(d.totalActivePower) ?? soucet([d.acPower1, d.acPower2, d.acPower3].map(cislo));
  const vyroba = (d) => cislo(d.MPPTTotalInputPower) ?? soucet(Object.entries(d.mpptMap || {}).filter(([n]) => /^mppt\d+power$/i.test(n)).map(([, v]) => cislo(v)));
  const casy = data.map((d) => cas(d.dataTime)).filter(Boolean);
  const nahrano = casy.length ? new Date(Math.min(...casy)) : null;
  const kody = data.map((d) => cislo(d.deviceStatus)).filter((x) => x !== null);
  const pv = soucet(data.map(vyroba)), ac = soucet(data.map(vykon));
  const detail = {
    stridacu: stridace.length, stav: kody.map((x) => STAVY_STRIDACE[x] || `stav ${x}`).join(", ") || null,
    vykon_w: pv !== null ? Math.round(pv * nasob) : ac !== null ? Math.round(ac * nasob) : null,
    dnes_kwh: soucet(data.map((d) => cislo(d.dailyYield))), celkem_kwh: soucet(data.map((d) => cislo(d.totalYield))),
    soc: cislo(baterie.find((b) => cislo(b.batterySOC) !== null)?.batterySOC), nahrano: nahrano?.toISOString() ?? null,
  };
  const vadny = kody.find((x) => x === 103 || x === 104);
  if (vadny) return { stav: "porucha", text: `střídač hlásí: ${STAVY_STRIDACE[vadny]}${alarmy.length ? ` (${alarmy[0]})` : ""}`, detail };
  const offline = stridace.filter((s) => s.onlineStatus === 0).length;
  if (offline) return { stav: "nekomunikuje", text: stridace.length > 1 ? `${offline} z ${stridace.length} střídačů je offline` : "střídač je offline", detail };
  const stariH = nahrano ? (ted - nahrano.getTime()) / 3600_000 : null;
  if (stariH === null) return { stav: "nekomunikuje", text: "střídač neposílá data", detail };
  if (stariH > 6) return { stav: "nekomunikuje", text: `poslední data před ${Math.round(stariH)} h`, detail };
  if (alarmy.length) return { stav: "vystraha", text: `výstraha v SolaXu: ${alarmy.slice(0, 3).join(", ")}`, detail };
  if (detail.dnes_kwh === 0 && !detail.vykon_w) return { stav: "nevyrabi", text: "dnes 0 kWh a 0 W", detail };
  return { stav: "ok", text: detail.dnes_kwh === null ? "střídač běží" : `dnes ${detail.dnes_kwh} kWh`, detail };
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
  const alarmy = [...new Set((al?.records || []).map((a) => String(a.alarmName || a.errorCode || "").trim().slice(0, 60)).filter(Boolean))];
  return vyhodnotit({ typ, stridace, data, baterie, alarmy });
}
