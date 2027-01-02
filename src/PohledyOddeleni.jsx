// ─── Pohledy oddělení: Obchod · Back office · Realizace ─────────────────────
// Samostatné položky v menu nad stejnými daty jako Průběh zakázek (ten zůstává
// celkovým pohledem). Řádky jsou tabulka se sloupci vedle sebe, klik otevře
// práci se zakázkou: zápis poznámky (datum · iniciály · text · termín), rychlé
// akce a historii. Veškeré zápisy dělá Průběh (prop „akce“), tady je jen pohled.
import { kwpZNazvu, pocetPanelu, zeVsechStrech } from "./strechyFve.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { FAZE, fazeById, fazePlati, nazevFaze, ukolyPro, ukolHotovy, ZDROJE, zdrojById, pravidlo, TYPY } from "./prubehFaze.js";
import { COMPANY } from "./invoicingUtils.js";
import { rozdelAdresu, krajObce } from "./formulareZakazky.js";
import { soubezne, stavOddeleni, aktivni, pohledOdd, oddeleniById, CEKA, HOTOVO, fazeOddeleni } from "./oddeleniZakazky.js";
import { konecnaCenaNabidky } from "./slevaNabidky.js";
import { bezDiakritiky } from "./hledani.js";
import { supabase } from "./supabase.js";
import { sekceProTyp, moznostiPole, predvyplnitZNabidky, sSlozenymi, slozitNazev } from "./podkladyZakazky.js";
import { specifikaceZNabidky } from "./dokumentyZakazky.js";
import { radkyPorovnani, stahnoutPorovnani } from "./porovnaniNabidek.js";
import { typoveProjekty, projektById, kontextProjektu, doporucenyProjekt } from "./typoveProjekty.js";
import EditorProjektu from "./EditorProjektu.jsx";
import ProhlizecFotek from "./ProhlizecFotek.jsx";
import EmailyKlienta from "./EmailyKlienta.jsx";
import ZalohovaFaktura from "./ZalohovaFaktura.jsx";
import DofakturaceFaktura from "./DofakturaceFaktura.jsx";
import { OneDriveThumb, StorageLink } from "./storageUrl.jsx";

// ── drobnosti ──
const inicialy = (jmeno) => {
  const s = String(jmeno || "").trim();
  if (!s) return "?";
  if (s === "Systém") return "—";
  return s.split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase();
};
const kratce = (iso) => { if (!iso) return ""; const [, m, d] = String(iso).slice(0, 10).split("-"); return `${+d}.${+m}.`; };
const DNY = ["ne", "po", "út", "st", "čt", "pá", "so"];
const sDnem = (iso) => `${DNY[new Date(iso + "T00:00:00").getDay()]} ${kratce(iso)}`;
const tis = (v) => `${Math.round(v / 1000).toLocaleString("cs-CZ")}`;
const datumPozn = (p) => p.datum || String(p.created_at || "").slice(0, 10);
const seraditPozn = (a, b) => datumPozn(b).localeCompare(datumPozn(a)) || String(b.created_at || "").localeCompare(String(a.created_at || ""));

const C = {
  text: "#0f172a", sub: "#475569", mu: "#94a3b8", line: "#e2e8f0", bg: "#f8fafc",
  red: "#b91c1c", redBg: "#fee2e2", org: "#c2410c", orgBg: "#ffedd5",
};
const btnS = (hl, barva = "#0369a1") => ({
  border: `1px solid ${hl ? barva : "#cbd5e1"}`, background: hl ? barva : "#fff", color: hl ? "#fff" : "#334155",
  borderRadius: 8, padding: "6px 11px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap",
});
const inpS = { border: "1px solid #cbd5e1", borderRadius: 8, padding: "6px 8px", fontSize: 13, fontFamily: "inherit", minWidth: 0, background: "#fff", color: C.text };
const CSS = `
.po-g{display:grid;gap:10px;align-items:center;padding:8px 14px;font-size:13px}
.po-ob{grid-template-columns:minmax(0,1.7fr) 82px 44px 100px 92px 108px minmax(0,1.8fr) 92px 108px}
.po-jen-uzke{display:none}
.po-th button{all:unset;cursor:pointer;display:inline-flex;gap:3px}.po-th button:hover{color:#0369a1}.po-th button:focus-visible{outline:2px solid #0369a1;outline-offset:2px;border-radius:3px}
.po-pas{display:flex;align-items:baseline;gap:8px;padding:7px 14px 6px;font-size:12px;font-weight:700;border-top:1px solid #e2e8f0;background:#f8fafc}.po-pas small{font-size:12px;font-weight:400;color:#475569}
@media(min-width:861px) and (max-width:1320px){.po-ob{grid-template-columns:minmax(0,1.5fr) 78px 88px 100px minmax(0,1.5fr) 88px 104px}.po-ob>:nth-child(3),.po-ob>:nth-child(4){display:none}}
@media(min-width:861px) and (max-width:1180px){.po-ob{grid-template-columns:minmax(0,1fr) 78px 88px 92px 92px 108px;row-gap:4px}.po-ob>:nth-child(7){order:9;grid-column:1/-1}.po-th>:nth-child(7){display:none}}
.po-od{grid-template-columns:minmax(0,1.5fr) 44px minmax(0,1.4fr) 40px minmax(0,2.2fr) 108px}
.po-th{font-size:11px;color:${C.sub};font-weight:700;text-transform:uppercase;letter-spacing:.03em;padding-top:6px;padding-bottom:6px;border-bottom:1px solid ${C.line}}
.po-r{border-top:1px solid #f1f5f9;cursor:pointer}.po-r:hover{background:${C.bg}}
.po-ell{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.po-lead{display:grid;grid-template-columns:minmax(280px,400px) minmax(0,1fr);gap:12px;align-items:start}
.po-udaj{display:grid;grid-template-columns:150px minmax(0,1fr);gap:8px;padding:5px 0;border-bottom:1px solid #eef2f6;align-items:baseline}
@media (max-width:900px){.po-lead{grid-template-columns:1fr}}
.po-det{display:grid;grid-template-columns:250px minmax(0,1fr);gap:16px;padding:14px;background:${C.bg};border-top:1px solid ${C.line}}
.po-fz:hover{filter:brightness(.95);outline:2px solid #86efac}
.po-stavy{display:flex;gap:2px;overflow-x:auto;border-bottom:1px solid #e2e8f0;padding:0 6px;scrollbar-width:thin}.po-stav{display:flex;align-items:center;gap:7px;border:none;border-bottom:3px solid transparent;background:none;padding:11px 12px 9px;font-size:14px;cursor:pointer;font-family:inherit;white-space:nowrap}.po-stav:hover{background:#f8fafc}.po-stav:focus-visible{outline:2px solid #0369a1;outline-offset:-2px}.po-stav-n{min-width:22px;text-align:center;font-size:12px;font-weight:700;border-radius:999px;padding:1px 7px;font-variant-numeric:tabular-nums}.po-filtry{display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:10px 12px;background:#f8fafc;border-radius:0 0 13px 13px}.po-fl{display:flex;align-items:center;gap:6px;font-size:13px;color:#64748b}.po-fl>select{padding:6px 8px;min-width:120px}.po-mv{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:130px;max-width:220px;padding:6px 8px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;font:inherit;font-size:13px;cursor:pointer}.po-mv:focus-visible{outline:2px solid #0369a1;outline-offset:1px}.po-mv-menu{position:absolute;top:100%;right:0;z-index:155;margin-top:4px;min-width:220px;max-height:320px;overflow-y:auto;background:#fff;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 8px 24px rgba(15,23,42,.14);padding:4px}.po-mv-pol{display:flex;align-items:center;gap:8px;padding:8px 10px;font-size:14px;color:#0f172a;cursor:pointer;border-radius:6px;white-space:nowrap}.po-mv-pol:hover{background:#f1f5f9}.po-mv-pol>input{width:16px;height:16px;margin:0}@media (max-width:640px){.po-fl{flex:1 1 140px}.po-fl>select,.po-fl>.po-mv{flex:1;max-width:none}.po-mv-menu{left:0;right:auto}}
.po-pr-r{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr);gap:10px;padding:10px 14px;border-top:1px solid #eef0f3;cursor:pointer;align-items:start;font-size:14px}.po-pr-r:hover{background:#f8fafc}.po-pr-r:focus-visible{outline:2px solid #0369a1;outline-offset:-2px}.po-pr-odd{display:flex;flex-direction:column;gap:5px;text-align:left;border:1px solid #e2e8f0;border-left:4px solid;border-radius:8px;padding:7px 10px;cursor:pointer;font-family:inherit;min-width:0}.po-pr-odd:hover{filter:brightness(.97)}.po-pr-odd:focus-visible{outline:2px solid #0369a1;outline-offset:1px}@media (max-width:760px){.po-pr-r{grid-template-columns:1fr 1fr}.po-pr-r>span:first-child{grid-column:1/-1}}
.po-kpi{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}.po-kpi-b{all:unset;box-sizing:border-box;display:flex;flex-direction:column;gap:6px;background:#fff;border:2px solid transparent;border-radius:14px;padding:14px 18px;cursor:pointer;box-shadow:0 1px 3px rgba(15,23,42,.06);min-width:0}.po-kpi-b:hover{border-color:#cbd5e1}.po-kpi-b:focus-visible{outline:2px solid #0369a1;outline-offset:2px}.po-kpi-b[aria-pressed=true]{border-color:#0f172a}.po-kpi-t{font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#475569}.po-kpi-n{font-size:28px;font-weight:800;line-height:1.1;color:#0f172a;font-variant-numeric:tabular-nums}.po-kpi-s{font-size:13px;color:#475569;overflow-wrap:anywhere}.po-kpi4{grid-template-columns:repeat(4,minmax(0,1fr))}@media(max-width:1180px){.po-kpi{grid-template-columns:repeat(3,minmax(0,1fr))}.po-kpi4{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:640px){.po-kpi{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.po-kpi-b{padding:10px 12px}.po-kpi-n{font-size:22px}}
.po-domov{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(260px,1fr);gap:14px;align-items:start}.po-dr{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:12px;align-items:center;padding:11px 16px;border-top:1px solid #f1f5f9;cursor:pointer;font-size:14px}.po-dr:hover{background:#f8fafc}.po-dr:focus-visible{outline:2px solid #0369a1;outline-offset:-2px}.po-dr-tl{text-decoration:none;display:inline-block}@media(max-width:900px){.po-domov{grid-template-columns:1fr}}@media(max-width:560px){.po-dr{grid-template-columns:minmax(0,1fr) auto}.po-dr>:first-child{grid-column:1/-1}.po-dr>:nth-child(2){justify-self:start}}
.po-osa{display:flex;gap:3px;margin-top:10px;overflow-x:auto;padding-bottom:2px;scrollbar-width:thin}.po-dalsi{display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;padding:10px 14px;margin-top:10px;font-size:14px}
.po-fotky{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-top:8px}.po-fotky>button{display:block;aspect-ratio:1;padding:0;border-radius:10px;overflow:hidden;border:1px solid #e2e8f0;cursor:zoom-in;background:#f1f5f9}
.po-frm{display:grid;grid-template-columns:132px 44px minmax(0,1fr) 140px auto;gap:6px;align-items:end}
.po-frm>label{display:flex;flex-direction:column;gap:2px;min-width:0}.po-frm>label>span{font-size:11px;font-weight:600;color:#64748b;white-space:nowrap}
.po-tyden{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.po-pole-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr));gap:8px 28px;align-items:start}
.po-pole{display:grid;grid-template-columns:170px minmax(0,1fr);gap:10px;align-items:start}.po-pole>label{padding-top:6px}
@media(max-width:860px){
  .po-ob,.po-od{grid-template-columns:minmax(0,1fr) auto auto}
  .po-jen-uzke{display:inline}
  .po-ob>:nth-child(2),.po-ob>:nth-child(3),.po-ob>:nth-child(4),.po-ob>:nth-child(5),.po-ob>:nth-child(6),.po-od>:nth-child(2),.po-od>:nth-child(4){display:none}
  .po-ob>:nth-child(7),.po-od>:nth-child(5),.po-od>:nth-child(3){grid-column:1/-1}
  .po-th{display:none}
  .po-det{grid-template-columns:1fr}
  .po-frm{grid-template-columns:1fr 44px}.po-frm>.po-txt{grid-column:1/-1}
  .po-tyden{grid-template-columns:repeat(2,minmax(0,1fr))}
  .po-pole{grid-template-columns:1fr;gap:2px}.po-pole>label{padding-top:0}
}`;

export function Termin({ iso, dnes, prazdne = "bez termínu" }) {
  if (!iso) return <span style={{ fontSize: 12, color: C.mu }}>{prazdne}</span>;
  if (iso < dnes) {
    const dni = Math.round((new Date(dnes) - new Date(iso)) / 864e5);
    return (
      <span title={`Po termínu ${dni} ${dni === 1 ? "den" : dni < 5 ? "dny" : "dní"}`} style={{ display: "inline-flex", alignItems: "center", gap: 5, background: C.redBg, color: C.red, fontWeight: 700, fontSize: 12, borderRadius: 7, padding: "2px 8px", whiteSpace: "nowrap" }}>
        <span aria-hidden="true" style={{ width: 15, height: 15, borderRadius: "50%", background: C.red, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800 }}>!</span>
        {sDnem(iso)}<span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}> (po termínu)</span>
      </span>
    );
  }
  if (iso === dnes) return <span style={{ background: C.orgBg, color: C.org, fontWeight: 700, fontSize: 12, borderRadius: 7, padding: "2px 8px", whiteSpace: "nowrap" }}>⏰ dnes</span>;
  return <span style={{ fontSize: 12, color: C.sub, whiteSpace: "nowrap" }}>{sDnem(iso)}</span>;
}
// Telefon po trojicích: "+420775908998" → "+420 775 908 998", "775908998" → "775 908 998"
const fmtTel = (t) => {
  const s = String(t || "").replace(/\s/g, "");
  const m = s.match(/^(\+\d{3})?(\d{9})$/);
  return m ? [m[1], m[2].slice(0, 3), m[2].slice(3, 6), m[2].slice(6)].filter(Boolean).join(" ") : String(t || "");
};
// "2026-12-01" → "1. 12."
const fmtDen = (iso) => { const [, m, d] = String(iso).split("-").map(Number); return m && d ? `${d}. ${m}.` : String(iso); };
const pruhTerminu = (iso, dnes) => (!iso ? "none" : iso < dnes ? `inset 3px 0 0 ${C.red}` : iso === dnes ? "inset 3px 0 0 #f97316" : "none");

// Kdy se zákazníkovi někdo naposledy ozval — podle poslední poznámky (bez ní od založení leadu).
const dnuOd = (iso, dnes) => Math.round((Date.parse(dnes) - Date.parse(String(iso).slice(0, 10))) / 864e5);
const denPrichodu = (z) => { const d = new Date(z.created_at || ""); return isNaN(d) ? "" : d.toLocaleDateString("sv-SE"); }; // místní den, ne UTC
const predDny = (n) => (n <= 0 ? "dnes" : n === 1 ? "včera" : `před ${n} dny`);
const dnuSlovy = (n) => `${n} ${n === 1 ? "den" : n < 5 ? "dny" : "dní"}`;
const zpozdeniDnu = (z, dnes) => (z.dalsi_krok_termin ? Math.max(0, dnuOd(z.dalsi_krok_termin, dnes)) : 0);
function PosledniKontakt({ posl, zalozeno, dnes }) {
  const iso = posl ? datumPozn(posl) : "";
  const zaklad = iso || String(zalozeno || "").slice(0, 10);
  if (!zaklad) return <span style={{ color: C.mu }}>—</span>;
  const n = Math.max(0, dnuOd(zaklad, dnes));
  const barva = n > 14 ? C.red : n > 7 ? C.org : C.sub;
  const text = n === 0 ? "dnes" : n === 1 ? "včera" : `před ${n} ${"dny"}`;
  return (
    <span title={iso ? `Poslední poznámka ${fmtDen(iso)}` : "Zatím bez poznámky — počítá se od založení leadu"} style={{ color: barva, fontWeight: n > 7 ? 700 : 500, fontSize: 12.5, whiteSpace: "nowrap" }}>
      {iso ? text : "zatím ne"}
    </span>
  );
}

function Poznamka({ p, ja }) {
  return (
    <span style={{ color: p.system ? C.mu : C.text, fontSize: p.system ? 12 : 13 }}>
      <span style={{ color: C.sub, fontVariantNumeric: "tabular-nums" }}>{kratce(datumPozn(p))}</span>{" "}
      <b title={p.kdo || ""} style={{ fontWeight: 700, color: p.kdo === ja ? "#0369a1" : undefined }}>{inicialy(p.kdo)}</b> – {p.text}
    </span>
  );
}

function Historie({ pozn, ja }) {
  if (!pozn.length) return <div style={{ fontSize: 12, color: C.mu, marginTop: 10 }}>Zatím žádné poznámky.</div>;
  // Datum a autor vlevo (první čtvrtina), text poznámky od čtvrtiny šířky, zarovnaný vlevo.
  return (
    <div style={{ marginTop: 10, borderTop: `1px solid ${C.line}`, maxHeight: 420, overflowY: "auto", textAlign: "left" }}>
      {pozn.map((p) => (
        <div key={p.id} style={{ display: "grid", gridTemplateColumns: "25% minmax(0, 1fr)", gap: 12, padding: "8px 4px", borderBottom: `1px solid ${C.line}`, alignItems: "baseline" }}>
          <div style={{ fontSize: 14, color: C.sub, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {kratce(datumPozn(p))} <b title={p.kdo || ""} style={{ fontWeight: 700, color: p.kdo === ja ? "#0369a1" : C.text }}>{p.kdo || ""}</b>
          </div>
          <div style={{ fontSize: 15, lineHeight: 1.5, color: p.system ? "#475569" : C.text, fontWeight: p.system ? 400 : 500, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{p.text}</div>
        </div>
      ))}
    </div>
  );
}

// Řádek pro zápis poznámky: datum zápisu (volí zapisovatel) · iniciály · text · termín dalšího kroku.
function ZapisPoznamky({ ja, dnes, termin, onZapsat, idPrefix, placeholder }) {
  const [datum, setDatum] = useState(dnes);
  const [text, setText] = useState("");
  // Prošlý termín se nenabízí — předvyplní se nejbližší pracovní den.
  const [ter, setTer] = useState(() => {
    if (termin && termin >= dnes) return termin;
    const d = new Date(dnes + "T00:00:00");
    do d.setDate(d.getDate() + 1); while (d.getDay() % 6 === 0);
    return d.toLocaleDateString("sv-SE");
  });
  const [ukladam, setUkladam] = useState(false);
  const zapsat = async () => {
    if (!text.trim() || ukladam) return;
    setUkladam(true);
    const ok = await onZapsat({ text: text.trim(), datum: datum || dnes, termin: ter || null });
    setUkladam(false);
    if (ok !== false) setText("");
  };
  return (
    <div>
      <div className="po-frm">
        <label><span>Datum zápisu</span><input type="date" style={inpS} value={datum} max={dnes} onChange={(e) => setDatum(e.target.value)} /></label>
        <label title={ja}><span>Kdo</span><span style={{ textAlign: "center", fontWeight: 700, background: "#f1f5f9", borderRadius: 8, padding: "6px 0", fontSize: 13, color: "inherit" }}>{inicialy(ja)}</span></label>
        <label className="po-txt"><span>Poznámka</span><input id={`${idPrefix}-txt`} autoFocus style={inpS} value={text} placeholder={placeholder || "co se stalo, např. klient volán, nezvedá telefon, poslán e-mail"}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") zapsat(); }} /></label>
        <label title="Termín dalšího kroku obchodního zástupce"><span>Termín OZ</span><input type="date" style={inpS} value={ter} onChange={(e) => setTer(e.target.value)} /></label>
        <button type="button" style={btnS(true)} disabled={!text.trim() || ukladam} onClick={zapsat}>{ukladam ? "…" : "Zapsat"}</button>
      </div>
      <div style={{ fontSize: 11, color: C.mu, marginTop: 3 }}>Enter = zapsat</div>
    </div>
  );
}

function KartaKontaktu({ z, zakaznik, children }) {
  const c = zakaznik(z.customer_id) || {};
  const tel = z.misto_telefon || c.phone;
  const adresa = z.misto_adresa || c.address;
  return (
    <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 1.7, alignSelf: "start" }}>
      <div style={{ fontWeight: 700 }}>{c.name || z.nazev}</div>
      {z.misto_kontakt && z.misto_kontakt !== c.name && <div style={{ color: C.sub }}>kontakt: {z.misto_kontakt}</div>}
      {tel && <div>📞 <a href={`tel:${String(tel).replace(/\s/g, "")}`} style={{ color: "#0369a1", fontWeight: 600 }}>{fmtTel(tel)}</a></div>}
      {c.email && <div className="po-ell">✉️ <a href={`mailto:${c.email}`} style={{ color: "#0369a1" }}>{c.email}</a></div>}
      {adresa && <div className="po-ell" title={adresa}>📍 <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adresa)}`} target="_blank" rel="noreferrer" style={{ color: "#0369a1" }}>{adresa}</a></div>}
      {children}
    </div>
  );
}

// Údaje leadu v jednom sloupci (jméno, kontakt, kampaň, instalační adresa…) — jen náhled,
// upravuje se v kartě zákazníka / na listu Poznámky (kampaň).
const krajCache = {};
function UdajeLeadu({ z, zakaznik }) {
  const c = zakaznik(z.customer_id) || {};
  const adresa = z.misto_adresa || c.address || "";
  const a = rozdelAdresu(adresa);
  const klic = `${a.obec}|${a.psc}`;
  const [, setNacteno] = useState(0);
  const kraj = krajCache[klic] || "";
  useEffect(() => {
    if (!a.obec || krajCache[klic] !== undefined) return;
    let zrus = false;
    krajObce(a.obec, a.psc).then((k) => { krajCache[klic] = k ? (/praha/i.test(k) ? k : `${k} kraj`) : ""; if (!zrus) setNacteno((n) => n + 1); });
    return () => { zrus = true; };
  }, [klic, a.obec, a.psc]);
  const casti = String(c.name || "").trim().split(/\s+/).filter(Boolean);
  const prijmeni = casti.length > 1 ? casti[casti.length - 1] : casti[0] || "";
  const jmeno = casti.length > 1 ? casti.slice(0, -1).join(" ") : "";
  const zd = zdrojById[z.zdroj];
  const odkaz = { color: "#0369a1", fontWeight: 600 };
  const nic = <span style={{ color: C.mu }}>—</span>;
  const radky = [
    ["Název", z.nazev],
    ["Zhotovitel", COMPANY.name],
    ["Typ instalace", TYPY.find((t) => t.id === z.typ)?.label || z.typ],
    ["Příjmení", prijmeni],
    ["Jméno", jmeno],
    ["Telefon", c.phone && <a href={`tel:${String(c.phone).replace(/\s/g, "")}`} style={odkaz}>{fmtTel(c.phone)}</a>],
    ["E-mail", c.email && <a href={`mailto:${c.email}`} style={odkaz}>{c.email}</a>],
    ["Číslo účtu pro dotaci", z.podklady?.dotace?.cislo_uctu || z.podklady?.smluvni?.bankovni_ucet],
    ["Instalační adresa: Ulice", a.ulice],
    ["Instalační adresa: ČP", a.cp],
    ["Instalační adresa: Město", a.obec],
    ["Instalační adresa: PSČ", a.psc],
    ["Instalační adresa: Kraj", kraj],
    ["Adresa instalace", adresa],
    ["Mapy.cz", adresa && <a href={`https://mapy.cz/zakladni?q=${encodeURIComponent(adresa)}`} target="_blank" rel="noreferrer" style={odkaz}>Otevřít v Mapy.cz ↗</a>],
    ["Kampaň", zd && [zd.label, z.kampan].filter(Boolean).join(" · ")],
  ];
  return (
    <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "10px 14px", fontSize: 13 }}>
      <b style={{ fontSize: 14, display: "block", marginBottom: 4 }}>Údaje leadu</b>
      {radky.map(([l, v]) => (
        <div key={l} className="po-udaj">
          <span style={{ color: C.sub, fontSize: 12 }}>{l}</span>
          <span style={{ overflowWrap: "anywhere", fontWeight: 500 }}>{v || nic}</span>
        </div>
      ))}
    </div>
  );
}

// Karta zákazníka v detailu leadu: údaje pro smlouvu a plnou moc + úprava na místě.
// Ukládá se přes akce.ulozitZakaznika (stejně jako karta „Zákazník a místo“ v zakázce).
const bezMezer = (a) => bezDiakritiky(String(a || "")).replace(/[\s,.]+/g, "");
function KartaZakaznika({ z, zakaznik, zakaznici = [], onUlozit }) {
  const c = zakaznik(z.customer_id) || null;
  const sm = z.podklady?.smluvni || {};
  const [e, setE] = useState(null);
  const [ukladam, setUkladam] = useState(false);
  const stejna = !!c?.address && !!z.misto_adresa && bezMezer(c.address) === bezMezer(z.misto_adresa);
  const otevrit = (rezim = null) => setE({
    zakRezim: rezim, customer_id: null, zakHledat: "",
    zakUdaje: c ? { name: c.name || "", phone: c.phone || "", email: c.email || "", address: c.address || "" } : null,
    novyZak: { name: "", company: "", phone: "", email: "", adresa: "" },
    stejna: !!c?.address && (!z.misto_adresa || stejna),
    adresa: z.misto_adresa || "", kontakt: z.misto_kontakt || "", telefon: z.misto_telefon || "", vztah: z.misto_vztah || "",
    smluvni: { datum_narozeni: sm.datum_narozeni || "", bankovni_ucet: sm.bankovni_ucet || "" },
  });
  const set = (patch) => setE((x) => ({ ...x, ...patch }));
  const ulozit = async () => { setUkladam(true); const ok = await onUlozit(e); setUkladam(false); if (ok) setE(null); };
  const chybi = (t) => <span style={{ color: C.org, fontWeight: 600 }}>{t}</span>;
  const radek = { display: "flex", gap: 8, alignItems: "baseline" };
  const ikona = { width: 18, flexShrink: 0, textAlign: "center" };
  const lbl = { fontSize: 12, color: C.sub, display: "block" };
  const pole = (id, label, hodnota, onChange, extra = {}) => (
    <label style={{ ...lbl, ...(extra.cela ? { gridColumn: "1 / -1" } : {}) }} htmlFor={id}>{label}
      <input id={id} type={extra.typ || "text"} placeholder={extra.placeholder} style={{ ...inpS, width: "100%", boxSizing: "border-box", marginTop: 2 }} value={hodnota} onChange={(ev) => onChange(ev.target.value)} />
    </label>
  );
  const karta = { background: "#fff", border: `1px solid ${e ? "#7dd3fc" : C.line}`, borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 1.7, alignSelf: "start" };

  if (!e) return (
    <div style={karta}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <span style={{ width: 34, height: 34, borderRadius: "50%", background: "#e0f2fe", color: "#0369a1", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 12, flexShrink: 0 }}>{inicialy(c?.name || z.nazev)}</span>
        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.3 }}>
          <div style={{ fontWeight: 700, fontSize: 14, overflowWrap: "anywhere" }}>{c ? c.name : "Bez zákazníka"}</div>
          <div style={{ fontSize: 11, color: C.sub }}>{c ? (c.company || "zákazník") : "doplň ho pro smlouvu a plnou moc"}</div>
        </div>
        {c ? <button type="button" style={{ ...btnS(false), padding: "3px 10px", fontSize: 12 }} onClick={() => otevrit()}>✏️ Upravit</button>
          : <>
            <button type="button" style={{ ...btnS(true), padding: "3px 10px", fontSize: 12 }} onClick={() => otevrit("stavajici")}>Vybrat</button>
            <button type="button" style={{ ...btnS(false), padding: "3px 10px", fontSize: 12 }} onClick={() => otevrit("novy")}>+ Nový</button>
          </>}
      </div>
      {c && <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 6 }}>
        <div style={radek}><span style={ikona}>🏠</span><span style={{ minWidth: 0, overflowWrap: "anywhere" }}><span style={{ color: C.sub }}>Bydliště: </span>{c.address || chybi("chybí")}</span></div>
      </div>}
      <div style={radek}><span style={ikona}>📍</span><span style={{ minWidth: 0, overflowWrap: "anywhere" }}><span style={{ color: C.sub }}>Realizace: </span>
        {stejna ? <span style={{ color: C.sub }}>stejná jako bydliště</span>
          : z.misto_adresa ? <a href={`https://mapy.cz/zakladni?q=${encodeURIComponent(z.misto_adresa)}`} target="_blank" rel="noreferrer" style={{ color: "#0369a1" }}>{z.misto_adresa}</a> : chybi("chybí")}</span></div>
      {(z.misto_kontakt || z.misto_telefon) && <div style={radek}><span style={ikona}>👷</span><span>Na místě: <b>{z.misto_kontakt || ""}</b>{z.misto_vztah && <span style={{ color: C.sub }}> ({z.misto_vztah})</span>}{z.misto_telefon && <> · <a href={`tel:${String(z.misto_telefon).replace(/\s/g, "")}`} style={{ color: "#0369a1" }}>{fmtTel(z.misto_telefon)}</a></>}</span></div>}
      {c && <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 6, paddingTop: 6 }}>
        <div style={{ fontSize: 11, color: C.sub }}>Do smlouvy a plné moci</div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span style={{ color: C.sub }}>Datum narození</span>{sm.datum_narozeni || chybi("chybí")}</div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span style={{ color: C.sub }}>Číslo účtu</span>{sm.bankovni_ucet || z.podklady?.dotace?.cislo_uctu || chybi("chybí")}</div>
      </div>}
    </div>
  );

  // ── úprava ──
  const vybrany = e.customer_id ? zakaznici.find((x) => String(x.id) === String(e.customer_id)) : null;
  const bydliste = e.zakRezim === "novy" ? e.novyZak.adresa : vybrany ? vybrany.address : e.zakUdaje?.address;
  const q = bezDiakritiky(e.zakHledat || "");
  const nalezeni = e.zakRezim === "stavajici" && !vybrany
    ? zakaznici.filter((x) => !x.archived && (!q || bezDiakritiky([x.name, x.company, x.phone, x.email, x.address].filter(Boolean).join(" ")).includes(q))).slice(0, 8) : [];
  const mrizka = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 };
  return (
    <div style={karta}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <b style={{ flex: 1 }}>{e.zakRezim === "novy" ? "Nový zákazník" : e.zakRezim === "stavajici" ? "Vybrat zákazníka" : "Upravit zákazníka"}</b>
        {c && !e.zakRezim && <button type="button" style={{ ...btnS(false), padding: "2px 8px", fontSize: 11 }} onClick={() => set({ zakRezim: "stavajici" })}>Jiný zákazník</button>}
        {c && e.zakRezim && <button type="button" style={{ ...btnS(false), padding: "2px 8px", fontSize: 11 }} onClick={() => set({ zakRezim: null, customer_id: null })}>Zpět</button>}
      </div>
      {!e.zakRezim && e.zakUdaje && <div style={mrizka}>
        {pole(`kz-${z.id}-jm`, "Jméno a příjmení *", e.zakUdaje.name, (v) => set({ zakUdaje: { ...e.zakUdaje, name: v } }), { cela: true })}
        {pole(`kz-${z.id}-tel`, "Telefon", e.zakUdaje.phone, (v) => set({ zakUdaje: { ...e.zakUdaje, phone: v } }), { typ: "tel" })}
        {pole(`kz-${z.id}-em`, "E-mail", e.zakUdaje.email, (v) => set({ zakUdaje: { ...e.zakUdaje, email: v } }), { typ: "email", placeholder: "jan@email.cz" })}
        {pole(`kz-${z.id}-byd`, "Bydliště (trvalé bydliště / sídlo)", e.zakUdaje.address, (v) => set({ zakUdaje: { ...e.zakUdaje, address: v } }), { cela: true, placeholder: "Ulice 12, 789 01 Obec" })}
      </div>}
      {e.zakRezim === "novy" && <div style={mrizka}>
        {pole(`kz-${z.id}-njm`, "Jméno a příjmení *", e.novyZak.name, (v) => set({ novyZak: { ...e.novyZak, name: v } }))}
        {pole(`kz-${z.id}-nfi`, "Firma (nepovinné)", e.novyZak.company, (v) => set({ novyZak: { ...e.novyZak, company: v } }))}
        {pole(`kz-${z.id}-ntel`, "Telefon", e.novyZak.phone, (v) => set({ novyZak: { ...e.novyZak, phone: v } }), { typ: "tel" })}
        {pole(`kz-${z.id}-nem`, "E-mail", e.novyZak.email, (v) => set({ novyZak: { ...e.novyZak, email: v } }), { typ: "email" })}
        {pole(`kz-${z.id}-nbyd`, "Bydliště (trvalé bydliště / sídlo)", e.novyZak.adresa, (v) => set({ novyZak: { ...e.novyZak, adresa: v } }), { cela: true, placeholder: "Ulice 12, 789 01 Obec" })}
      </div>}
      {e.zakRezim === "stavajici" && (vybrany
        ? <div style={{ display: "flex", gap: 8, alignItems: "center" }}><span style={{ flex: 1 }}>✓ <b>{vybrany.name}</b><span style={{ color: C.sub, fontSize: 12 }}>{vybrany.address ? ` · ${vybrany.address}` : ""}</span></span>
          <button type="button" style={{ ...btnS(false), padding: "2px 8px", fontSize: 11 }} onClick={() => set({ customer_id: null })}>Jiný</button></div>
        : <>
          <input aria-label="Hledat zákazníka" autoFocus style={{ ...inpS, width: "100%", boxSizing: "border-box" }} placeholder="Hledat podle jména, telefonu, adresy…" value={e.zakHledat} onChange={(ev) => set({ zakHledat: ev.target.value })} />
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6, maxHeight: 200, overflowY: "auto" }}>
            {nalezeni.length === 0 && <div style={{ fontSize: 12, color: C.sub }}>Nikdo nenalezen.{" "}<button type="button" style={{ ...btnS(false), padding: "1px 8px", fontSize: 11 }} onClick={() => set({ zakRezim: "novy" })}>+ Nový zákazník</button></div>}
            {nalezeni.map((x) => (
              <button key={x.id} type="button" onClick={() => set({ customer_id: String(x.id) })}
                style={{ textAlign: "left", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 8, padding: "4px 8px", cursor: "pointer", fontFamily: "inherit", lineHeight: 1.35 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{x.name}</div>
                <div style={{ fontSize: 11, color: C.sub }}>{[x.company, x.phone, x.address].filter(Boolean).join(" · ")}</div>
              </button>
            ))}
          </div>
        </>)}
      <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 10, paddingTop: 8, ...mrizka }}>
        <label style={{ gridColumn: "1 / -1", display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
          <input type="checkbox" checked={!!e.stejna} onChange={(ev) => set({ stejna: ev.target.checked })} />
          Adresa realizace je stejná jako bydliště
        </label>
        {!e.stejna && pole(`kz-${z.id}-mad`, "Adresa realizace (kde se bude stavět)", e.adresa, (v) => set({ adresa: v }), { cela: true, placeholder: "Ulice 12, 789 01 Obec" })}
        {e.stejna && !String(bydliste || "").trim() && <div style={{ gridColumn: "1 / -1", fontSize: 12, color: C.org }}>Bydliště není vyplněné.</div>}
        {pole(`kz-${z.id}-mko`, "Kontakt na místě", e.kontakt, (v) => set({ kontakt: v }))}
        {pole(`kz-${z.id}-mte`, "Telefon na místě", e.telefon, (v) => set({ telefon: v }), { typ: "tel" })}
      </div>
      <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 10, paddingTop: 8, ...mrizka }}>
        <div style={{ gridColumn: "1 / -1", fontSize: 11, color: C.sub }}>Do smlouvy a plné moci</div>
        {pole(`kz-${z.id}-dn`, "Datum narození", e.smluvni.datum_narozeni, (v) => set({ smluvni: { ...e.smluvni, datum_narozeni: v } }), { placeholder: "1. 2. 1980" })}
        {pole(`kz-${z.id}-ucet`, "Číslo účtu", e.smluvni.bankovni_ucet, (v) => set({ smluvni: { ...e.smluvni, bankovni_ucet: v } }), { placeholder: "123456789/0100" })}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button type="button" style={btnS(true)} disabled={ukladam} onClick={ulozit}>{ukladam ? "Ukládám…" : "Uložit"}</button>
        <button type="button" style={btnS(false)} onClick={() => setE(null)}>Zrušit</button>
      </div>
    </div>
  );
}

function Hlavicka({ jmeno, barva, pocet, doplnek, poTerminu, dnes }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 14px", background: "#f1f5f9", flexWrap: "wrap" }}>
      <span style={{ width: 30, height: 30, borderRadius: "50%", background: barva, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800 }}>{inicialy(jmeno)}</span>
      <b style={{ fontSize: 15 }}>{jmeno}</b>
      <span style={{ fontSize: 12, color: C.sub }}>{pocet}{doplnek ? ` · ${doplnek}` : ""}</span>
      <span style={{ flex: 1 }} />
      {poTerminu > 0 && <span style={{ background: C.redBg, color: C.red, fontWeight: 700, fontSize: 12, borderRadius: 7, padding: "2px 8px" }}>! {poTerminu} po termínu</span>}
      {dnes > 0 && <span style={{ background: C.orgBg, color: C.org, fontWeight: 700, fontSize: 12, borderRadius: 7, padding: "2px 8px" }}>{dnes} dnes</span>}
    </div>
  );
}

const chip = (aktivni, barva) => ({ ...btnS(aktivni, barva), borderRadius: 999, padding: "5px 12px" });
const ulozene = (klic, vychozi) => { try { return localStorage.getItem(klic) || vychozi; } catch { return vychozi; } };
const ulozit = (klic, v) => { try { localStorage.setItem(klic, v); } catch { /* bez úložiště */ } };
// Výběr více hodnot do filtru: uloženo jako JSON pole (starší uložení „vse“ / jedna hodnota zůstává platné).
const ulozenySeznam = (klic, vychozi) => {
  const v = ulozene(klic, null);
  if (v == null) return vychozi;
  if (v === "vse") return [];
  try { const p = JSON.parse(v); if (Array.isArray(p)) return p.map(String); } catch { /* stará hodnota */ }
  return [v];
};

// Rozbalovací filtr se zaškrtávátky — prázdný výběr = vše.
function MultiVyber({ popis, vse, moznosti, vybrane, onZmena }) {
  const [otevreno, setOtevreno] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!otevreno) return undefined;
    const klik = (e) => { if (!ref.current?.contains(e.target)) setOtevreno(false); };
    const klav = (e) => { if (e.key === "Escape") setOtevreno(false); };
    document.addEventListener("pointerdown", klik);
    document.addEventListener("keydown", klav);
    return () => { document.removeEventListener("pointerdown", klik); document.removeEventListener("keydown", klav); };
  }, [otevreno]);
  const nazev = (id) => moznosti.find((m) => m.id === id)?.label ?? id;
  const text = !vybrane.length ? vse : vybrane.length === 1 ? nazev(vybrane[0]) : `${nazev(vybrane[0])} +${vybrane.length - 1}`;
  const prepnout = (id) => onZmena(vybrane.includes(id) ? vybrane.filter((x) => x !== id) : [...vybrane, id]);
  return (
    <div className="po-fl" ref={ref} style={{ position: "relative" }}>
      <span>{popis}</span>
      <button type="button" className="po-mv" aria-haspopup="true" aria-expanded={otevreno} aria-label={`${popis}: ${text}`} onClick={() => setOtevreno((o) => !o)}
        style={{ fontWeight: vybrane.length ? 700 : 400, color: vybrane.length ? "#0369a1" : "#0f172a" }}>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{text}</span><span aria-hidden="true" style={{ color: "#64748b" }}>▾</span>
      </button>
      {otevreno && (
        <div role="group" aria-label={popis} className="po-mv-menu">
          <label className="po-mv-pol" style={{ borderBottom: "1px solid #e2e8f0", fontWeight: 600 }}>
            <input type="checkbox" checked={!vybrane.length} onChange={() => onZmena([])} /> {vse}
          </label>
          {moznosti.map((m) => (
            <label key={m.id} className="po-mv-pol">
              <input type="checkbox" checked={vybrane.includes(m.id)} onChange={() => prepnout(m.id)} /> <span style={{ flex: 1 }}>{m.label}</span>
              {m.n != null && <span style={{ color: "#64748b", fontVariantNumeric: "tabular-nums" }}>{m.n}</span>}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

// ═══ OBCHOD ═══════════════════════════════════════════════════════════════
const cenaNabidky = (q) => konecnaCenaNabidky(q?.data).bez || 0;
// Hodnota obchodu z propojené nabídky: schválená verze, jinak rozpětí otevřených verzí.
// Stav fáze na časové ose karty: "h" hotovo, "t" teď, "c" čeká
function stavFazeKarty(z, f) {
  const idx = (id) => FAZE.findIndex((x) => x.id === id);
  const i = idx(f.id);
  if (!soubezne(z)) return f.sekce !== "ob" ? "c" : i < idx(z.faze) ? "h" : i === idx(z.faze) ? "t" : "c";
  if (f.sekce === "ob") return "h";
  const st = stavOddeleni(z);
  const t = f.sekce === "re" ? st.re?.faze : st.bo?.faze;
  if (t === HOTOVO) return "h";
  if (!t || t === CEKA || idx(t) < 0) return "c";
  return i < idx(t) ? "h" : i === idx(t) ? "t" : "c";
}

function hodnotaObchodu(z, quotes) {
  const q = z.quote_id ? quotes.find((x) => x.id === z.quote_id) : null;
  if (q) {
    const koren = q.verze_od || q.id;
    const skupina = quotes.filter((x) => (x.verze_od || x.id) === koren).sort((a, b) => (a.verze || 1) - (b.verze || 1));
    const schv = skupina.find((x) => x.status === "Schváleno");
    const varianty = schv ? [schv] : (skupina.filter((x) => x.status !== "Zamítnuto").length ? skupina.filter((x) => x.status !== "Zamítnuto") : [q]);
    const ceny = varianty.map(cenaNabidky).filter((v) => v > 0);
    const korenQ = quotes.find((x) => x.id === koren) || q;
    return { q, korenQ, skupina, varianty, schvalena: !!schv, min: ceny.length ? Math.min(...ceny) : 0, max: ceny.length ? Math.max(...ceny) : 0 };
  }
  if (Number(z.hodnota) > 0) return { odhad: true, min: Number(z.hodnota), max: Number(z.hodnota) };
  return null;
}

function BunkaHodnoty({ h, onNacenit }) {
  if (!h) return <button type="button" style={{ ...btnS(false), padding: "3px 9px", fontSize: 12 }} onClick={(e) => { e.stopPropagation(); onNacenit(); }}>Nacenit ↗</button>;
  if (h.odhad) return <span title="Odhad — zatím bez nabídky"><span style={{ color: C.sub }}>~{tis(h.min)} tis.</span><div style={{ fontSize: 11, color: C.mu }}>odhad</div></span>;
  const txt = !h.max ? "—" : h.min === h.max ? `${tis(h.min)} tis.` : `${tis(h.min)}–${tis(h.max)} tis.`;
  return (
    <span title="bez DPH, z nabídky">
      <b style={{ fontWeight: 700 }}>{txt}</b>
      <div style={{ fontSize: 11, color: C.mu }} className="po-ell">{h.korenQ?.cislo || h.q.name}{h.varianty.length > 1 ? ` · ${h.varianty.length} var.` : h.schvalena ? " · schv." : ""}</div>
    </span>
  );
}

const FAZE_BARVY = { poptavka: ["#f1f5f9", "#334155"], obhlidka: ["#e0f2fe", "#075985"], nabidka: ["#fef3c7", "#92400e"], jednani: ["#ede9fe", "#5b21b6"], smlouva: ["#dcfce7", "#166534"] };
const StitekFaze = ({ z }) => {
  const [bg, fg] = FAZE_BARVY[z.faze] || ["#f1f5f9", "#334155"];
  return <span style={{ background: bg, color: fg, fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "2px 7px", whiteSpace: "nowrap" }}>{nazevFaze(fazeById[z.faze], z.typ) || z.faze}</span>;
};

// ── Specifikace elektrárny / zakázky ──
// Nahoře co je v propojené nabídce (jen ke čtení, mění se v Nacenění), pod tím
// ruční údaje. Ty se ukládají do podkladů pro realizaci (zakazky_prubeh.podklady),
// takže je pak vidí back office, plánovač i montéři.
const SEKCE_SPECIFIKACE = ["smluvni", "adresa", "technicka", "hromosvod", "elektroinstalace", "servis", "realizace", "odberne", "planovac", "sklad", "strechar", "elektrikar", "instalater", "zmeny", "fakturace", "dotace", "marketing", "obecne"];
const cislo = (v) => Math.round(v * 100) / 100;
const fmtCislo = (v) => String(cislo(v)).replace(".", ",");
function zNabidky(quote) {
  const fve = quote?.data?.fve;
  const ks = (x) => Number(x?.qty) || 0;
  const realne = (x) => ks(x) > 0 && x?.name && !/^bez\b/i.test(x.name);
  if (!fve) {
    const t = specifikaceZNabidky(quote?.data, "");
    return t ? t.split("\n").filter(Boolean).map((r) => ["", r]) : [];
  }
  const radky = [];
  const panely = zeVsechStrech(fve, "panel"); // i z dalších střech
  if (panely.length) {
    const kwp = kwpZNazvu(fve);
    if (kwp) radky.push(["Výkon", `${fmtCislo(kwp)} kWp`]);
    radky.push(["Panely", panely.map((x) => `${x.qty} × ${x.name}`).join(" + ")]);
  }
  if (realne(fve.stridac)) radky.push(["Střídač", `${ks(fve.stridac)} × ${fve.stridac.name}`]);
  if (realne(fve.baterie)) {
    const kwh = Number((String(fve.baterie.name).match(/(\d+(?:[.,]\d+)?)\s*kWh/i) || [])[1]?.replace(",", ".")) || 0;
    radky.push(["Baterie", `${ks(fve.baterie)} × ${fve.baterie.name}${kwh ? ` (celkem ${fmtCislo(kwh * ks(fve.baterie))} kWh)` : ""}${ks(fve.bms) > 0 ? " + BMS" : ""}`]);
  } else radky.push(["Baterie", "bez baterie"]);
  if (realne(fve.backup)) radky.push(["Back-up", fve.backup.name.replace(/\s*\(\)\s*$/, "")]);
  if (realne(fve.wallbox)) radky.push(["Wallbox", fve.wallbox.name]);
  if (realne(fve.regulace)) radky.push(["Regulace", fve.regulace.name]);
  if (realne(fve.bojler)) radky.push(["Ohřev vody", fve.bojler.name]);
  const konstrukce = zeVsechStrech(fve, "konstrukce");
  if (konstrukce.length) radky.push(["Konstrukce", konstrukce.map((x) => `${x.name} (${x.qty} ks)`).join(" + ")]);
  if (fve.elmr && !/^bez\b/i.test(fve.elmr)) radky.push(["Úprava ELMR", fve.elmr]);
  (fve.customRows || []).filter((r) => r.sekce === "material" && r.name && ks(r) > 0).forEach((r) => radky.push(["Navíc", `${ks(r)} × ${r.name}`]));
  return radky;
}

// Stringy: počet + u každého směr, počet a typ panelů a typ konstrukce.
// Ukládá se jako text do podklady.technicka.stringy, jeden string na řádek:
// „String 1: JV · 8× Aiko 500wp · konstrukce: Šikmá střecha – taška“,
// takže ho dál čte náhled podkladů v kalendáři i formulář v Průběhu.
const SMERY = ["J", "JV", "JZ", "V", "Z", "S", "SV", "SZ"];
const SMERY_NAZEV = { J: "jih", JV: "jihovýchod", JZ: "jihozápad", V: "východ", Z: "západ", S: "sever", SV: "severovýchod", SZ: "severozápad" };
const KONSTRUKCE = ["Šikmá střecha – taška", "Šikmá střecha – plech", "Šikmá střecha – eternit", "Šikmá střecha – šindel", "Plochá střecha – na jih", "Plochá střecha – východ/západ", "Pozemní konstrukce", "Fasáda", "Pergola / carport"];
const prazdnyString = (vychozi) => ({ smer: "", panelu: "", panel: vychozi?.panel || "", konstrukce: vychozi?.konstrukce || "" });
const parsujStringy = (text) => {
  const radky = String(text || "").split("\n").map((r) => r.trim()).filter(Boolean);
  if (!radky.length) return null;
  const out = [];
  for (const r of radky) {
    const m = r.match(/^String\s+\d+:\s*(.*)$/i);
    if (!m) return null;
    const s = { smer: "", panelu: "", panel: "", konstrukce: "" };
    const casti = m[1].split(" · ").map((x) => x.trim()).filter(Boolean);
    for (const c of casti) {
      let x;
      if (/^[A-Z]{1,2}$/i.test(c) && SMERY.includes(c.toUpperCase())) s.smer = c.toUpperCase();
      else if ((x = c.match(/^([A-Z]{1,2})\s*\((\d+)\s*panel[^)]*\)$/i))) { s.smer = x[1].toUpperCase(); s.panelu = x[2]; } // starý zápis
      else if ((x = c.match(/^\((\d+)\s*panel[^)]*\)$/i))) s.panelu = x[1];
      else if ((x = c.match(/^(\d+)\s*×\s*(.*)$/))) { s.panelu = x[1]; s.panel = x[2] === "panel" ? "" : x[2]; }
      else if ((x = c.match(/^konstrukce:\s*(.*)$/i))) s.konstrukce = x[1];
      else if ((x = c.match(/^panel:\s*(.*)$/i))) s.panel = x[1];
      else return null;
    }
    out.push(s);
  }
  return out;
};
const textStringu = (arr) => arr.map((s, i) => {
  const casti = [];
  if (s.smer) casti.push(s.smer);
  if (s.panelu) casti.push(`${s.panelu}× ${s.panel || "panel"}`);
  else if (s.panel) casti.push(`panel: ${s.panel}`);
  if (s.konstrukce) casti.push(`konstrukce: ${s.konstrukce}`);
  return `String ${i + 1}: ${casti.join(" · ")}`.trim();
}).join("\n");

function StringyEditor({ idPrefix, text, panelu, vychozi, onChange }) {
  const parsed = parsujStringy(text);
  const puvodni = !parsed && String(text || "").trim() ? text : "";
  const arr = parsed || [];
  const nastavit = (nove) => onChange(nove.length ? textStringu(nove) : "");
  const pocet = (n) => nastavit(Array.from({ length: n }, (_, i) => arr[i] || prazdnyString(vychozi)));
  const zmen = (i, k, v) => nastavit(arr.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
  const soucet = arr.reduce((s, x) => s + (Number(x.panelu) || 0), 0);
  const panely = [...new Set([vychozi?.panel, ...arr.map((s) => s.panel)].filter(Boolean))];
  const konstrukce = [...new Set([vychozi?.konstrukce, ...KONSTRUKCE, ...arr.map((s) => s.konstrukce)].filter(Boolean))];
  const lbl = { display: "flex", flexDirection: "column", gap: 2, fontSize: 11, color: C.sub, minWidth: 0 };
  return (
    <div style={{ gridColumn: "1 / -1", fontSize: 12, color: C.sub }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <span>Počet stringů</span>
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <button key={n} type="button" aria-pressed={arr.length === n} onClick={() => pocet(arr.length === n ? 0 : n)}
            style={{ ...btnS(arr.length === n), padding: "3px 10px", fontSize: 12 }}>{n}</button>
        ))}
        {panelu > 0 && arr.length > 0 && (
          <span style={{ marginLeft: 6, color: soucet === panelu ? "#166534" : soucet > panelu ? C.red : C.sub, fontWeight: 600 }}>
            rozděleno {soucet} z {panelu} panelů{soucet === panelu ? " ✓" : ""}
          </span>
        )}
      </div>
      {puvodni && <div style={{ marginTop: 4, color: C.org }}>Původní zápis: „{puvodni}“ — výběrem počtu stringů se nahradí.</div>}
      <datalist id={`${idPrefix}-panely`}>{panely.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id={`${idPrefix}-konstr`}>{konstrukce.map((x) => <option key={x} value={x} />)}</datalist>
      {arr.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))", gap: 6, marginTop: 6 }}>
          {arr.map((s, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "70px 1fr", gap: 6, alignItems: "end", border: `1px solid ${C.line}`, borderRadius: 8, padding: "6px 8px", background: C.bg }}>
              <b style={{ color: C.text, whiteSpace: "nowrap", alignSelf: "center" }}>String {i + 1}</b>
              <label style={lbl}>Směr
                <select id={`${idPrefix}-${i}-smer`} style={{ ...inpS, padding: "4px 6px" }} value={s.smer} onChange={(e) => zmen(i, "smer", e.target.value)}>
                  <option value="">vyber…</option>
                  {SMERY.map((x) => <option key={x} value={x}>{x} — {SMERY_NAZEV[x]}</option>)}
                </select>
              </label>
              <label style={lbl}>Počet
                <input aria-label={`Počet panelů ve stringu ${i + 1}`} type="number" min="0" placeholder="ks" style={{ ...inpS, width: "100%", boxSizing: "border-box", padding: "4px 6px" }}
                  value={s.panelu} onChange={(e) => zmen(i, "panelu", e.target.value.replace(/\D/g, ""))} />
              </label>
              <label style={lbl}>Typ panelu
                <input aria-label={`Typ panelu ve stringu ${i + 1}`} list={`${idPrefix}-panely`} placeholder="např. Aiko 500wp" style={{ ...inpS, width: "100%", boxSizing: "border-box", padding: "4px 6px" }}
                  value={s.panel} onChange={(e) => zmen(i, "panel", e.target.value.replace(/ · /g, " "))} />
              </label>
              <label style={{ ...lbl, gridColumn: "1 / -1" }}>Typ konstrukce
                <input aria-label={`Typ konstrukce u stringu ${i + 1}`} list={`${idPrefix}-konstr`} placeholder="vyber nebo napiš" style={{ ...inpS, width: "100%", boxSizing: "border-box", padding: "4px 6px" }}
                  value={s.konstrukce} onChange={(e) => zmen(i, "konstrukce", e.target.value.replace(/ · /g, " "))} />
              </label>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SpecifikaceZakazky({ z, quote, kontext, onUlozit }) {
  const sekce = sekceProTyp(z.typ || null).filter((s) => SEKCE_SPECIFIKACE.includes(s.id))
    .sort((a, b) => SEKCE_SPECIFIKACE.indexOf(a.id) - SEKCE_SPECIFIKACE.indexOf(b.id));
  const vychozi = useMemo(() => predvyplnitZNabidky(z.podklady, quote, z).podklady, [z, quote]);
  const [p, setP] = useState(vychozi);
  const [ukladam, setUkladam] = useState(false);
  const auto = quote ? zNabidky(quote) : [];
  const fv = ["FVE", "FVR", "FVO"].includes(z.typ) || !!quote?.data?.fve;
  const klic = (s, f) => p?.[s]?.[f] ?? "";
  const pS = sSlozenymi(p, kontext);
  const zmeneno = sekce.some((s) => s.pole.some((f) => String(pS?.[s.id]?.[f.id] ?? "") !== String(z.podklady?.[s.id]?.[f.id] ?? "")));
  const nastav = (s, f, v) => setP((x) => ({ ...x, [s]: { ...(x?.[s] || {}), [f]: v } }));
  const ulozitSpec = async () => { setUkladam(true); await onUlozit(sSlozenymi(p, kontext)); setUkladam(false); };
  if (!sekce.length && !auto.length) return null;
  return (
    <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
        <b style={{ fontSize: 15 }}>{fv ? "⚡ Specifikace elektrárny" : "Specifikace zakázky"}</b>
        <span style={{ fontSize: 12, color: C.sub }}>{quote ? `podle nabídky ${quote.cislo || quote.name}` : "zatím bez nabídky — po nacenění se doplní sama"}</span>
        <span style={{ flex: 1 }} />
        {zmeneno && <button type="button" style={btnS(true)} disabled={ukladam} onClick={ulozitSpec}>{ukladam ? "Ukládám…" : "Uložit specifikaci"}</button>}
      </div>
      {sekce.map((s) => (
        <div key={s.id} style={{ borderTop: `1px solid ${C.line}`, paddingTop: 10, marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 8 }}>{s.ikona} {s.nazev}</div>
          <div className="po-pole-grid">
            {s.pole.map((f) => {
              const id = `sp-${z.id}-${s.id}-${f.id}`;
              const moz = moznostiPole(f, {});
              const v = klic(s.id, f.id);
              if (s.id === "obecne" && f.id === "oz") return null;
              if (f.slozena) {
                return (
                  <div key={f.id} className="po-pole">
                    <label htmlFor={id} style={{ fontSize: 13, color: C.text }}>{f.label}{f.zeSystemu && <span style={{ display: "block", fontSize: 10, color: C.mu, marginTop: 1 }}>doplní se ze systému</span>}</label>
                    <div style={{ minWidth: 0 }}><input id={id} readOnly style={{ ...inpS, width: "100%", boxSizing: "border-box", background: "#f8fafc", color: C.sub }} value={pS?.[s.id]?.[f.id] ?? ""} /></div>
                  </div>
                );
              }
              if (s.id === "technicka" && f.id === "stringy") {
                return <StringyEditor key={f.id} idPrefix={id} text={v} panelu={pocetPanelu(quote?.data?.fve)} vychozi={{ panel: quote?.data?.fve?.panel?.name || "", konstrukce: quote?.data?.fve?.konstrukce?.name || "" }} onChange={(t) => nastav(s.id, f.id, t)} />;
              }
              const pole = { ...inpS, width: "100%", boxSizing: "border-box" };
              let vstup;
              if (f.dlouhe) vstup = <textarea id={id} rows={3} style={{ ...pole, resize: "vertical" }} value={v} onChange={(e) => nastav(s.id, f.id, e.target.value)} />;
              else if (f.vyber) vstup = (
                <select id={id} style={pole} value={v} onChange={(e) => nastav(s.id, f.id, e.target.value)}>
                  <option value="">—</option>
                  {[...new Set([...moz, ...(v && !moz.includes(v) ? [v] : [])])].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              );
              else if (f.typ === "datum") vstup = <input id={id} type="date" style={pole} value={v} onChange={(e) => nastav(s.id, f.id, e.target.value)} />;
              else if (f.typ === "odkaz") {
                const adresa = klic("adresa", "adresa") || z.misto_adresa;
                vstup = (
                  <div style={{ display: "flex", gap: 4 }}>
                    <input id={id} type="url" placeholder="https://…" style={pole} value={v} onChange={(e) => nastav(s.id, f.id, e.target.value)} />
                    {/^https?:\/\//.test(v) && <a href={v} target="_blank" rel="noreferrer" style={{ ...btnS(false), textDecoration: "none" }} aria-label={`Otevřít ${f.label}`}>↗</a>}
                    {!v && f.id === "mapy" && adresa && <a href={`https://mapy.cz/zakladni?q=${encodeURIComponent(adresa)}`} target="_blank" rel="noreferrer" style={{ ...btnS(false), textDecoration: "none", whiteSpace: "nowrap" }}>Najít ↗</a>}
                  </div>
                );
              } else vstup = <>
                {f.jednotka
                  ? <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input id={id} list={moz.length ? `${id}-m` : undefined} placeholder={f.napoveda} style={pole} value={v} onChange={(e) => nastav(s.id, f.id, e.target.value)} />
                    <span style={{ fontSize: 13, color: C.sub, fontWeight: 600 }}>{f.jednotka}</span>
                  </div>
                  : <input id={id} list={moz.length ? `${id}-m` : undefined} placeholder={f.napoveda} style={pole} value={v} onChange={(e) => nastav(s.id, f.id, e.target.value)} />}
                {moz.length > 0 && <datalist id={`${id}-m`}>{moz.map((m) => <option key={m} value={m} />)}</datalist>}
              </>;
              return (
                <div key={f.id} className="po-pole">
                  <label htmlFor={id} style={{ fontSize: 13, color: f.zbytecne ? C.mu : C.text }}>
                    {f.label}
                    {f.zNabidky && <span style={{ display: "block", fontSize: 10, color: C.mu, marginTop: 1 }}>z nabídky, jinak vyplň ručně</span>}
                    {f.zbytecne && <span title={`Navrženo k odstranění: ${f.zbytecne}`} style={{ display: "block", fontSize: 10, fontWeight: 700, color: C.org, marginTop: 1 }}>🗑 k odstranění? – {f.zbytecne}</span>}
                  </label>
                  <div style={{ minWidth: 0 }}>{vstup}</div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {zmeneno && <div style={{ display: "flex", justifyContent: "flex-end" }}><button type="button" style={btnS(true)} disabled={ukladam} onClick={ulozitSpec}>{ukladam ? "Ukládám…" : "Uložit specifikaci"}</button></div>}
    </div>
  );
}

const StitekZdroje = ({ z }) => {
  const x = zdrojById[z.zdroj];
  if (!x) return <span style={{ fontSize: 12, color: C.mu }}>—</span>;
  return (
    <span title={[x.label, z.kampan].filter(Boolean).join(" · ")} style={{ display: "inline-block", maxWidth: "100%", background: x.svetla, color: x.barva, fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "2px 7px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", verticalAlign: "middle" }}>
      {x.kratky}{z.kampan && z.zdroj === "doporuceni" ? ` · ${z.kampan}` : ""}
    </span>
  );
};

// Kampaň v detailu obchodu: odkud poptávka přišla + podrobnost (název kampaně, kdo doporučil…).
function UpravaZdroje({ z, onUlozit }) {
  const [zd, setZd] = useState(z.zdroj || "");
  const [kampan, setKampan] = useState(z.kampan || "");
  const zmeneno = zd !== (z.zdroj || "") || kampan.trim() !== (z.kampan || "");
  const popisek = zd === "doporuceni" ? "Kdo doporučil" : (zd === "web" || zd === "fve_hlidani") ? "Stránka / formulář" : zd === "jine" ? "Odkud" : "Název kampaně";
  return (
    <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, fontSize: 13 }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>Kampaň</div>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 6 }}>
        {ZDROJE.map((x) => (
          <button key={x.id} type="button" aria-pressed={zd === x.id} onClick={() => setZd(zd === x.id ? "" : x.id)}
            style={{ ...btnS(zd === x.id, x.barva), padding: "3px 8px", fontSize: 12 }}>{x.label}</button>
        ))}
      </div>
      {zd && <input aria-label={popisek} placeholder={popisek} value={kampan} onChange={(e) => setKampan(e.target.value)} style={{ ...inpS, width: "100%", boxSizing: "border-box" }} />}
      {zmeneno && <button type="button" style={{ ...btnS(true), marginTop: 6 }} onClick={() => onUlozit(zd || null, zd ? kampan.trim() || null : null)}>Uložit kampaň</button>}
    </div>
  );
}

// Návrat z Nacenění: při odchodu z detailu do kalkulace se zapamatuje otevřený případ
// a po „← Zpět do Obchodu“ se znovu otevře (Pohled se mezitím odpojí a stav by zmizel).
const NAVRAT_KLIC = "obchod_navrat_detail";
const zapamatovatNavrat = (id) => { try { if (id != null) sessionStorage.setItem(NAVRAT_KLIC, String(id)); else sessionStorage.removeItem(NAVRAT_KLIC); } catch { /* bez úložiště */ } };
// Případ se otevře jen po „← Zpět do Obchodu“ (App nastaví obchod_navrat_ok), ne při běžném přechodu z menu.
const prectiNavrat = () => { try { const v = sessionStorage.getItem(NAVRAT_KLIC); return v && sessionStorage.getItem("obchod_navrat_ok") ? Number(v) || v : null; } catch { return null; } };

// domov = úvodní obrazovka obchodníka („co udělat dnes“), jinak seznam leadů.
export function PohledObchod({ rows, quotes, poznamky, zakaznik, zakaznici, kontextNazvu, ja, lide, dnes, currentUser, akce: akceVen, domov = false }) {
  const vedeni = ["admin", "manager"].includes(currentUser?.role);
  const obchody = useMemo(() => rows.filter((z) => z.stav === "otevrena" && !soubezne(z) && fazeById[z.faze]?.sekce === "ob"), [rows]);
  const prohrane = useMemo(() => rows.filter((z) => z.stav === "prohrana" && !soubezne(z)), [rows]);
  // Předané = podepsané zakázky, které už běží v back office / realizaci (obchod je jen sleduje).
  const predane = useMemo(() => rows.filter((z) => z.stav === "otevrena" && soubezne(z)), [rows]);
  const kdoZ = (z) => z.vlastnik_obchod || z.dalsi_krok_kdo || "Nepřiřazeno";
  // Název jako ve specifikaci: Příjmení | Město | FVE 8,1 kWp | číslo (když chybí údaje, původní název)
  const nazevZ = (z) => (kontextNazvu ? slozitNazev(z.podklady || {}, kontextNazvu(z)) : "") || z.nazev;
  const obchodnici = [...new Set([...obchody, ...prohrane, ...predane].map(kdoZ))].sort((a, b) => (a === ja ? -1 : b === ja ? 1 : a.localeCompare(b, "cs")));
  const [kdoU, setKdoS] = useState(() => ulozenySeznam(domov ? "domov_obchod_kdo" : "obchod_kdo", !vedeni && obchodnici.includes(ja) ? [ja] : []));
  const setKdo = (v) => { setKdoS(v); ulozit(domov ? "domov_obchod_kdo" : "obchod_kdo", JSON.stringify(v)); };
  const kdo = kdoU.filter((o) => obchodnici.includes(o)); // vybraní obchodníci; prázdné = všichni
  const [razeni, setRazeniS] = useState(() => ulozene("obchod_razeni_2", "zpozdeni"));
  const setRazeni = (v) => { setRazeniS(v); ulozit("obchod_razeni_2", v); };
  const [hledat, setHledat] = useState("");
  const [zdroj, setZdrojS] = useState(() => ulozenySeznam("obchod_zdroj", []));
  const setZdroj = (v) => { setZdrojS(v); ulozit("obchod_zdroj", JSON.stringify(v)); };
  // Stav obchodu = fáze (Poptávka, Obhlídka, Nabídka, Jednání, Smlouva) nebo „po termínu“.
  const [stavF, setStavFS] = useState(() => ulozene("obchod_stav", "vse"));
  const setStavF = (v) => { setStavFS(v); ulozit("obchod_stav", v); };
  const [otevreno, setOtevreno] = useState(prectiNavrat);
  useEffect(() => { try { if (sessionStorage.getItem("obchod_navrat_ok")) { sessionStorage.removeItem(NAVRAT_KLIC); sessionStorage.removeItem("obchod_navrat_ok"); } } catch { /* bez úložiště */ } }, []);
  const [zalozka, setZalozka] = useState("prehled");
  const [kartaData, setKartaData] = useState({}); // id → { fotky, faktury, odeslane }
  const [prohlizec, setProhlizec] = useState(null);
  const [fakturaOkno, setFakturaOkno] = useState(null); // "zaloha" | "konecna"
  const kZ = otevreno ? rows.find((r) => r.id === otevreno) : null;
  const kQ = kZ?.quote_id ? quotes.find((q) => q.id === kZ.quote_id) : null;
  const kIds = kQ ? quotes.filter((q) => (q.verze_od || q.id) === (kQ.verze_od || kQ.id)).map((q) => q.id).join(",") : "";
  useEffect(() => {
    if (!kZ) return;
    let zrus = false;
    const prazdne = Promise.resolve({ data: [] });
    Promise.all([
      supabase.from("contract_photos").select("*").or(`prubeh_id.eq.${kZ.id}${kZ.contract_id ? `,contract_id.eq.${kZ.contract_id}` : ""}`).order("created_at", { ascending: false }),
      kZ.contract_id ? supabase.from("invoices").select("id, number, cislo_ucetni, amount, tax, status, paid_amount, due, issued, is_deposit, invoice_type").eq("contract_id", kZ.contract_id) : prazdne,
      kIds ? supabase.from("nabidky_odeslane").select("id, quote_id, cislo, cena, odeslal, created_at").in("quote_id", kIds.split(",")).order("created_at", { ascending: false }) : prazdne,
    ]).then(([f, i, o]) => { if (!zrus) setKartaData((m) => ({ ...m, [kZ.id]: { fotky: f.data || [], faktury: i.data || [], odeslane: o.data || [] } })); });
    return () => { zrus = true; };
  }, [kZ?.id, kZ?.contract_id, kIds]); // eslint-disable-line react-hooks/exhaustive-deps
  const [dotaz, setDotaz] = useState(null); // { id, typ: "obhlidka" | "varianta", datum }
  const otevritDetail = (id) => { setOtevreno(id); setZalozka("prehled"); setDotaz(null); window.scrollTo?.(0, 0); };
  const zavritDetail = () => { setOtevreno(null); setDotaz(null); };
  // Akce, které vedou do Nacenění, si zapamatují případ, ze kterého se odchází.
  const akce = {
    ...akceVen,
    nacenit: (z) => { zapamatovatNavrat(z.id); return akceVen.nacenit(z); },
    otevritNabidku: (id) => { zapamatovatNavrat(otevreno ?? rows.find((z) => z.quote_id === id)?.id); return akceVen.otevritNabidku(id); },
    ...(akceVen.novaVerzeNabidky ? { novaVerzeNabidky: (z, q) => { zapamatovatNavrat(z.id); return akceVen.novaVerzeNabidky(z, q); } } : {}),
  };

  const poznZ = useMemo(() => {
    const m = {};
    for (const p of poznamky) (m[p.prubeh_id] ||= []).push(p);
    for (const k in m) m[k].sort(seraditPozn);
    return m;
  }, [poznamky]);
  const lidskePozn = (z) => (poznZ[z.id] || []).filter((p) => !p.system);

  const h = domov ? "" : bezDiakritiky(hledat.trim().toLowerCase());
  const vZdroji = (z) => domov || !zdroj.length || zdroj.includes(z.zdroj || "nezadano");
  const poTerminu = (z) => !!z.dalsi_krok_termin && z.dalsi_krok_termin.slice(0, 10) < dnes;
  // 0 = po termínu, 1 = dnes, 2 = ostatní
  const pasmo = (z) => (z.stav === "prohrana" || !z.dalsi_krok_termin || z.dalsi_krok_termin.slice(0, 10) > dnes ? 2 : z.dalsi_krok_termin.slice(0, 10) === dnes ? 1 : 0);
  // Bloky nahoře: platnost nabídky = vystavení + dní (u nabídky, jinak výchozí z nastavení, jinak 30)
  const [platnostVychozi, setPlatnostVychozi] = useState({});
  useEffect(() => {
    let zrus = false;
    supabase.from("app_settings").select("key, value").in("key", ["nabidky_vychozi_FVE", "nabidky_vychozi"]).then(({ data }) => {
      if (zrus || !Array.isArray(data)) return;
      setPlatnostVychozi(Object.fromEntries(data.map((r) => [r.key, r.value?.platnost])));
    });
    return () => { zrus = true; };
  }, []);
  const plusDny = (iso, n) => { const d = new Date(String(iso).slice(0, 10) + "T00:00:00"); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv-SE"); };
  const platiDoNabidky = (q) => {
    const vyst = q?.vystaveno || q?.created_at;
    if (!vyst) return null;
    const cislo = (x) => { const n = parseInt(String(x ?? ""), 10); return n > 0 ? n : null; };
    const fve = !!q.data?.fve;
    const dni = cislo(q.data?.zakaznik?.nahled?.platnost) || cislo(q.data?.fve?.nahled?.platnost)
      || cislo(platnostVychozi[fve ? "nabidky_vychozi_FVE" : "nabidky_vychozi"]) || 30;
    return plusDny(vyst, dni);
  };
  const platiDoLeadu = (z) => { const hz = hodnotaObchodu(z, quotes); return (hz?.varianty || []).map(platiDoNabidky).filter(Boolean).sort().pop() || null; };
  const za7 = plusDny(dnes, 7);
  const kVyprseni = (z) => z.faze === "jednani" && !!platiDoLeadu(z) && platiDoLeadu(z) <= za7;
  const datumVyhry = (z) => { const p = (poznZ[z.id] || []).find((x) => /^smlouva podepsána/i.test(x.text || "")); return p ? datumPozn(p) : null; };
  const vyhranaTedMesic = (z) => z.stav !== "prohrana" && (soubezne(z) || z.stav === "uzavrena") && String(datumVyhry(z) || "").slice(0, 7) === dnes.slice(0, 7);
  const novyNeozvany = (z) => z.faze === "poptavka" && !(poznZ[z.id] || []).some((p) => !p.system);
  const BLOKY = {
    nove: novyNeozvany,
    k_reseni: (z) => pasmo(z) <= 1,
    rozprac: (z) => ["poptavka", "obhlidka", "nabidka"].includes(z.faze),
    odeslane: (z) => ["jednani", "smlouva"].includes(z.faze),
    vyprsi: kVyprseni,
  };
  const veStavu = (z, st = stavF) => st === "vse" || (BLOKY[st] ? BLOKY[st](z) : st === "po_terminu" ? poTerminu(z) : z.faze === st);
  const vKdo = (z) => !kdo.length || kdo.includes(kdoZ(z));
  const vHledat = (z) => (!h || bezDiakritiky(`${nazevZ(z)} ${z.nazev} ${z.cislo_leadu || ""} ${zakaznik(z.customer_id)?.name || ""} ${z.misto_adresa || ""} ${z.kampan || ""} ${z.prohra_duvod || ""}`.toLowerCase()).includes(h));
  const prohraneV = stavF === "prohrane";
  const zaklad = obchody.filter((z) => vKdo(z) && vZdroji(z) && vHledat(z));
  const zakladProhr = prohrane.filter((z) => vKdo(z) && vZdroji(z) && vHledat(z));
  const vyhraneV = stavF === "vyhrane";
  const predaneV = stavF === "predane" || vyhraneV;
  const zakladVyhr = rows.filter((z) => vyhranaTedMesic(z) && vKdo(z) && vZdroji(z) && vHledat(z));
  const zakladPred = vyhraneV ? zakladVyhr : predane.filter((z) => vKdo(z) && vZdroji(z) && vHledat(z));
  const vybrane = predaneV ? [] : prohraneV ? zakladProhr : zaklad.filter((z) => veStavu(z));
  const proZdroje = predaneV ? predane.filter((z) => vKdo(z) && vHledat(z)) : (prohraneV ? prohrane : obchody).filter((z) => vKdo(z) && vHledat(z) && (prohraneV || veStavu(z)));
  const filtrAktivni = kdo.length > 0 || zdroj.length > 0 || stavF !== "vse" || !!hledat;
  const zrusitFiltry = () => { setKdo([]); setZdroj([]); setStavF("vse"); setHledat(""); };
  const fazeObchodu = FAZE.filter((f) => f.sekce === "ob");
  const pocetZdroje = (id) => proZdroje.filter((z) => (id === "nezadano" ? !z.zdroj : z.zdroj === id)).length;
  const poradiF = (z) => FAZE.findIndex((f) => f.id === z.faze);
  const kontaktZ = (z) => { const p = lidskePozn(z)[0]; return p ? datumPozn(p) : String(z.created_at || "").slice(0, 10); };
  const nejnovejsi = (a, b) => String(b.created_at || "").localeCompare(String(a.created_at || ""));
  const podleZpozdeni = (a, b) => pasmo(a) - pasmo(b) || zpozdeniDnu(b, dnes) - zpozdeniDnu(a, dnes) || nejnovejsi(a, b);
  const PASMA = [["Ve zpoždění", "největší zpoždění nahoře", C.red], ["Na dnešek", "nejnovější nahoře", C.org], ["Ostatní", "podle data příchodu, nejnovější nahoře", C.sub]];
  const ser = {
    zpozdeni: podleZpozdeni,
    prichod: nejnovejsi,
    prichod_od: (a, b) => nejnovejsi(b, a),
    termin: (a, b) => (a.dalsi_krok_termin || "9999").localeCompare(b.dalsi_krok_termin || "9999"),
    faze: (a, b) => poradiF(a) - poradiF(b) || (a.dalsi_krok_termin || "9999").localeCompare(b.dalsi_krok_termin || "9999"),
    hodnota: (a, b) => (hodnotaObchodu(b, quotes)?.max || 0) - (hodnotaObchodu(a, quotes)?.max || 0),
    kontakt: (a, b) => kontaktZ(a).localeCompare(kontaktZ(b)),
  }[razeni] || podleZpozdeni;
  const skupiny = obchodnici.filter((o) => !kdo.length || kdo.includes(o))
    .map((o) => ({ o, ks: vybrane.filter((z) => kdoZ(z) === o).sort(ser) })).filter((s) => s.ks.length);

  const akceFaze = (z) => {
    const ma = !!z.quote_id;
    const h2 = hodnotaObchodu(z, quotes);
    const A = [];
    const nacenit = ma ? null : ["Nacenit (nová nabídka)", () => akce.nacenit(z), z.faze === "nabidka"];
    if (z.faze === "poptavka") A.push(["Domluvena obhlídka…", () => setDotaz({ id: z.id, typ: "obhlidka", datum: "" }), true], ["Bez obhlídky → nacenit", () => akce.obchod(z, "bezObhlidky")], ["Nezvedá → zkusit zítra", () => akce.obchod(z, "nezvedá")], nacenit);
    if (z.faze === "obhlidka") A.push(["Obhlídka hotová → nacenit", () => akce.obchod(z, "obhlidkaHotova"), true], ["Přesunout obhlídku…", () => setDotaz({ id: z.id, typ: "obhlidka", datum: "" })], ["Přeskočit obhlídku → nacenit", () => akce.obchod(z, "bezObhlidky")], nacenit);
    if (z.faze === "nabidka") A.push(ma ? ["Nabídka odeslána → jednání", () => akce.obchod(z, "odeslana"), true] : nacenit);
    if (z.faze === "jednani") A.push(["Souhlasí → vybrat variantu…", () => (h2?.varianty?.length > 1 ? setDotaz({ id: z.id, typ: "varianta" }) : akce.obchod(z, "souhlasi", { quoteId: h2?.varianty?.[0]?.id })), true],
      ["Připomenout se za 3 dny", () => akce.obchod(z, "pripomenout")], ["Nezvedá → zkusit zítra", () => akce.obchod(z, "nezvedá")]);
    if (z.faze === "smlouva") A.push(["Vygenerovat smlouvu", () => akce.vygenerovatSmlouvu(z)], ["Smlouva podepsaná → předat back office", () => akce.obchod(z, "podepsano"), true]);
    if (ma && z.faze !== "poptavka") A.push(["Otevřít nabídku ↗", () => akce.otevritNabidku(z.quote_id)]);
    return A.filter(Boolean);
  };

  const kc = (v) => `${Math.round(v).toLocaleString("cs-CZ")} Kč`;
  // ── Detail leadu na celou stránku: nahoře menu Přehled · Nabídka · Informace elektrárny
  const detailZ = otevreno ? obchody.find((z) => z.id === otevreno) || prohrane.find((z) => z.id === otevreno) || predane.find((z) => z.id === otevreno) : null;
  if (detailZ) {
    const z = detailZ;
    const hz = hodnotaObchodu(z, quotes);
    const c = zakaznik(z.customer_id);
    const fve = /^FV/.test(z.typ || "") || !!hz?.q?.data?.fve;
    const soub = soubezne(z);
    const stOdd = stavOddeleni(z);
    const hlavniAkce = soub ? null : akceFaze(z).find(([l, , hl]) => hl && l !== "Vygenerovat smlouvu") || null;
    const pocetPozn = (poznZ[z.id] || []).filter((p) => !p.system).length;
    const pocetPrip = (akce.pripominky?.zakazky || []).filter((p) => p.prubeh_id === z.id).length;
    const kd = kartaData[z.id] || {};
    const menu = [["prehled", "Přehled"], ["nabidka", `Nabídka${hz?.skupina?.length > 1 ? ` (${hz.skupina.length} varianty)` : ""}`], ["elektrarna", fve ? "Informace elektrárny" : "Informace k zakázce"], ["komunikace", `Komunikace${pocetPozn ? ` (${pocetPozn})` : ""}`], ["penize", "Peníze"], ...(akce.pripominky ? [["pripominky", `Připomínky${pocetPrip ? ` (${pocetPrip})` : ""}`]] : []), ...(akce.vymera ? [["vymera", "Výměra střechy"]] : []), ["fotky", `Fotky${kd.fotky?.length ? ` (${kd.fotky.length})` : ""}`]];
    const karta = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 14 };
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12, textAlign: "left" }}>
        <style>{CSS}</style>
        <div style={{ ...karta, padding: "12px 14px 0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button type="button" style={btnS(false)} onClick={zavritDetail}>← Zpět na seznam</button>
            <div style={{ minWidth: 0, flex: "1 1 200px" }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.text, overflowWrap: "anywhere" }}>{nazevZ(z)}</div>
              <div style={{ fontSize: 12, color: C.sub }} className="po-ell">
                {[z.cislo_leadu ? `Lead ${z.cislo_leadu}` : null, c?.name && !z.nazev?.includes(c.name) ? c.name : null, z.misto_adresa, z.typ, kdoZ(z)].filter(Boolean).join(" · ")}
              </div>
            </div>
            <StitekZdroje z={z} />
            <StitekFaze z={z} />
            <span style={{ textAlign: "right", lineHeight: 1.25 }}><BunkaHodnoty h={hz} onNacenit={() => akce.nacenit(z)} /></span>
            <Termin iso={z.dalsi_krok_termin} dnes={dnes} />
          </div>
          {/* Časová osa celé zakázky: obchod → back office → realizace → uzavření */}
          <div className="po-osa" aria-label="Průběh zakázky">
            {FAZE.filter((f) => ["ob", "bo", "re", "uz"].includes(f.sekce) && (fazePlati(f, z) || (z.preskocene || []).includes(f.id))).map((f) => {
              const i = FAZE.indexOf(f);
              const stav = stavFazeKarty(z, f);
              const presk = (z.preskocene || []).includes(f.id);
              const zpet = f.sekce === "ob" && !soub && stav === "h" && z.stav === "otevrena" && akce.vratitFazi;
              const styl = { flex: "1 0 auto", minWidth: 78, textAlign: "center", fontSize: 12, padding: "5px 8px", borderRadius: 6, fontWeight: stav === "t" ? 700 : 500, border: "none", fontFamily: "inherit", whiteSpace: "nowrap",
                background: presk ? "#f8fafc" : stav === "h" ? "#dcfce7" : stav === "t" ? "#0369a1" : "#f1f5f9", color: presk ? C.mu : stav === "h" ? "#166534" : stav === "t" ? "#fff" : C.mu,
                textDecoration: presk ? "line-through" : "none", borderLeft: i > 0 && FAZE[i - 1]?.sekce !== f.sekce && f.sekce !== "ob" ? "3px solid #fff" : "none" };
              const text = <>{presk ? "" : stav === "h" ? "✓ " : ""}{nazevFaze(f, z.typ)}</>;
              return zpet
                ? <button key={f.id} type="button" className="po-fz" style={{ ...styl, cursor: "pointer" }} title={`Vrátit lead zpět do fáze ${nazevFaze(f, z.typ)}`}
                    onClick={() => { if (window.confirm(`Vrátit lead zpět do fáze „${nazevFaze(f, z.typ)}“?`)) akce.vratitFazi(z, f.id); }}>{text}</button>
                : <span key={f.id} style={styl} aria-current={stav === "t" ? "step" : undefined}>{text}</span>;
            })}
          </div>
          {/* Další krok — vidět na každé záložce */}
          {z.stav !== "prohrana" && (soub ? (
            <div className="po-dalsi">
              <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                <b>Zakázka je předaná — teď běží</b>
                <div style={{ fontSize: 13, color: C.sub }}>
                  {[aktivni(stOdd.bo) ? `Back office: ${nazevFaze(fazeById[stOdd.bo.faze] || { nazev: stOdd.bo.faze }, z.typ)}` : stOdd.bo.faze === HOTOVO ? "Back office: hotovo" : "",
                    aktivni(stOdd.re) ? `Realizace: ${nazevFaze(fazeById[stOdd.re.faze] || { nazev: stOdd.re.faze }, z.typ)}` : stOdd.re.faze === HOTOVO ? "Realizace: hotovo" : "Realizace: čeká"].filter(Boolean).join(" · ")}
                </div>
              </div>
              <button type="button" style={btnS(false)} onClick={() => akce.otevrit(z.id, "bo")}>Back office ↗</button>
              <button type="button" style={btnS(true)} onClick={() => akce.otevrit(z.id, "re")}>Realizace ↗</button>
            </div>
          ) : (
            <div className="po-dalsi">
              <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                <b>Další krok: {z.dalsi_krok || <span style={{ color: C.mu, fontWeight: 400 }}>nezadaný — zapiš poznámku s termínem</span>}</b>
                <div style={{ fontSize: 13, color: C.sub, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <span>do</span><Termin iso={z.dalsi_krok_termin} dnes={dnes} />
                  {(z.dalsi_krok_kdo || z.vlastnik_obchod) && <span>· {z.dalsi_krok_kdo || z.vlastnik_obchod}</span>}
                </div>
              </div>
              {hlavniAkce && <button type="button" style={btnS(true)} onClick={hlavniAkce[1]}>{hlavniAkce[0]}</button>}
            </div>
          ))}
          <div role="tablist" aria-label="Detail leadu" style={{ display: "flex", gap: 4, marginTop: 10, overflowX: "auto" }}>
            {menu.map(([id, l]) => {
              const ted = zalozka === id;
              return (
                <button key={id} type="button" role="tab" aria-selected={ted} onClick={() => setZalozka(id)}
                  style={{ border: "none", borderBottom: `3px solid ${ted ? "#0369a1" : "transparent"}`, background: "none", padding: "8px 14px", fontSize: 14,
                    fontWeight: ted ? 700 : 500, color: ted ? "#0369a1" : C.sub, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>{l}</button>
              );
            })}
          </div>
        </div>

        {zalozka === "prehled" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {/* Lišta pod hlavičkou, rozdělená: akce obchodu · dokumenty · ukončení */}
            {z.stav === "prohrana" ? (
              <div style={{ ...karta, padding: "12px 14px", display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", background: C.redBg, borderColor: "#fecaca" }}>
                <span style={{ fontSize: 20 }} aria-hidden="true">✖</span>
                <div style={{ flex: "1 1 220px" }}>
                  <div style={{ fontWeight: 800, color: C.red }}>Prohraný lead</div>
                  <div style={{ fontSize: 13, color: C.text }}>Důvod: {z.prohra_duvod || "neuveden"}</div>
                </div>
                {akce.vratitDoHry && <button type="button" style={btnS(true)} onClick={() => akce.vratitDoHry(z)}>↺ Vrátit do hry</button>}
                <button type="button" style={btnS(false)} onClick={() => akce.otevrit(z.id)}>Celá zakázka ↗</button>
              </div>
            ) : (
            <div style={{ ...karta, padding: "10px 12px", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "stretch" }}>
              {!soub && <div style={{ flex: "1 1 auto" }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: C.mu, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 5 }}>{soub ? "" : "Akce"}</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {(soub ? [] : akceFaze(z)).filter(([l]) => l !== "Vygenerovat smlouvu" && l !== hlavniAkce?.[0]).map(([l, fn, hl]) => <button key={l} type="button" style={btnS(!!hl)} onClick={fn}>{l}</button>)}
                </div>
              </div>}
              {pravidlo(fazeById.smlouva, z.typ) !== "-" && ( /* REA, TKF, PRJ bez smlouvy */
              <div style={{ borderLeft: `1px solid ${C.line}`, paddingLeft: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: C.mu, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 5 }}>Dokumenty</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {[["smlouva", "Smlouva", () => akce.vygenerovatSmlouvu(z)], ["plna_moc", "Plná moc", () => akce.vygenerovatPlnouMoc?.(z)]].map(([k, l, fn]) => {
                    const hot = z.dokumenty?.[k];
                    return (
                      <button key={k} type="button" title={hot?.at ? `Vygenerováno ${kratce(hot.at.slice(0, 10))} — znovu` : "Vygenerovat Word a uložit na OneDrive"} style={btnS(false)}
                        onClick={() => (z.customer_id ? fn() : alert("Nejdřív doplň zákazníka — dokument se z něj vyplňuje."))}>
                        📄 {hot?.at ? l : `Vygenerovat ${l.toLowerCase()}`}{hot?.at ? <span style={{ color: "#166534", fontWeight: 700 }}> ✓</span> : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
              )}
              <div style={{ borderLeft: `1px solid ${C.line}`, paddingLeft: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: C.mu, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 5 }}>Ostatní</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {!soub && akce.vratitFazi && z.faze !== FAZE.find((f) => f.sekce === "ob")?.id && (
                    <button type="button" style={btnS(false)} title="Vrátit lead o jednu fázi zpět (např. z Nabídky na Obhlídku)" onClick={() => akce.vratitFazi(z)}>↶ O fázi zpět</button>
                  )}
                  <button type="button" style={btnS(false)} onClick={() => akce.otevrit(z.id)}>Celá zakázka ↗</button>
                  {!soub && <button type="button" style={{ ...btnS(false), color: C.red }} onClick={() => akce.prohra(z)}>Prohráno…</button>}
                </div>
              </div>
            </div>
            )}

            {/* Vlevo údaje leadu v jednom sloupci, vpravo tři karty: kdo · co jsme nabídli · co dál */}
            <div className="po-lead">
            <UdajeLeadu z={z} zakaznik={zakaznik} />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: 12, alignItems: "start" }}>
              <KartaZakaznika key={`kz-${z.id}`} z={z} zakaznik={zakaznik} zakaznici={zakaznici} onUlozit={(e) => akce.ulozitZakaznika(z, e)} />

              <div style={{ ...karta, padding: 12, fontSize: 13, lineHeight: 1.6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <b style={{ flex: 1, fontSize: 14 }}>Nabídka</b>
                  {hz?.schvalena && <span style={{ background: "#dcfce7", color: "#166534", fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "1px 7px" }}>✓ potvrzená</span>}
                </div>
                {hz?.q ? <>
                  <div style={{ fontSize: 18, fontWeight: 800, color: "#0E3B5E" }}>
                    {hz.min === hz.max ? `${tis(hz.min)} tis. Kč` : `${tis(hz.min)}–${tis(hz.max)} tis. Kč`}
                    <span style={{ fontSize: 11, fontWeight: 500, color: C.sub }}> bez DPH</span>
                  </div>
                  <div style={{ color: C.sub }}>
                    {hz.skupina.length > 1 ? `${hz.skupina.length} varianty` : (hz.q.cislo || hz.q.name)}
                    {hz.q.status ? ` · ${hz.q.status}` : ""}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                    <button type="button" style={{ ...btnS(true), padding: "4px 10px", fontSize: 12 }} onClick={() => setZalozka("nabidka")}>{hz.skupina.length > 1 ? "Porovnat varianty" : "Detail nabídky"}</button>
                    <button type="button" style={{ ...btnS(false), padding: "4px 10px", fontSize: 12 }} onClick={() => akce.otevritNabidku(z.quote_id)}>Otevřít ↗</button>
                  </div>
                </> : <>
                  <div style={{ color: C.sub }}>{hz?.odhad ? `Odhad ${tis(hz.min)} tis. Kč — zatím bez nabídky` : "Zatím bez nabídky"}</div>
                  <button type="button" style={{ ...btnS(true), padding: "4px 10px", fontSize: 12, marginTop: 8 }} onClick={() => akce.nacenit(z)}>Nacenit</button>
                </>}
              </div>

              <div style={{ ...karta, padding: 12, fontSize: 13, lineHeight: 1.6 }}>
                <b style={{ fontSize: 14 }}>Obchodník a distribuce</b>
                <div style={{ marginTop: 6 }}>
                  <label style={{ fontSize: 12, color: C.sub, display: "block" }}>Obchodník
                    <select style={{ ...inpS, width: "100%", marginTop: 3 }} value={z.vlastnik_obchod || ""} onChange={(e) => akce.zmenitObchodnika(z, e.target.value)}>
                      <option value="">— nepřiřazeno —</option>
                      {lide.map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                  </label>
                </div>
                {pravidlo(fazeById.distributor, z.typ) !== "-" && (() => {
                  const resime = (z.potrebne || []).includes("distributor") ? true : (z.preskocene || []).includes("distributor") ? false : null;
                  const d = distribuceZ(z);
                  const seg = (on, barva) => ({ ...btnS(on, barva), padding: "4px 10px", fontSize: 12 });
                  return (
                    <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 8, paddingTop: 8 }}>
                      <div style={{ fontSize: 12, color: C.sub, marginBottom: 4 }}>Distribuce (připojení u distributora){resime === null && <b style={{ color: C.org }}> — rozhodni</b>}</div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                        <button type="button" style={seg(resime === true, "#15803d")} aria-pressed={resime === true} onClick={() => akce.rozhodnoutDistribuci?.(z, true)}>Řešíme</button>
                        <button type="button" style={seg(resime === false, "#64748b")} aria-pressed={resime === false} onClick={() => akce.rozhodnoutDistribuci?.(z, false)}>Neřešíme</button>
                        {resime !== false && DISTRIBUCE.map((x) => (
                          <button key={x.id} type="button" aria-pressed={d === x.id} style={{ ...seg(d === x.id, x.barva) }}
                            onClick={() => akce.ulozitPodklady(z, { ...(z.podklady || {}), odberne: { ...(z.podklady?.odberne || {}), distribuce: x.id } })}>{x.id}</button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
            </div>

            {/* Dotazy z akcí (termín obhlídky, výběr varianty) */}
            {dotaz?.id === z.id && (dotaz.typ === "obhlidka" || (dotaz.typ === "varianta" && hz?.varianty)) && (
            <div style={{ ...karta, padding: 12 }}>
              {dotaz?.id === z.id && dotaz.typ === "obhlidka" && (
                <div style={{ marginTop: 0, padding: 10, borderRadius: 8, background: "#f1f5f9", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 13 }}>Obhlídka kdy?</span>
                  <input type="date" autoFocus style={inpS} value={dotaz.datum} min={dnes} onChange={(e) => setDotaz({ ...dotaz, datum: e.target.value })} />
                  <button type="button" style={btnS(true)} disabled={!dotaz.datum} onClick={() => { akce.obchod(z, "obhlidka", { datum: dotaz.datum }); setDotaz(null); }}>Uložit</button>
                  <button type="button" style={btnS(false)} onClick={() => setDotaz(null)}>Zrušit</button>
                  <span style={{ fontSize: 11, color: C.mu }}>zapíše poznámku, termín = den obhlídky{z.faze === "poptavka" ? ", fáze → Obhlídka" : ""}</span>
                </div>
              )}
              {dotaz?.id === z.id && dotaz.typ === "varianta" && hz?.varianty && (
                <div style={{ marginTop: 8, padding: 10, borderRadius: 8, background: "#f1f5f9" }}>
                  <div style={{ fontSize: 13, marginBottom: 6 }}>Kterou variantu zákazník vybral? Ostatní se v Nacenění označí jako Zamítnuto.</div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {hz.varianty.map((q) => (
                      <button key={q.id} type="button" style={{ ...btnS(false), textAlign: "left", padding: "8px 12px" }} onClick={() => { akce.obchod(z, "souhlasi", { quoteId: q.id }); setDotaz(null); }}>
                        <div>{q.cislo || q.name}</div><b>{cenaNabidky(q) ? `${tis(cenaNabidky(q))} tis. Kč` : "—"}</b>
                      </button>
                    ))}
                    <button type="button" style={btnS(false)} onClick={() => setDotaz(null)}>Zrušit</button>
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Poslední komunikace (celá v záložce Komunikace) */}
            <div style={{ ...karta, padding: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <b style={{ flex: 1, fontSize: 14 }}>Poslední komunikace</b>
                <button type="button" style={{ ...btnS(true), padding: "4px 10px", fontSize: 12 }} onClick={() => setZalozka("komunikace")}>+ Zapsat poznámku</button>
              </div>
              <Historie pozn={(poznZ[z.id] || []).filter((p) => !p.system).slice(0, 3)} ja={ja} />
              {pocetPozn > 3 && <button type="button" style={{ ...btnS(false), marginTop: 6, fontSize: 12 }} onClick={() => setZalozka("komunikace")}>Celá historie ({pocetPozn}) →</button>}
            </div>

          </div>
        )}

        {zalozka === "nabidka" && (
          <div style={karta}>
            {hz?.q ? (() => {
              const sk = hz.skupina;
              const radky = radkyPorovnani(sk);
              return (
                <>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
                    <b style={{ fontSize: 15 }}>{sk.length > 1 ? `Varianty nabídky (${sk.length})` : "Nabídka"}</b>
                    <span style={{ flex: 1 }} />
                    {sk.length > 1 && <>
                      <button type="button" style={btnS(false)} onClick={() => stahnoutPorovnani(sk, "pdf", { zakaznik: c?.name })}>⬇ Porovnání PDF</button>
                      <button type="button" style={btnS(false)} onClick={() => stahnoutPorovnani(sk, "word", { zakaznik: c?.name })}>⬇ Word</button>
                    </>}
                  </div>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: sk.length > 2 ? 560 : undefined }}>
                      <thead>
                        <tr>
                          <th style={{ width: "22%" }} />
                          {sk.map((q) => (
                            <th key={q.id} style={{ textAlign: "left", padding: "6px 8px", borderBottom: `2px solid ${q.status === "Schváleno" ? "#16a34a" : C.line}`, background: q.status === "Schváleno" ? "#f0fdf4" : undefined, verticalAlign: "top", opacity: q.status === "Zamítnuto" ? 0.55 : 1 }}>
                              <button type="button" onClick={() => akce.otevritNabidku(q.id)} style={{ background: "none", border: "none", padding: 0, color: "#0369a1", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700, textAlign: "left" }}>
                                {sk.length > 1 ? `Varianta ${q.verze || 1}` : (q.cislo || q.name)} ↗
                              </button>
                              <div style={{ fontSize: 11, fontWeight: 500, color: q.status === "Schváleno" ? "#166534" : C.sub }}>{sk.length > 1 && q.cislo ? `${q.cislo} · ` : ""}{q.status}</div>
                              {q.status === "Schváleno"
                                ? <div style={{ marginTop: 4, display: "inline-block", background: "#dcfce7", color: "#166534", fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "2px 8px" }}>✓ Potvrzená varianta</div>
                                : !sk.some((x) => x.status === "Schváleno") && q.status !== "Zamítnuto" && (
                                  <button type="button" style={{ ...btnS(true, "#166534"), marginTop: 4, padding: "3px 10px", fontSize: 12 }}
                                    onClick={() => { if (window.confirm(`Potvrdit ${sk.length > 1 ? `variantu ${q.verze || 1}` : "nabídku"} (${q.cislo || q.name})?

Nabídka se označí jako schválená${sk.length > 1 ? ", ostatní varianty jako zamítnuté" : ""}, specifikace se bude doplňovat z ní a obchod se posune na Smlouvu.`)) akce.obchod(z, "souhlasi", { quoteId: q.id }); }}>
                                    ✓ Potvrdit {sk.length > 1 ? "variantu" : "nabídku"}
                                  </button>
                                )}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {radky.map(([l, hodn, druh]) => {
                          const lisi = sk.length > 1 && !druh && new Set(hodn.map((v) => v || "—")).size > 1;
                          return (
                            <tr key={l} style={{ background: lisi ? "#fffbeb" : undefined }}>
                              <td style={{ padding: "6px 8px", borderBottom: `1px solid ${C.line}`, fontWeight: 700, color: C.sub, verticalAlign: "top" }}>{l}</td>
                              {hodn.map((v, i) => <td key={i} style={{ padding: "6px 8px", borderBottom: `1px solid ${C.line}`, verticalAlign: "top", fontWeight: druh ? 800 : 400, color: druh === "cenaS" ? "#0E3B5E" : C.text }}>{v || "—"}</td>)}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {sk.length > 1 && <div style={{ fontSize: 11, color: C.mu, marginTop: 6 }}>Žlutě jsou řádky, kde se varianty liší.</div>}
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
                    {akceFaze(z).filter(([l]) => /nabíd|Nacenit|variant/i.test(l)).map(([l, fn, hl]) => <button key={l} type="button" style={btnS(!!hl)} onClick={fn}>{l}</button>)}
                    <button type="button" title="Zkopíruje hodnoty z poslední verze do nové (číslo -V2, -V3…) a otevře ji v Nacenění k úpravě podle přání klienta"
                      style={btnS(false)} onClick={() => akce.novaVerzeNabidky?.(z, sk[sk.length - 1])}>➕ Další verze nabídky</button>
                  </div>
                </>
              );
            })() : (
              <div style={{ color: C.sub, fontSize: 14 }}>
                {hz?.odhad ? `Odhad ${tis(hz.min)} tis. Kč — nabídka zatím není.` : "Zatím bez nabídky."}
                <div><button type="button" style={{ ...btnS(true), marginTop: 10 }} onClick={() => akce.nacenit(z)}>Nacenit ↗</button></div>
              </div>
            )}
          </div>
        )}

        {zalozka === "komunikace" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {akce.posta && (
              <div style={{ ...karta, padding: 12 }}>
                <EmailyKlienta customer={zakaznik(z.customer_id) || { id: z.customer_id }} onOtevritVPoste={akce.posta.otevrit} onNapsat={akce.posta.napsat} />
              </div>
            )}
            <div style={{ ...karta, padding: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>Odeslané nabídky e-mailem</div>
              {!(kd.odeslane || []).length ? <div style={{ fontSize: 13, color: C.mu }}>{kd.odeslane ? "Zatím žádná nabídka neodešla." : "Načítám…"}</div>
                : kd.odeslane.map((o) => (
                  <div key={o.id} style={{ display: "flex", gap: 10, flexWrap: "wrap", padding: "6px 0", borderBottom: "1px solid #f1f5f9", fontSize: 13 }}>
                    <span style={{ color: C.sub, minWidth: 90 }}>{new Date(o.created_at).toLocaleDateString("cs-CZ")}</span>
                    <span style={{ flex: 1 }}>✉ Nabídka <b>{o.cislo || "—"}</b>{o.cena ? ` · ${kc(o.cena)} s DPH` : ""}</span>
                    {o.odeslal && <span style={{ color: C.sub }}>{o.odeslal}</span>}
                  </div>
                ))}
            </div>
            {/* Komunikace: zápis poznámky a celá historie */}
            <div style={{ ...karta, padding: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>Poznámky a komunikace</div>
              <ZapisPoznamky key={z.id} idPrefix={`po-${z.id}`} ja={ja} dnes={dnes} termin={z.dalsi_krok_termin}
                onZapsat={(d) => akce.zapsatPoznamku(z, { ...d, odd: "ob" })} />
              <Historie pozn={poznZ[z.id] || []} ja={ja} />
              <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 10, paddingTop: 8 }}>
                <UpravaZdroje key={`zd-${z.id}`} z={z} onUlozit={(zd, kampan) => akce.zmenitZdroj(z, zd, kampan)} />
              </div>
            </div>
          </div>
        )}

        {zalozka === "pripominky" && akce.pripominky?.karta(z)}
        {zalozka === "vymera" && akce.vymera?.karta(z)}

        {zalozka === "penize" && (() => {
          const fak = (kd.faktury || []).filter((i) => i.invoice_type !== "přijatá");
          const cena = hz && !hz.odhad ? (hz.schvalena ? hz.max : hz.min) : 0;
          const sDph = hz?.q && !hz.odhad ? konecnaCenaNabidky((hz.varianty.find((q) => q.status === "Schváleno") || hz.q).data).s : null;
          const fakturovano = fak.reduce((a, i) => a + (Number(i.amount) || 0), 0);
          const zaplaceno = fak.filter((i) => i.status === "Zaplacena");
          const radek = (l, v, b) => <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "7px 0", borderBottom: "1px solid #f1f5f9", fontSize: 14 }}><span style={{ color: C.sub }}>{l}</span><b style={{ color: b || C.text, fontVariantNumeric: "tabular-nums" }}>{v}</b></div>;
          return (
            <div className="po-lead" style={{ gridTemplateColumns: "minmax(260px,380px) minmax(0,1fr)" }}>
              <div style={karta}>
                <b style={{ fontSize: 15 }}>Cena a fakturace</b>
                {radek(hz?.schvalena ? "Cena (schválená varianta)" : hz?.varianty?.length > 1 ? "Cena (nejlevnější varianta)" : "Cena podle nabídky", cena ? `${kc(cena)} bez DPH` : "zatím bez nabídky")}
                {sDph ? radek("s DPH", kc(sDph)) : null}
                {radek("Vyfakturováno", fak.length ? `${kc(fakturovano)} bez DPH` : "nic")}
                {radek("Zaplacené faktury", fak.length ? `${zaplaceno.length} z ${fak.length}` : "—", fak.length && zaplaceno.length < fak.length ? C.org : undefined)}
                {cena > 0 && radek("Zbývá vyfakturovat", kc(Math.max(0, cena - fakturovano)), cena - fakturovano > 0 ? "#0369a1" : "#15803d")}
                {z.contract_id && <SazbaZakazky contractId={z.contract_id} sazbaZakaznika={c?.hodinova_sazba} />}
                {z.contract_id && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                    <button type="button" style={btnS(fakturaOkno === "zaloha")} onClick={() => setFakturaOkno(fakturaOkno === "zaloha" ? null : "zaloha")}>🧾 Vystavit zálohovou fakturu</button>
                    <button type="button" style={btnS(fakturaOkno === "konecna")} onClick={() => setFakturaOkno(fakturaOkno === "konecna" ? null : "konecna")}>🧾 Vystavit konečnou fakturu</button>
                    <button type="button" style={btnS(false)} onClick={() => akce.otevrit(z.id)}>Platby a ekonomika v zakázce ↗</button>
                  </div>
                )}
                {!z.contract_id && <div style={{ fontSize: 12, color: C.mu, marginTop: 8 }}>Fakturu půjde vystavit, až bude z leadu zakázka (po podpisu smlouvy).</div>}
              </div>
              <div style={karta}>
                <b style={{ fontSize: 15 }}>Faktury</b>
                {!z.contract_id ? <div style={{ fontSize: 13, color: C.mu, marginTop: 6 }}>Faktury půjdou vystavit, až bude z leadu zakázka (po podpisu smlouvy).</div>
                  : !kd.faktury ? <div style={{ fontSize: 13, color: C.mu, marginTop: 6 }}>Načítám…</div>
                  : !fak.length ? <div style={{ fontSize: 13, color: C.mu, marginTop: 6 }}>Zatím žádná faktura.</div>
                  : fak.sort((a, b) => String(a.issued || "").localeCompare(String(b.issued || ""))).map((i) => {
                    const po = i.status !== "Zaplacena" && i.due && i.due < dnes;
                    return (
                      <div key={i.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto", gap: 10, alignItems: "center", padding: "8px 0", borderBottom: "1px solid #f1f5f9", fontSize: 13 }}>
                        <span><b>{i.cislo_ucetni || i.number}</b>{i.is_deposit ? " · záloha" : ""}<span style={{ display: "block", color: C.sub, fontSize: 12 }}>vystaveno {i.issued ? fmtDen(i.issued) : "—"}{i.due ? ` · splatnost ${fmtDen(i.due)}` : ""}</span></span>
                        <b style={{ fontVariantNumeric: "tabular-nums" }}>{kc(Number(i.amount) || 0)}</b>
                        <span style={{ fontSize: 12, fontWeight: 700, borderRadius: 7, padding: "2px 8px", whiteSpace: "nowrap", background: i.status === "Zaplacena" ? "#dcfce7" : po ? C.redBg : C.orgBg, color: i.status === "Zaplacena" ? "#166534" : po ? C.red : C.org }}>{i.status === "Zaplacena" ? "zaplaceno" : po ? "po splatnosti" : "čeká"}</span>
                      </div>
                    );
                  })}
              </div>
            </div>
          );
        })()}

        {zalozka === "penize" && fakturaOkno && z.contract_id && (() => {
          const qf = hz?.varianty?.find((q) => q.status === "Schváleno") || hz?.q || null;
          const spolecne = { zak: z, contract: akce.kontrakt?.(z.contract_id), zakaznik: c, cenaBezDph: konecnaCenaNabidky(qf?.data).bez || Number(z.hodnota) || 0, dphPct: Number(qf?.data?.zakaznik?.dph ?? 21), onZavrit: () => setFakturaOkno(null) };
          const pridej = (row) => setKartaData((m) => ({ ...m, [z.id]: { ...(m[z.id] || {}), faktury: [...(m[z.id]?.faktury || []), row] } }));
          return (
            <div style={karta}>
              {fakturaOkno === "zaloha"
                ? <ZalohovaFaktura {...spolecne} onVystaveno={async (row, proc) => { setFakturaOkno(null); pridej(row); const cislo = row.cislo_ucetni || row.number; await akce.poFakture?.(z, `Vystavena zálohová faktura ${cislo} (${String(proc).replace(".", ",")} %).`, `✓ Zálohová faktura ${cislo} vystavená — najdeš ji ve Fakturaci`); }} />
                : <DofakturaceFaktura {...spolecne} onVystaveno={async (row) => { setFakturaOkno(null); pridej(row); const cislo = row.cislo_ucetni || row.number; await akce.poFakture?.(z, `Vystavena konečná faktura ${cislo} (dofakturace zbývající částky).`, `✓ Konečná faktura ${cislo} vystavená — najdeš ji ve Fakturaci`); }} />}
            </div>
          );
        })()}

        {zalozka === "fotky" && (() => {
          const obr = (p) => /\.(jpe?g|png|gif|webp|heic|heif|bmp|avif)$/i.test(String(p.storage_path || p.url || "").split("?")[0]) && !["Dokumenty", "Předávací protokol", "Smlouva", "Revize", "Formulář"].includes(p.category);
          const fotky = (kd.fotky || []).filter(obr), dok = (kd.fotky || []).filter((p) => !obr(p));
          const podle = {};
          for (const p of fotky) (podle[p.category || "Ostatní"] ||= []).push(p);
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {!kd.fotky && <div style={{ ...karta, color: C.mu }}>Načítám…</div>}
              {kd.fotky && !kd.fotky.length && <div style={{ ...karta, color: C.sub, fontSize: 14 }}>Zatím žádné fotky ani soubory. Nahrávají se v zakázce u úkolů (obhlídka, montáž…).</div>}
              {Object.entries(podle).map(([kat, ps]) => (
                <div key={kat} style={karta}>
                  <b style={{ fontSize: 14 }}>{kat} ({ps.length})</b>
                  <div className="po-fotky">
                    {ps.map((p, j) => (
                      <button key={p.id} type="button" onClick={() => setProhlizec({ fotky: ps, i: j })} aria-label={`Zobrazit fotku ${j + 1} z ${ps.length} (${kat})`}>
                        <OneDriveThumb itemId={p.item_id} fallbackUrl={p.url} cesta={p.storage_path} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {dok.length > 0 && (
                <div style={karta}>
                  <b style={{ fontSize: 14 }}>Dokumenty ({dok.length})</b>
                  {dok.map((p) => (
                    <div key={p.id} style={{ padding: "6px 0", borderBottom: "1px solid #f1f5f9", fontSize: 13 }}>
                      📄 <StorageLink href={p.url} target="_blank" rel="noopener noreferrer" style={{ color: "#0369a1", fontWeight: 600 }}>{String(p.storage_path || p.url || "soubor").replace(/^onedrive:/, "").split("/").pop().split("?")[0]}</StorageLink>
                      <span style={{ color: C.sub }}> · {p.category || "soubor"}</span>
                    </div>
                  ))}
                </div>
              )}
              <div><button type="button" style={btnS(false)} onClick={() => akce.otevrit(z.id)}>Nahrát fotky a dokumenty v zakázce ↗</button></div>
            </div>
          );
        })()}
        {prohlizec && <ProhlizecFotek fotky={prohlizec.fotky} i={prohlizec.i} onI={(i) => setProhlizec((p) => ({ ...p, i }))} onClose={() => setProhlizec(null)} />}

        {zalozka === "elektrarna" && (
          <SpecifikaceZakazky key={`sp-${z.id}-${z.quote_id || 0}`} z={z} quote={hz?.q || null} kontext={kontextNazvu?.(z)} onUlozit={(p) => akce.ulozitPodklady(z, p)} />
        )}
      </div>
    );
  }

  const suma = (ks) => ks.reduce((x, z) => { const hz = hodnotaObchodu(z, quotes); return x + (hz && !hz.odhad ? hz.min : 0); }, 0); // jen ceny z nabídek, bez odhadu
  const kpiRada = () => {
        const vReseni = zaklad.filter(BLOKY.k_reseni), poT = vReseni.filter((z) => pasmo(z) === 0).length;
        const rozpr = zaklad.filter(BLOKY.rozprac), odesl = zaklad.filter(BLOKY.odeslane);
        const vypr = zaklad.filter(BLOKY.vyprsi), uz = vypr.filter((z) => platiDoLeadu(z) < dnes).length;
        const nove = zaklad.filter(BLOKY.nove);
        const cekaDni = nove.reduce((m, z) => Math.max(m, dnuOd(String(z.created_at || dnes).slice(0, 10), dnes)), 0);
        const bloky = [
          ["nove", "Nové, ještě jsme se neozvali", nove.length, !nove.length ? "všem jsme se ozvali" : cekaDni > 0 ? <span style={{ color: C.red, fontWeight: 700 }}>nejdéle čeká {cekaDni} {cekaDni === 1 ? "den" : cekaDni < 5 ? "dny" : "dní"}</span> : "přišly dnes, zavolat"],
          ["k_reseni", "Další krok dnes a po termínu", vReseni.length, poT ? <span style={{ color: C.red, fontWeight: 700 }}>z toho {poT} po termínu</span> : "zavolat, napsat, domluvit"],
          ["rozprac", "Rozpracované", rozpr.length, `${kc(suma(rozpr))} v nabídkách`],
          ["odeslane", "Odeslané", odesl.length, `${kc(suma(odesl))} čeká na rozhodnutí`],
          ["vyprsi", "Vyprší do 7 dní", vypr.length, uz ? <span style={{ color: C.red, fontWeight: 700 }}>{uz} už vypršelo</span> : "0 už vypršelo"],
          ["vyhrane", "Vyhrané tento měsíc", zakladVyhr.length, `${kc(suma(zakladVyhr))} objem`],
        ];
        return (
          <div className="po-kpi" aria-label="Přehled leadů podle stavu">
            {bloky.map(([id, l, n, pod]) => (
              <button key={id} type="button" className="po-kpi-b" aria-pressed={!domov && stavF === id} onClick={() => (domov ? akce.prejitNaLeady?.(id) : setStavF(stavF === id ? "vse" : id))}
                title={domov ? "Otevřít tyto leady v seznamu" : stavF === id ? "Zobrazit znovu všechny rozjednané" : "Zobrazit jen tyto leady"}>
                <span className="po-kpi-t">{l}</span>
                <span className="po-kpi-n">{n}</span>
                <span className="po-kpi-s">{pod}</span>
              </button>
            ))}
          </div>
        );
  };

  // ── Úvodní obrazovka obchodníka: co udělat dnes, seřazeno podle naléhavosti
  if (domov) {
    const krestni = String(ja || "").split(/\s+/)[0];
    const hod = new Date().getHours();
    const pozdrav = hod < 10 ? "Dobré ráno" : hod < 18 ? "Dobrý den" : "Dobrý večer";
    const vidim = new Set();
    const skup = (ks) => ks.filter((z) => !vidim.has(z.id) && vidim.add(z.id)).sort(podleZpozdeni);
    const skupiny2 = [
      ["Ve zpoždění", C.red, skup(zaklad.filter((z) => pasmo(z) === 0))],
      ["Nové leady, ještě jsme se neozvali", "#0369a1", skup(zaklad.filter(novyNeozvany)).sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")))],
      ["Na dnešek", C.org, skup(zaklad.filter((z) => pasmo(z) === 1))],
      ["Nabídka brzy vyprší", "#7c3aed", skup(zaklad.filter(kVyprseni))],
    ].filter(([, , ks]) => ks.length);
    const tlacitko = (z) => {
      const tel = String(zakaznik(z.customer_id)?.phone || "").replace(/\s/g, "");
      if (z.faze === "obhlidka") return ["Obhlídka hotová →", () => akce.obchod(z, "obhlidkaHotova")];
      if (z.faze === "nabidka") return z.quote_id ? ["✉ Odeslat nabídku", () => akce.otevritNabidku(z.quote_id)] : ["Nacenit", () => akce.nacenit(z)];
      if (tel) return ["📞 Zavolat", null, `tel:${tel}`];
      return ["Otevřít", () => otevritDetail(z.id)];
    };
    const stitek = (z) => {
      if (pasmo(z) === 0) { const n = zpozdeniDnu(z, dnes); return [`${n} ${n === 1 ? "den" : n < 5 ? "dny" : "dní"} po termínu`, C.redBg, C.red]; }
      if (novyNeozvany(z)) return ["NOVÝ", "#0369a1", "#fff"];
      if (pasmo(z) === 1) return ["dnes", C.orgBg, C.org];
      const d = platiDoLeadu(z);
      return [d < dnes ? "nabídka vypršela" : `vyprší ${fmtDen(d)}`, "#ede9fe", "#6d28d9"];
    };
    const mesic = new Date(dnes + "T00:00:00").toLocaleDateString("cs-CZ", { month: "long" });
    const veHre = zaklad.filter((z) => BLOKY.rozprac(z) || BLOKY.odeslane(z));
    const noveMesic = zaklad.filter((z) => String(denPrichodu(z)).slice(0, 7) === dnes.slice(0, 7)).length;
    const pocetDnes = skupiny2.reduce((n, [, , ks]) => n + ks.length, 0);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, textAlign: "left" }}>
        <style>{CSS}</style>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 260px" }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: C.text }}>{pozdrav}{krestni ? `, ${krestni}` : ""}</div>
            <div style={{ fontSize: 14, color: C.sub }}>{pocetDnes ? `Dnes je potřeba se ozvat ${pocetDnes}× — nahoře ti, co čekají nejdéle.` : "Na dnešek nic nehoří. Můžeš se pustit do nabídek."}</div>
          </div>
          {obchodnici.length > 1 && (
            <MultiVyber popis="Čí den" vse="Všichni" vybrane={kdo} onZmena={setKdo}
              moznosti={obchodnici.map((o) => ({ id: o, label: o === ja ? `Já (${o})` : o }))} />
          )}
        </div>
        {kpiRada()}
        <div className="po-domov">
          <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden" }}>
            <div style={{ padding: "12px 16px", borderBottom: `1px solid ${C.line}`, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <b style={{ fontSize: 15 }}>Co udělat dnes</b><span style={{ fontSize: 12, color: C.sub }}>seřazeno podle naléhavosti · klik na řádek otevře lead</span>
            </div>
            {!skupiny2.length && <div style={{ padding: 20, color: C.sub, fontSize: 14 }}>Hotovo — nic po termínu, žádný nový lead bez kontaktu. 👍</div>}
            {skupiny2.map(([nadpis, barva, ks]) => (
              <div key={nadpis}>
                <div className="po-pas" style={{ color: barva }}>{nadpis} ({ks.length})</div>
                {ks.map((z) => {
                  const c = zakaznik(z.customer_id);
                  const hz = hodnotaObchodu(z, quotes);
                  const posl = lidskePozn(z)[0];
                  const [tl, fn, href] = tlacitko(z);
                  const [st, stBg, stC] = stitek(z);
                  return (
                    <div key={z.id} className="po-dr" role="button" tabIndex={0} onClick={() => otevritDetail(z.id)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); otevritDetail(z.id); } }}>
                      <span style={{ minWidth: 0 }}>
                        <b style={{ display: "block", overflowWrap: "anywhere" }}>{[c?.name || nazevZ(z), z.misto_adresa ? String(z.misto_adresa).split(",").pop().trim() : "", z.typ].filter(Boolean).join(" · ")}</b>
                        <span style={{ display: "block", fontSize: 12.5, color: C.sub, overflowWrap: "anywhere" }}>
                          {[nazevFaze(fazeById[z.faze] || { nazev: z.faze }, z.typ), hz && !hz.odhad ? `nabídka ${kc(hz.min)}` : "", posl ? `„${String(posl.text).slice(0, 70)}${String(posl.text).length > 70 ? "…" : ""}“` : `přišel ${predDny(dnuOd(denPrichodu(z) || dnes, dnes))}`, !kdo.length || kdo.length > 1 ? kdoZ(z) : ""].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span style={{ background: stBg, color: stC, fontWeight: 700, fontSize: 12, borderRadius: 7, padding: "2px 8px", whiteSpace: "nowrap" }}>{st}</span>
                      {href
                        ? <a href={href} className="po-dr-tl" style={btnS(true)} onClick={(e) => e.stopPropagation()}>{tl}</a>
                        : <button type="button" className="po-dr-tl" style={btnS(true)} onClick={(e) => { e.stopPropagation(); fn(); }}>{tl}</button>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 16px" }}>
              <b style={{ fontSize: 15 }}>{kdo.length === 1 && kdo[0] === ja ? "Můj" : "Obchod —"} {mesic}</b>
              {[["Vyhráno", `${kc(suma(zakladVyhr))} · ${zakladVyhr.length}×`], ["Ve hře (nabídky)", kc(suma(veHre))], ["Rozjednaných leadů", zaklad.length], ["Nových leadů tento měsíc", noveMesic]].map(([l, v]) => (
                <div key={l} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0", borderBottom: "1px solid #f1f5f9", fontSize: 14 }}><span style={{ color: C.sub }}>{l}</span><b style={{ fontVariantNumeric: "tabular-nums" }}>{v}</b></div>
              ))}
            </div>
            <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 16px" }}>
              <b style={{ fontSize: 15 }}>Rychle</b>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                {akce.novaPoptavka && <button type="button" style={btnS(true)} onClick={akce.novaPoptavka}>+ Nová poptávka</button>}
                {akce.prejitNaLeady && <button type="button" style={btnS(false)} onClick={() => akce.prejitNaLeady("vse")}>Všechny leady</button>}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, textAlign: "left" }}>
      <style>{CSS}</style>
      {kpiRada()}
      {/* bez overflow: hidden — ořízl by rozbalené filtry; rohy drží .po-stavy a .po-filtry */}
      <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14 }}>
        <div role="tablist" aria-label="Stav obchodu" className="po-stavy">
          {[["vse", "Rozjednané", zaklad.length, "#0369a1"], ...fazeObchodu.map((f) => [f.id, f.nazev, zaklad.filter((z) => z.faze === f.id).length, "#0369a1"]),
            ["po_terminu", "Po termínu", zaklad.filter(poTerminu).length, C.red], ["predane", "Předané (BO · realizace)", zakladPred.length, "#15803d"], ["prohrane", "Prohrané", zakladProhr.length, "#64748b"]].map(([id, l, n, barva]) => {
            const ted = stavF === id;
            return (
              <button key={id} type="button" role="tab" aria-selected={ted} onClick={() => setStavF(id)} className="po-stav"
                style={{ color: ted ? barva : n ? C.text : C.mu, borderBottomColor: ted ? barva : "transparent", fontWeight: ted ? 700 : 500 }}>
                {l}
                <span className="po-stav-n" style={{ background: ted ? barva : id === "po_terminu" && n ? C.redBg : "#f1f5f9", color: ted ? "#fff" : id === "po_terminu" && n ? C.red : C.sub }}>{n}</span>
              </button>
            );
          })}
        </div>
        <div className="po-filtry">
          <input type="search" aria-label="Hledat obchod" placeholder="🔍 Hledat jméno, adresu, číslo leadu…" value={hledat} onChange={(e) => setHledat(e.target.value)} style={{ ...inpS, flex: "1 1 220px", padding: "7px 10px" }} />
          <MultiVyber popis="Obchodník" vse="Všichni" vybrane={kdo} onZmena={setKdo}
            moznosti={obchodnici.map((o) => ({ id: o, label: o === ja ? `Já (${o})` : o }))} />
          <MultiVyber popis="Kampaň" vse={`Všechny (${proZdroje.length})`} vybrane={zdroj} onZmena={setZdroj}
            moznosti={[...ZDROJE, { id: "nezadano", label: "Nezadáno" }].map((x) => ({ id: x.id, label: x.label, n: pocetZdroje(x.id) })).filter((x) => x.n || zdroj.includes(x.id))} />
          <label className="po-fl"><span>Řadit</span>
            <select value={razeni} onChange={(e) => setRazeni(e.target.value)} style={inpS}>
              <option value="zpozdeni">zpoždění, pak příchod</option>
              <option value="prichod">nejnovější příchod</option>
              <option value="prichod_od">nejstarší příchod</option>
              <option value="termin">nejbližší termín</option>
              <option value="faze">podle fáze</option>
              <option value="hodnota">podle hodnoty</option>
              <option value="kontakt">kdo čeká nejdéle</option>
            </select>
          </label>
          {filtrAktivni && <button type="button" style={{ ...btnS(false), color: C.sub }} onClick={zrusitFiltry}>✕ Zrušit filtry</button>}
        </div>
      </div>

      {predaneV && (
        <PredaneZakazky zakazky={zakladPred} obchodnici={obchodnici.filter((o) => !kdo.length || kdo.includes(o))} kdoZ={kdoZ} nazevZ={nazevZ}
          zakaznik={zakaznik} poznZ={poznZ} ja={ja} dnes={dnes} filtrAktivni={filtrAktivni} onZrusitFiltry={zrusitFiltry} onOtevrit={(z, odd) => akce.otevrit(z.id, odd)} onKarta={(z) => otevritDetail(z.id)} />
      )}

      {!predaneV && !skupiny.length && <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 24, color: C.sub, fontSize: 14 }}>{prohraneV ? "Žádné prohrané leady" : "Žádné obchody"}{filtrAktivni ? " pro zvolené filtry" : ""}.{filtrAktivni && <> <button type="button" style={{ ...btnS(false), marginLeft: 8 }} onClick={zrusitFiltry}>Zrušit filtry</button></>}</div>}

      {skupiny.map(({ o, ks }) => {
        const hs = ks.map((z) => hodnotaObchodu(z, quotes)).filter(Boolean);
        const sMin = hs.reduce((s, x) => s + x.min, 0), sMax = hs.reduce((s, x) => s + x.max, 0);
        return (
          <div key={o} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden" }}>
            <Hlavicka jmeno={o} barva="#0369a1" pocet={`${ks.length} ${ks.length === 1 ? "obchod" : ks.length < 5 ? "obchody" : "obchodů"}`}
              doplnek={sMax ? `${prohraneV ? "prohráno" : "rozjednáno"} ${sMin === sMax ? tis(sMin) : `${tis(sMin)}–${tis(sMax)}`} tis. Kč bez DPH` : ""}
              poTerminu={ks.filter((z) => z.dalsi_krok_termin && z.dalsi_krok_termin < dnes).length} dnes={ks.filter((z) => z.dalsi_krok_termin === dnes).length} />
            <div className="po-g po-ob po-th"><span>Zákazník</span><span><button type="button" title="Seřadit podle data příchodu" onClick={() => setRazeni(razeni === "prichod" ? "prichod_od" : "prichod")}>Přišel{razeni === "prichod" ? " ↓" : razeni === "prichod_od" ? " ↑" : ""}</button></span><span>Typ</span><span>Kampaň</span><span>Fáze</span><span style={{ textAlign: "right" }}>Hodnota</span><span>Poslední poznámka</span><span title="Podle poslední poznámky">Ozvali jsme se</span><span><button type="button" title="Seřadit podle zpoždění" onClick={() => setRazeni("zpozdeni")}>Termín{razeni === "zpozdeni" ? " ↓" : ""}</button></span></div>
            {ks.map((z, i) => {
              const p = pasmo(z);
              const pas = razeni === "zpozdeni" && !prohraneV && (i === 0 || pasmo(ks[i - 1]) !== p) ? PASMA[p] : null;
              const prisel = denPrichodu(z), zpozd = z.stav === "prohrana" ? 0 : zpozdeniDnu(z, dnes);
              const pz = lidskePozn(z);
              const posl = pz[0];
              const hz = hodnotaObchodu(z, quotes);
              const c = zakaznik(z.customer_id);
              return (
                <div key={z.id}>
                  {pas && <div className="po-pas" style={{ color: pas[2] }}>{pas[0]} ({ks.filter((x) => pasmo(x) === p).length})<small>{pas[1]}</small></div>}
                  <div className="po-g po-ob po-r" role="button" tabIndex={0}
                    onClick={() => otevritDetail(z.id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); otevritDetail(z.id); } }}
                    style={{ boxShadow: z.stav === "prohrana" ? "none" : pruhTerminu(z.dalsi_krok_termin, dnes), opacity: z.stav === "prohrana" ? 0.85 : 1 }}>
                    <span style={{ minWidth: 0, overflowWrap: "anywhere", lineHeight: 1.3 }}>
                      {!pz.length && z.faze === "poptavka" && <span style={{ background: "#0369a1", color: "#fff", fontSize: 10, fontWeight: 800, borderRadius: 5, padding: "1px 5px", marginRight: 6, letterSpacing: ".03em" }}>NOVÝ</span>}
                      <b style={{ fontWeight: 700 }}>{c?.name || nazevZ(z)}</b>
                      {c?.company && c.company !== c.name && <span style={{ color: C.sub }}> · {c.company}</span>}
                      <span style={{ display: "block", fontSize: 11.5, color: C.sub, fontVariantNumeric: "tabular-nums" }}>
                        {prisel && <span className="po-jen-uzke">přišel {fmtDen(prisel)} ({predDny(dnuOd(prisel, dnes))}) · </span>}
                        {[z.cislo_leadu, c?.name ? nazevZ(z) : ""].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span style={{ lineHeight: 1.3, fontVariantNumeric: "tabular-nums" }}>{prisel ? <>{fmtDen(prisel)}<span style={{ display: "block", fontSize: 11.5, color: C.sub }}>{prisel.slice(0, 4) !== dnes.slice(0, 4) ? prisel.slice(0, 4) : predDny(dnuOd(prisel, dnes))}</span></> : "—"}</span>
                    <span style={{ color: z.typ ? C.sub : C.org, fontSize: 12, fontWeight: z.typ ? 400 : 700 }}>{z.typ || "⚠ typ"}</span>
                    <span className="po-ell"><StitekZdroje z={z} /></span>
                    <span>{z.stav === "prohrana" ? <span style={{ background: C.redBg, color: C.red, fontWeight: 700, fontSize: 12, borderRadius: 7, padding: "2px 8px", whiteSpace: "nowrap" }}>✖ Prohráno</span> : <StitekFaze z={z} />}</span>
                    <span style={{ textAlign: "right", lineHeight: 1.25 }}><BunkaHodnoty h={hz} onNacenit={() => akce.nacenit(z)} /></span>
                    <span className="po-ell">{z.stav === "prohrana" ? <span><b style={{ color: C.red }}>Důvod:</b> {z.prohra_duvod || "neuveden"}</span> : posl ? <Poznamka p={posl} ja={ja} /> : <span style={{ color: C.mu }}>{z.dalsi_krok || "zatím bez poznámky — klikněte a zapište"}</span>}{pz.length > 1 && <span style={{ fontSize: 11, color: C.mu, marginLeft: 6 }}>+{pz.length - 1}</span>}</span>
                    <span><span className="po-jen-uzke" style={{ fontSize: 12, color: C.sub }}>Ozvali jsme se: </span><PosledniKontakt posl={pz[0]} zalozeno={z.created_at} dnes={dnes} /></span>
                    <span title={z.dalsi_krok ? `${z.dalsi_krok}${z.dalsi_krok_zapsano ? ` — zapsáno ${fmtDen(z.dalsi_krok_zapsano)}` : ""}` : undefined}><Termin iso={z.dalsi_krok_termin} dnes={dnes} />{zpozd > 0 && <span style={{ display: "block", fontSize: 11.5, color: C.red, fontWeight: 700, marginTop: 2, whiteSpace: "nowrap" }}>zpoždění {dnuSlovy(zpozd)}</span>}</span>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

// ─── Obchod → Předané: kde je zakázka v back office a v realizaci ──────────
// Jen pro čtení: obchodník vidí fázi, postup, kdo to má a termín v obou odděleních.
// Klik na oddělení otevře celou zakázku v Průběhu právě tím pohledem.
function StavOdd({ z, st, odd, dnes, onOtevrit }) {
  const o = oddeleniById[odd];
  const t = st[odd] || {};
  const faze = fazeOddeleni(z, odd);
  const i = faze.findIndex((f) => f.id === t.faze);
  const hotovo = t.faze === HOTOVO;
  const ceka = t.faze === CEKA;
  const text = hotovo ? "✓ Hotovo" : ceka ? (odd === "bo" ? "Příprava hotová, čeká na realizaci" : "Čeká na back office") : nazevFaze(fazeById[t.faze], z.typ) || "—";
  const kdo = t.kdo || z[o.vlastnik];
  const jeHotova = (f, k) => hotovo || (i >= 0 && k < i) || (ceka && odd === "bo" && f.sekce === "bo");
  return (
    <button type="button" className="po-pr-odd" onClick={(e) => { e.stopPropagation(); onOtevrit(z, odd); }} title={`Otevřít zakázku v pohledu ${o.nazev}`}
      style={{ borderLeftColor: o.barva, background: hotovo ? "#f8fafc" : o.svetla + "66" }}>
      <span style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 11, color: o.tmava, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".04em" }}>
        <span>{o.nazev}</span>{i >= 0 && <span style={{ fontVariantNumeric: "tabular-nums" }}>{i + 1}/{faze.length}</span>}
      </span>
      <span style={{ fontWeight: 700, color: hotovo ? C.sub : C.text, fontSize: 13 }}>{text}</span>
      {faze.length > 1 && (
        <span style={{ display: "flex", gap: 2 }} aria-hidden="true">
          {faze.map((f, k) => <span key={f.id} title={nazevFaze(f, z.typ)} style={{ flex: 1, height: 4, borderRadius: 2, background: jeHotova(f, k) ? o.barva : k === i ? o.barva + "88" : "#e2e8f0" }} />)}
        </span>
      )}
      {!hotovo && (kdo || t.termin) && (
        <span style={{ fontSize: 12, color: C.sub, display: "flex", gap: 6, flexWrap: "wrap" }}>
          {kdo && <span>{kdo}</span>}{t.termin && <Termin iso={t.termin} dnes={dnes} prazdne="" />}
        </span>
      )}
    </button>
  );
}

function PredaneZakazky({ zakazky, obchodnici, kdoZ, nazevZ, zakaznik, poznZ, ja, dnes, filtrAktivni, onZrusitFiltry, onOtevrit, onKarta }) {
  const skupiny = obchodnici.map((o) => ({ o, ks: zakazky.filter((z) => kdoZ(z) === o) })).filter((s) => s.ks.length);
  if (!skupiny.length) {
    return (
      <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 24, color: C.sub, fontSize: 14 }}>
        Žádné předané zakázky{filtrAktivni ? " pro zvolené filtry" : ""}.{filtrAktivni && <> <button type="button" style={{ ...btnS(false), marginLeft: 8 }} onClick={onZrusitFiltry}>Zrušit filtry</button></>}
      </div>
    );
  }
  return (
    <>
      <div style={{ fontSize: 12.5, color: C.sub, margin: "-4px 2px 0" }}>Podepsané zakázky, které už má back office a realizace. Jen pro přehled — klik na oddělení otevře zakázku.</div>
      {skupiny.map(({ o, ks }) => (
        <div key={o} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden" }}>
          <Hlavicka jmeno={o} barva="#15803d" pocet={`${ks.length} ${ks.length === 1 ? "zakázka" : ks.length < 5 ? "zakázky" : "zakázek"}`} />
          {ks.map((z) => {
            const st = stavOddeleni(z);
            const c = zakaznik(z.customer_id);
            const posl = (poznZ[z.id] || []).find((p) => !p.system);
            return (
              <div key={z.id} className="po-pr-r" role="button" tabIndex={0} onClick={() => (onKarta ? onKarta(z) : onOtevrit(z))}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); (onKarta ? onKarta(z) : onOtevrit(z)); } }}>
                <span style={{ minWidth: 0 }}>
                  <b style={{ fontWeight: 700 }}>{nazevZ(z)}</b>
                  {c?.name && !nazevZ(z).includes(c.name) && <span style={{ color: C.sub }}> · {c.name}</span>}
                  <span style={{ display: "block", fontSize: 12, color: C.sub, marginTop: 2 }}>
                    {z.typ || "bez typu"}{z.hodnota ? ` · ${Math.round(Number(z.hodnota)).toLocaleString("cs-CZ")} Kč` : ""}
                  </span>
                  {posl && <span className="po-ell" style={{ display: "block", fontSize: 12, marginTop: 4 }}><Poznamka p={posl} ja={ja} /></span>}
                </span>
                <StavOdd z={z} st={st} odd="bo" dnes={dnes} onOtevrit={onOtevrit} />
                <StavOdd z={z} st={st} odd="re" dnes={dnes} onOtevrit={onOtevrit} />
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

// ═══ BACK OFFICE / REALIZACE ══════════════════════════════════════════════
const pondeli = (iso) => { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
const isoD = (d) => d.toLocaleDateString("sv-SE");

function TydenRealizace({ zakazky, calendarEvents, dnes, onOtevrit, onNaplanovat }) {
  const [posun, setPosun] = useState(0);
  const [nadDnem, setNadDnem] = useState(null); // zvýraznění dne při přetahování
  const start = pondeli(dnes); start.setDate(start.getDate() + posun * 7);
  const dny = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return isoD(d); });
  const podleId = Object.fromEntries(zakazky.map((z) => [z.id, z]));
  const podleContract = Object.fromEntries(zakazky.filter((z) => z.contract_id).map((z) => [z.contract_id, z]));
  const vDen = (den) => {
    const m = new Map();
    for (const e of calendarEvents) {
      if (e.date !== den) continue;
      const z = podleId[e.prubeh_id] || podleContract[e.contract_id];
      if (!z) continue;
      if (!m.has(z.id)) m.set(z.id, { z, lide: [] });
      if (e.employee_name) m.get(z.id).lide.push(e.employee_name);
    }
    return [...m.values()];
  };
  const naplanovane = new Set(calendarEvents.filter((e) => e.date >= dnes).map((e) => e.prubeh_id || podleContract[e.contract_id]?.id).filter(Boolean));
  return (
    <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
        <b style={{ fontSize: 15 }}>Plán týdne</b>
        <button type="button" style={btnS(false)} aria-label="Předchozí týden" onClick={() => setPosun(posun - 1)}>‹</button>
        <span style={{ fontSize: 13, color: C.sub }}>{kratce(dny[0])} – {kratce(dny[6])}</span>
        <button type="button" style={btnS(false)} aria-label="Další týden" onClick={() => setPosun(posun + 1)}>›</button>
        {posun !== 0 && <button type="button" style={btnS(false)} onClick={() => setPosun(0)}>Tento týden</button>}
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 12, color: C.sub }}>{zakazky.filter((z) => !naplanovane.has(z.id)).length} zakázek bez naplánované práce</span>
      </div>
      {onNaplanovat && zakazky.some((z) => !naplanovane.has(z.id)) && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 8, padding: "6px 8px", background: C.bg, borderRadius: 10 }}>
          <span style={{ fontSize: 12, color: C.sub, fontWeight: 600 }}>Nenaplánované — přetáhni na den:</span>
          {zakazky.filter((z) => !naplanovane.has(z.id)).map((z) => (
            <span key={z.id} draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(z.id)); e.dataTransfer.effectAllowed = "move"; }}
              title={`${z.nazev} — přetáhni na den, nebo klikni na + u dne`}
              style={{ background: "#fff", border: `1px dashed ${C.line}`, borderRadius: 7, padding: "3px 8px", fontSize: 12, fontWeight: 600, cursor: "grab", maxWidth: 220 }} className="po-ell">⠿ {z.nazev}</span>
          ))}
        </div>
      )}
      <div className="po-tyden">
        {dny.map((den) => {
          const akce = vDen(den);
          const vikend = [0, 6].includes(new Date(den + "T00:00:00").getDay());
          return (
            <div key={den}
              onDragOver={onNaplanovat ? (e) => { e.preventDefault(); if (nadDnem !== den) setNadDnem(den); } : undefined}
              onDragLeave={onNaplanovat ? () => setNadDnem((d) => (d === den ? null : d)) : undefined}
              onDrop={onNaplanovat ? (e) => { e.preventDefault(); setNadDnem(null); const z = podleId[e.dataTransfer.getData("text/plain")]; if (z) onNaplanovat(z, den); } : undefined}
              style={{ border: `${nadDnem === den ? 2 : 1}px ${nadDnem === den ? "dashed" : "solid"} ${nadDnem === den ? "#16a34a" : den === dnes ? "#f97316" : C.line}`, borderRadius: 10, padding: 6, minHeight: 74, background: nadDnem === den ? "#f0fdf4" : vikend ? C.bg : "#fff" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 4 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: den === dnes ? C.org : C.sub, flex: 1 }}>{sDnem(den)}{den === dnes ? " · dnes" : ""}</div>
                {onNaplanovat && den >= dnes && (
                  <select aria-label={`Naplánovat zakázku na ${sDnem(den)}`} value="" title="Naplánovat zakázku na tento den"
                    onChange={(e) => { const z = podleId[e.target.value]; if (z) onNaplanovat(z, den); }}
                    style={{ width: 22, height: 22, padding: 0, border: `1px solid ${C.line}`, borderRadius: 6, background: "#fff", color: C.sub, fontSize: 13, cursor: "pointer", appearance: "none", textAlign: "center", textAlignLast: "center" }}>
                    <option value="">+</option>
                    {zakazky.map((z) => <option key={z.id} value={z.id}>{naplanovane.has(z.id) ? "" : "● "}{z.nazev}</option>)}
                  </select>
                )}
              </div>
              {akce.map(({ z, lide }) => (
                <button key={z.id} type="button" onClick={() => onOtevrit(z.id)} title={`${z.nazev}${lide.length ? " — " + lide.join(", ") : ""}`}
                  style={{ display: "block", width: "100%", textAlign: "left", border: "none", borderRadius: 6, background: "#dcfce7", color: "#166534", fontSize: 11, fontWeight: 600, padding: "3px 5px", marginBottom: 3, cursor: "pointer", fontFamily: "inherit" }}>
                  <div className="po-ell">{z.nazev}</div>
                  {lide.length > 0 && <div style={{ fontWeight: 400 }} className="po-ell">{[...new Set(lide)].map(inicialy).join(" · ")}</div>}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ═══ BACK OFFICE: Přehled + složky (Projekt · Distribuce · Dotace · Materiál · Fakturace) ═══
// Úkoly fází back office se rozdělí do oblastí; každá oblast ukazuje, co je ve
// zpoždění, co je k řešení a na co se čeká. Když jsou všechny oblasti hotové,
// nabídne se „Předat do realizace“ (kancelář pak čeká na dokončení realizace).
// Typové projekty FVE: src/typoveProjekty.js (šablona + parametry + razítko; jiný název jde napsat ručně).
const BO_OBLASTI = [
  { id: "projekt", nazev: "Projekt", ikona: "📐", faze: ["dokumentace"] },
  { id: "distribuce", nazev: "Distribuce", ikona: "⚡", faze: ["distributor"] },
  { id: "dotace", nazev: "Dotace", ikona: "💶", faze: ["dotace"] },
  { id: "material", nazev: "Materiál", ikona: "📦", faze: ["material"] },
  { id: "fakturace", nazev: "Fakturace", ikona: "🧾", faze: ["zaloha"] },
];
// Úkoly, u kterých se čeká na někoho venku (ne na nás).
const CEKA_NA = {
  "zaloha.zaplacena": "na zaplacení zálohy",
  "distributor.souhlas": "na souhlas distributora",
  "distributor.egd_sop": "na smlouvu o připojení od EG.D",
  "dokumentace.ind_hotovy": "na projektanta",
  "material.termin": "na potvrzení termínu zákazníkem",
};
function stavOblasti(zv, oblast, auto, st, dnes) {
  // rozhodnuto už v obchodě: distribuci neřešíme
  if (oblast.id === "distribuce" && (zv.preskocene || []).includes("distributor")) return { stav: "nepotreba", nereseno: true, ukoly: [] };
  const ukoly = oblast.faze.map((id) => fazeById[id]).filter((f) => f && fazePlati(f, zv))
    .flatMap((f) => ukolyPro(f, zv).map((u) => ({ f, u, hot: ukolHotovy(zv, f, u, auto) })));
  if (!ukoly.length) return { stav: "nepotreba", ukoly };
  const dalsi = ukoly.find((x) => !x.hot);
  if (!dalsi) return { stav: "hotovo", ukoly };
  const ceka = CEKA_NA[`${dalsi.f.id}.${dalsi.u.id}`];
  // termín složky (zadaný u zakázky); bez něj platí termín back office, když je zakázka právě v této složce
  const vlastni = st.bo?.terminy?.[oblast.id] || null;
  const termin = vlastni || (oblast.faze.includes(st.bo?.faze) ? st.bo?.termin || null : null);
  const zpozdeni = !!termin && termin < dnes;
  return { stav: ceka ? "ceka" : "resit", text: ceka ? `čeká ${ceka}` : dalsi.u.text, zpozdeni, termin, vlastni, ukoly, hotovo: ukoly.filter((x) => x.hot).length };
}
const hotovaOblast = (s) => s.stav === "hotovo" || s.stav === "nepotreba";
// Tři distribuce (Specifikace → Odběrné místo → Distribuce)
const DISTRIBUCE = [
  { id: "ČEZ", barva: "#ea580c", bg: "#ffedd5" },
  { id: "EG.D", barva: "#0369a1", bg: "#e0f2fe" },
  { id: "PRE", barva: "#7c3aed", bg: "#ede9fe" },
];
const distribuceZ = (z) => {
  const d = String(z?.podklady?.odberne?.distribuce || "");
  return /ČEZ|CEZ/i.test(d) ? "ČEZ" : /EG\.?D|E\.?ON/i.test(d) ? "EG.D" : /PRE/i.test(d) ? "PRE" : "";
};
function DistribuceStitek({ z }) {
  const d = DISTRIBUCE.find((x) => x.id === distribuceZ(z));
  return d
    ? <span style={{ background: d.bg, color: d.barva, fontSize: 11, fontWeight: 800, borderRadius: 6, padding: "1px 6px", marginRight: 6, whiteSpace: "nowrap" }}>{d.id}</span>
    : <span title="Doplň ve Specifikaci → Odběrné místo → Distribuce" style={{ background: "#f1f5f9", color: C.org, fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "1px 6px", marginRight: 6, whiteSpace: "nowrap" }}>distribuce ?</span>;
}

function StavOblastiChip({ s }) {
  if (s.stav === "nepotreba") return <span style={{ color: C.mu, fontSize: 13 }}>{s.nereseno ? "neřešíme" : "—"}</span>;
  if (s.stav === "hotovo") return <span style={{ color: "#166534", fontWeight: 700, fontSize: 13 }}>✓ hotovo</span>;
  const barva = s.zpozdeni ? { bg: C.redBg, fg: C.red } : s.stav === "ceka" ? { bg: "#fef3c7", fg: "#92400e" } : { bg: "#e0f2fe", fg: "#075985" };
  return (
    <span title={`${s.stav === "ceka" ? "Čeká" : "Udělat"}: ${s.text}${s.ukoly?.length ? ` (hotovo ${s.hotovo}/${s.ukoly.length})` : ""}`} className="po-ell" style={{ display: "inline-block", maxWidth: "100%", background: barva.bg, color: barva.fg, fontSize: 12, fontWeight: 600, borderRadius: 7, padding: "3px 8px" }}>
      {s.zpozdeni ? "! " : s.stav === "ceka" ? "⏳ " : "☐ "}{s.text}
      {s.ukoly?.length > 1 && <span style={{ opacity: 0.7, fontWeight: 700, marginLeft: 4 }}>{s.hotovo}/{s.ukoly.length}</span>}
    </span>
  );
}

// Výběr typového projektu: karty projektů pro typ zakázky, doporučený nahoře a zeleně.
export function VyberProjektu({ z, hot, kontext, akce, onUpravit }) {
  const [rucne, setRucne] = useState(false);
  const vybrany = z.podklady?.projekt?.typovy || "";
  const dop = doporucenyProjekt(kontext);
  const seznam = typoveProjekty(z.typ);
  const serazene = dop.projekt ? [dop.projekt, ...seznam.filter((p) => p !== dop.projekt)] : seznam;
  const aktivni = projektById(vybrany) || (!vybrany ? dop.projekt : null);
  const kdy = z.podklady?.projekt?.vygenerovano;
  return (
    <div style={{ fontSize: 13, padding: "3px 0" }}>
      <div style={{ color: hot ? "#166534" : C.text, fontWeight: 600, marginBottom: 4 }}>{hot ? "✓ " : ""}Typový projekt</div>
      {!dop.projekt && <div style={{ background: "#fef3c7", color: "#92400e", borderRadius: 8, padding: "5px 8px", marginBottom: 6, fontSize: 12 }}>{dop.duvod}</div>}
      <div role="radiogroup" aria-label="Typový projekt" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {serazene.map((p) => {
          const jeDop = p === dop.projekt, jeVyb = vybrany === p.id;
          return (
            <button key={p.id} type="button" role="radio" aria-checked={jeVyb} title={p.popis}
              onClick={() => { if (!jeVyb) akce.vybratTypovyProjekt?.(z, p.id); }}
              style={{ textAlign: "left", fontFamily: "inherit", cursor: "pointer", borderRadius: 10, padding: "7px 10px",
                border: `2px solid ${jeVyb ? "#15803d" : jeDop ? "#86efac" : C.line}`, background: jeDop ? "#dcfce7" : "#fff" }}>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                <span aria-hidden="true" style={{ fontSize: 14, color: jeVyb ? "#15803d" : C.mu }}>{jeVyb ? "◉" : "○"}</span>
                <b style={{ fontSize: 13, color: C.text, flex: 1, minWidth: 160 }}>{p.id}</b>
                {jeDop && <span style={{ background: "#16a34a", color: "#fff", fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 8px" }}>✓ pro tuto zakázku</span>}
              </div>
              {jeDop && <div style={{ fontSize: 12, color: "#166534", marginTop: 2, marginLeft: 20 }}>{dop.duvod}</div>}
            </button>
          );
        })}
      </div>
      {vybrany && !projektById(vybrany) && <div style={{ marginTop: 6, fontSize: 12, color: C.sub }}>Vybráno ručně: <b>{vybrany}</b></div>}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
        {(aktivni?.sablona || aktivni?.listy) && <button type="button" style={btnS(true, "#15803d")} onClick={() => onUpravit(aktivni)}>✏️ Upravit a vygenerovat projekt</button>}
        {kdy && <span style={{ fontSize: 12, color: C.sub }}>vygenerováno {new Date(kdy).toLocaleDateString("cs-CZ")}</span>}
        <span style={{ flex: 1 }} />
        <button type="button" onClick={() => setRucne(!rucne)} style={{ background: "none", border: "none", color: C.sub, fontSize: 12, cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>jiný projekt…</button>
      </div>
      {rucne && (
        <input autoFocus aria-label="Jiný typový projekt" placeholder="napiš název projektu a Enter" defaultValue={projektById(vybrany) ? "" : vybrany}
          style={{ ...inpS, width: "100%", marginTop: 6 }}
          onKeyDown={(e) => { if (e.key === "Enter") { akce.vybratTypovyProjekt?.(z, e.currentTarget.value); setRucne(false); } }} />
      )}
    </div>
  );
}

function BackOffice({ rows, quotes = [], poznamky, zakaznik, ja, dnes, autoZ, kodZakazky, akce, domov = false }) {
  const [editor, setEditor] = useState(null); // { z, projekt }
  const o = oddeleniById.bo;
  const [tab, setTabS] = useState(() => ulozene("bo_tab", "prehled"));
  const setTab = (v) => { setTabS(v); ulozit("bo_tab", v); setOtevreno(null); };
  const [jen, setJenS] = useState(() => ulozene("odd_bo_jen", "vse"));
  const setJen = (v) => { setJenS(v); ulozit("odd_bo_jen", v); };
  const [hledat, setHledat] = useState("");
  const [otevreno, setOtevreno] = useState(null);
  const [cekajiciOtev, setCekajiciOtev] = useState(false);
  const [dist, setDist] = useState("vse");

  const poznZ = useMemo(() => {
    const m = {};
    for (const p of poznamky) (m[p.prubeh_id] ||= []).push(p);
    for (const k in m) m[k].sort(seraditPozn);
    return m;
  }, [poznamky]);

  const vse = useMemo(() => rows.filter((z) => z.stav === "otevrena" && soubezne(z)).map((z) => ({ z, st: stavOddeleni(z) })), [rows]);
  const cekajici = vse.filter(({ st }) => st.bo?.faze === CEKA);
  const kdoZ = (z, st) => st.bo?.kdo || z[o.vlastnik] || null;
  const h = bezDiakritiky(hledat.trim().toLowerCase());
  const polozky = vse.filter(({ st }) => aktivni(st.bo))
    .filter(({ z, st }) => (jen === "vse" || kdoZ(z, st) === ja)
      && (!h || bezDiakritiky(`${z.nazev} ${zakaznik(z.customer_id)?.name || ""} ${z.misto_adresa || ""} ${kodZakazky(z) || ""}`.toLowerCase()).includes(h)))
    .map(({ z, st }) => {
      const zv = pohledOdd(z, "bo");
      const auto = autoZ(zv);
      const ob = Object.fromEntries(BO_OBLASTI.map((ob) => [ob.id, stavOblasti(zv, ob, auto, st, dnes)]));
      const terminy = BO_OBLASTI.map((x) => ob[x.id]).filter((s) => !hotovaOblast(s) && s.termin).map((s) => s.termin).sort();
      return { z, st, zv, auto, ob, termin: terminy[0] || st.bo?.termin || null, hotovo: BO_OBLASTI.every((x) => hotovaOblast(ob[x.id])) };
    });
  const pocty = (id) => {
    const ks = polozky.map((p) => p.ob[id]).filter((s) => !hotovaOblast(s));
    return { celkem: ks.length, zpozdeni: ks.filter((s) => s.zpozdeni).length, ceka: ks.filter((s) => s.stav === "ceka").length };
  };
  const pripravene = polozky.filter((p) => p.hotovo);
  const poTerminu = polozky.filter((p) => !p.hotovo && p.termin && p.termin < dnes);

  const odznak = (n, bg, fg, title) => n > 0 && <span title={title} style={{ background: bg, color: fg, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "1px 7px", marginLeft: 6 }}>{n}</span>;
  const nazevRadku = (z) => {
    const c = zakaznik(z.customer_id);
    return <span className="po-ell" style={{ fontSize: 14 }}><b style={{ fontWeight: 700 }}>{z.nazev}</b>{kodZakazky(z) ? <span style={{ color: C.mu, fontSize: 12 }}> · {kodZakazky(z)}</span> : c?.name && !z.nazev?.includes(c.name) ? <span style={{ color: C.sub }}> · {c.name}</span> : null}</span>;
  };
  const tlacitkoPredat = (p) => (
    <button type="button" style={{ ...btnS(true, "#15803d") }} onClick={(e) => { e.stopPropagation(); akce.predatRealizaci?.(p.z); }}>🛠️ Předat do realizace →</button>
  );

  // Rozbalený detail zakázky: úkoly oblastí (všech nebo jedné), poznámky, historie.
  const detail = (p, oblasti) => {
    const { z, st, zv } = p;
    return (
      <div className="po-det">
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <KartaKontaktu z={z} zakaznik={zakaznik}>
            {kodZakazky(z) && <div style={{ color: C.sub }}>zakázka {kodZakazky(z)}</div>}
          </KartaKontaktu>
          {oblasti.map((ob) => {
            const s = p.ob[ob.id];
            if (s.stav === "nepotreba") return null;
            return (
              <div key={ob.id} style={{ background: "#fff", border: `1px solid ${s.zpozdeni ? C.red : C.line}`, borderRadius: 10, padding: "8px 12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, flex: 1 }}>{ob.ikona} {ob.nazev} <span style={{ color: C.mu, fontWeight: 400 }}>{s.ukoly.filter((x) => x.hot).length}/{s.ukoly.length}</span></span>
                  {s.stav !== "hotovo" && (
                    <label style={{ fontSize: 11, color: s.zpozdeni ? C.red : C.sub, display: "flex", alignItems: "center", gap: 4 }}>termín
                      <input type="date" aria-label={`Termín — ${ob.nazev}`} value={s.vlastni || ""} style={{ ...inpS, padding: "2px 4px", fontSize: 12, borderColor: s.zpozdeni ? C.red : "#cbd5e1" }}
                        onChange={(e) => akce.ulozitTerminOblasti?.(z, ob.id, ob.nazev, e.target.value)} />
                    </label>
                  )}
                </div>
                {s.ukoly.map(({ f, u, hot }) => u.typovyProjekt ? (
                  // FVE: výběr typového projektu — doporučený (podle back-upu z nabídky / specifikace) zeleně
                  <VyberProjektu key={`${f.id}.${u.id}`} z={z} hot={hot} akce={akce}
                    kontext={kontextProjektu({ zakaznik: zakaznik(z.customer_id), z, kodZakazky: kodZakazky(z), quote: quotes.find((q) => q.id === z.quote_id) || null, projektant: ja })}
                    onUpravit={(pr) => setEditor({ z, projekt: pr })} />
                ) : (
                  <label key={`${f.id}.${u.id}`} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, padding: "3px 0", color: hot ? C.sub : C.text, cursor: u.auto ? "default" : "pointer" }}>
                    <input type="checkbox" checked={hot} disabled={!!u.auto} onChange={() => akce.toggleUkol(zv, f, u)} style={{ marginTop: 3 }} />
                    <span style={{ textDecoration: hot ? "line-through" : "none" }}>{u.text}{u.auto && <span style={{ fontSize: 11, color: C.mu }}> (odškrtne se samo)</span>}</span>
                  </label>
                ))}
              </div>
            );
          })}
        </div>
        <div style={{ minWidth: 0 }}>
          <ZapisPoznamky key={z.id} idPrefix={`bo-${z.id}`} ja={ja} dnes={dnes} termin={st.bo?.termin}
            placeholder="např. žádost o připojení podána, čeká se na distributora"
            onZapsat={(d) => akce.zapsatPoznamku(z, { ...d, odd: "bo" })} />
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
            {p.hotovo ? tlacitkoPredat(p) : <span style={{ fontSize: 12, color: C.sub, alignSelf: "center" }}>Předat do realizace půjde, až budou všechny složky hotové.</span>}
            <span style={{ flex: 1 }} />
            <button type="button" style={btnS(false)} onClick={() => akce.otevrit(z.id, "bo")}>Celá zakázka ↗</button>
          </div>
          <Historie pozn={poznZ[z.id] || []} ja={ja} />
        </div>
      </div>
    );
  };
  const rozbal = (id) => ({
    role: "button", tabIndex: 0, "aria-expanded": otevreno === id,
    onClick: () => setOtevreno(otevreno === id ? null : id),
    onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOtevreno(otevreno === id ? null : id); } },
  });
  const karta = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden" };
  const hlavicka = (text, pocet, bg, fg) => (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 14px", background: bg }}>
      <b style={{ fontSize: 15, color: fg }}>{text}</b><span style={{ fontSize: 12, color: C.sub }}>{pocet} {pocet === 1 ? "zakázka" : pocet < 5 && pocet > 0 ? "zakázky" : "zakázek"}</span>
    </div>
  );
  const aktivniOblast = BO_OBLASTI.find((x) => x.id === tab);

  // Úvodní obrazovka back office: co dnes udělat, podle naléhavosti.
  if (domov) {
    const krestni = String(ja || "").split(/\s+/)[0];
    const hod = new Date().getHours();
    const pozdrav = hod < 10 ? "Dobré ráno" : hod < 18 ? "Dobrý den" : "Dobrý večer";
    const za3 = new Date(Date.parse(dnes) + 3 * 864e5).toISOString().slice(0, 10);
    // nejnaléhavější nehotová složka zakázky
    const hlavniOblast = (p) => {
      const ks = BO_OBLASTI.map((x) => ({ x, s: p.ob[x.id] })).filter(({ s }) => !hotovaOblast(s));
      return ks.find(({ s }) => s.zpozdeni) || ks.find(({ s }) => s.stav === "resit") || ks[0] || null;
    };
    const poT = (p) => !p.hotovo && ((p.termin && p.termin < dnes) || BO_OBLASTI.some((x) => p.ob[x.id].zpozdeni));
    const brzy = (p) => !p.hotovo && p.termin && p.termin >= dnes && p.termin <= za3;
    const nasRada = (p) => !p.hotovo && BO_OBLASTI.some((x) => p.ob[x.id].stav === "resit");
    const cekaSe = (p) => !p.hotovo && !nasRada(p);
    const podleTerminu = (a, b) => (a.termin || "9999").localeCompare(b.termin || "9999");
    const vidim = new Set();
    const skup = (ks) => ks.filter((p) => !vidim.has(p.z.id) && vidim.add(p.z.id)).sort(podleTerminu);
    const skupinyD = [
      ["Ve zpoždění", C.red, skup(polozky.filter(poT))],
      ["Připraveno k předání do realizace", "#15803d", skup(pripravene)],
      ["Termín do 3 dnů", C.org, skup(polozky.filter(brzy))],
      ["Na řadě jsme my", "#075985", skup(polozky.filter(nasRada))],
    ].filter(([, , ks]) => ks.length);
    const cekajiciNaNekoho = polozky.filter(cekaSe);
    const stitek = (p) => {
      if (p.hotovo) return ["vše hotovo", "#dcfce7", "#166534"];
      const t = p.termin;
      if (poT(p)) { const n = t && t < dnes ? dnuOd(t, dnes) : 0; return [n ? `${n} ${n === 1 ? "den" : n < 5 ? "dny" : "dní"} po termínu` : "po termínu", C.redBg, C.red]; }
      if (t && t <= za3) return [t === dnes ? "dnes" : `do ${fmtDen(t)}`, C.orgBg, C.org];
      return [t ? `termín ${fmtDen(t)}` : "bez termínu", "#e0f2fe", "#075985"];
    };
    const prejit = (slozka) => (akce.prejitNaOddeleni ? akce.prejitNaOddeleni("bo", slozka) : setTab(slozka));
    const kpi = [
      ["Ve zpoždění", polozky.filter(poT).length, "složka nebo zakázka po termínu", "prehled", C.red],
      ["K předání do realizace", pripravene.length, "všechny složky hotové", "prehled", "#166534"],
      ["Termín do 3 dnů", polozky.filter(brzy).length, "hlídat, ať nesklouzne", "prehled", C.org],
      ["Čeká se na někoho", cekajiciNaNekoho.length, "distributor, záloha, projektant…", "prehled", "#92400e"],
    ];
    const pocetDnes = skupinyD.slice(0, 3).reduce((n, [, , ks]) => n + ks.length, 0);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, textAlign: "left" }}>
        <style>{CSS}</style>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 260px" }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: C.text }}>{pozdrav}{krestni ? `, ${krestni}` : ""}</div>
            <div style={{ fontSize: 14, color: C.sub }}>{pocetDnes ? `Back office: ${pocetDnes}× potřeba řešit hned — nahoře to, co hoří nejvíc.` : "Nic nehoří. Můžeš posunout rozpracované zakázky."}</div>
          </div>
          <div role="group" aria-label="Čí zakázky" style={{ display: "flex", gap: 6 }}>
            <button type="button" style={chip(jen === "moje", o.barva)} aria-pressed={jen === "moje"} onClick={() => setJen("moje")}>Moje</button>
            <button type="button" style={chip(jen === "vse", o.barva)} aria-pressed={jen === "vse"} onClick={() => setJen("vse")}>Všechny</button>
          </div>
        </div>
        <div className="po-kpi po-kpi4" aria-label="Přehled back office">
          {kpi.map(([l, n, pod, slozka, barva]) => (
            <button key={l} type="button" className="po-kpi-b" onClick={() => prejit(slozka)} title="Otevřít back office">
              <span className="po-kpi-t">{l}</span>
              <span className="po-kpi-n" style={{ color: n ? barva : C.text }}>{n}</span>
              <span className="po-kpi-s">{pod}</span>
            </button>
          ))}
        </div>
        <div className="po-domov">
          <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden" }}>
            <div style={{ padding: "12px 16px", borderBottom: `1px solid ${C.line}`, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <b style={{ fontSize: 15 }}>Co udělat dnes</b><span style={{ fontSize: 12, color: C.sub }}>seřazeno podle naléhavosti · klik na řádek rozbalí úkoly</span>
            </div>
            {!skupinyD.length && <div style={{ padding: 20, color: C.sub, fontSize: 14 }}>Hotovo — nic po termínu, nic k předání. 👍</div>}
            {skupinyD.map(([nadpis, barva, ks]) => (
              <div key={nadpis}>
                <div className="po-pas" style={{ color: barva }}>{nadpis} ({ks.length})</div>
                {ks.map((p) => {
                  const c = zakaznik(p.z.customer_id);
                  const h = hlavniOblast(p);
                  const [st, stBg, stC] = stitek(p);
                  const kdo = kdoZ(p.z, p.st);
                  return (
                    <div key={p.z.id}>
                      <div className="po-dr" {...rozbal(p.z.id)} style={{ background: otevreno === p.z.id ? C.bg : undefined }}>
                        <span style={{ minWidth: 0 }}>
                          <b style={{ display: "block", overflowWrap: "anywhere" }}>{[p.z.nazev || c?.name, kodZakazky(p.z)].filter(Boolean).join(" · ")}</b>
                          <span style={{ display: "block", fontSize: 12.5, color: C.sub, overflowWrap: "anywhere" }}>
                            {[h ? `${h.x.ikona} ${h.x.nazev}: ${h.s.text}` : "všechny složky hotové", jen === "vse" && kdo ? kdo : ""].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span style={{ background: stBg, color: stC, fontWeight: 700, fontSize: 12, borderRadius: 7, padding: "2px 8px", whiteSpace: "nowrap" }}>{st}</span>
                        {p.hotovo
                          ? <span className="po-dr-tl">{tlacitkoPredat(p)}</span>
                          : <button type="button" className="po-dr-tl" style={btnS(true, o.barva)} onClick={(e) => { e.stopPropagation(); akce.otevrit(p.z.id, "bo"); }}>Otevřít ↗</button>}
                      </div>
                      {otevreno === p.z.id && detail(p, BO_OBLASTI)}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 16px" }}>
              <b style={{ fontSize: 15 }}>Složky</b>
              {BO_OBLASTI.map((x) => {
                const pc = pocty(x.id);
                return (
                  <button key={x.id} type="button" onClick={() => prejit(x.id)} aria-label={`Otevřít složku ${x.nazev}`}
                    style={{ all: "unset", boxSizing: "border-box", width: "100%", cursor: "pointer", display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0", borderBottom: "1px solid #f1f5f9", fontSize: 14 }}>
                    <span>{x.ikona} {x.nazev}</span>
                    <span style={{ display: "flex", alignItems: "center" }}>
                      <b style={{ fontVariantNumeric: "tabular-nums", color: pc.celkem ? C.text : "#166534" }}>{pc.celkem || "✓"}</b>
                      {odznak(pc.zpozdeni, C.redBg, C.red, "ve zpoždění")}{odznak(pc.ceka, "#fef3c7", "#92400e", "čeká se")}
                    </span>
                  </button>
                );
              })}
              <div style={{ fontSize: 12, color: C.sub, marginTop: 8 }}>číslo = rozpracované · <b style={{ color: C.red }}>červeně</b> po termínu · <b style={{ color: "#92400e" }}>žlutě</b> čeká se</div>
            </div>
            {cekajiciNaNekoho.length > 0 && (
              <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 16px" }}>
                <b style={{ fontSize: 15 }}>⏳ Čeká se na někoho ({cekajiciNaNekoho.length})</b>
                {cekajiciNaNekoho.slice(0, 6).map((p) => {
                  const h = hlavniOblast(p);
                  return (
                    <button key={p.z.id} type="button" onClick={() => akce.otevrit(p.z.id, "bo")}
                      style={{ all: "unset", boxSizing: "border-box", width: "100%", cursor: "pointer", display: "block", padding: "7px 0", borderBottom: "1px solid #f1f5f9", fontSize: 13.5 }}>
                      <b style={{ display: "block", overflowWrap: "anywhere" }}>{p.z.nazev}</b>
                      <span style={{ color: "#92400e", fontSize: 12.5 }}>{h ? h.s.text : ""}</span>
                    </button>
                  );
                })}
                {cekajiciNaNekoho.length > 6 && <div style={{ fontSize: 12, color: C.sub, marginTop: 6 }}>a dalších {cekajiciNaNekoho.length - 6}</div>}
              </div>
            )}
            <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 16px" }}>
              <b style={{ fontSize: 15 }}>Rychle</b>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                <button type="button" style={btnS(false)} onClick={() => prejit("prehled")}>Celý back office</button>
              </div>
            </div>
          </div>
        </div>
        {editor && (
          <EditorProjektu projekt={editor.projekt} z={editor.z} zakaznik={zakaznik(editor.z.customer_id)} kodZakazky={kodZakazky(editor.z)}
            quote={quotes.find((q) => q.id === editor.z.quote_id) || null} ja={ja}
            onUlozit={(hodnoty) => akce.ulozitProjekt?.(editor.z, editor.projekt.id, hodnoty)}
            onZavrit={() => setEditor(null)} />
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, textAlign: "left" }}>
      <style>{CSS}</style>

      {/* Hlavní rozdělení: Přehled · Distribuce · Materiál · Fakturace */}
      <div role="tablist" aria-label="Back office" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 8 }}>
        {[{ id: "prehled", nazev: "Přehled", ikona: "📋" }, ...BO_OBLASTI].map((t) => {
          const vyb = tab === t.id;
          const p = t.id === "prehled" ? null : pocty(t.id);
          return (
            <button key={t.id} type="button" role="tab" aria-selected={vyb} onClick={() => setTab(t.id)}
              style={{ textAlign: "left", border: `2px solid ${vyb ? o.barva : C.line}`, background: vyb ? o.svetla : "#fff", borderRadius: 12, padding: "10px 12px", cursor: "pointer", fontFamily: "inherit" }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: vyb ? o.tmava : C.text }}>{t.ikona} {t.nazev}</div>
              <div style={{ fontSize: 12, color: C.sub, marginTop: 2 }}>
                {t.id === "prehled"
                  ? <>{polozky.length} zakázek{odznak(poTerminu.length, C.redBg, C.red, "po termínu")}{pripravene.length > 0 && <span style={{ color: "#166534", fontWeight: 700 }}> · {pripravene.length} k předání</span>}</>
                  : <>{p.celkem ? `${p.celkem} rozpracovaných` : "vše hotovo"}{odznak(p.zpozdeni, C.redBg, C.red, "ve zpoždění")}{odznak(p.ceka, "#fef3c7", "#92400e", "čeká se")}</>}
              </div>
            </button>
          );
        })}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" style={chip(jen === "vse", o.barva)} onClick={() => setJen("vse")}>Všechny</button>
        <button type="button" style={chip(jen === "moje", o.barva)} onClick={() => setJen("moje")}>Moje</button>
        <span style={{ fontSize: 12, color: C.sub, display: "flex", gap: 10, flexWrap: "wrap" }} aria-label="Legenda">
          <span><b style={{ color: "#166534" }}>✓</b> hotovo</span><span><b style={{ color: "#075985" }}>☐</b> další krok k udělání</span>
          <span><b style={{ color: "#92400e" }}>⏳</b> čeká na někoho</span><span><b style={{ color: C.red }}>!</b> po termínu</span><span>— netýká se</span>
        </span>
        <span style={{ flex: 1 }} />
        <input type="search" aria-label="Hledat zakázku" placeholder="Hledat…" value={hledat} onChange={(e) => setHledat(e.target.value)} style={{ ...inpS, width: 190 }} />
      </div>

      {!polozky.length && <div style={{ ...karta, padding: 24, color: C.sub, fontSize: 14 }}>Nic k řešení{jen === "moje" ? " u tebe" : ""}{hledat ? " pro hledaný text" : ""}.</div>}

      {/* PŘEHLED: všechny zakázky a stav tří oblastí vedle sebe */}
      {tab === "prehled" && polozky.length > 0 && (
        <div style={karta}>
          <div className="po-g po-th" style={{ gridTemplateColumns: "minmax(0,1.5fr) repeat(5, minmax(0,1fr)) 40px 100px" }}>
            <span>Zakázka</span>{BO_OBLASTI.map((x) => <span key={x.id}>{x.ikona} {x.nazev}</span>)}<span>Kdo</span><span>Termín</span>
          </div>
          {[...polozky].sort((a, b) => Number(b.hotovo) - Number(a.hotovo) || (a.termin || "9999").localeCompare(b.termin || "9999")).map((p) => (
            <div key={p.z.id}>
              <div className="po-g po-r" {...rozbal(p.z.id)} style={{ gridTemplateColumns: "minmax(0,1.5fr) repeat(5, minmax(0,1fr)) 40px 100px", boxShadow: pruhTerminu(p.termin, dnes), background: otevreno === p.z.id ? C.bg : undefined }}>
                <span style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>{nazevRadku(p.z)}{p.hotovo && <span>{tlacitkoPredat(p)}</span>}</span>
                {BO_OBLASTI.map((x) => (
                  <span key={x.id} style={{ minWidth: 0, display: "flex", alignItems: "center" }}>
                    {x.id === "distribuce" && !p.ob[x.id].nereseno && p.ob[x.id].stav !== "nepotreba" && <DistribuceStitek z={p.z} />}
                    <span style={{ minWidth: 0 }}><StavOblastiChip s={p.ob[x.id]} /></span>
                  </span>
                ))}
                <span title={kdoZ(p.z, p.st) || ""} style={{ fontSize: 12, fontWeight: 700, color: kdoZ(p.z, p.st) === ja ? o.barva : C.sub }}>{kdoZ(p.z, p.st) ? inicialy(kdoZ(p.z, p.st)) : "—"}</span>
                <span><Termin iso={p.termin} dnes={dnes} /></span>
              </div>
              {otevreno === p.z.id && detail(p, BO_OBLASTI)}
            </div>
          ))}
        </div>
      )}

      {/* SLOŽKA: jen nehotové zakázky oblasti — ve zpoždění · k řešení · čeká se */}
      {aktivniOblast && polozky.length > 0 && (() => {
        const id = aktivniOblast.id;
        const vsechnyNehotove = polozky.filter((p) => !hotovaOblast(p.ob[id]));
        const jeDist = id === "distribuce";
        const nehotove = jeDist && dist !== "vse" ? vsechnyNehotove.filter((p) => distribuceZ(p.z) === dist) : vsechnyNehotove;
        const distFiltr = jeDist && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: 12, color: C.sub, fontWeight: 700 }}>Distributor:</span>
            {[{ id: "vse", nazev: "Všichni" }, ...DISTRIBUCE.map((d) => ({ ...d, nazev: d.id })), { id: "", nazev: "Nezadáno" }].map((d) => {
              const n = d.id === "vse" ? vsechnyNehotove.length : vsechnyNehotove.filter((p) => distribuceZ(p.z) === d.id).length;
              if (d.id === "" && !n) return null;
              return <button key={d.id || "nic"} type="button" style={chip(dist === d.id, d.barva || o.barva)} onClick={() => setDist(d.id)}>{d.nazev} ({n})</button>;
            })}
          </div>
        );
        const skupiny = [
          ["! Ve zpoždění", nehotove.filter((p) => p.ob[id].zpozdeni), C.redBg, C.red],
          ["K řešení", nehotove.filter((p) => !p.ob[id].zpozdeni && p.ob[id].stav === "resit"), "#e0f2fe", "#075985"],
          ["⏳ Čeká se", nehotove.filter((p) => !p.ob[id].zpozdeni && p.ob[id].stav === "ceka"), "#fef3c7", "#92400e"],
        ].filter(([, ks]) => ks.length);
        const hotove = polozky.filter((p) => p.ob[id].stav === "hotovo").length;
        return <>
          {distFiltr}
          {!skupiny.length &&<div style={{ ...karta, padding: 20, color: "#166534", fontWeight: 700, fontSize: 14 }}>✓ {aktivniOblast.nazev}: všechno hotovo.</div>}
          {skupiny.map(([nazev, ks, bg, fg]) => (
            <div key={nazev} style={karta}>
              {hlavicka(nazev, ks.length, bg, fg)}
              <div className="po-g po-th" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1.8fr) 60px 40px 100px" }}><span>Zakázka</span><span>Co je na řadě</span><span>Hotovo</span><span>Kdo</span><span>Termín</span></div>
              {ks.map((p) => {
                const s = p.ob[id];
                return (
                  <div key={p.z.id}>
                    <div className="po-g po-r" {...rozbal(p.z.id)} style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1.8fr) 60px 40px 100px", background: otevreno === p.z.id ? C.bg : undefined }}>
                      {nazevRadku(p.z)}
                      <span className="po-ell" style={{ fontSize: 14, color: s.stav === "ceka" ? "#92400e" : C.text }}>{jeDist && <DistribuceStitek z={p.z} />}{s.text}</span>
                      <span style={{ fontSize: 12, color: C.sub }}>{s.hotovo}/{s.ukoly.length}</span>
                      <span title={kdoZ(p.z, p.st) || ""} style={{ fontSize: 12, fontWeight: 700, color: kdoZ(p.z, p.st) === ja ? o.barva : C.sub }}>{kdoZ(p.z, p.st) ? inicialy(kdoZ(p.z, p.st)) : "—"}</span>
                      <span><Termin iso={s.termin} dnes={dnes} prazdne="—" /></span>
                    </div>
                    {otevreno === p.z.id && detail(p, [aktivniOblast])}
                  </div>
                );
              })}
            </div>
          ))}
          {hotove > 0 && <div style={{ fontSize: 13, color: C.sub }}>✓ {aktivniOblast.nazev} hotová u {hotove} {hotove === 1 ? "zakázky" : "zakázek"} — jsou v Přehledu.</div>}
        </>;
      })()}

      {tab === "prehled" && cekajici.length > 0 && (
        <div style={{ ...karta, padding: "10px 14px", fontSize: 13, overflow: "visible" }}>
          <button type="button" onClick={() => setCekajiciOtev(!cekajiciOtev)} aria-expanded={cekajiciOtev} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 13, color: C.sub, fontWeight: 700 }}>
            {cekajiciOtev ? "▾" : "▸"} Předáno do realizace · čeká na dokončení ({cekajici.length})
          </button>
          {cekajiciOtev && <div style={{ marginTop: 6, display: "flex", gap: 6, flexWrap: "wrap" }}>
            {cekajici.map(({ z }) => <button key={z.id} type="button" style={btnS(false)} onClick={() => akce.otevrit(z.id, "bo")}>{z.nazev}</button>)}
          </div>}
        </div>
      )}

      {editor && (
        <EditorProjektu projekt={editor.projekt} z={editor.z} zakaznik={zakaznik(editor.z.customer_id)} kodZakazky={kodZakazky(editor.z)}
          quote={quotes.find((q) => q.id === editor.z.quote_id) || null} ja={ja}
          onUlozit={(hodnoty) => akce.ulozitProjekt?.(editor.z, editor.projekt.id, hodnoty)}
          onZavrit={() => setEditor(null)} />
      )}
    </div>
  );
}

export function PohledOddeleni(props) {
  if (props.odd === "bo") return <BackOffice {...props} />;
  return <PohledOddeleniRe {...props} />;
}

function PohledOddeleniRe({ odd, rows, poznamky, zakaznik, ja, dnes, autoZ, calendarEvents = [], kodZakazky, akce }) {
  const o = oddeleniById[odd];
  const [jen, setJenS] = useState(() => ulozene(`odd_${odd}_jen`, "vse"));
  const setJen = (v) => { setJenS(v); ulozit(`odd_${odd}_jen`, v); };
  const [hledat, setHledat] = useState("");
  const [otevreno, setOtevreno] = useState(null);
  const [cekajiciOtev, setCekajiciOtev] = useState(false);

  const poznZ = useMemo(() => {
    const m = {};
    for (const p of poznamky) (m[p.prubeh_id] ||= []).push(p);
    for (const k in m) m[k].sort(seraditPozn);
    return m;
  }, [poznamky]);

  const vse = useMemo(() => rows.filter((z) => z.stav === "otevrena" && soubezne(z)).map((z) => ({ z, st: stavOddeleni(z) })), [rows]);
  const moje = vse.filter(({ st }) => aktivni(st[odd]));
  const cekajici = odd === "bo" ? vse.filter(({ st }) => st.bo?.faze === CEKA) : [];
  const kdoZ = (z, st) => st[odd]?.kdo || z[o.vlastnik] || null;
  const h = bezDiakritiky(hledat.trim().toLowerCase());
  const filtr = ({ z, st }) => (jen === "vse" || kdoZ(z, st) === ja)
    && (!h || bezDiakritiky(`${z.nazev} ${zakaznik(z.customer_id)?.name || ""} ${z.misto_adresa || ""} ${kodZakazky(z) || ""}`.toLowerCase()).includes(h));
  const vybrane = moje.filter(filtr);
  const skupiny = FAZE.filter((f) => vybrane.some(({ st }) => st[odd].faze === f.id))
    .map((f) => ({ f, ks: vybrane.filter(({ st }) => st[odd].faze === f.id).sort((a, b) => (a.st[odd].termin || "9999").localeCompare(b.st[odd].termin || "9999")) }));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, textAlign: "left" }}>
      <style>{CSS}</style>
      {odd === "re" && <TydenRealizace zakazky={moje.map((x) => x.z)} calendarEvents={calendarEvents} dnes={dnes} onOtevrit={(id) => setOtevreno(id)} onNaplanovat={akce.naplanovat ? (z, den) => akce.naplanovat(z, den) : null} />}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" style={chip(jen === "vse", o.barva)} onClick={() => setJen("vse")}>Všechny ({moje.length})</button>
        <button type="button" style={chip(jen === "moje", o.barva)} onClick={() => setJen("moje")}>Moje ({moje.filter(({ z, st }) => kdoZ(z, st) === ja).length})</button>
        <span style={{ fontSize: 12, color: C.sub }}>{moje.filter(({ st }) => st[odd].termin && st[odd].termin < dnes).length} po termínu</span>
        <span style={{ flex: 1 }} />
        <input type="search" aria-label="Hledat zakázku" placeholder="Hledat…" value={hledat} onChange={(e) => setHledat(e.target.value)} style={{ ...inpS, width: 190 }} />
      </div>

      {!skupiny.length && <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 24, color: C.sub, fontSize: 14 }}>Nic k řešení{jen === "moje" ? " u tebe" : ""}{hledat ? " pro hledaný text" : ""}.</div>}

      {skupiny.map(({ f, ks }) => (
        <div key={f.id} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 14px", background: o.svetla, flexWrap: "wrap" }}>
            <b style={{ fontSize: 15, color: o.tmava }}>{f.sekce === "uz" ? "Uzavření · " : ""}{f.nazev}</b>
            <span style={{ fontSize: 12, color: C.sub }}>{ks.length} {ks.length === 1 ? "zakázka" : ks.length < 5 ? "zakázky" : "zakázek"}</span>
            <span style={{ flex: 1 }} />
            {ks.filter(({ st }) => st[odd].termin && st[odd].termin < dnes).length > 0 && <span style={{ background: C.redBg, color: C.red, fontWeight: 700, fontSize: 12, borderRadius: 7, padding: "2px 8px" }}>! {ks.filter(({ st }) => st[odd].termin && st[odd].termin < dnes).length} po termínu</span>}
            {ks.filter(({ st }) => st[odd].termin === dnes).length > 0 && <span style={{ background: C.orgBg, color: C.org, fontWeight: 700, fontSize: 12, borderRadius: 7, padding: "2px 8px" }}>{ks.filter(({ st }) => st[odd].termin === dnes).length} dnes</span>}
          </div>
          <div className="po-g po-od po-th"><span>Zakázka</span><span>Typ</span><span>Co je na řadě</span><span>Kdo</span><span>Poslední poznámka</span><span>Termín</span></div>
          {ks.map(({ z, st }) => {
            const zv = pohledOdd(z, odd);
            const auto = autoZ(zv);
            const ukoly = ukolyPro(f, zv);
            const hotovo = ukoly.filter((u) => ukolHotovy(zv, f, u, auto)).length;
            const dalsi = ukoly.find((u) => !ukolHotovy(zv, f, u, auto));
            const pz = (poznZ[z.id] || []).filter((p) => !p.system);
            const kdo = kdoZ(z, st);
            const otev = otevreno === z.id;
            const ter = st[odd].termin || null;
            const c = zakaznik(z.customer_id);
            return (
              <div key={z.id}>
                <div className="po-g po-od po-r" role="button" tabIndex={0} aria-expanded={otev}
                  onClick={() => setOtevreno(otev ? null : z.id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOtevreno(otev ? null : z.id); } }}
                  style={{ boxShadow: pruhTerminu(ter, dnes), background: otev ? C.bg : undefined }}>
                  <span className="po-ell"><b style={{ fontWeight: 700 }}>{z.nazev}</b>{kodZakazky(z) ? <span style={{ color: C.mu, fontSize: 12 }}> · {kodZakazky(z)}</span> : c?.name && !z.nazev?.includes(c.name) ? <span style={{ color: C.sub }}> · {c.name}</span> : null}</span>
                  <span style={{ color: z.typ ? C.sub : C.org, fontSize: 12, fontWeight: z.typ ? 400 : 700 }}>{z.typ || "⚠ typ"}</span>
                  <span className="po-ell">{dalsi ? dalsi.text : <span style={{ color: "#166534", fontWeight: 700 }}>✓ hotovo — posunout dál</span>}{ukoly.length > 1 && <span style={{ fontSize: 11, color: C.mu, marginLeft: 6 }}>{hotovo}/{ukoly.length}</span>}</span>
                  <span title={kdo || ""} style={{ fontSize: 12, fontWeight: 700, color: kdo === ja ? o.barva : C.sub }}>{kdo ? inicialy(kdo) : "—"}</span>
                  <span className="po-ell">{pz[0] ? <Poznamka p={pz[0]} ja={ja} /> : <span style={{ color: C.mu }}>bez poznámky</span>}{pz.length > 1 && <span style={{ fontSize: 11, color: C.mu, marginLeft: 6 }}>+{pz.length - 1}</span>}</span>
                  <span><Termin iso={ter} dnes={dnes} /></span>
                </div>
                {otev && (
                  <div className="po-det">
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <KartaKontaktu z={z} zakaznik={zakaznik}>
                        {kodZakazky(z) && <div style={{ color: C.sub }}>zakázka {kodZakazky(z)}</div>}
                      </KartaKontaktu>
                      {odd === "re" && (() => {
                        const akcePlan = calendarEvents.filter((e) => (e.prubeh_id === z.id || (z.contract_id && e.contract_id === z.contract_id)) && e.date >= dnes).sort((a, b) => a.date.localeCompare(b.date));
                        const dnyPlan = [...new Set(akcePlan.map((e) => e.date))];
                        return (
                          <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, fontSize: 13 }}>
                            <div style={{ fontWeight: 700, marginBottom: 4 }}>Naplánováno</div>
                            {dnyPlan.length ? dnyPlan.slice(0, 6).map((d) => <div key={d}>{sDnem(d)} — {[...new Set(akcePlan.filter((e) => e.date === d).map((e) => e.employee_name).filter(Boolean))].join(", ")}</div>)
                              : <div style={{ color: C.org }}>zatím nic</div>}
                            <button type="button" style={{ ...btnS(true, o.barva), marginTop: 8 }} onClick={() => akce.naplanovat(z)}>📅 Naplánovat</button>
                          </div>
                        );
                      })()}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <ZapisPoznamky key={z.id} idPrefix={`po-${z.id}`} ja={ja} dnes={dnes} termin={ter}
                        placeholder={odd === "bo" ? "např. žádost o připojení podána, čeká se na distributora" : "např. montáž hotová, chybí 2 m kabelu"}
                        onZapsat={(d) => akce.zapsatPoznamku(z, { ...d, odd })} />
                      <div style={{ marginTop: 10, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: "8px 12px" }}>
                        <div style={{ fontSize: 12, color: C.sub, fontWeight: 700, marginBottom: 4 }}>{nazevFaze(f, z.typ)} — úkoly</div>
                        {ukoly.map((u) => {
                          const hot = ukolHotovy(zv, f, u, auto);
                          return (
                            <label key={u.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, padding: "3px 0", color: hot ? C.sub : C.text, cursor: u.auto ? "default" : "pointer" }}>
                              <input type="checkbox" checked={hot} disabled={!!u.auto} onChange={() => akce.toggleUkol(zv, f, u)} />
                              <span style={{ textDecoration: hot ? "line-through" : "none" }}>{u.text}</span>
                              {u.auto && <span style={{ fontSize: 11, color: C.mu }}>(odškrtne se samo)</span>}
                            </label>
                          );
                        })}
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                        <button type="button" style={btnS(!dalsi, o.barva)} onClick={() => akce.posunOdd(z, odd)}>Hotovo → další krok</button>
                        <span style={{ flex: 1 }} />
                        <button type="button" style={btnS(false)} onClick={() => akce.otevrit(z.id, odd)}>Celá zakázka ↗</button>
                      </div>
                      <Historie pozn={poznZ[z.id] || []} ja={ja} />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}

      {cekajici.length > 0 && (
        <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "10px 14px", fontSize: 13 }}>
          <button type="button" onClick={() => setCekajiciOtev(!cekajiciOtev)} aria-expanded={cekajiciOtev} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 13, color: C.sub, fontWeight: 700 }}>
            {cekajiciOtev ? "▾" : "▸"} Příprava hotová · čeká na dokončení realizace ({cekajici.length})
          </button>
          {cekajiciOtev && <div style={{ marginTop: 6, display: "flex", gap: 6, flexWrap: "wrap" }}>
            {cekajici.map(({ z }) => <button key={z.id} type="button" style={btnS(false)} onClick={() => akce.otevrit(z.id, "bo")}>{z.nazev}</button>)}
          </div>}
        </div>
      )}
    </div>
  );
}

// Hodinová sazba zakázky (Kč/h bez DPH) — pro práci i hodiny jízdy.
// Prázdná = platí standardní sazba zákazníka (customers.hodinova_sazba).
function SazbaZakazky({ contractId, sazbaZakaznika }) {
  const [hodnota, setHodnota] = useState("");
  const [ulozeno, setUlozeno] = useState(null);
  const [stav, setStav] = useState("");
  useEffect(() => {
    let zrus = false;
    supabase.from("contracts").select("hodinova_sazba").eq("id", contractId).single().then(({ data }) => {
      if (zrus) return;
      const v = data?.hodinova_sazba ?? null;
      setUlozeno(v); setHodnota(v == null ? "" : String(v));
    });
    return () => { zrus = true; };
  }, [contractId]);
  const ulozit = async () => {
    const t = hodnota.replace(",", ".").trim();
    if (t !== "" && isNaN(Number(t))) { setStav("Zadej číslo"); return; }
    const v = t === "" ? null : Number(t);
    if (v === ulozeno) return;
    setStav("Ukládám…");
    const { error } = await supabase.from("contracts").update({ hodinova_sazba: v }).eq("id", contractId);
    if (error) { setStav("Chyba: " + error.message); return; }
    setUlozeno(v); setStav("Uloženo");
    setTimeout(() => setStav(""), 2000);
  };
  const vychozi = sazbaZakaznika != null && sazbaZakaznika !== "" ? `${sazbaZakaznika} Kč/h (sazba zákazníka)` : "bez sazby";
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "7px 0", borderBottom: "1px solid #f1f5f9", fontSize: 14 }}>
      <label htmlFor={`sazba-${contractId}`} style={{ color: "#64748b" }}>Hodinová sazba zakázky</label>
      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <input id={`sazba-${contractId}`} inputMode="decimal" value={hodnota} placeholder={vychozi}
          onChange={(e) => setHodnota(e.target.value)} onBlur={ulozit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          style={{ width: 150, padding: "6px 8px", border: "1px solid #cbd5e1", borderRadius: 8, fontSize: 14, textAlign: "right" }} />
        <span style={{ color: "#64748b", fontSize: 12 }}>Kč/h</span>
        {stav && <span style={{ fontSize: 12, color: stav.startsWith("Chyba") || stav === "Zadej číslo" ? "#b91c1c" : "#15803d" }}>{stav}</span>}
      </span>
    </div>
  );
}
