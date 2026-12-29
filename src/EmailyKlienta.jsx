// E-maily klienta: přijaté i odeslané zprávy z firemní Pošty (tabulka posta_zpravy),
// které přišly z adresy klienta nebo na ni odešly. Klik na zprávu ji rozbalí.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase.js";
import { TeloZpravy } from "./Posta.jsx";

const SLOUPCE = "id, slozka, od_email, od_jmeno, komu, kopie, predmet, datum, nahled, prilohy, customer_id";
const maly = (s) => String(s || "").trim().toLowerCase();
const platny = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const fmtDatum = (iso) => (iso ? new Date(iso).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const adresy = (a) => (a || []).map((x) => x.jmeno || x.email).join(", ");

export default function EmailyKlienta({ customer, emaily = [], onOtevritVPoste, onNapsat, nadpis = true }) {
  const seznam = useMemo(() => [...new Set([customer?.email, customer?.email_contact, ...emaily].map(maly).filter(platny))], [customer?.email, customer?.email_contact, emaily]);
  const klic = seznam.join(",");
  const cid = customer?.id ?? null;
  const [stav, setStav] = useState({ klic: null, zpravy: null, chyba: null });
  const [filtr, setFiltr] = useState("vse");
  const [otevrena, setOtevrena] = useState(null); // { id, detail }

  useEffect(() => {
    let zruseno = false;
    const k = `${cid}|${klic}`;
    if (!klic && !cid) return;
    const q = () => supabase.from("posta_zpravy").select(SLOUPCE).eq("smazano", false).order("datum", { ascending: false }).limit(100);
    // jsonb: pole objektů musí jít jako JSON text, jinak knihovna pošle „[object Object]“
    const vPoli = (sloupec, e) => q().contains(sloupec, JSON.stringify([{ email: e }]));
    const dotazy = [
      ...(cid ? [q().eq("customer_id", cid)] : []),
      ...klic.split(",").filter(Boolean).flatMap((e) => [q().ilike("od_email", e), vPoli("komu", e), vPoli("kopie", e)]),
    ];
    Promise.all(dotazy).then((vysl) => {
      if (zruseno) return;
      const chyba = vysl.find((r) => r.error)?.error;
      const adr = new Set(klic.split(",").filter(Boolean));
      const mapa = new Map();
      for (const r of vysl) for (const z of r.data || []) {
        if (z.slozka !== "prijate" && z.slozka !== "odeslane") continue;
        const sedi = (cid && z.customer_id === cid && z.slozka === "prijate") || adr.has(maly(z.od_email))
          || [...(z.komu || []), ...(z.kopie || [])].some((x) => adr.has(maly(x?.email)));
        if (sedi) mapa.set(z.id, z);
      }
      const zpravy = [...mapa.values()].sort((a, b) => String(b.datum).localeCompare(String(a.datum)));
      setStav({ klic: k, zpravy, chyba: chyba?.message || null });
    });
    return () => { zruseno = true; };
  }, [cid, klic]);

  const otevrit = async (z) => {
    if (otevrena?.id === z.id) { setOtevrena(null); return; }
    setOtevrena({ id: z.id, detail: null });
    const { data } = await supabase.from("posta_zpravy").select("*").eq("id", z.id).single();
    setOtevrena((o) => (o?.id === z.id ? { id: z.id, detail: data || { ...z, text: z.nahled } } : o));
  };

  const nic = !klic && !cid;
  const vse = nic ? [] : stav.klic === `${cid}|${klic}` ? stav.zpravy : null;
  const prijate = (vse || []).filter((z) => z.slozka === "prijate").length;
  const zobraz = (vse || []).filter((z) => filtr === "vse" || (filtr === "prijate" ? z.slozka === "prijate" : z.slozka === "odeslane"));
  const chip = (id, text) => (
    <button key={id} type="button" aria-pressed={filtr === id} onClick={() => setFiltr(id)}
      style={{ border: `1px solid ${filtr === id ? "#0369a1" : "#cbd5e1"}`, background: filtr === id ? "#e0f2fe" : "#fff", color: filtr === id ? "#075985" : "#334155", borderRadius: 999, padding: "4px 11px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{text}</button>
  );

  return (
    <div className="emaily-klienta" style={{ textAlign: "left" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        {nadpis && <b style={{ fontSize: 14 }}>✉️ E-maily{vse ? ` (${vse.length})` : ""}</b>}
        {vse && vse.length > 0 && <div role="group" aria-label="Které e-maily" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {chip("vse", `Vše ${vse.length}`)}{chip("prijate", `Přijaté ${prijate}`)}{chip("odeslane", `Odeslané ${vse.length - prijate}`)}
        </div>}
        <span style={{ flex: 1 }} />
        {onNapsat && seznam[0] && <button type="button" onClick={() => onNapsat(seznam[0])}
          style={{ background: "#0369a1", color: "#fff", border: "none", borderRadius: 8, padding: "6px 12px", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>✉ Napsat e-mail</button>}
      </div>
      {seznam.length > 0 && <div style={{ fontSize: 12, color: "#64748b", marginBottom: 6, overflowWrap: "anywhere" }}>adresa: {seznam.join(", ")}</div>}
      {!nic && stav.chyba && vse?.length > 0 && <div role="alert" style={{ fontSize: 13, color: "#b91c1c", marginBottom: 6 }}>Část e-mailů se nepodařilo načíst: {stav.chyba}</div>}
      {vse === null ? <div style={{ fontSize: 13, color: "#64748b" }}>Načítám e-maily…</div>
        : !nic && stav.chyba && !vse.length ? <div style={{ fontSize: 13, color: "#b91c1c" }}>E-maily se nepodařilo načíst: {stav.chyba}</div>
          : !seznam.length && !vse.length ? <div style={{ fontSize: 13, color: "#64748b" }}>Zákazník nemá vyplněný e-mail — doplň ho a e-maily se tu ukážou.</div>
            : !vse.length ? <div style={{ fontSize: 13, color: "#64748b" }}>V Poště zatím není žádný e-mail s touto adresou.</div>
              : (
                <div style={{ border: "1px solid #e2e8f0", borderRadius: 10, overflow: "hidden", background: "#fff" }}>
                  {zobraz.map((z) => {
                    const ven = z.slozka === "odeslane";
                    const otev = otevrena?.id === z.id;
                    return (
                      <div key={z.id} style={{ borderTop: "1px solid #f1f5f9" }}>
                        <div role="button" tabIndex={0} aria-expanded={otev} className="emaily-radek" onClick={() => otevrit(z)}
                          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); otevrit(z); } }}
                          style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", gap: 10, alignItems: "start", padding: "9px 12px", cursor: "pointer", background: otev ? "#f8fafc" : undefined }}>
                          <span title={ven ? "Odeslaný" : "Přijatý"} style={{ fontSize: 11.5, fontWeight: 800, borderRadius: 6, padding: "2px 6px", whiteSpace: "nowrap", background: ven ? "#e0f2fe" : "#dcfce7", color: ven ? "#075985" : "#166534" }}>{ven ? "↗ odeslaný" : "↙ přijatý"}</span>
                          <span style={{ minWidth: 0 }}>
                            <b style={{ display: "block", fontSize: 13.5, overflowWrap: "anywhere" }}>{z.predmet || "(bez předmětu)"}{(z.prilohy || []).some((p) => !p.cid) ? " 📎" : ""}</b>
                            <span style={{ display: "block", fontSize: 12.5, color: "#475569", overflowWrap: "anywhere" }}>{ven ? `komu: ${adresy(z.komu)}` : `od: ${z.od_jmeno || z.od_email}`}{z.nahled ? ` · ${String(z.nahled).slice(0, 110)}` : ""}</span>
                          </span>
                          <span style={{ fontSize: 12, color: "#64748b", whiteSpace: "nowrap" }}>{fmtDatum(z.datum)}</span>
                        </div>
                        {otev && (
                          <div style={{ padding: "4px 12px 12px", borderTop: "1px dashed #e2e8f0" }}>
                            {!otevrena.detail ? <div style={{ fontSize: 13, color: "#64748b", padding: "8px 0" }}>Načítám zprávu…</div> : <>
                              <div style={{ fontSize: 12, color: "#475569", margin: "6px 0 10px" }}>
                                Od: {otevrena.detail.od_jmeno ? `${otevrena.detail.od_jmeno} <${otevrena.detail.od_email}>` : otevrena.detail.od_email} · Komu: {adresy(otevrena.detail.komu)}
                              </div>
                              <TeloZpravy zprava={otevrena.detail} obrazky={false} />
                              {(otevrena.detail.prilohy || []).filter((p) => !p.cid).length > 0 && (
                                <div style={{ fontSize: 12.5, color: "#475569", marginTop: 8 }}>📎 {(otevrena.detail.prilohy || []).filter((p) => !p.cid).map((p) => p.nazev).join(", ")}</div>
                              )}
                              {onOtevritVPoste && <button type="button" onClick={() => onOtevritVPoste(z.id)}
                                style={{ marginTop: 10, background: "#fff", border: "1px solid #cbd5e1", borderRadius: 8, padding: "5px 11px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Otevřít v Poště (odpovědět, přílohy) ↗</button>}
                            </>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
    </div>
  );
}
