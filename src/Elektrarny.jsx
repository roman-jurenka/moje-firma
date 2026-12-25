// ─── Elektrárny: denní kontrola FVE ──────────────────────────────────────────
// Seznam hlídaných elektráren (tabulka fve_elektrarny, jen admin). Každý den ve 12:40
// je projde funkce fve-kontrola; tady je vidět poslední výsledek, vybírají se elektrárny
// načtené ze SolaXu a jde spustit kontrola hned. Klíče účtu jsou v Supabase Secrets
// (SOLAX_CLIENT_ID_<ÚČET> a SOLAX_CLIENT_SECRET_<ÚČET>).
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase.js";
import * as ui from "./ui.js";
import { casTestu, klicUctu, stavElektrarny, vypisChyb } from "./elektrarny.js";
import { bezDiakritiky } from "./hledani.js";

const cislo = (v, j) => (v === null || v === undefined || v === "" || isNaN(v) ? null : `${Number(v).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} ${j}`);

export default function Elektrarny({ customers = [] }) {
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(null); // úprava: { id, nazev, customer_id }; výběr: { ucet, seznam, vybrane, hledat }
  const [kontroluji, setKontroluji] = useState(null); // id elektrárny
  const [rozbalene, setRozbalene] = useState([]); // id elektráren s otevřenými podrobnostmi
  const [pracuji, setPracuji] = useState(false);
  const [chyba, setChyba] = useState("");

  const nacist = async () => {
    const { data, error } = await supabase.from("fve_elektrarny").select("*").order("nazev");
    if (error) setChyba("Elektrárny se nepodařilo načíst: " + error.message);
    setRows(data || []);
  };
  useEffect(() => { Promise.resolve().then(nacist); }, []);

  const ucty = useMemo(() => [...new Set(["JURENKA", "SULKO", "GODE", ...(rows || []).map((r) => r.ucet)])], [rows]);
  const jmeno = (id) => { const c = customers.find((x) => x.id === id); return c ? c.company || c.name : ""; };
  const serazene = useMemo(() => [...(rows || [])].sort((a, b) => stavElektrarny(a).poradi - stavElektrarny(b).poradi), [rows]);
  const hlidane = (rows || []).filter((r) => r.hlidat);
  const pocet = (t) => hlidane.filter((r) => stavElektrarny(r).text === t).length;

  const volat = async (body) => {
    const { data, error } = await supabase.functions.invoke("fve-kontrola", { body });
    if (error || data?.error) throw new Error(data?.error || error.message);
    return data;
  };
  const nacistZeSolaxu = async () => {
    setChyba("");
    const ucet = klicUctu(form.ucet);
    if (!ucet) { setChyba("Doplň název účtu."); return; }
    setPracuji(true);
    try {
      const { elektrarny = [] } = await volat({ akce: "seznam", ucet });
      const mame = new Set((rows || []).map((r) => r.sn));
      setForm((f) => ({ ...f, ucet, celkem: elektrarny.length, seznam: elektrarny.filter((e) => !mame.has(e.sn)), vybrane: [], hledat: "" }));
    } catch (e) { setChyba("Seznam se nepodařilo načíst: " + e.message); }
    setPracuji(false);
  };
  const ulozit = async () => {
    setChyba(""); setPracuji(true);
    const { error } = form.id
      ? await supabase.from("fve_elektrarny").update({ nazev: form.nazev.trim() || null, customer_id: form.customer_id ? Number(form.customer_id) : null }).eq("id", form.id)
      : await supabase.from("fve_elektrarny").insert(form.seznam.filter((e) => form.vybrane.includes(e.sn)).map((e) => ({ platforma: "solax", ucet: form.ucet, sn: e.sn, nazev: e.nazev, business_type: e.business_type, vykon_kwp: e.vykon_kwp })));
    setPracuji(false);
    if (error?.code === "23505") { setForm(null); await nacist(); setChyba("Některou z vybraných elektráren už mezitím přidal někdo jiný. Seznam je obnovený, zbylé přidej znovu."); return; }
    if (error) { setChyba("Uložení se nepovedlo: " + error.message); return; }
    setForm(null);
    nacist();
  };
  const zkontrolovat = async (r) => {
    setChyba(""); setKontroluji(r.id);
    try { await volat({ id: r.id }); } catch (e) { setChyba("Kontrola se nepovedla: " + e.message); }
    await nacist();
    setKontroluji(null);
  };
  const prepnout = async (r) => {
    const { error } = await supabase.from("fve_elektrarny").update({ hlidat: !r.hlidat }).eq("id", r.id);
    if (error) setChyba("Uložení se nepovedlo: " + error.message); else nacist();
  };
  const smazat = async (r) => {
    if (!window.confirm(`Odebrat elektrárnu ${r.nazev || r.sn} ze seznamu?`)) return;
    const { error } = await supabase.from("fve_elektrarny").delete().eq("id", r.id);
    if (error) setChyba("Odebrání se nepovedlo: " + error.message); else nacist();
  };

  const zmena = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const novyForm = () => { setChyba(""); setForm({ ucet: "JURENKA", seznam: null, vybrane: [], hledat: "" }); };
  const kVyberu = (form?.seznam || []).filter((e) => bezDiakritiky(e.nazev).includes(bezDiakritiky(form.hledat)));
  const prepnoutVyber = (sn) => setForm((f) => ({ ...f, vybrane: f.vybrane.includes(sn) ? f.vybrane.filter((x) => x !== sn) : [...f.vybrane, sn] }));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 1100, textAlign: "left" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ marginRight: "auto" }}>
          <h2 style={ui.nadpis}>Elektrárny</h2>
          <div style={{ fontSize: 13, color: ui.barvy.textMekky, marginTop: 4 }}>
            {rows === null ? "Načítám…" : hlidane.length ? `${pocet("OK")} OK · ${pocet("FAIL")} FAIL${pocet("NEOVĚŘENO") ? ` · ${pocet("NEOVĚŘENO")} neověřeno` : ""}. Test běží každý den ve 12:40.` : "Kontrola běží každý den ve 12:40, zatím ale nemá co hlídat."}
          </div>
        </div>
        <button type="button" style={ui.tlacitko()} onClick={novyForm}>Přidat elektrárny</button>
      </div>

      {chyba && <div role="alert" style={{ ...ui.karta, padding: 12, borderColor: ui.barvy.chyba, color: ui.barvy.chyba, fontSize: 13 }}>{chyba}</div>}
      {form?.id && (
        <div style={ui.karta}>
          <div style={{ fontWeight: 700, marginBottom: 12, color: ui.barvy.text }}>Upravit elektrárnu</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
            <div><label style={ui.popisek} htmlFor="fve-nazev">Název</label><input id="fve-nazev" style={ui.pole} value={form.nazev} onChange={zmena("nazev")} /></div>
            <div>
              <label style={ui.popisek} htmlFor="fve-zakaznik">Zákazník (nepovinné)</label>
              <select id="fve-zakaznik" style={ui.pole} value={form.customer_id} onChange={zmena("customer_id")}>
                <option value="">Bez zákazníka</option>
                {[...customers].sort((a, b) => String(a.name).localeCompare(String(b.name), "cs")).map((c) => <option key={c.id} value={c.id}>{c.company || c.name}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button type="button" style={ui.tlacitko()} disabled={pracuji} onClick={ulozit}>{pracuji ? "Ukládám…" : "Uložit"}</button>
            <button type="button" style={ui.tlacitkoObrys()} onClick={() => { setForm(null); setChyba(""); }}>Zrušit</button>
          </div>
        </div>
      )}

      {form && !form.id && (
        <div style={ui.karta}>
          <div style={{ fontWeight: 700, marginBottom: 12, color: ui.barvy.text }}>Přidat elektrárny ze SolaXu</div>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div style={{ flex: "0 1 260px" }}>
              <label style={ui.popisek} htmlFor="fve-ucet">Účet SolaX</label>
              <input id="fve-ucet" style={ui.pole} list="fve-ucty" value={form.ucet} onChange={(e) => setForm({ ucet: e.target.value, seznam: null, vybrane: [], hledat: "" })} />
              <datalist id="fve-ucty">{ucty.map((u) => <option key={u} value={u} />)}</datalist>
            </div>
            <button type="button" style={form.seznam ? ui.tlacitkoObrys() : ui.tlacitko()} disabled={pracuji} onClick={nacistZeSolaxu}>{pracuji && !form.seznam ? "Načítám…" : form.seznam ? "Načíst znovu" : "Načíst elektrárny"}</button>
            <button type="button" style={ui.tlacitkoObrys()} onClick={() => { setForm(null); setChyba(""); }}>Zrušit</button>
          </div>
          {form.seznam && !form.seznam.length && <div style={{ fontSize: 13, color: ui.barvy.textMekky, marginTop: 12 }}>
            {form.celkem ? "Všechny elektrárny z tohoto účtu už v seznamu jsou." : "V tomto účtu SolaX nevrátil žádnou elektrárnu. Nasdílené elektrárny neposkytuje, jen vlastní."}</div>}
          {!!form.seznam?.length && <>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "14px 0 8px" }}>
              <input aria-label="Hledat elektrárnu" placeholder="Hledat podle názvu" style={{ ...ui.pole, flex: "1 1 200px", width: "auto" }} value={form.hledat} onChange={zmena("hledat")} />
              <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => setForm((f) => ({ ...f, vybrane: [...new Set([...f.vybrane, ...kVyberu.map((e) => e.sn)])] }))}>Vybrat zobrazené ({kVyberu.length})</button>
              {!!form.vybrane.length && <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => setForm((f) => ({ ...f, vybrane: [] }))}>Zrušit výběr</button>}
            </div>
            <div style={{ maxHeight: 320, overflowY: "auto", border: `1px solid ${ui.barvy.okraj}`, borderRadius: 8 }}>
              {kVyberu.slice(0, 300).map((e) => (
                <label key={e.sn} style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 12px", borderBottom: `1px solid ${ui.barvy.okrajJemny}`, fontSize: 14, color: ui.barvy.text, cursor: "pointer" }}>
                  <input type="checkbox" style={{ width: 18, height: 18, flex: "none" }} checked={form.vybrane.includes(e.sn)} onChange={() => prepnoutVyber(e.sn)} />
                  <span style={{ marginRight: "auto", overflowWrap: "anywhere" }}>{e.nazev}</span>
                  {e.vykon_kwp ? <span style={{ fontSize: 12, color: ui.barvy.textSlaby, whiteSpace: "nowrap" }}>{cislo(e.vykon_kwp, "kWp")}</span> : null}
                </label>
              ))}
              {kVyberu.length > 300 && <div style={{ padding: 12, fontSize: 13, color: ui.barvy.textSlaby }}>Zobrazeno prvních 300 z {kVyberu.length}, zbytek najdeš hledáním.</div>}
              {!kVyberu.length && <div style={{ padding: 12, fontSize: 13, color: ui.barvy.textSlaby }}>Nic neodpovídá hledání.</div>}
            </div>
            <button type="button" style={{ ...ui.tlacitko(), marginTop: 12 }} disabled={pracuji || !form.vybrane.length} onClick={ulozit}>{pracuji ? "Ukládám…" : `Hlídat vybrané (${form.vybrane.length})`}</button>
          </>}
        </div>
      )}

      {rows !== null && !rows.length && !form && (
        <div style={{ ...ui.karta, fontSize: 14, color: ui.barvy.textMekky, lineHeight: 1.6 }}>
          <div style={{ fontWeight: 700, color: ui.barvy.text, marginBottom: 6 }}>Jak začít</div>
          <ol style={{ margin: 0, paddingLeft: 20 }}>
            <li>Na developer.solaxcloud.com založ v účtu aplikaci s oprávněním Information Access Service a Data Monitoring Service.</li>
            <li>Její Client ID a Client Secret ulož v Supabase → Edge Functions → Secrets jako SOLAX_CLIENT_ID_JURENKA a SOLAX_CLIENT_SECRET_JURENKA.</li>
            <li>Tady dej Přidat elektrárny, načti je ze SolaXu a zaškrtni, které hlídat.</li>
          </ol>
        </div>
      )}

      {serazene.map((r) => {
        const st = stavElektrarny(r), chyby = vypisChyb(r), otevrena = rozbalene.includes(r.id), d = r.posledni_detail || {};
        const hodnoty = [["Výkon", cislo(d.vykon_w, "W")], ["Dnes", cislo(d.dnes_kwh, "kWh")], ["Baterie", cislo(d.soc, "%")]].filter(([, v]) => v !== null);
        return (
          <div key={r.id} data-elektrarna={r.sn} style={{ ...ui.karta, padding: 0, opacity: r.hlidat ? 1 : 0.7 }}>
            {/* Řádek seznamu: hodnocení, hlavní chyba a oba časy. Podrobnosti až po rozkliknutí. */}
            <button type="button" aria-expanded={otevrena} onClick={() => setRozbalene((x) => (otevrena ? x.filter((y) => y !== r.id) : [...x, r.id]))}
              style={{ display: "flex", gap: 12, alignItems: "center", width: "100%", padding: "10px 12px", background: "none", border: "none", textAlign: "left", font: "inherit", color: ui.barvy.text, cursor: "pointer" }}>
              <span data-test-vysledek style={{ flex: "none", width: 58, padding: "8px 0", borderRadius: 8, textAlign: "center", fontWeight: 800, fontSize: st.text.length > 4 ? 8 : 15, color: "#fff", background: st.barva }}>{st.text}</span>
              <span style={{ flex: "1 1 auto", minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 700, fontSize: 15, overflowWrap: "anywhere" }}>{r.nazev || r.sn}</span>
                {r.hlidat && !!chyby.length && <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: st.text === "FAIL" ? ui.barvy.chyba : ui.barvy.textMekky, overflowWrap: "anywhere" }}>{chyby[0].text}{chyby.length > 1 ? ` + ${chyby.length - 1} další` : ""}</span>}
                <span style={{ display: "block", fontSize: 12, color: ui.barvy.textSlaby }}>
                  {r.hlidat && !!chyby.length && <span style={{ display: "block" }}>Čas chyby: {chyby[0].vznik}</span>}
                  <span style={{ display: "block" }} data-cas-testu>Čas testu: {casTestu(r.posledni_kontrola)}</span>
                </span>
              </span>
              <span aria-hidden="true" style={{ flex: "none", fontSize: 18, color: ui.barvy.textSlaby, transform: otevrena ? "rotate(90deg)" : "none" }}>›</span>
            </button>
            {otevrena && <div data-detail style={{ borderTop: `1px solid ${ui.barvy.okrajJemny}`, padding: 12, display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ fontSize: 12, color: ui.barvy.textSlaby, overflowWrap: "anywhere" }}>{[jmeno(r.customer_id), r.vykon_kwp && cislo(r.vykon_kwp, "kWp"), `účet ${r.ucet}`].filter(Boolean).join(" · ")}</div>
              {st.popis && !chyby.length && <div style={{ fontSize: 13, color: ui.barvy.textMekky }}>{st.popis}</div>}
            {r.hlidat && !!chyby.length && (
              <div data-chyby style={{ flex: "1 1 100%", display: "flex", flexDirection: "column", gap: 8 }}>
                {chyby.map((c, i) => (
                  <div key={i} style={{ borderLeft: `4px solid ${st.barva}`, background: ui.barvy.pozadi, borderRadius: 6, padding: "10px 12px", fontSize: 13, color: ui.barvy.textMekky, overflowWrap: "anywhere" }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: st.text === "FAIL" ? ui.barvy.chyba : ui.barvy.text }}>{c.text}</div>
                    <div style={{ marginTop: 4 }}>Čas chyby: <b style={{ color: ui.barvy.text }}>{c.vznik}</b></div>
                    {c.zjisteno && <div>Poprvé zjištěno testem: {c.zjisteno}</div>}
                    {c.stridac && <div>Střídač: {c.stridac}</div>}
                  </div>
                ))}
              </div>
            )}
            {!!hodnoty.length && <div style={{ display: "flex", gap: 18, fontSize: 13, color: ui.barvy.textMekky, flexWrap: "wrap" }}>
              {hodnoty.map(([n, v]) => <div key={n}><div style={{ fontSize: 11, color: ui.barvy.textSlaby }}>{n}</div><b style={{ color: ui.barvy.text }}>{v}</b></div>)}
            </div>}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" style={ui.tlacitkoObrys("male")} disabled={kontroluji !== null} onClick={() => zkontrolovat(r)}>{kontroluji === r.id ? "Testuji…" : "Otestovat"}</button>
              <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => { setChyba(""); setForm({ id: r.id, nazev: r.nazev || "", customer_id: r.customer_id ? String(r.customer_id) : "" }); }}>Upravit</button>
              <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => prepnout(r)}>{r.hlidat ? "Nehlídat" : "Hlídat"}</button>
              <button type="button" style={{ ...ui.tlacitkoObrys("male"), color: ui.barvy.chyba }} onClick={() => smazat(r)}>Odebrat</button>
            </div>
            </div>}
          </div>
        );
      })}
    </div>
  );
}
