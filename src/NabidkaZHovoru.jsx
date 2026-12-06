import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase.js";
import { rozeberHovor, bezCenySestavy, RADKY_SESTAVY } from "./nabidkaZHovoru.js";

// ─── Nabídka z hovoru ───────────────────────────────────────────────────────
// 1. nadiktovat nebo napsat, co zákazník chce → 2. zkontrolovat rozpoznanou
// sestavu a zákazníka → 3. Pricing nabídku uloží a e-mail s PDF a datasheety
// nechá v Poště v Rozepsaných. Nic se neodesílá.
const PRIKLAD = "Např.: Pan Jan Novák, telefon 600 111 222, mail novak@seznam.cz. Adresa Olomouc, Polní 5. Chce elektrárnu 10 kWp s baterií 11 kWh na šikmou střechu, zálohu celého domu, wallbox a vyřídit dotaci. Je to 40 km.";

export default function NabidkaZHovoru({ customers, S, onZavrit, onVytvorit }) {
  const [cenik, setCenik] = useState(null);
  const [text, setText] = useState("");
  const [prubezne, setPrubezne] = useState("");
  const [posloucha, setPosloucha] = useState(false);
  const [chyba, setChyba] = useState(null);
  const [n, setN] = useState(null); // rozpoznaný návrh ke kontrole
  const [pracuji, setPracuji] = useState(false);
  const rec = useRef(null);
  const umiDiktovat = typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    supabase.from("fve_cenik_items").select("*").eq("active", true).order("sort_order").then(({ data, error }) => {
      if (error || !data?.length) { setChyba("Ceník se nepodařilo načíst. Zavři okno a zkus to znovu."); return; }
      const g = {};
      data.forEach((x) => { (g[x.category] = g[x.category] || []).push(x); });
      setCenik(g);
    });
    return () => { const r = rec.current; rec.current = null; r?.stop(); };
  }, []);

  const diktovat = () => {
    if (posloucha) { rec.current?.stop(); return; }
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    const r = new R();
    r.lang = "cs-CZ"; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => {
      let hotovo = "", zatim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) hotovo += e.results[i][0].transcript; else zatim += e.results[i][0].transcript;
      }
      if (hotovo) setText((t) => `${t}${t && !/\s$/.test(t) ? " " : ""}${hotovo.trim()}`);
      setPrubezne(zatim);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") setChyba("Prohlížeč nemá povolený mikrofon. Povol ho, nebo použij mikrofon na klávesnici telefonu.");
      else if (e.error !== "no-speech" && e.error !== "aborted") setChyba("Diktování se přerušilo. Zkus to znovu, nebo použij mikrofon na klávesnici telefonu.");
    };
    r.onend = () => { setPosloucha(false); setPrubezne(""); };
    rec.current = r;
    setChyba(null);
    try { r.start(); setPosloucha(true); } catch { setChyba("Diktování se nepodařilo spustit."); }
  };

  const rozebrat = () => { rec.current?.stop(); setChyba(null); setN(rozeberHovor(text, cenik, customers)); };
  const setCfg = (patch) => setN((x) => ({ ...x, cfg: { ...x.cfg, ...patch } }));
  const setZak = (patch) => setN((x) => ({ ...x, zakaznik: { ...x.zakaznik, ...patch } }));
  const bezCeny = n && cenik ? bezCenySestavy(n.cfg, cenik) : [];
  const vybrany = n?.zakaznikId ? customers.find((c) => String(c.id) === n.zakaznikId) : null;

  const vytvorit = async () => {
    if (!n.zakaznikId && !n.zakaznik.name.trim()) { setChyba("Doplň jméno zákazníka."); return; }
    setPracuji(true); setChyba(null);
    try {
      await onVytvorit({ ...n, text, sEmailem: bezCeny.length === 0 });
    } catch (e) {
      setChyba(e?.message || "Nabídku se nepodařilo založit.");
      setPracuji(false);
    }
  };

  const pole = { ...S.input, marginBottom: 0, width: "100%", boxSizing: "border-box" };
  const mrizka = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10, marginBottom: 14 };
  return (
    <div style={{ ...S.card, border: "2px solid #0369a1", textAlign: "left" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <div style={{ fontSize: 18, fontWeight: 800, color: "#075985" }}>🎤 Nabídka z hovoru</div>
        <button type="button" style={S.btnGhost} disabled={pracuji} onClick={onZavrit}>Zavřít</button>
      </div>
      <div style={{ fontSize: 13, color: "#475569", marginBottom: 10 }}>
        Řekni nebo napiš, co zákazník chce. Vznikne nabídka a e-mail s PDF a datasheety, který zůstane v Poště v Rozepsaných. <b>Nic se samo neodešle.</b>
      </div>
      <textarea aria-label="Co zákazník chce" style={{ ...pole, minHeight: 130, resize: "vertical", fontFamily: "inherit", fontSize: 16, lineHeight: 1.5 }} placeholder={PRIKLAD} value={text} onChange={(e) => setText(e.target.value)} />
      {prubezne && <div style={{ fontSize: 14, color: "#475569", fontStyle: "italic", marginTop: 4 }}>{prubezne}…</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", margin: "10px 0" }}>
        {umiDiktovat && <button type="button" style={S.btn(posloucha ? "#dc2626" : "#0f766e")} onClick={diktovat}>{posloucha ? "⏹ Zastavit diktování" : "🎤 Diktovat"}</button>}
        <button type="button" style={S.btn("#0369a1")} disabled={!text.trim() || !cenik || pracuji} onClick={rozebrat}>{n ? "Rozebrat znovu" : "Připravit nabídku"}</button>
        <span style={{ fontSize: 12, color: "#475569" }}>Na telefonu jde diktovat i mikrofonem na klávesnici. Řeč převádí na text prohlížeč (Google nebo Apple).</span>
      </div>
      {chyba && <div role="alert" style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", borderRadius: 8, padding: "8px 12px", fontSize: 13, marginBottom: 10 }}>{chyba}</div>}

      {n && (
        <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 12 }}>
          {n.pozor.length > 0 && (
            <div style={{ background: "#fffbeb", border: "1px solid #fde68a", color: "#78350f", borderRadius: 8, padding: "8px 12px", fontSize: 13, marginBottom: 12 }}>
              <b>Zkontroluj:</b>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{n.pozor.map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
          )}
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 6 }}>Zákazník</div>
          <div style={mrizka}>
            <div>
              <label style={S.label} htmlFor="nzh-zak">Zákazník v evidenci</label>
              <select id="nzh-zak" style={{ ...S.select, width: "100%", marginBottom: 0 }} value={n.zakaznikId} onChange={(e) => setN({ ...n, zakaznikId: e.target.value })}>
                <option value="">+ Založit nového</option>
                {customers.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            {!vybrany && [["name", "Jméno"], ["phone", "Telefon"], ["email", "E-mail"]].map(([k, l]) => (
              <div key={k}><label style={S.label} htmlFor={`nzh-${k}`}>{l}</label>
                <input id={`nzh-${k}`} style={pole} value={n.zakaznik[k]} onChange={(e) => setZak({ [k]: e.target.value })} /></div>
            ))}
            {vybrany && <div style={{ fontSize: 13, color: "#475569", alignSelf: "end", paddingBottom: 8 }}>{vybrany.email || vybrany.email_contact || "bez e-mailu — doplníš ho v rozepsaném e-mailu"}</div>}
            <div><label style={S.label} htmlFor="nzh-adresa">Adresa instalace</label>
              <input id="nzh-adresa" style={pole} placeholder={vybrany?.address || "ulice, obec"} value={n.zakaznik.address} onChange={(e) => setZak({ address: e.target.value })} /></div>
          </div>

          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 6 }}>Sestava — {n.typ === "FVO" ? "FVE na ohřev vody" : "nová fotovoltaika"}</div>
          {RADKY_SESTAVY.map(([k, popis, kat, filtr]) => {
            const r = n.cfg[k];
            const nabidka = (cenik[kat] || []).filter((x) => !filtr || filtr.test(x.name));
            return (
              <div key={k} style={{ display: "grid", gridTemplateColumns: "minmax(70px, 130px) minmax(0, 1fr) 64px", gap: 8, alignItems: "center", marginBottom: 6, fontSize: 14, color: "#334155" }}>
                <span>{popis}</span>
                <select aria-label={popis} style={{ ...S.select, width: "100%", minWidth: 0, marginBottom: 0, borderColor: bezCeny.includes(r.name) ? "#dc2626" : undefined }} value={r.name}
                  onChange={(e) => setCfg({ [k]: { name: e.target.value, qty: /^Bez /.test(e.target.value) ? 0 : Number(r.qty) || 1 } })}>
                  {!nabidka.some((x) => x.name === r.name) && <option value={r.name}>{r.name}</option>}
                  {nabidka.map((x) => <option key={x.id} value={x.name}>{x.name}{!(Number(x.cena) > 0) && !/^Bez /.test(x.name) ? " — bez ceny" : ""}</option>)}
                </select>
                <input aria-label={`${popis} – kusů`} type="number" min="0" style={{ ...pole, textAlign: "center" }} value={r.qty}
                  onChange={(e) => setCfg({ [k]: { ...r, qty: e.target.value }, ...(k === "panel" ? { konstrukce: { ...n.cfg.konstrukce, qty: e.target.value } } : {}) })} />
              </div>
            );
          })}
          <div style={{ ...mrizka, marginTop: 12 }}>
            <div><label style={S.label} htmlFor="nzh-km">Doprava – km tam i zpět</label>
              <input id="nzh-km" type="number" min="0" style={pole} value={n.cfg.svcDopravaKm} onChange={(e) => setCfg({ svcDopravaKm: e.target.value })} /></div>
            {Number(n.cfg.backup.qty) > 0 && !/^Bez /.test(n.cfg.backup.name) && (
              <div><label style={S.label} htmlFor="nzh-okruhy">Co má back-up zálohovat</label>
                <input id="nzh-okruhy" style={pole} placeholder="např. celý dům / lednice, světla, kotel" value={n.okruhy ?? (/FullBack/.test(n.cfg.backup.name) ? "celý dům" : "")} onChange={(e) => setN({ ...n, okruhy: e.target.value })} /></div>
            )}
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "#334155", alignSelf: "end", paddingBottom: 8 }}>
              <input type="checkbox" checked={n.cfg.dotaceOn} onChange={(e) => setCfg({ dotaceOn: e.target.checked, svcDotace: e.target.checked ? 1 : 0 })} /> Počítat s dotací a jejím vyřízením
            </label>
          </div>
          {bezCeny.length > 0 && (
            <div role="alert" style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", borderRadius: 8, padding: "8px 12px", fontSize: 13, marginBottom: 10 }}>
              Bez nákupní ceny v ceníku: <b>{bezCeny.join(", ")}</b>. Založím jen nabídku. E-mail vytvoříš, až cenu doplníš, jinak by položka byla zadarmo.
            </div>
          )}
          <button type="button" style={S.btn("#15803d")} disabled={pracuji} onClick={vytvorit}>
            {pracuji ? "Připravuji…" : bezCeny.length ? "Založit nabídku (bez e-mailu)" : "✓ Vytvořit nabídku a e-mail do Rozepsaných"}
          </button>
        </div>
      )}
    </div>
  );
}
