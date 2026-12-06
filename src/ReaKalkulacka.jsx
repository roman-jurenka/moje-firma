// ─── Kalkulačka realizace na objednávku (REA) v Nacenění ────────────────────
// Realizace děláme pro jiné firmy a každá má vlastní pravidla odměny.
// Pravidla firem jsou v app_settings „rea_firmy“ (upravuje admin / manažer):
//   jednotka  — množství × sazba (Kč / panel, Kč / kWp, Kč / km …)
//   pausal    — pevná částka, když je zaškrtnutá
//   pasmo     — pevná částka podle pásma množství
//   hodiny    — normohodiny: množství × hodin/jednotku (u Střechy × koeficient
//               typu střechy) × hodinová sazba zvoleného druhu práce
//   procento  — ± % ze součtu ostatních řádků (příplatek / srážka)
// Do nabídky se ukládá kopie pravidel (data.rea.radky), aby se cena hotové
// nabídky nezměnila, když se pravidla firmy později upraví.

import { useEffect, useState } from "react";
import { supabase } from "./supabase.js";
import { REA_FIRMY_KEY, REA_CASTI, sazbaRadku, vypocetRea, hodSazbaRea, koefStrechyRea } from "./reaVypocet.js";

const TYPY = [
  { id: "jednotka", nazev: "za jednotku" },
  { id: "pausal", nazev: "paušál" },
  { id: "pasmo", nazev: "pásma podle množství" },
  { id: "hodiny", nazev: "normohodiny × hod. sazba" },
  { id: "procento", nazev: "% ze součtu" },
];
const JEDNOTKY = ["panel", "kWp", "kWh", "ks", "m", "km", "hod", "den", "kpl"];
const MNOZSTEVNI = ["jednotka", "pasmo", "hodiny"];
const novyId = () => Math.random().toString(36).slice(2, 9);
const fmtKc = (v) => (Math.round(Number(v) || 0)).toLocaleString("cs-CZ") + " Kč";

const prevzitPravidla = (firma, predchozi) => { const stare = predchozi?.radky || []; return {
  firmaId: firma.id,
  firmaNazev: firma.nazev,
  minimum: firma.minimum ?? "",
  hodinoveSazby: firma.hodinoveSazby || [],
  druhId: (firma.hodinoveSazby || []).some((d) => d.id === predchozi?.druhId) ? predchozi.druhId : firma.hodinoveSazby?.[0]?.id || "",
  strechy: firma.strechy || [],
  strechaId: (firma.strechy || []).some((x) => x.id === predchozi?.strechaId) ? predchozi.strechaId : firma.strechy?.[0]?.id || "",
  vlastni: predchozi?.vlastni || [],
  material: predchozi?.material ?? "",
  radky: (firma.pravidla || []).map((p) => {
    const s = stare.find((x) => x.pravidloId === p.id);
    return { id: novyId(), pravidloId: p.id, nazev: p.nazev, typ: p.typ, jednotka: p.jednotka, sazba: p.sazba, cast: p.cast, hladiny: MNOZSTEVNI.includes(p.typ) ? (p.hladiny || []) : [],
      mnozstvi: s?.mnozstvi ?? "", zapnuto: s ? !!s.zapnuto : p.typ === "pausal" && p.vychoziZapnuto !== false };
  }),
}; };

export default function ReaKalkulacka({ value, onChange, currentUser, S, onDoSekci }) {
  const [firmy, setFirmy] = useState(null);
  const [uprava, setUprava] = useState(null); // kopie firem při úpravě pravidel
  const [chyba, setChyba] = useState("");
  const smiNastavit = ["admin", "manager"].includes(currentUser?.role);
  const rea = value || null;

  useEffect(() => {
    let zruseno = false;
    supabase.from("app_settings").select("value").eq("key", REA_FIRMY_KEY).maybeSingle().then(({ data, error }) => {
      if (zruseno) return;
      if (error) setChyba("Pravidla firem se nenačetla: " + error.message);
      setFirmy(data?.value?.firmy || []);
    });
    return () => { zruseno = true; };
  }, []);

  const vysledek = vypocetRea(rea);
  const firma = (firmy || []).find((f) => f.id === rea?.firmaId);
  const nastavRadek = (id, patch) => onChange({ ...rea, radky: rea.radky.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  const ulozitPravidla = async () => {
    const cist = uprava.map((f) => ({ ...f, nazev: f.nazev.trim(), pravidla: f.pravidla.filter((p) => p.nazev.trim()),
      hodinoveSazby: (f.hodinoveSazby || []).filter((x) => x.nazev.trim()), strechy: (f.strechy || []).filter((x) => x.nazev.trim()) })).filter((f) => f.nazev);
    const { error } = await supabase.from("app_settings").upsert({ key: REA_FIRMY_KEY, value: { firmy: cist }, updated_at: new Date().toISOString() });
    if (error) { setChyba("Pravidla se neuložila: " + error.message); return; }
    setFirmy(cist);
    setUprava(null);
    setChyba("");
  };

  const td = { padding: "5px 6px", borderBottom: "1px solid #e2e8f0", fontSize: 13, verticalAlign: "middle" };
  const inp = { ...S.input, marginBottom: 0 };

  // ── Úprava pravidel firem ──
  if (uprava) {
    const setF = (fid, patch) => setUprava(uprava.map((f) => (f.id === fid ? { ...f, ...patch } : f)));
    const setP = (fid, pid, patch) => setUprava(uprava.map((f) => (f.id === fid ? { ...f, pravidla: f.pravidla.map((p) => (p.id === pid ? { ...p, ...patch } : p)) } : f)));
    return (
      <div style={S.card}>
        <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 4 }}>⚙️ Pravidla odměny podle firem (REA)</div>
        <div style={{ fontSize: 12, color: "#475569", marginBottom: 12 }}>
          Za jednotku = množství × sazba · Paušál = pevná částka (zaškrtne se v kalkulaci) · % ze součtu = příplatek (+) nebo srážka (−) ze součtu ostatních řádků.
          Cenová hladina = jiná sazba od určitého množství (platí pro celé množství). Pásma = pevná částka podle množství: základní částka platí od 1, další pásmo „od 15 panel → 12 000 Kč“. Normohodiny = množství × hodin na jednotku × hodinová sazba zvoleného druhu práce (Realizace / Servis); u části Střecha se hodiny násobí koeficientem typu střechy. Minimum = nejnižší odměna za zakázku. Částky bez DPH. Už uložené nabídky se nezmění.
        </div>
        {uprava.map((f) => (
          <div key={f.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 10, marginBottom: 12 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "end", flexWrap: "wrap", marginBottom: 8 }}>
              <div style={{ flex: "1 1 220px" }}><label style={S.label}>Firma</label><input style={inp} value={f.nazev} placeholder="název firmy" onChange={(e) => setF(f.id, { nazev: e.target.value })} /></div>
              <div style={{ width: 150 }}><label style={S.label}>Minimum (Kč)</label><input type="number" style={inp} value={f.minimum ?? ""} onChange={(e) => setF(f.id, { minimum: e.target.value })} /></div>
              <button type="button" style={{ ...S.btn("#ef4444"), padding: "6px 10px", fontSize: 12 }} onClick={() => setUprava(uprava.filter((x) => x.id !== f.id))}>Odebrat firmu</button>
            </div>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 8 }}>
              {[["hodinoveSazby", "Hodinové sazby (druh práce)", "např. Realizace", "Kč/h", "600"], ["strechy", "Typy střech (koeficient pracnosti)", "např. Taška", "× hodin", "1"]].map(([klic, nadpis, ph, jed, phH]) => (
                <div key={klic} style={{ flex: "1 1 260px" }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 4 }}>{nadpis}</div>
                  {(f[klic] || []).map((x) => (
                    <div key={x.id} style={{ display: "flex", gap: 4, alignItems: "center", marginBottom: 3 }}>
                      <input style={{ ...inp, flex: 1, padding: "4px 7px" }} placeholder={ph} value={x.nazev} onChange={(e) => setF(f.id, { [klic]: f[klic].map((y) => (y.id === x.id ? { ...y, nazev: e.target.value } : y)) })} />
                      <input type="number" step="0.05" style={{ ...inp, width: 80, padding: "4px 7px" }} placeholder={phH} value={klic === "strechy" ? x.koef : x.sazba} onChange={(e) => setF(f.id, { [klic]: f[klic].map((y) => (y.id === x.id ? { ...y, [klic === "strechy" ? "koef" : "sazba"]: e.target.value } : y)) })} />
                      <span style={{ fontSize: 11, color: "#64748b", width: 44 }}>{jed}</span>
                      <button type="button" style={{ border: "none", background: "none", color: "#ef4444", cursor: "pointer" }} onClick={() => setF(f.id, { [klic]: f[klic].filter((y) => y.id !== x.id) })}>✕</button>
                    </div>
                  ))}
                  <button type="button" style={{ border: "none", background: "none", color: "#0369a1", cursor: "pointer", fontSize: 12, padding: "2px 0", fontFamily: "inherit" }}
                    onClick={() => setF(f.id, { [klic]: [...(f[klic] || []), { id: novyId(), nazev: "", ...(klic === "strechy" ? { koef: "1" } : { sazba: "" }) }] })}>+ přidat</button>
                </div>
              ))}
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
                <thead><tr>{["Pravidlo", "Typ", "Jednotka", "Sazba", "Část", ""].map((h) => <th key={h} style={{ ...td, textAlign: "left", fontSize: 11, color: "#64748b" }}>{h}</th>)}</tr></thead>
                <tbody>
                  {f.pravidla.map((p) => (
                    <tr key={p.id}>
                      <td style={td}><input style={inp} value={p.nazev} placeholder="např. Montáž panelu" onChange={(e) => setP(f.id, p.id, { nazev: e.target.value })} /></td>
                      <td style={td}><select style={{ ...S.select, marginBottom: 0 }} value={p.typ} onChange={(e) => setP(f.id, p.id, { typ: e.target.value })}>{TYPY.map((t) => <option key={t.id} value={t.id}>{t.nazev}</option>)}</select></td>
                      <td style={td}>{MNOZSTEVNI.includes(p.typ) ? <select style={{ ...S.select, marginBottom: 0 }} value={p.jednotka || "ks"} onChange={(e) => setP(f.id, p.id, { jednotka: e.target.value })}>{JEDNOTKY.map((j) => <option key={j}>{j}</option>)}</select> : p.typ === "pausal" ? <label style={{ fontSize: 12, color: "#475569", display: "flex", gap: 4, alignItems: "center" }} title="Zaškrtnuté = v nové kalkulaci se rovnou počítá; jinak se zaškrtává jen když je potřeba"><input type="checkbox" checked={p.vychoziZapnuto !== false} onChange={() => setP(f.id, p.id, { vychoziZapnuto: p.vychoziZapnuto === false })} />vždy</label> : <span style={{ color: "#94a3b8" }}>—</span>}</td>
                      <td style={td}><div style={{ display: "flex", alignItems: "center", gap: 4 }}><input type="number" style={{ ...inp, width: 100 }} value={p.sazba} onChange={(e) => setP(f.id, p.id, { sazba: e.target.value })} /><span style={{ fontSize: 12, color: "#64748b" }}>{p.typ === "procento" ? "%" : p.typ === "jednotka" ? `Kč/${p.jednotka || "ks"}` : p.typ === "pasmo" ? "Kč (do 1. pásma)" : p.typ === "hodiny" ? `h/${p.jednotka || "ks"}` : "Kč"}</span></div>
                        {MNOZSTEVNI.includes(p.typ) && (
                          <div style={{ marginTop: 4 }}>
                            {(p.hladiny || []).map((h, i) => (
                              <div key={i} style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 3, fontSize: 12, color: "#475569" }}>
                                od <input type="number" min="0" style={{ ...inp, width: 64, padding: "3px 6px" }} value={h.od} onChange={(e) => setP(f.id, p.id, { hladiny: p.hladiny.map((x, j) => (j === i ? { ...x, od: e.target.value } : x)) })} /> {p.jednotka || "ks"}
                                → <input type="number" style={{ ...inp, width: 84, padding: "3px 6px" }} value={h.sazba} onChange={(e) => setP(f.id, p.id, { hladiny: p.hladiny.map((x, j) => (j === i ? { ...x, sazba: e.target.value } : x)) })} /> {p.typ === "pasmo" ? "Kč celkem" : p.typ === "hodiny" ? `h/${p.jednotka || "ks"}` : `Kč/${p.jednotka || "ks"}`}
                                <button type="button" style={{ border: "none", background: "none", color: "#ef4444", cursor: "pointer" }} onClick={() => setP(f.id, p.id, { hladiny: p.hladiny.filter((_, j) => j !== i) })}>✕</button>
                              </div>
                            ))}
                            <button type="button" style={{ border: "none", background: "none", color: "#0369a1", cursor: "pointer", fontSize: 12, padding: "2px 0", fontFamily: "inherit" }}
                              title={p.typ === "pasmo" ? "Pevná částka od určitého množství (např. od 15 panelů 4 MD = 12 000 Kč)" : "Jiná sazba od určitého množství (např. od 30 panelů levněji)"} onClick={() => setP(f.id, p.id, { hladiny: [...(p.hladiny || []), { od: "", sazba: "" }] })}>+ cenová hladina</button>
                          </div>
                        )}</td>
                      <td style={td}><select style={{ ...S.select, marginBottom: 0 }} value={p.cast || "ostatni"} onChange={(e) => setP(f.id, p.id, { cast: e.target.value })}>{REA_CASTI.map((c) => <option key={c.id} value={c.id}>{c.nazev}</option>)}</select></td>
                      <td style={td}><button type="button" style={{ ...S.btn("#ef4444"), padding: "3px 8px", fontSize: 11 }} onClick={() => setF(f.id, { pravidla: f.pravidla.filter((x) => x.id !== p.id) })}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" style={{ ...S.btnGhost, marginTop: 8, padding: "5px 12px", fontSize: 12 }}
              onClick={() => setF(f.id, { pravidla: [...f.pravidla, { id: novyId(), nazev: "", typ: "jednotka", jednotka: "panel", sazba: "", cast: "elektro" }] })}>+ Pravidlo</button>
          </div>
        ))}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" style={S.btnGhost} onClick={() => setUprava([...uprava, { id: novyId(), nazev: "", minimum: "", pravidla: [] }])}>+ Přidat firmu</button>
          <button type="button" style={{ ...S.btn("#0E3B5E"), marginLeft: "auto" }} onClick={ulozitPravidla}>Uložit pravidla</button>
          <button type="button" style={S.btnGhost} onClick={() => setUprava(null)}>Zrušit</button>
        </div>
        {chyba && <div style={{ color: "#b91c1c", fontSize: 12, marginTop: 8 }}>{chyba}</div>}
      </div>
    );
  }

  // ── Kalkulace ──
  const zmenaPravidel = firma && rea && JSON.stringify((firma.pravidla || []).map((p) => [p.id, p.nazev, p.typ, p.jednotka, String(p.sazba), p.cast, MNOZSTEVNI.includes(p.typ) ? (p.hladiny || []) : []]).concat([String(firma.minimum ?? ""), JSON.stringify(firma.hodinoveSazby || []), JSON.stringify(firma.strechy || [])]))
    !== JSON.stringify(rea.radky.map((r) => [r.pravidloId, r.nazev, r.typ, r.jednotka, String(r.sazba), r.cast, r.hladiny || []]).concat([String(rea.minimum ?? ""), JSON.stringify(rea.hodinoveSazby || []), JSON.stringify(rea.strechy || [])]));

  return (
    <div style={S.card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
        <div style={{ fontWeight: 700, color: "#1A1A1A" }}>🧾 Kalkulačka realizace — odměna podle firmy</div>
        {smiNastavit && <button type="button" style={{ ...S.btnGhost, padding: "5px 12px", fontSize: 12 }} onClick={() => setUprava(JSON.parse(JSON.stringify(firmy || [])))}>⚙️ Pravidla firem</button>}
      </div>
      <div style={{ fontSize: 12, color: "#475569", marginBottom: 12 }}>Vyber firmu, pro kterou realizaci děláme, a vyplň množství — odměna (cena bez DPH) se spočítá podle jejích pravidel a propíše do nabídky.</div>
      {firmy === null ? <div style={{ fontSize: 13, color: "#64748b" }}>Načítám pravidla…</div> : (
        <>
          <div style={{ display: "flex", gap: 8, alignItems: "end", flexWrap: "wrap", marginBottom: 10 }}>
            <div style={{ flex: "0 1 320px" }}>
              <label style={S.label}>Firma (objednatel)</label>
              <select style={{ ...S.select, marginBottom: 0 }} value={rea?.firmaId || ""}
                onChange={(e) => { const f = firmy.find((x) => x.id === e.target.value); onChange(f ? prevzitPravidla(f, rea) : null); }}>
                <option value="">— bez kalkulace (náklad + marže) —</option>
                {firmy.map((f) => <option key={f.id} value={f.id}>{f.nazev}</option>)}
                {rea?.firmaId && !firma && <option value={rea.firmaId}>{rea.firmaNazev} (už není v seznamu)</option>}
              </select>
            </div>
            {zmenaPravidel && <button type="button" style={{ ...S.btnGhost, padding: "6px 12px", fontSize: 12, borderColor: "#f59e0b", color: "#b45309" }}
              title="Pravidla firmy se od uložení nabídky změnila" onClick={() => onChange(prevzitPravidla(firma, rea))}>↻ Načíst aktuální pravidla firmy</button>}
          </div>
          {firmy.length === 0 && <div style={{ fontSize: 13, color: "#b45309", marginBottom: 8 }}>Zatím nejsou nastavené žádné firmy{smiNastavit ? " — přidej je tlačítkem ⚙️ Pravidla firem." : " — požádej admina o nastavení pravidel."}</div>}
          {rea?.firmaId && (
            <>
              {((rea.hodinoveSazby || []).length > 0 || (rea.strechy || []).length > 0) && (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
                  {(rea.hodinoveSazby || []).length > 0 && <div style={{ flex: "0 1 240px" }}>
                    <label style={S.label}>Druh práce</label>
                    <select style={{ ...S.select, marginBottom: 0 }} value={rea.druhId || ""} onChange={(e) => onChange({ ...rea, druhId: e.target.value })}>
                      {rea.hodinoveSazby.map((d) => <option key={d.id} value={d.id}>{d.nazev} — {fmtKc(d.sazba)}/h</option>)}
                    </select>
                  </div>}
                  {(rea.strechy || []).length > 0 && <div style={{ flex: "0 1 240px" }}>
                    <label style={S.label}>Typ střechy</label>
                    <select style={{ ...S.select, marginBottom: 0 }} value={rea.strechaId || ""} onChange={(e) => onChange({ ...rea, strechaId: e.target.value })}>
                      {rea.strechy.map((x) => <option key={x.id} value={x.id}>{x.nazev}{String(x.koef ?? "") !== "" && Number(x.koef) !== 1 ? ` (× ${String(x.koef).replace(".", ",")})` : ""}</option>)}
                    </select>
                  </div>}
                </div>
              )}
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 520 }}>
                  <thead><tr>{["Položka", "Množství", "Sazba", "Částka"].map((h) => <th key={h} style={{ ...td, textAlign: h === "Částka" ? "right" : "left", fontSize: 11, color: "#64748b" }}>{h}</th>)}</tr></thead>
                  <tbody>
                    {vysledek.radky.map((r) => (
                      <tr key={r.id} style={{ opacity: r.castka ? 1 : 0.75 }}>
                        <td style={td}>{r.nazev} <span style={{ fontSize: 11, color: "#94a3b8" }}>· {REA_CASTI.find((c) => c.id === r.cast)?.nazev || "Ostatní"}</span></td>
                        <td style={td}>
                          {MNOZSTEVNI.includes(r.typ)
                            ? <div style={{ display: "flex", alignItems: "center", gap: 4 }}><input type="number" min="0" style={{ ...inp, width: 90 }} value={r.mnozstvi} onChange={(e) => nastavRadek(r.id, { mnozstvi: e.target.value })} /><span style={{ fontSize: 12, color: "#64748b" }}>{r.jednotka}</span></div>
                            : <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}><input type="checkbox" checked={!!r.zapnuto} onChange={() => nastavRadek(r.id, { zapnuto: !r.zapnuto })} />{r.typ === "procento" ? "uplatnit" : "ano"}</label>}
                        </td>
                        <td style={{ ...td, color: "#475569" }}>{r.typ === "procento" ? `${String(r.sazba).replace(".", ",")} %` : r.typ === "jednotka" ? `${fmtKc(sazbaRadku(r))}/${r.jednotka}${(r.hladiny || []).length ? " (hladina)" : ""}` : r.typ === "pasmo" ? (r.castka ? `pásmo ${fmtKc(r.castka)}` : "podle pásma")
                          : r.typ === "hodiny" ? `${String(sazbaRadku(r)).replace(".", ",")} h/${r.jednotka}${r.cast === "strecha" && koefStrechyRea(rea) !== 1 ? ` × ${String(koefStrechyRea(rea)).replace(".", ",")}` : ""} → ${String(r.hodiny || 0).replace(".", ",")} h × ${fmtKc(hodSazbaRea(rea))}`
                          : fmtKc(r.sazba)}</td>
                        <td style={{ ...td, textAlign: "right", fontWeight: 700, color: r.castka < 0 ? "#b91c1c" : "#1A1A1A" }}>{r.castka ? fmtKc(r.castka) : "—"}</td>
                      </tr>
                    ))}
                    {(rea.vlastni || []).map((v) => {
                      const setV = (patch) => onChange({ ...rea, vlastni: rea.vlastni.map((x) => (x.id === v.id ? { ...x, ...patch } : x)) });
                      return (
                        <tr key={v.id}>
                          <td style={td} colSpan={2}><div style={{ display: "flex", gap: 6 }}>
                            <input style={{ ...inp, flex: 1 }} placeholder="individuální položka, např. úprava rozvaděče navíc" value={v.nazev} onChange={(e) => setV({ nazev: e.target.value })} />
                            <select style={{ ...S.select, marginBottom: 0, width: 110 }} value={v.cast || "elektro"} onChange={(e) => setV({ cast: e.target.value })}>{REA_CASTI.filter((c) => c.id !== "material").map((c) => <option key={c.id} value={c.id}>{c.nazev}</option>)}</select>
                          </div></td>
                          <td style={td}><button type="button" style={{ ...S.btn("#ef4444"), padding: "3px 8px", fontSize: 11 }} onClick={() => onChange({ ...rea, vlastni: rea.vlastni.filter((x) => x.id !== v.id) })}>✕</button></td>
                          <td style={{ ...td, textAlign: "right" }}><input type="number" style={{ ...inp, width: 110, textAlign: "right", marginLeft: "auto" }} placeholder="Kč" value={v.castka} onChange={(e) => setV({ castka: e.target.value })} /></td>
                        </tr>
                      );
                    })}
                    <tr><td style={td} colSpan={4}><button type="button" style={{ ...S.btnGhost, padding: "4px 10px", fontSize: 12 }}
                      onClick={() => onChange({ ...rea, vlastni: [...(rea.vlastni || []), { id: novyId(), nazev: "", cast: "elektro", castka: "" }] })}>+ Individuální položka</button></td></tr>
                    {vysledek.doMinima > 0 && <tr><td style={td} colSpan={3}>Doplatek do minimální odměny {fmtKc(rea.minimum)}</td><td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{fmtKc(vysledek.doMinima)}</td></tr>}
                  </tbody>
                </table>
              </div>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", marginTop: 10 }}>
                {REA_CASTI.filter((c) => vysledek.casti[c.id]).map((c) => <span key={c.id} style={{ fontSize: 13, color: "#475569" }}>{c.nazev}: <b>{fmtKc(vysledek.casti[c.id])}</b></span>)}
                <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#475569" }}>📦 Materiál (účtuje se samostatně)
                  <input type="number" min="0" style={{ ...inp, width: 120 }} placeholder="Kč bez DPH" value={rea.material ?? ""} onChange={(e) => onChange({ ...rea, material: e.target.value })} /></span>
              </div>
              <div style={{ textAlign: "right", marginTop: 8 }}>
                {vysledek.hodiny > 0 && <span style={{ fontSize: 13, color: "#475569", marginRight: 12 }}>Odhad práce {String(vysledek.hodiny).replace(".", ",")} h</span>}
                {vysledek.material > 0 && <span style={{ fontSize: 13, color: "#475569", marginRight: 12 }}>Práce {fmtKc(vysledek.prace)} + materiál {fmtKc(vysledek.material)}</span>}
                <span style={{ fontSize: 16 }}>Celkem: <b style={{ color: "#0369a1" }}>{fmtKc(vysledek.celkem)}</b> bez DPH</span>
              </div>
              {onDoSekci && vysledek.celkem > 0 && (
                <button type="button" style={{ ...S.btnGhost, marginTop: 10, padding: "5px 12px", fontSize: 12 }}
                  title="Sekce nabídky pro zákazníka se nahradí částmi kalkulace (Střecha, Elektro, …)"
                  onClick={() => onDoSekci(REA_CASTI.filter((c) => vysledek.casti[c.id]).map((c) => ({ id: Date.now() + Math.random(), nazev: c.nazev, popis: "", castka: String(Math.round(vysledek.casti[c.id] * 100) / 100) })))}>
                  ↓ Rozepsat do sekcí nabídky
                </button>
              )}
            </>
          )}
        </>
      )}
      {chyba && <div style={{ color: "#b91c1c", fontSize: 12, marginTop: 8 }}>{chyba}</div>}
    </div>
  );
}
