// Editor typového projektu: vlevo parametry + razítko, vpravo živý náhled PDF.
// „Vygenerovat projekt“ stáhne PDF a uloží hodnoty k zakázce.
import { useEffect, useState } from "react";
import { hodnotyProjektu, kontextProjektu, vygenerovatProjektPdf } from "./typoveProjekty.js";

const inp = { border: "1px solid #cbd5e1", borderRadius: 8, padding: "6px 8px", fontSize: 14, fontFamily: "inherit", width: "100%", boxSizing: "border-box" };
const nadpis = { fontSize: 12, fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: 0.4, margin: "4px 0 6px" };

export default function EditorProjektu({ projekt, z, zakaznik, kodZakazky, quote, ja, onUlozit, onZavrit }) {
  const [h, setH] = useState(() => hodnotyProjektu(projekt, kontextProjektu({ zakaznik, z, kodZakazky, quote, projektant: ja }), z.podklady?.projekt?.hodnoty || {}));
  const [url, setUrl] = useState(null);
  const [chyba, setChyba] = useState("");
  const [pracuji, setPracuji] = useState(false);

  // živý náhled: přegeneruje se 350 ms po poslední změně
  useEffect(() => {
    let zruseno = false;
    const t = setTimeout(async () => {
      try {
        const bytes = await vygenerovatProjektPdf(projekt, h);
        if (zruseno) return;
        const u = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
        setUrl(u); setChyba("");
      } catch (e) { if (!zruseno) setChyba(String(e?.message || e)); }
    }, 350);
    return () => { zruseno = true; clearTimeout(t); };
  }, [projekt, h]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") onZavrit(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onZavrit]);

  const upozorneni = projekt.kontrola?.(h) || [];
  const zmen = (id, v) => setH((x) => ({ ...x, [id]: v }));
  const pole = (p) => (
    <label key={p.id} style={{ display: "block", fontSize: 12, color: "#475569", fontWeight: 600 }}>
      {p.label}
      {p.volby
        ? <select value={h[p.id] ?? ""} onChange={(e) => zmen(p.id, e.target.value)} style={{ ...inp, marginTop: 2 }}>{p.volby.map((v) => <option key={v}>{v}</option>)}</select>
        : <input type={p.typ || "text"} min={p.typ === "number" ? p.min ?? 1 : undefined} placeholder={p.placeholder} value={h[p.id] ?? ""} onChange={(e) => zmen(p.id, e.target.value)} style={{ ...inp, marginTop: 2 }} />}
    </label>
  );
  const vygenerovat = async () => {
    setPracuji(true);
    try {
      const bytes = await vygenerovatProjektPdf(projekt, h);
      const a = document.createElement("a");
      const cislo = String(h.cislo_zak || "").replace(/[^\w-]+/g, "_");
      a.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      a.download = `${projekt.soubor || "Projekt"}${cislo ? "_" + cislo : ""}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      await onUlozit(h);
    } catch (e) { setChyba(String(e?.message || e)); }
    setPracuji(false);
  };
  const vychozi = () => setH(hodnotyProjektu(projekt, kontextProjektu({ zakaznik, z, kodZakazky, quote, projektant: ja }), {}));

  return (
    <div role="dialog" aria-modal="true" aria-label={`Projekt — ${projekt.id}`} onClick={onZavrit}
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", zIndex: 1000, display: "flex", padding: 16, textAlign: "left" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 14, flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderBottom: "1px solid #e2e8f0", flexWrap: "wrap" }}>
          <b style={{ fontSize: 16, flex: 1, minWidth: 200 }}>📐 {projekt.id}</b>
          <button type="button" onClick={vychozi} style={{ border: "1px solid #cbd5e1", background: "#fff", borderRadius: 8, padding: "7px 12px", cursor: "pointer", fontFamily: "inherit" }}>↻ Načíst ze specifikace / nabídky</button>
          <button type="button" disabled={pracuji} onClick={vygenerovat} style={{ border: "none", background: "#15803d", color: "#fff", fontWeight: 700, borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontFamily: "inherit" }}>{pracuji ? "Generuji…" : "📄 Vygenerovat projekt"}</button>
          <button type="button" onClick={onZavrit} aria-label="Zavřít" style={{ border: "none", background: "none", fontSize: 22, cursor: "pointer", lineHeight: 1 }}>×</button>
        </div>
        <div style={{ flex: 1, display: "grid", gridTemplateColumns: "minmax(260px, 340px) minmax(0, 1fr)", minHeight: 0 }}>
          <div style={{ overflowY: "auto", padding: 14, borderRight: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 12, color: "#475569", background: "#f1f5f9", borderRadius: 8, padding: "6px 8px" }}>Předvyplněno ze Specifikace díla, co tam chybí, z nabídky. Úpravy tady platí jen pro projekt.</div>
            {upozorneni.length > 0 && (
              <div role="status" style={{ fontSize: 12, color: "#92400e", background: "#fef3c7", borderRadius: 8, padding: "6px 8px" }}>
                <b>Zkontroluj (do výkresu se nepíše)</b>
                <ul style={{ margin: "4px 0 0", paddingLeft: 16 }}>{upozorneni.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
            )}
            <div style={nadpis}>Parametry</div>
            {projekt.parametry.map(pole)}
            <div style={{ ...nadpis, marginTop: 12 }}>Razítko</div>
            {projekt.razitko.map(pole)}
          </div>
          <div style={{ background: "#e2e8f0", minWidth: 0, display: "flex", flexDirection: "column" }}>
            {chyba && <div style={{ background: "#fee2e2", color: "#b91c1c", padding: "6px 12px", fontSize: 13 }}>Náhled se nepodařil: {chyba}</div>}
            {url ? <iframe title="Náhled projektu" src={`${url}#view=FitH&toolbar=0`} style={{ flex: 1, border: "none", width: "100%" }} />
              : <div style={{ margin: "auto", color: "#475569" }}>Připravuji náhled…</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
