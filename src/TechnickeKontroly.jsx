// ─── Modul Technické kontroly FVE (zakázky TKF) ─────────────────────────────
// Všechny technické kontroly na jednom místě: seznam zakázek TKF se stavem
// zkušební zprávy (kolik je vyplněno a co chybí), přímé otevření formuláře
// (stejný editor, ukládání i PDF/Word jako v Průběhu) a rychlé založení nové
// kontroly. Postup zakázky (fáze, úkoly, fakturace) zůstává v Průběhu.
import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase.js";
import { telefonKUlozeni } from "./telefon.js";
import * as ui from "./ui.js";
import FormulareZakazky from "./FormulareZakazky.jsx";
import { stavKontroly, predvyplnitKontrolu } from "./kontrolaFve.js";
import { FORMULARE, POSLEDNI_KEY } from "./formulareZakazky.js";
import { aktualniFirma } from "./firmaDokumenty.js";
import NahledKontroly from "./NahledKontroly.jsx";
import { FAZE } from "./prubehFaze.js";

const SLOUPCE = "id, nazev, customer_id, contract_id, deal_id, typ, faze, stav, misto_adresa, misto_kontakt, misto_telefon, dokumenty, dalsi_krok_termin, updated_at";
const inicialy = (jmeno) => String(jmeno || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const nazevFaze = (id) => { const f = FAZE.find((x) => x.id === id); return f ? f.nazevTyp?.TKF || f.nazev : id || "—"; };
const datum = (iso) => (iso ? new Date(iso).toLocaleDateString("cs-CZ") : "");

// Kód zakázky stejně jako v Průběhu / Contracts.jsx: TKF-YYM-INICIÁLY-0001
async function kodTkf(jmeno) {
  const now = new Date();
  const { data: c, error } = await supabase.rpc("next_contract_code_number", { p_type: "TKF", p_year: now.getFullYear() % 100, p_month: now.getMonth() + 1 });
  if (error || c == null) return null;
  return `TKF-${now.getFullYear() % 100}${now.getMonth() + 1}-${inicialy(jmeno).padEnd(2, "X")}-${String(c).padStart(4, "0")}`;
}

function Ukazatel({ hotovo, celkem }) {
  const p = Math.round((hotovo / (celkem || 1)) * 100);
  const barva = p >= 100 ? ui.barvy.uspech : p >= 50 ? ui.barvy.varovani : ui.barvy.neutralni;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 120 }}>
      <div style={{ flex: 1, height: 6, background: ui.barvy.okrajJemny, borderRadius: 3, overflow: "hidden" }}>
        <div style={{ width: `${p}%`, height: "100%", background: barva }} />
      </div>
      <span style={{ fontSize: 12, color: barva, fontWeight: 600, minWidth: 34, textAlign: "right" }}>{p} %</span>
    </div>
  );
}

export default function TechnickeKontroly({ customers = [], contracts = [], currentUser, onZakazkaZalozena, onOtevritPrubeh }) {
  const [rows, setRows] = useState(null);
  const [chyba, setChyba] = useState("");
  const [hledat, setHledat] = useState("");
  const [vse, setVse] = useState(false);
  const [vybrano, setVybrano] = useState(null);
  const [nova, setNova] = useState(null);
  const [pracuji, setPracuji] = useState(false);
  const [mistniKody, setMistniKody] = useState({}); // contract_id → kód u nově založených

  const nacist = async () => {
    const { data, error } = await supabase.from("zakazky_prubeh").select(SLOUPCE).eq("typ", "TKF").order("updated_at", { ascending: false });
    if (error) { setChyba("Kontroly se nepodařilo načíst: " + error.message); setRows([]); return; }
    setRows(data || []);
  };
  useEffect(() => { nacist(); }, []);

  const zakaznik = (id) => customers.find((c) => c.id === id) || null;
  const zakazka = (id) => contracts.find((k) => k.id === id) || null;
  const kod = (z) => zakazka(z.contract_id)?.code || mistniKody[z.contract_id] || "";
  const jmenoZak = (z) => { const c = zakaznik(z.customer_id); return c?.company || c?.name || ""; };

  const seznam = useMemo(() => {
    const h = hledat.trim().toLowerCase();
    return (rows || [])
      .filter((z) => vse || z.stav !== "uzavrena")
      .filter((z) => !h || `${z.nazev} ${z.misto_adresa || ""} ${jmenoZak(z)} ${kod(z)}`.toLowerCase().includes(h))
      .map((z) => ({ z, stav: stavKontroly(z.dokumenty?.vyplnene?.kontrola_fve?.hodnoty) }));
  }, [rows, hledat, vse, customers, contracts, mistniKody]);

  const vybranaZ = rows?.find((z) => z.id === vybrano) || null;

  // Podklady pro náhled vybrané kontroly: firma (záhlaví), výrobní čísla a
  // údaje zapamatované z minulých formulářů — stejně jako při otevření formuláře.
  const [podklady, setPodklady] = useState(null);
  const [nahled, setNahled] = useState(true);
  useEffect(() => {
    if (!vybranaZ) { setPodklady(null); return undefined; }
    let platne = true;
    (async () => {
      const z = vybranaZ;
      const [{ znacky }, { data: posl }, { data: sn }] = await Promise.all([
        aktualniFirma(),
        supabase.from("app_settings").select("value").eq("key", POSLEDNI_KEY).maybeSingle(),
        supabase.from("vyrobni_cisla").select("sn, nazev, druh").or([z.contract_id && `contract_id.eq.${z.contract_id}`, `prubeh_id.eq.${z.id}`].filter(Boolean).join(",")),
      ]);
      if (platne) setPodklady({ id: z.id, firma: znacky, pamet: posl?.value || {}, sn: sn || [] });
    })().catch(() => platne && setPodklady({ id: vybranaZ.id, firma: {}, pamet: {}, sn: [] }));
    return () => { platne = false; };
  }, [vybranaZ?.id]);
  const hodnotyNahledu = (z) => {
    if (!podklady || podklady.id !== z.id) return null;
    const def = FORMULARE.find((f) => f.id === "kontrola_fve") || {};
    const prazdne = (x) => x === undefined || x === null || x === "";
    const zaklad = predvyplnitKontrolu({ z, zakaznik: zakaznik(z.customer_id) || {}, sn: podklady.sn, technik: currentUser?.name || "" });
    const minule = podklady.pamet.kontrola_fve || {}, minuleZak = podklady.pamet[`kontrola_fve:${z.customer_id}`] || {};
    const technika = Object.fromEntries((def.pamatovat || []).filter((k) => prazdne(zaklad[k]) && !prazdne(minule[k])).map((k) => [k, minule[k]]));
    const proKlienta = Object.fromEntries((def.pamatovatZakaznik || []).filter((k) => !prazdne(minuleZak[k])).map((k) => [k, minuleZak[k]]));
    return { ...zaklad, ...technika, ...proKlienta, ...(z.dokumenty?.vyplnene?.kontrola_fve?.hodnoty || {}) };
  };

  // ── Nová kontrola: obchodní případ + zakázka s kódem + průběh (fáze Objednávka) ──
  const otevritNovou = () => {
    const sulko = customers.find((c) => /sulko/i.test(`${c.company || ""} ${c.name || ""}`));
    setNova({ customer_id: sulko ? String(sulko.id) : "", nazev: "", adresa: "", kontakt: "", telefon: "" });
  };
  const zalozit = async () => {
    if (!nova.customer_id || !nova.nazev.trim()) return;
    setPracuji(true); setChyba("");
    try {
      const customerId = Number(nova.customer_id);
      const nazev = nova.nazev.trim(), adresa = nova.adresa.trim() || null, ja = currentUser?.name || null;
      const { data: deal, error: e1 } = await supabase.from("deals").insert({ name: nazev, stage: "Nový", customer_id: customerId, assigned_to: ja, type: "TKF", site_address: adresa, site_contact_name: nova.kontakt.trim() || null, site_contact_phone: telefonKUlozeni(nova.telefon) || null }).select().single();
      if (e1) throw e1;
      const { data: k, error: e2 } = await supabase.from("contracts").insert({ name: nazev, customer_id: customerId, type: "TKF", status: "Nová", code: await kodTkf(ja), deal_id: deal.id, address: adresa }).select().single();
      if (e2) throw e2;
      const { data: z, error: e3 } = await supabase.from("zakazky_prubeh").insert({
        deal_id: deal.id, contract_id: k.id, nazev, customer_id: customerId, typ: "TKF", faze: "poptavka", stav: "otevrena",
        misto_adresa: adresa, misto_kontakt: nova.kontakt.trim() || null, misto_telefon: telefonKUlozeni(nova.telefon) || null,
        vlastnik_obchod: ja, dalsi_krok: FAZE[0].ukoly[0].text, dalsi_krok_kdo: ja,
        dalsi_krok_termin: new Date(Date.now() + (FAZE[0].dny || 2) * 86400000).toISOString().slice(0, 10),
      }).select(SLOUPCE).single();
      if (e3) throw e3;
      await supabase.from("zakazky_poznamky").insert({ prubeh_id: z.id, kdo: ja || "Systém", text: "Technická kontrola založená v modulu Technické kontroly.", system: true });
      setMistniKody((m) => ({ ...m, [k.id]: k.code }));
      onZakazkaZalozena?.(k);
      setRows((rs) => [z, ...(rs || [])]);
      setNova(null);
      setVybrano(z.id);
    } catch (e) {
      setChyba("Kontrolu se nepodařilo založit: " + (e.message || e));
    }
    setPracuji(false);
  };

  // ── Detail jedné kontroly ──
  if (vybranaZ) {
    const z = vybranaZ, c = zakaznik(z.customer_id);
    const ulozeno = z.dokumenty?.vyplnene?.kontrola_fve;
    const st = stavKontroly(ulozeno?.hodnoty);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 980 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" style={ui.tlacitkoObrys()} onClick={() => { setVybrano(null); nacist(); }}>← Všechny kontroly</button>
          {onOtevritPrubeh && <button type="button" style={ui.tlacitkoObrys()} onClick={() => onOtevritPrubeh(z.id)}>Otevřít v Průběhu zakázek</button>}
        </div>
        <div style={ui.karta}>
          <div style={{ fontSize: 19, fontWeight: 700, color: ui.barvy.text }}>{z.nazev} {kod(z) && <span style={{ fontSize: 13, color: ui.barvy.textSlaby, fontWeight: 500 }}>· {kod(z)}</span>}</div>
          <div style={{ fontSize: 13, color: ui.barvy.textMekky, marginTop: 4, display: "flex", gap: 14, flexWrap: "wrap" }}>
            <span>{c?.company || c?.name || "bez zákazníka"}</span>
            {z.misto_adresa && <span>📍 {z.misto_adresa}</span>}
            {z.misto_kontakt && <span>👤 {z.misto_kontakt}{z.misto_telefon ? `, ${z.misto_telefon}` : ""}</span>}
            <span>Fáze: {nazevFaze(z.faze)}</span>
          </div>
          <div style={{ marginTop: 12 }}><Ukazatel hotovo={st.hotovo} celkem={st.celkem} /></div>
          {ulozeno?.upraveno && <div style={{ fontSize: 12, color: ui.barvy.textSlaby, marginTop: 6 }}>Naposledy uloženo {new Date(ulozeno.upraveno).toLocaleString("cs-CZ")}{ulozeno.kdo ? ` · ${ulozeno.kdo}` : ""}</div>}
          {st.chybi.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={ui.popisek}>Ve zprávě ještě chybí</div>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13, color: ui.barvy.textMekky, columns: "2 260px" }}>
                {st.chybi.map((x) => <li key={x}>{x}</li>)}
              </ul>
            </div>
          )}
        </div>
        <div style={{ ...ui.karta, padding: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: nahled ? 10 : 0 }}>
            <div style={{ fontWeight: 700, marginRight: "auto" }}>👁 Náhled předvyplněné zprávy</div>
            <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => setNahled((x) => !x)}>{nahled ? "Skrýt" : "Zobrazit"}</button>
          </div>
          {nahled && (hodnotyNahledu(z)
            ? <><div style={{ fontSize: 12, color: ui.barvy.textSlaby, marginBottom: 8 }}>Tak bude vypadat PDF. Úpravy dělej ve formuláři níže, náhled se po uložení obnoví.</div>
                <NahledKontroly h={hodnotyNahledu(z)} firma={podklady.firma} /></>
            : <div style={{ fontSize: 13, color: ui.barvy.textSlaby }}>Připravuji náhled…</div>)}
        </div>
        <div style={{ ...ui.karta, padding: 12 }}>
          <FormulareZakazky key={z.id} z={z} zakaznik={c} slozka={zakazka(z.contract_id)?.name || z.nazev || String(z.id)} currentUser={currentUser}
            onUlozeno={(dokumenty) => setRows((rs) => rs.map((r) => (r.id === z.id ? { ...r, dokumenty } : r)))} />
        </div>
      </div>
    );
  }

  // ── Seznam kontrol ──
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <h1 style={{ ...ui.nadpis, marginRight: "auto" }}>Technické kontroly FVE</h1>
        <input aria-label="Hledat kontrolu" style={{ ...ui.pole, width: 220 }} placeholder="Hledat (název, adresa, kód)" value={hledat} onChange={(e) => setHledat(e.target.value)} />
        <label style={{ fontSize: 13, display: "flex", gap: 6, alignItems: "center", color: ui.barvy.textMekky }}><input type="checkbox" checked={vse} onChange={(e) => setVse(e.target.checked)} /> i uzavřené</label>
        <button type="button" style={ui.tlacitko()} onClick={otevritNovou}>+ Nová kontrola</button>
      </div>
      {chyba && <div style={{ color: ui.barvy.chyba, fontSize: 13 }}>{chyba}</div>}

      {nova && (
        <div style={ui.karta}>
          <div style={{ fontWeight: 700, marginBottom: 10 }}>Nová technická kontrola</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
            <label><span style={ui.popisek}>Zákazník (objednatel)</span>
              <select style={ui.pole} value={nova.customer_id} onChange={(e) => setNova({ ...nova, customer_id: e.target.value })}>
                <option value="">— vyber —</option>
                {[...customers].sort((a, b) => String(a.company || a.name).localeCompare(String(b.company || b.name), "cs")).map((c) => <option key={c.id} value={c.id}>{c.company || c.name}</option>)}
              </select>
            </label>
            <label><span style={ui.popisek}>Název (obec / objekt)</span><input style={ui.pole} value={nova.nazev} placeholder="např. Šumvald" onChange={(e) => setNova({ ...nova, nazev: e.target.value })} /></label>
            <label><span style={ui.popisek}>Adresa elektrárny</span><input style={ui.pole} value={nova.adresa} onChange={(e) => setNova({ ...nova, adresa: e.target.value })} /></label>
            <label><span style={ui.popisek}>Kontakt na místě</span><input style={ui.pole} value={nova.kontakt} onChange={(e) => setNova({ ...nova, kontakt: e.target.value })} /></label>
            <label><span style={ui.popisek}>Telefon</span><input style={ui.pole} value={nova.telefon} onChange={(e) => setNova({ ...nova, telefon: e.target.value })} /></label>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button type="button" style={ui.tlacitko()} disabled={pracuji || !nova.customer_id || !nova.nazev.trim()} onClick={zalozit}>{pracuji ? "Zakládám…" : "Založit kontrolu"}</button>
            <button type="button" style={ui.tlacitkoObrys()} onClick={() => setNova(null)}>Zrušit</button>
          </div>
        </div>
      )}

      {rows === null ? <div style={{ color: ui.barvy.textSlaby }}>Načítám…</div>
        : seznam.length === 0 ? <div style={{ ...ui.karta, color: ui.barvy.textSlaby }}>Žádné technické kontroly{hledat ? " neodpovídají hledání" : ""}.</div>
        : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {seznam.map(({ z, stav }) => (
              <button type="button" key={z.id} onClick={() => setVybrano(z.id)}
                style={{ ...ui.karta, padding: "12px 16px", textAlign: "left", cursor: "pointer", fontFamily: "inherit", display: "flex", flexWrap: "wrap", gap: "6px 16px", alignItems: "center" }}>
                <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: ui.barvy.text }}>{z.nazev} {kod(z) && <span style={{ fontWeight: 400, fontSize: 12, color: ui.barvy.textSlaby }}>· {kod(z)}</span>}</div>
                  <div style={{ fontSize: 12, color: ui.barvy.textMekky, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{[jmenoZak(z), z.misto_adresa].filter(Boolean).join(" · ")}</div>
                  {stav.chybi.length > 0 && <div style={{ fontSize: 12, color: ui.barvy.textSlaby, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Chybí: {stav.chybi.slice(0, 3).join(", ")}{stav.chybi.length > 3 ? ` +${stav.chybi.length - 3}` : ""}</div>}
                </div>
                <div style={{ fontSize: 12, color: ui.barvy.textMekky, flex: "0 1 160px" }}>
                  <div>{nazevFaze(z.faze)}{z.stav === "uzavrena" ? " · uzavřená" : ""}</div>
                  {z.dalsi_krok_termin && <div style={{ color: ui.barvy.textSlaby }}>termín {datum(z.dalsi_krok_termin)}</div>}
                </div>
                <div style={{ flex: "0 0 150px" }}><Ukazatel hotovo={stav.hotovo} celkem={stav.celkem} /></div>
              </button>
            ))}
          </div>
        )}
    </div>
  );
}
