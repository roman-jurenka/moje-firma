// ─── Elektrárny: denní kontrola FVE ──────────────────────────────────────────
// Seznam hlídaných elektráren (tabulka fve_elektrarny, jen admin). Každý den ve 12:40
// je projde funkce fve-kontrola; tady je vidět poslední výsledek, přidávají se nové
// elektrárny a jde spustit kontrola hned. Zatím SolaX: potřebuje registrační číslo
// Wi-Fi/LAN modulu a token účtu v Supabase Secrets (SOLAX_TOKEN_<ÚČET>).
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase.js";
import * as ui from "./ui.js";
import { klicUctu, radkyModulu, stavElektrarny } from "./elektrarny.js";

const MAX_DENNE = 18; // víc jich jedna kontrola nestihne (limit SolaX), viz fve-kontrola
const kdy = (d) => (d ? new Date(d).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "zatím ne");
const cislo = (v, j) => (v === null || v === undefined || v === "" || isNaN(v) ? null : `${Number(v).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} ${j}`);

export default function Elektrarny({ customers = [] }) {
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(null); // { id?, ucet, moduly | sn + nazev, customer_id }
  const [kontroluji, setKontroluji] = useState(null); // id elektrárny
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
  const problemy = hlidane.filter((r) => stavElektrarny(r).problem);

  const ulozit = async () => {
    setChyba("");
    const ucet = klicUctu(form.ucet), customer_id = form.customer_id ? Number(form.customer_id) : null;
    if (!ucet) { setChyba("Doplň účet SolaX, ve kterém elektrárna je."); return; }
    const nove = form.id ? radkyModulu(`${form.sn} ${form.nazev}`) : radkyModulu(form.moduly);
    if (!nove.length) { setChyba("Doplň registrační číslo modulu (písmena a číslice, aspoň 8 znaků)."); return; }
    setPracuji(true);
    const { error } = form.id
      ? await supabase.from("fve_elektrarny").update({ ucet, sn: nove[0].sn, nazev: nove[0].nazev || null, customer_id }).eq("id", form.id)
      : await supabase.from("fve_elektrarny").insert(nove.map((n) => ({ platforma: "solax", ucet, sn: n.sn, nazev: n.nazev || null, customer_id })));
    setPracuji(false);
    if (error) { setChyba(error.code === "23505" ? "Modul s tímto číslem už v seznamu je." : "Uložení se nepovedlo: " + error.message); return; }
    setForm(null);
    nacist();
  };
  const zkontrolovat = async (r) => {
    setChyba(""); setKontroluji(r.id);
    const { data, error } = await supabase.functions.invoke("fve-kontrola", { body: { id: r.id } });
    if (error || data?.error) setChyba("Kontrola se nepovedla: " + (data?.error || error.message));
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
  const novyForm = () => { setChyba(""); setForm({ ucet: "JURENKA", moduly: "", customer_id: "" }); };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 1100, textAlign: "left" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ marginRight: "auto" }}>
          <h2 style={ui.nadpis}>Elektrárny</h2>
          <div style={{ fontSize: 13, color: ui.barvy.textMekky, marginTop: 4 }}>
            {rows === null ? "Načítám…" : hlidane.length ? `Hlídáme ${hlidane.length}, s problémem ${problemy.length}. Kontrola běží každý den ve 12:40.` : "Kontrola běží každý den ve 12:40, zatím ale nemá co hlídat."}
          </div>
        </div>
        <button type="button" style={ui.tlacitko()} onClick={novyForm}>Přidat elektrárny</button>
      </div>

      {chyba && <div role="alert" style={{ ...ui.karta, padding: 12, borderColor: ui.barvy.chyba, color: ui.barvy.chyba, fontSize: 13 }}>{chyba}</div>}
      {hlidane.length > MAX_DENNE && <div style={{ ...ui.karta, padding: 12, borderColor: ui.barvy.varovani, color: ui.barvy.varovani, fontSize: 13 }}>
        Jedna kontrola stihne {MAX_DENNE} elektráren, ostatní se střídají po dnech. Pro denní kontrolu všech je potřeba přidat další běh.</div>}

      {form && (
        <div style={ui.karta}>
          <div style={{ fontWeight: 700, marginBottom: 12, color: ui.barvy.text }}>{form.id ? "Upravit elektrárnu" : "Přidat elektrárny ze SolaX Cloudu"}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
            <div>
              <label style={ui.popisek} htmlFor="fve-ucet">Účet SolaX</label>
              <input id="fve-ucet" style={ui.pole} list="fve-ucty" value={form.ucet} onChange={zmena("ucet")} />
              <datalist id="fve-ucty">{ucty.map((u) => <option key={u} value={u} />)}</datalist>
              <div style={{ fontSize: 12, color: ui.barvy.textSlaby, marginTop: 4 }}>Token účtu patří do Supabase pod názvem SOLAX_TOKEN_{klicUctu(form.ucet) || "…"}</div>
            </div>
            <div>
              <label style={ui.popisek} htmlFor="fve-zakaznik">Zákazník (nepovinné)</label>
              <select id="fve-zakaznik" style={ui.pole} value={form.customer_id} onChange={zmena("customer_id")}>
                <option value="">Bez zákazníka</option>
                {[...customers].sort((a, b) => String(a.name).localeCompare(String(b.name), "cs")).map((c) => <option key={c.id} value={c.id}>{c.company || c.name}</option>)}
              </select>
            </div>
            {form.id && <div><label style={ui.popisek} htmlFor="fve-sn">Registrační číslo modulu</label><input id="fve-sn" style={ui.pole} value={form.sn} onChange={zmena("sn")} /></div>}
            {form.id && <div><label style={ui.popisek} htmlFor="fve-nazev">Název</label><input id="fve-nazev" style={ui.pole} value={form.nazev} onChange={zmena("nazev")} /></div>}
          </div>
          {!form.id && <div style={{ marginTop: 12 }}>
            <label style={ui.popisek} htmlFor="fve-moduly">Moduly, jeden na řádek: číslo a název</label>
            <textarea id="fve-moduly" rows={5} style={{ ...ui.pole, resize: "vertical" }} placeholder={"SXXXXXXXXX Novák, Olomouc\nSYYYYYYYYY Dvořák, Šumperk"} value={form.moduly} onChange={zmena("moduly")} />
            <div style={{ fontSize: 12, color: ui.barvy.textSlaby, marginTop: 4 }}>Je to registrační číslo Wi-Fi nebo LAN modulu, ne sériové číslo střídače. Najdeš ho na štítku modulu nebo v SolaX Cloudu u zařízení.</div>
          </div>}
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button type="button" style={ui.tlacitko()} disabled={pracuji} onClick={ulozit}>{pracuji ? "Ukládám…" : "Uložit"}</button>
            <button type="button" style={ui.tlacitkoObrys()} onClick={() => { setForm(null); setChyba(""); }}>Zrušit</button>
          </div>
        </div>
      )}

      {rows !== null && !rows.length && !form && (
        <div style={{ ...ui.karta, fontSize: 14, color: ui.barvy.textMekky, lineHeight: 1.6 }}>
          <div style={{ fontWeight: 700, color: ui.barvy.text, marginBottom: 6 }}>Jak začít</div>
          <ol style={{ margin: 0, paddingLeft: 20 }}>
            <li>V SolaX Cloudu si v části Podpora → Ekosystém třetích stran → API zkopíruj TokenID.</li>
            <li>Ulož ho v Supabase → Edge Functions → Secrets jako SOLAX_TOKEN_JURENKA.</li>
            <li>Tady přidej elektrárny podle čísla modulu a dej Zkontrolovat.</li>
          </ol>
        </div>
      )}

      {serazene.map((r) => {
        const st = stavElektrarny(r), d = r.posledni_detail || {};
        const hodnoty = [["Výkon", cislo(d.vykon_w, "W")], ["Dnes", cislo(d.dnes_kwh, "kWh")], ["Baterie", cislo(d.soc, "%")]].filter(([, v]) => v !== null);
        return (
          <div key={r.id} data-elektrarna={r.sn} style={{ ...ui.karta, padding: 14, opacity: r.hlidat ? 1 : 0.7, display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 260px", minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ fontWeight: 700, color: ui.barvy.text }}>{r.nazev || r.sn}</span>
                <span style={ui.stitek(st.barva)}>{st.text}</span>
              </div>
              <div style={{ fontSize: 12, color: ui.barvy.textSlaby, marginTop: 4, overflowWrap: "anywhere" }}>{[jmeno(r.customer_id), `modul ${r.sn}`, `účet ${r.ucet}`].filter(Boolean).join(" · ")}</div>
              {d.text && st.problem && <div style={{ fontSize: 13, color: ui.barvy.textMekky, marginTop: 4 }}>{d.text}</div>}
            </div>
            <div style={{ display: "flex", gap: 18, fontSize: 13, color: ui.barvy.textMekky, flexWrap: "wrap" }}>
              {hodnoty.map(([n, v]) => <div key={n}><div style={{ fontSize: 11, color: ui.barvy.textSlaby }}>{n}</div><b style={{ color: ui.barvy.text }}>{v}</b></div>)}
              <div><div style={{ fontSize: 11, color: ui.barvy.textSlaby }}>Kontrola</div>{kdy(r.posledni_kontrola)}</div>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" style={ui.tlacitkoObrys("male")} disabled={kontroluji !== null} onClick={() => zkontrolovat(r)}>{kontroluji === r.id ? "Kontroluji…" : "Zkontrolovat"}</button>
              <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => { setChyba(""); setForm({ id: r.id, ucet: r.ucet, sn: r.sn, nazev: r.nazev || "", customer_id: r.customer_id ? String(r.customer_id) : "" }); }}>Upravit</button>
              <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => prepnout(r)}>{r.hlidat ? "Nehlídat" : "Hlídat"}</button>
              <button type="button" style={{ ...ui.tlacitkoObrys("male"), color: ui.barvy.chyba }} onClick={() => smazat(r)}>Odebrat</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
