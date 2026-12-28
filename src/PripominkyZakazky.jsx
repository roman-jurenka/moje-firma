// ─── Připomínky k zakázce ────────────────────────────────────────────────────
// Co se má změnit (hlavně ve smlouvě) → verze návrhu s popisem změn → komentář
// nebo schválení. Tabulky zakazky_pripominky a zakazky_pripominky_zaznamy;
// číslo verze, posun stavu a upozornění dělá trigger v databázi. Verze smlouvy
// je seznam změněných odstavců šablony (upravySmlouvy.js), Word se z něj skládá
// vždy čerstvý; schválený se navíc uloží natrvalo a platí pro smlouvu zakázky.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase.js";
import { barvy, karta, pole, popisek, stitek, tlacitko, tlacitkoObrys, okno, oknoObsah } from "./ui.js";
import { TYPY_PRIPOMINEK, STAVY_PRIPOMINEK, uzavrena } from "./pripominky.js";

const ULOZISTE = "zakazky-dokumenty";
const ODSTAVCE_KEY = "smlouva_odstavce"; // text šablony pro Eivu: { FVE: [odstavce] }
const datum = (d) => (d ? new Date(d).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const bezDiakritikyNazev = (s) => String(s).normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\w.-]+/g, "_");
const novaCesta = (id, nazev) => `pripominky/${id}/${Date.now()}-${bezDiakritikyNazev(nazev)}`;
const radek = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" };
const NAZEV_ZAZNAMU = { komentar: "Komentář", otazka: "Otázka", schvaleno: "Schváleno", zamitnuto: "Zamítnuto" };

function stahnout(blob, nazev) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nazev;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function NahledWordu({ soubor, onZavrit }) {
  const ref = useRef(null);
  const [chyba, setChyba] = useState("");
  useEffect(() => {
    let zrus = false;
    (async () => {
      try {
        const { renderAsync } = await import("docx-preview");
        if (!zrus && ref.current) await renderAsync(soubor.blob, ref.current, undefined, { inWrapper: false, ignoreWidth: true, ignoreHeight: true });
      } catch (e) { if (!zrus) setChyba(e.message || String(e)); }
    })();
    return () => { zrus = true; };
  }, [soubor]);
  return (
    <div style={okno} role="dialog" aria-modal="true" aria-label={soubor.soubor}>
      <div style={{ ...oknoObsah, width: 900, padding: 16 }}>
        <div style={{ ...radek, justifyContent: "space-between", marginBottom: 10 }}>
          <b style={{ overflowWrap: "anywhere", flex: "1 1 200px" }}>{soubor.soubor}</b>
          <button type="button" style={tlacitkoObrys("male")} onClick={() => stahnout(soubor.blob, soubor.soubor)}>Stáhnout Word</button>
          <button type="button" style={tlacitko(undefined, "male")} onClick={onZavrit}>Zavřít</button>
        </div>
        {chyba ? <div role="alert" style={{ color: barvy.chyba }}>Náhled se nepodařilo zobrazit ({chyba}). Stáhni si Word.</div>
          : <div ref={ref} style={{ overflowX: "auto", fontSize: 13 }} />}
      </div>
    </div>
  );
}

// Značky šablony čitelně (ve Wordu je na jejich místě skutečný údaj).
const ZNACKY = { cenaSDph: "cena s DPH", cena: "cena bez DPH", zakaznikJmeno: "jméno zákazníka", cisloOP: "číslo smlouvy" };
const citelne = (s) => String(s || "").replace(/\{(\w+)\}/g, (_, k) => `[${ZNACKY[k] || k}]`);

function Zmena({ u }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, lineHeight: 1.45 }}>
      <div style={{ background: "#fef2f2", borderRadius: 6, padding: "6px 10px", color: "#7f1d1d", overflowWrap: "anywhere" }}><b>Bylo:</b> {citelne(u.puvodni)}</div>
      <div style={{ background: "#f0fdf4", borderRadius: 6, padding: "6px 10px", color: "#14532d", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}><b>Nově:</b> {citelne(u.nove)}</div>
    </div>
  );
}

// Ruční příprava verze: u smlouvy výběr odstavce a nové znění, jinde popis a soubor.
function EditorVerze({ id, odstavce, vychozi, onUlozit, onZrusit }) {
  const [upravy, setUpravy] = useState(vychozi.length ? vychozi : [{ puvodni: "", nove: "" }]);
  const [text, setText] = useState("");
  const [soubor, setSoubor] = useState(null);
  const [uklada, setUklada] = useState(false);
  const zmenit = (i, zmena) => setUpravy((s) => s.map((u, j) => (j === i ? { ...u, ...zmena } : u)));
  const hotove = upravy.filter((u) => u.puvodni && u.nove.trim() && u.nove.trim() !== u.puvodni);
  const smi = text.trim() && (!odstavce || hotove.length || soubor);
  return (
    <div style={{ border: `1px solid ${barvy.okraj}`, borderRadius: 8, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
      {odstavce && upravy.map((u, i) => (
        <div key={i} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label style={popisek} htmlFor={`${id}-o${i}`}>Odstavec smlouvy</label>
          <select id={`${id}-o${i}`} style={pole} value={u.puvodni} onChange={(e) => zmenit(i, { puvodni: e.target.value, nove: e.target.value })}>
            <option value="">— vyber odstavec —</option>
            {odstavce.filter((o, j) => odstavce.indexOf(o) === j && o.length > 25).map((o) => <option key={o} value={o}>{o.length > 110 ? `${o.slice(0, 110)}…` : o}</option>)}
          </select>
          {u.puvodni && <>
            <label style={popisek} htmlFor={`${id}-n${i}`}>Nové znění</label>
            <textarea id={`${id}-n${i}`} style={{ ...pole, minHeight: 110, resize: "vertical" }} value={u.nove} onChange={(e) => zmenit(i, { nove: e.target.value })} />
          </>}
          {upravy.length > 1 && <button type="button" style={{ ...tlacitkoObrys("male"), alignSelf: "flex-start" }} onClick={() => setUpravy((s) => s.filter((_, j) => j !== i))}>Odebrat změnu</button>}
        </div>
      ))}
      {odstavce && <button type="button" style={{ ...tlacitkoObrys("male"), alignSelf: "flex-start" }} onClick={() => setUpravy((s) => [...s, { puvodni: "", nove: "" }])}>+ Další odstavec</button>}
      <div>
        <label style={popisek} htmlFor={`${id}-t`}>Co se změnilo</label>
        <textarea id={`${id}-t`} style={{ ...pole, minHeight: 60, resize: "vertical" }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Např. 50 % ceny se platí v den dodání hlavních komponent." />
      </div>
      {!odstavce && (
        <div>
          <label style={popisek} htmlFor={`${id}-s`}>Upravený soubor (nepovinné)</label>
          <input id={`${id}-s`} type="file" onChange={(e) => setSoubor(e.target.files[0] || null)} style={{ maxWidth: "100%" }} />
        </div>
      )}
      <div style={radek}>
        <button type="button" disabled={!smi || uklada} style={{ ...tlacitko(), opacity: smi && !uklada ? 1 : 0.5 }}
          onClick={async () => { setUklada(true); await onUlozit({ text: text.trim(), upravy: odstavce ? hotove : null, soubor }); setUklada(false); }}>
          {uklada ? "Ukládám…" : "Uložit verzi"}
        </button>
        <button type="button" style={tlacitkoObrys()} onClick={onZrusit}>Zrušit</button>
      </div>
    </div>
  );
}

export default function PripominkyZakazky({ z, ja, smiSchvalit = false, smlouva, onZmena }) {
  const [seznam, setSeznam] = useState(null); // [{ …připomínka, zaznamy: [] }]
  const [chyba, setChyba] = useState("");
  const [nova, setNova] = useState(null);     // { typ, pozadavek }
  const [edituje, setEdituje] = useState(null);
  const [koment, setKoment] = useState({});
  const [pracuje, setPracuje] = useState(false);
  const [nahled, setNahled] = useState(null);
  const [odstavce, setOdstavce] = useState(null);
  const platna = z.dokumenty?.smlouva_upravy || null;

  const nacist = useCallback(async () => {
    const { data: p, error } = await supabase.from("zakazky_pripominky").select("*").eq("prubeh_id", z.id).order("created_at", { ascending: false });
    if (error) { setChyba(error.message); return; }
    let zaznamy = [];
    if (p.length) {
      const r = await supabase.from("zakazky_pripominky_zaznamy").select("*").in("pripominka_id", p.map((x) => x.id)).order("id");
      if (r.error) { setChyba(r.error.message); return; }
      zaznamy = r.data;
    }
    setChyba("");
    setSeznam(p.map((x) => ({ ...x, zaznamy: zaznamy.filter((y) => y.pripominka_id === x.id) })));
  }, [z.id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { nacist(); }, [nacist]);

  // Odstavce šablony pro ruční úpravu; kopii v nastavení čte Eiva, když připravuje návrh.
  useEffect(() => {
    let zrus = false;
    (async () => {
      try {
        const o = await smlouva.odstavce(z);
        if (zrus || !o) return;
        setOdstavce(o);
        const { data } = await supabase.from("app_settings").select("value").eq("key", ODSTAVCE_KEY).maybeSingle();
        if (JSON.stringify(data?.value?.[z.typ]) !== JSON.stringify(o)) {
          await supabase.from("app_settings").upsert({ key: ODSTAVCE_KEY, value: { ...(data?.value || {}), [z.typ]: o }, updated_at: new Date().toISOString() });
        }
      } catch (e) { console.warn("Šablonu smlouvy se nepodařilo načíst:", e); }
    })();
    return () => { zrus = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [z.id, z.typ]);

  const provest = async (co) => {
    if (pracuje) return false;
    setPracuje(true);
    let ok = true;
    try { await co(); } catch (e) { ok = false; window.alert(`Nepodařilo se: ${e.message || e}`); }
    await nacist();
    onZmena?.();
    setPracuje(false);
    return ok;
  };
  const over = ({ error, data }) => { if (error) throw new Error(error.message); return data; };
  const zaznam = async (p, radekZ) => over(await supabase.from("zakazky_pripominky_zaznamy").insert({ pripominka_id: p.id, autor: ja || null, ...radekZ }));
  const nahratSoubor = async (p, blob, nazev) => {
    const cesta = novaCesta(p.id, nazev);
    over(await supabase.storage.from(ULOZISTE).upload(cesta, blob, { upsert: false, contentType: blob.type || "application/octet-stream" }));
    return cesta;
  };
  const otevritUlozeny = async (v) => {
    try {
      const { data, error } = await supabase.storage.from(ULOZISTE).createSignedUrl(v.soubor_cesta, 3600, { download: v.soubor_nazev || true });
      if (error) throw error;
      window.location.assign(data.signedUrl);
    } catch (e) { window.alert(`Soubor se nepodařilo otevřít: ${e.message || e}`); }
  };
  const ukazat = async (zneni) => {
    try { setNahled(await smlouva.soubor(z, zneni)); } catch (e) { window.alert(`Smlouvu se nepodařilo připravit: ${e.message || e}`); }
  };

  const zalozit = () => provest(async () => {
    over(await supabase.from("zakazky_pripominky").insert({ prubeh_id: z.id, typ: nova.typ, pozadavek: nova.pozadavek.trim(), zadal: ja || null }));
    setNova(null);
  });
  const vratit = async (p) => {
    if (await provest(() => zaznam(p, { druh: "komentar", text: koment[p.id].trim() }))) setKoment((k) => ({ ...k, [p.id]: "" }));
  };
  const ulozitVerzi = (p) => (v) => provest(async () => {
    if (v.upravy?.length) await smlouva.soubor(z, { upravy: v.upravy }); // ověří, že jde do smlouvy vložit
    const cesta = v.soubor ? await nahratSoubor(p, v.soubor, v.soubor.name) : null;
    await zaznam(p, { druh: "verze", text: v.text, upravy: v.upravy, soubor_nazev: v.soubor?.name || null, soubor_cesta: cesta });
    setEdituje(null);
  });
  const uzavrit = async (p, stav, navic = {}) => {
    await zaznam(p, { druh: stav, text: koment[p.id]?.trim() || null, ...navic });
    over(await supabase.from("zakazky_pripominky").update({ stav, schvalil: ja || null, schvaleno_kdy: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", p.id));
  };
  const schvalit = (p, v) => provest(async () => {
    if (!v.upravy?.length) { await uzavrit(p, "schvaleno"); return; }
    const zneni = { verze: v.cislo, pripominka_id: p.id, upravy: v.upravy };
    const soubor = await smlouva.soubor(z, zneni);
    const cesta = await nahratSoubor(p, soubor.blob, soubor.soubor);
    const od = await smlouva.pouzit(z, zneni, soubor);
    if (!od) throw new Error("smlouvu se nepodařilo zapsat k zakázce");
    await uzavrit(p, "schvaleno", { soubor_nazev: soubor.soubor, soubor_cesta: cesta, onedrive: od.onedrive || null });
    window.alert(od.onedrive ? `Schváleno — smlouva verze ${v.cislo} je u zakázky a na OneDrivu.` : `Schváleno — smlouva verze ${v.cislo} je u zakázky. OneDrive teď není připojený, nahraje se dodatečně.`);
  });

  const kartaVerze = (p, v, posledni) => (
    <div key={v.id} style={{ border: `1px solid ${posledni ? "#bae6fd" : barvy.okraj}`, background: posledni ? "#f8fcff" : "#fff", borderRadius: 8, padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ ...radek, justifyContent: "space-between" }}>
        <b>Verze {v.cislo}</b>
        <span style={{ fontSize: 12, color: barvy.textSlaby }}>{[v.autor, datum(v.created_at)].filter(Boolean).join(" · ")}</span>
      </div>
      <div style={{ fontSize: 14, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}><b>Co se změnilo:</b> {v.text}</div>
      {(v.upravy || []).length > 0 && (
        <details open={posledni}>
          <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: barvy.primarni }}>Porovnání s původní smlouvou ({v.upravy.length})</summary>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>{v.upravy.map((u, i) => <Zmena key={i} u={u} />)}</div>
        </details>
      )}
      <div style={radek}>
        {(v.upravy || []).length > 0 && <button type="button" style={tlacitkoObrys("male")} onClick={() => ukazat({ verze: v.cislo, upravy: v.upravy })}>Zobrazit smlouvu v{v.cislo}</button>}
        {p.typ === "smlouva" && posledni && odstavce && <button type="button" style={tlacitkoObrys("male")} onClick={() => ukazat({ verze: 1, upravy: [] })}>Původní smlouva v1</button>}
        {v.soubor_cesta && <button type="button" style={tlacitkoObrys("male")} onClick={() => otevritUlozeny(v)}>Stáhnout {v.soubor_nazev}</button>}
      </div>
    </div>
  );

  return (
    <div style={{ ...karta, padding: 14, display: "flex", flexDirection: "column", gap: 12, textAlign: "left" }}>
      <div style={{ ...radek, justifyContent: "space-between" }}>
        <b style={{ fontSize: 16 }}>Připomínky k zakázce</b>
        {!nova && <button type="button" style={tlacitko()} onClick={() => setNova({ typ: "smlouva", pozadavek: "" })}>+ Nová připomínka</button>}
      </div>
      {!!z.hotove_ukoly?.["smlouva.podpis"] && (
        <div style={{ background: "#fffbeb", color: "#92400e", borderRadius: 8, padding: "8px 10px", fontSize: 13 }}>Smlouva je už podepsaná. Změna podmínek patří do dodatku, ne do nové verze smlouvy.</div>
      )}
      {nova && (
        <div style={{ border: `1px solid ${barvy.okraj}`, borderRadius: 8, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
          <div>
            <label style={popisek} htmlFor={`prip-typ-${z.id}`}>Čeho se týká</label>
            <select id={`prip-typ-${z.id}`} style={{ ...pole, maxWidth: 260 }} value={nova.typ} onChange={(e) => setNova({ ...nova, typ: e.target.value })}>
              {TYPY_PRIPOMINEK.map((t) => <option key={t.id} value={t.id}>{t.nazev}</option>)}
            </select>
          </div>
          <div>
            <label style={popisek} htmlFor={`prip-text-${z.id}`}>Co chceš změnit</label>
            <textarea id={`prip-text-${z.id}`} style={{ ...pole, minHeight: 80, resize: "vertical" }} value={nova.pozadavek} onChange={(e) => setNova({ ...nova, pozadavek: e.target.value })} placeholder="Např. 50 % ceny zaplatí v den, kdy dovezeme střídač, baterii, rozvaděč, konstrukci a panely." />
          </div>
          <div style={radek}>
            <button type="button" disabled={!nova.pozadavek.trim() || pracuje} style={{ ...tlacitko(), opacity: nova.pozadavek.trim() && !pracuje ? 1 : 0.5 }} onClick={zalozit}>Uložit připomínku</button>
            <button type="button" style={tlacitkoObrys()} onClick={() => setNova(null)}>Zrušit</button>
          </div>
        </div>
      )}
      {chyba && <div role="alert" style={{ color: barvy.chyba, fontSize: 13 }}>Připomínky se nepodařilo načíst: {chyba} <button type="button" style={tlacitkoObrys("male")} onClick={nacist}>Zkusit znovu</button></div>}
      {!chyba && seznam === null && <div style={{ fontSize: 13, color: barvy.textSlaby }}>Načítám…</div>}
      {seznam?.length === 0 && !nova && <div style={{ fontSize: 13, color: barvy.textSlaby }}>Zatím žádná připomínka. Zapiš sem, co se má u zakázky nebo ve smlouvě změnit.</div>}
      {(seznam || []).map((p) => {
        const verze = p.zaznamy.filter((x) => x.druh === "verze");
        const v = verze[verze.length - 1];
        const st = STAVY_PRIPOMINEK[p.stav] || STAVY_PRIPOMINEK.nova;
        const zavrena = uzavrena(p);
        const smlouvou = p.typ === "smlouva" && odstavce;
        return (
          <section key={p.id} aria-label={`Připomínka ${p.id}`} style={{ border: `1px solid ${barvy.okraj}`, borderLeft: `4px solid ${st.barva}`, borderRadius: 8, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ ...radek, justifyContent: "space-between" }}>
              <span style={radek}><b>{TYPY_PRIPOMINEK.find((t) => t.id === p.typ)?.nazev || p.typ}</b><span style={stitek(st.barva)}>{st.nazev}</span></span>
              <span style={{ fontSize: 12, color: barvy.textSlaby }}>{[p.zadal, datum(p.created_at)].filter(Boolean).join(" · ")}</span>
            </div>
            <div style={{ fontSize: 14, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{p.pozadavek}</div>
            {p.zaznamy.map((x) => (x.druh === "verze" ? kartaVerze(p, x, x === v) : (
              <div key={x.id} style={{ fontSize: 13, background: barvy.pozadi, borderRadius: 8, padding: "8px 10px" }}>
                <b>{NAZEV_ZAZNAMU[x.druh]}</b> <span style={{ color: barvy.textMekky }}>{[x.autor, datum(x.created_at)].filter(Boolean).join(" · ")}</span>
                {x.text && <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", marginTop: 2 }}>{x.text}</div>}
                {x.soubor_cesta && <div style={{ ...radek, marginTop: 6 }}>
                  <button type="button" style={tlacitkoObrys("male")} onClick={() => otevritUlozeny(x)}>Stáhnout schválenou smlouvu</button>
                  {x.onedrive && <a href={x.onedrive} target="_blank" rel="noreferrer" style={{ color: barvy.primarni, fontWeight: 600 }}>Otevřít na OneDrivu</a>}
                </div>}
              </div>
            )))}
            {edituje === p.id && (
              <EditorVerze id={`prip-e-${p.id}`} odstavce={smlouvou ? odstavce : null} vychozi={v?.upravy || platna?.upravy || []} onUlozit={ulozitVerzi(p)} onZrusit={() => setEdituje(null)} />
            )}
            {!zavrena && edituje !== p.id && (
              <>
                <div>
                  <label style={popisek} htmlFor={`prip-k-${p.id}`}>Tvůj komentář</label>
                  <textarea id={`prip-k-${p.id}`} style={{ ...pole, minHeight: 52, resize: "vertical" }} value={koment[p.id] || ""} onChange={(e) => setKoment((k) => ({ ...k, [p.id]: e.target.value }))} placeholder={p.stav === "doplnit" ? "Doplň, co chybí" : "Bude to takhle, nebo jinak?"} />
                </div>
                <div style={radek}>
                  {smiSchvalit && v && p.stav === "ke_schvaleni" && <button type="button" disabled={pracuje} style={tlacitko(barvy.uspech)} onClick={() => schvalit(p, v)}>✓ Schválit verzi {v.cislo}</button>}
                  <button type="button" disabled={pracuje || !koment[p.id]?.trim()} style={{ ...tlacitkoObrys(), opacity: koment[p.id]?.trim() ? 1 : 0.5 }} onClick={() => vratit(p)}>{p.stav === "ke_schvaleni" ? "Vrátit k úpravě" : "Přidat komentář"}</button>
                  <button type="button" disabled={pracuje} style={tlacitkoObrys()} onClick={() => setEdituje(p.id)}>Upravit ručně</button>
                  {smiSchvalit && <button type="button" disabled={pracuje} style={{ ...tlacitkoObrys(), color: barvy.chyba }} onClick={() => { if (window.confirm("Zamítnout připomínku? Zůstane v historii jako zamítnutá.")) provest(() => uzavrit(p, "zamitnuto")); }}>Zamítnout</button>}
                </div>
              </>
            )}
          </section>
        );
      })}
      {nahled && <NahledWordu soubor={nahled} onZavrit={() => setNahled(null)} />}
    </div>
  );
}
