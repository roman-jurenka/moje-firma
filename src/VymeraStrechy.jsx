// ─── Výměra střechy v kartě zakázky ──────────────────────────────────────────
// Fotka z dronu → 4 rohy plochy → rozměry v rovině střechy → počet panelů → 3D návrh.
// Rohy může označit člověk tady, nebo je předvyplní hodinová úloha Eivy (stav „ceka“).
// Výpočet je ve vymeraStrechy.js, tady je jen obrazovka a ukládání.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase.js";
import { barvy } from "./ui.js";
import { prenesUdaje } from "./fotkaUdaje.js";
import { PANELY, ROHY, VYCHOZI_BODY, VYCHOZI_NASTAVENI, chybiUdaje, jePlocha, navrhZVymery, spocitej, udajeZFotky, vyskyZCuzk } from "./vymeraStrechy.js";

const ULOZISTE = "zakazky-fotky";
const SLOUPCE = "id, prubeh_id, nazev, poznamka, stav, otazka, fotka_cesta, meta, body, prekazky, nastaveni, vysledek, navrh3d_id, zadal, created_at";
const STAVY = { ceka: ["Čeká na Eivu", barvy.neutralni], doplnit: ["Doplň údaj", barvy.chyba], ke_kontrole: ["Zkontroluj rohy", barvy.varovani], hotovo: ["Hotovo", barvy.uspech] };
const karta = { background: "#fff", border: `1px solid ${barvy.okraj}`, borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 12 };
const tl = (hlavni) => ({ border: `1px solid ${hlavni ? barvy.primarni : "#cbd5e1"}`, background: hlavni ? barvy.primarni : "#fff", color: hlavni ? "#fff" : barvy.text, borderRadius: 8, padding: "10px 14px", fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", minHeight: 42 });
const vstup = { width: "100%", boxSizing: "border-box", border: "1px solid #cbd5e1", borderRadius: 8, padding: "9px 10px", fontSize: 16, fontFamily: "inherit", background: "#fff", color: barvy.text };
const m = (x) => `${Number(x).toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`;
const panelyText = (k) => `${k} ${k === 1 ? "panel" : k > 1 && k < 5 ? "panely" : "panelů"}`;
const cislo = (t) => { const s = String(t).replace(",", ".").trim(); return s === "" || !Number.isFinite(Number(s)) ? null : Number(s); };

async function zmensit(file, max, kvalita) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const rozmer = { sirka: bmp.width, vyska: bmp.height };
  bmp.close?.();
  return { blob: await prenesUdaje(file, await new Promise((r) => c.toBlob(r, "image/jpeg", kvalita))), base64: c.toDataURL("image/jpeg", kvalita).split(",")[1], rozmer };
}

function Pole({ label, value, onChange, jednotka, napoveda }) {
  const [text, setText] = useState(value == null ? "" : String(value).replace(".", ","));
  const [drive, setDrive] = useState(value);
  if (value !== drive) { setDrive(value); if (cislo(text) !== value) setText(value == null ? "" : String(value).replace(".", ",")); }
  return (
    <label style={{ fontSize: 13, fontWeight: 600, color: barvy.textMekky, display: "flex", flexDirection: "column", gap: 4 }}>
      {label}{jednotka ? ` (${jednotka})` : ""}
      <input style={vstup} inputMode="decimal" value={text} onChange={(e) => { setText(e.target.value); onChange(cislo(e.target.value)); }} />
      {napoveda && <span style={{ fontSize: 12, fontWeight: 400, color: barvy.textSlaby }}>{napoveda}</span>}
    </label>
  );
}

function FotkaSBody({ src, body, prekazky, onBody, rezim, onPrekazka }) {
  const svg = useRef(null);
  const [tahne, setTahne] = useState(null);
  const [roh, setRoh] = useState(null);
  const [pomer, setPomer] = useState(0.75);
  const V = 1000 * pomer;
  const bod = (e) => { const r = svg.current.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height].map((x) => Math.round(Math.max(0, Math.min(1, x)) * 10000) / 10000); };
  return (
    <div style={{ position: "relative", width: "100%", maxWidth: 820, borderRadius: 10, overflow: "hidden", background: "#0f172a", userSelect: "none" }}>
      <img src={src} alt="Fotka střechy z dronu" draggable={false} style={{ display: "block", width: "100%" }} onLoad={(e) => setPomer(e.target.naturalHeight / (e.target.naturalWidth || 1) || 0.75)} />
      <svg ref={svg} viewBox={`0 0 1000 ${V}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: tahne != null || rezim === "prekazka" ? "none" : "pan-y" }}
        onPointerMove={(e) => { if (tahne != null) onBody(body.map((b, i) => (i === tahne ? bod(e) : b))); }}
        onPointerUp={() => setTahne(null)} onPointerCancel={() => setTahne(null)}
        onClick={(e) => { if (rezim !== "prekazka") return; const b = bod(e); if (roh) { onPrekazka({ a: roh, b }); setRoh(null); } else setRoh(b); }}>
        <polygon points={body.map(([x, y]) => `${x * 1000},${y * V}`).join(" ")} fill="rgba(245,130,31,.22)" stroke="#F5821F" strokeWidth="4" />
        <line x1={body[0][0] * 1000} y1={body[0][1] * V} x2={body[1][0] * 1000} y2={body[1][1] * V} stroke="#22d3ee" strokeWidth="6" />
        {prekazky.map((o, i) => <rect key={i} x={Math.min(o.a[0], o.b[0]) * 1000} y={Math.min(o.a[1], o.b[1]) * V} width={Math.abs(o.a[0] - o.b[0]) * 1000} height={Math.abs(o.a[1] - o.b[1]) * V} fill="rgba(180,35,24,.35)" stroke="#fecaca" strokeWidth="3" />)}
        {roh && <circle cx={roh[0] * 1000} cy={roh[1] * V} r="9" fill="#fecaca" />}
        {rezim !== "prekazka" && body.map(([x, y], i) => (
          <g key={i} role="button" aria-label={ROHY[i]} style={{ cursor: "grab", touchAction: "none" }}
            onPointerDown={(e) => { e.preventDefault(); e.currentTarget.ownerSVGElement.setPointerCapture?.(e.pointerId); setTahne(i); }}>
            <circle cx={x * 1000} cy={y * V} r="42" fill="transparent" />
            <circle cx={x * 1000} cy={y * V} r="15" fill="none" stroke={i < 2 ? "#22d3ee" : "#F5821F"} strokeWidth="6" />
            <circle cx={x * 1000} cy={y * V} r="3" fill="#fff" />
            <text x={x * 1000} y={y * V + (i < 2 ? 52 : -28)} textAnchor="middle" fontSize="27" fontWeight="700" fill="#fff" stroke="#0f172a" strokeWidth="6" paintOrder="stroke">{ROHY[i]}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function Nakres({ v }) {
  const W = Math.max(...v.poly.map((q) => q[0])) - Math.min(0, ...v.poly.map((q) => q[0])), x0 = Math.min(0, ...v.poly.map((q) => q[0])), H = Math.max(...v.poly.map((q) => q[1]));
  const y = (q) => H - q, p = Math.max(W, H) / 22;
  return (
    <svg viewBox={`${x0 - p} ${-p * 1.6} ${W + 2 * p} ${H + p * 3.4}`} role="img" aria-label={`Rozložení ${v.panelu} panelů`} style={{ width: "100%", maxHeight: 340 }}>
      <polygon points={v.poly.map((q) => `${q[0]},${y(q[1])}`).join(" ")} fill="#F3E3DC" stroke="#8b3a2b" strokeWidth={p / 12} />
      {v.prekazky.map((o, i) => <rect key={i} x={o.u} y={y(o.v + o.h)} width={o.w} height={o.h} fill="#fecaca" stroke={barvy.chyba} strokeWidth={p / 16} />)}
      {v.rady.flatMap((r, i) => r.panely.map(([u, w0, w, h], j) => <rect key={`${i}-${j}`} x={u} y={y(w0 + h)} width={w} height={h} fill="#16324A" stroke="#9fb6c8" strokeWidth={p / 20} />))}
      <text x={x0 + W / 2} y={-p * 0.5} textAnchor="middle" fontSize={p * 0.8} fill={barvy.textMekky}>hřeben {m(v.hreben)}</text>
      <text x={x0 + W / 2} y={H + p * 1.2} textAnchor="middle" fontSize={p * 0.8} fill={barvy.textMekky}>okap {m(v.okap)} · spád {m(v.spad)}</text>
    </svg>
  );
}

function Editor({ x, z, ja, onZavrit, onOtevrit3D }) {
  const [n, setN] = useState({ ...VYCHOZI_NASTAVENI, ...x.nastaveni });
  const [body, setBody] = useState(x.body || VYCHOZI_BODY);
  const [oznaceno, setOznaceno] = useState(!!x.body);
  const [prekazky, setPrekazky] = useState(x.prekazky || []);
  const [nazev, setNazev] = useState(x.nazev);
  const [rezim, setRezim] = useState("rohy");
  const [src, setSrc] = useState(null);
  const [stav, setStav] = useState("");
  const [pracuje, setPracuje] = useState(false);
  const fotka = !!x.fotka_cesta;
  const zmen = (p) => setN((s) => ({ ...s, ...p }));

  useEffect(() => {
    if (!x.fotka_cesta) return undefined;
    let url = null, zrus = false;
    supabase.storage.from(ULOZISTE).download(x.fotka_cesta).then(({ data, error }) => {
      if (zrus) return;
      if (error || !data) { setStav("Fotku se nepodařilo načíst."); return; }
      url = URL.createObjectURL(data); setSrc(url);
    });
    return () => { zrus = true; if (url) URL.revokeObjectURL(url); };
  }, [x.fotka_cesta]);

  const { v, chyba } = useMemo(() => {
    if (fotka && !oznaceno) return { v: null, chyba: "Přetáhni 4 body na rohy plochy, kam půjdou panely." };
    try { return { v: spocitej({ meta: x.meta, body, prekazky, nastaveni: n }), chyba: "" }; } catch (e) { return { v: null, chyba: e.message }; }
  }, [x.meta, body, prekazky, n, fotka, oznaceno]);

  const cuzk = async () => {
    setPracuje(true); setStav("Načítám výšky z ČÚZK…");
    try {
      let o = await vyskyZCuzk(x.meta, body, n);
      o = await vyskyZCuzk(x.meta, body, { ...n, vyskaHrebene: o.vyskaHrebene }); // podruhé už se správnou výškou
      zmen({ vyskaHrebene: o.vyskaHrebene, ...(o.sklon != null && o.sklon >= 5 ? { sklon: o.sklon } : {}) });
      setStav(`ČÚZK: hřeben asi ${m(o.vyskaHrebene)} nad terénem${o.sklon != null ? `, sklon asi ${o.sklon}°` : ""}. Je to odhad, sklon ověř na místě.`);
    } catch (e) { setStav(`Výšky z ČÚZK se nepodařilo načíst (${e.message}). Zadej výšku hřebene ručně.`); }
    setPracuje(false);
  };
  const ulozit = async (s3D) => {
    setPracuje(true); setStav("Ukládám…");
    try {
      let navrhId = x.navrh3d_id;
      if (s3D) {
        navrhId ||= "n" + Date.now().toString(36);
        const navrh = navrhZVymery(v, n, { id: navrhId, nazev: `${z.nazev} – ${nazev}`, zakaznik: z.nazev, contractId: z.contract_id || null, vytvoril: ja || "?" });
        const { error } = await supabase.from("navrhy_3d").upsert({ id: navrhId, nazev: navrh.nazev, zakaznik: navrh.zakaznik, contract_id: z.contract_id || null, data: navrh, vytvoril: ja || null, upravil: ja || null });
        if (error) throw error;
      }
      const { error } = await supabase.from("vymery_strech").update({ nazev, nastaveni: n, body: fotka ? body : null, prekazky, vysledek: v, stav: "hotovo", otazka: null, navrh3d_id: navrhId || null, updated_at: new Date().toISOString() }).eq("id", x.id);
      if (error) throw error;
      await onZavrit();
      if (s3D) onOtevrit3D?.(navrhId);
    } catch (e) { setStav(`Nepodařilo se uložit: ${e.message}`); setPracuje(false); }
  };

  const rucne = n.rucne || {};
  const zmenaRucne = (k) => (h) => zmen({ rucne: { ...rucne, [k]: h } });
  const predchozi3D = s3DText(x);
  return (
    <div style={karta}>
      <label style={{ fontSize: 13, fontWeight: 600, color: barvy.textMekky }}>Název plochy
        <input style={{ ...vstup, marginTop: 4 }} value={nazev} onChange={(e) => setNazev(e.target.value)} /></label>
      {x.otazka && <div role="alert" style={{ background: "#FEF3E2", color: barvy.varovani, borderRadius: 8, padding: 10, fontSize: 14 }}>Eiva: {x.otazka}</div>}
      {fotka && (src ? <FotkaSBody src={src} body={body} prekazky={prekazky} rezim={rezim} onBody={(b) => { setBody(b); setOznaceno(true); }} onPrekazka={(o) => setPrekazky((p) => [...p, o])} /> : <div style={{ padding: 30, textAlign: "center", color: barvy.textSlaby }}>Načítám fotku…</div>)}
      {fotka && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" aria-pressed={rezim === "prekazka"} style={tl(rezim === "prekazka")} onClick={() => setRezim(rezim === "prekazka" ? "rohy" : "prekazka")}>{rezim === "prekazka" ? "Hotovo s překážkami" : "Přidat komín / okno"}</button>
        {prekazky.length > 0 && <button type="button" style={tl(false)} onClick={() => setPrekazky((p) => p.slice(0, -1))}>Odebrat poslední překážku ({prekazky.length})</button>}
        {x.meta?.lat && <button type="button" style={tl(false)} disabled={pracuje || !oznaceno} title={oznaceno ? undefined : "Nejdřív označ rohy"} onClick={cuzk}>Výška a sklon z ČÚZK</button>}
      </div>}
      {rezim === "prekazka" && <div style={{ fontSize: 13, color: barvy.textMekky }}>Klepni na dva protilehlé rohy komína nebo okna.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, alignItems: "start" }}>
        {fotka ? <>
          <Pole label="Výška hřebene" jednotka="m nad místem vzletu" value={n.vyskaHrebene} onChange={(h) => zmen({ vyskaHrebene: h })} />
          <Pole label="Skutečná délka okapu" jednotka="m, pásmem" value={n.skutecnyOkap} onChange={(h) => zmen({ skutecnyOkap: h })} napoveda="Nepovinné. Srovná měřítko." />
        </> : <>
          <Pole label="Délka okapu" jednotka="m" value={rucne.okap ?? null} onChange={zmenaRucne("okap")} />
          <Pole label="Délka hřebene" jednotka="m" value={rucne.hreben ?? null} onChange={zmenaRucne("hreben")} napoveda="Prázdné = stejná jako okap." />
          <Pole label="Délka ve spádu" jednotka="m" value={rucne.spad ?? null} onChange={zmenaRucne("spad")} />
        </>}
        <Pole label="Sklon" jednotka="°" value={n.sklon} onChange={(h) => zmen({ sklon: h })} napoveda="Pod 5° = plochá střecha." />
        <label style={{ fontSize: 13, fontWeight: 600, color: barvy.textMekky }}>Panel
          <select style={{ ...vstup, marginTop: 4 }} value={n.panel.id} onChange={(e) => zmen({ panel: PANELY.find((p) => p.id === e.target.value) || { ...n.panel, id: "vlastni", nazev: "Vlastní rozměr" } })}>
            {PANELY.map((p) => <option key={p.id} value={p.id}>{p.nazev}</option>)}<option value="vlastni">Vlastní rozměr</option></select></label>
        <label style={{ fontSize: 13, fontWeight: 600, color: barvy.textMekky }}>Uložení
          <select style={{ ...vstup, marginTop: 4 }} value={n.orientace} onChange={(e) => zmen({ orientace: e.target.value })}><option value="vysku">Na výšku</option><option value="sirku">Naležato</option></select></label>
        {n.panel.id === "vlastni" && [["Šířka panelu", "sirka", "m"], ["Výška panelu", "vyska", "m"], ["Výkon", "wp", "Wp"]].map(([l, k, j]) => <Pole key={k} label={l} jednotka={j} value={n.panel[k]} onChange={(h) => zmen({ panel: { ...n.panel, [k]: h } })} />)}
        {jePlocha(n) ? <Pole label="Mezi řadami" jednotka="m" value={n.rozestupPlocha} onChange={(h) => zmen({ rozestupPlocha: h })} /> : <Pole label="Odstup od hřebene" jednotka="m" value={n.odHrebene} onChange={(h) => zmen({ odHrebene: h })} />}
        <Pole label="Odstup od krajů" jednotka="m" value={n.okraj} onChange={(h) => zmen({ okraj: h })} />
      </div>
      {chyba && <div role="status" style={{ background: "#F5F6F8", borderRadius: 8, padding: 10, fontSize: 14, color: barvy.textMekky }}>{chyba}</div>}
      {v && <>
        <div style={{ fontSize: 20, fontWeight: 800, color: barvy.text }}>{panelyText(v.panelu)} · {v.kwp.toLocaleString("cs-CZ")} kWp</div>
        <div style={{ fontSize: 14, color: barvy.textMekky }}>Na výšku {v.naVysku}, naležato {v.naSirku}. {v.rozmezi[0] === v.rozmezi[1] ? "Počet se nezmění ani při chybě 3 %." : `Při chybě rozměru 3 % to může být ${v.rozmezi[0]} až ${v.rozmezi[1]} panelů, změř délku ve spádu.`}</div>
        {v.upozorneni.map((u) => <div key={u} style={{ fontSize: 14, color: barvy.varovani }}>{u}</div>)}
        <Nakres v={v} />
      </>}
      {stav && <div role="status" style={{ fontSize: 14, color: barvy.textMekky }}>{stav}</div>}
      {predchozi3D && <div style={{ fontSize: 13, color: barvy.textSlaby }}>{predchozi3D}</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" style={{ ...tl(true), opacity: v && !pracuje ? 1 : 0.5 }} disabled={!v || pracuje} onClick={() => ulozit(true)}>Uložit a otevřít 3D návrh</button>
        <button type="button" style={{ ...tl(false), opacity: v && !pracuje ? 1 : 0.5 }} disabled={!v || pracuje} onClick={() => ulozit(false)}>Jen uložit</button>
        <button type="button" style={tl(false)} disabled={pracuje} onClick={() => onZavrit()}>Zavřít</button>
      </div>
    </div>
  );
}
const s3DText = (x) => (x.navrh3d_id ? "3D návrh už existuje. „Uložit a otevřít 3D návrh“ ho přepíše novým výpočtem." : "");

export default function VymeraStrechy({ z, ja, onOtevrit3D }) {
  const [seznam, setSeznam] = useState(null);
  const [otevreno, setOtevreno] = useState(null);
  const [stav, setStav] = useState("");
  const nacist = useCallback(async () => {
    const { data, error } = await supabase.from("vymery_strech").select(SLOUPCE).eq("prubeh_id", z.id).order("created_at", { ascending: false });
    if (error) { setStav(`Výměry se nepodařilo načíst: ${error.message}`); setSeznam([]); return []; }
    setSeznam(data); return data;
  }, [z.id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { nacist(); }, [nacist]);

  const zalozit = async (radek) => {
    const { data, error } = await supabase.from("vymery_strech").insert({ prubeh_id: z.id, nazev: "Střecha", zadal: ja || null, ...radek }).select(SLOUPCE).single();
    if (error) throw error;
    await nacist(); setOtevreno(data.id); setStav("");
  };
  const nahrat = async (file) => {
    if (!file) return;
    setStav("Čtu údaje z fotky a nahrávám…");
    try {
      const meta = udajeZFotky(await file.arrayBuffer()); // z originálu, zmenšením údaje zmizí
      const velka = await zmensit(file, 2400, 0.82), nahled = await zmensit(file, 1280, 0.7);
      Object.assign(meta, velka.rozmer);
      const cesta = `vymery/${z.id}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage.from(ULOZISTE).upload(cesta, velka.blob, { contentType: "image/jpeg" });
      if (error) throw error;
      await zalozit({ fotka_cesta: cesta, nahled: nahled.base64, meta, stav: "ceka" });
      const chybi = chybiUdaje(meta);
      if (chybi.length) setStav(`Ve fotce chybí: ${chybi.join(", ")}. Nahraj ji jako původní soubor, nebo zadej skutečnou délku okapu.`);
    } catch (e) { setStav(`Fotku se nepodařilo nahrát: ${e.message}`); }
  };
  const smazat = async (x) => {
    if (!window.confirm(`Smazat výměru „${x.nazev}“? 3D návrh zůstane.`)) return;
    const { error } = await supabase.from("vymery_strech").delete().eq("id", x.id);
    if (error) { setStav(`Nepodařilo se smazat: ${error.message}`); return; }
    if (x.fotka_cesta) await supabase.storage.from(ULOZISTE).remove([x.fotka_cesta]);
    await nacist();
  };

  const x = seznam?.find((y) => y.id === otevreno);
  if (x) return <Editor key={x.id} x={x} z={z} ja={ja} onOtevrit3D={onOtevrit3D} onZavrit={async () => { await nacist(); setOtevreno(null); }} />;
  return (
    <div style={karta}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <label style={{ ...tl(true), display: "inline-flex", alignItems: "center" }}>Nahrát fotku z dronu
          <input type="file" accept="image/*" aria-label="Nahrát fotku z dronu" style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; nahrat(f); }} /></label>
        <button type="button" style={tl(false)} onClick={() => zalozit({ stav: "ke_kontrole", nastaveni: { rucne: { okap: null, hreben: null, spad: null } } }).catch((e) => setStav(e.message))}>Zadat rozměry ručně</button>
      </div>
      <div style={{ fontSize: 13, color: barvy.textSlaby }}>Foť kolmo shora a nahraj původní soubor. Rohy můžeš označit hned, jinak je do hodiny navrhne Eiva.</div>
      {stav && <div role="status" style={{ fontSize: 14, color: barvy.varovani }}>{stav}</div>}
      {seznam == null && <div style={{ color: barvy.textSlaby }}>Načítám…</div>}
      {(seznam || []).map((y) => (
        <div key={y.id} style={{ borderTop: `1px solid ${barvy.okrajJemny}`, paddingTop: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 200px", minWidth: 0 }}>
            <div style={{ fontWeight: 700 }}>{y.nazev} <span style={{ fontSize: 12, fontWeight: 700, color: STAVY[y.stav]?.[1] }}>{STAVY[y.stav]?.[0]}</span></div>
            <div style={{ fontSize: 14, color: barvy.textMekky }}>{y.vysledek ? `${panelyText(y.vysledek.panelu)} · ${y.vysledek.kwp.toLocaleString("cs-CZ")} kWp · okap ${m(y.vysledek.okap)}, spád ${m(y.vysledek.spad)}` : y.otazka || "Zatím bez výpočtu"}</div>
          </div>
          <button type="button" style={tl(false)} onClick={() => setOtevreno(y.id)}>Otevřít</button>
          {y.navrh3d_id && onOtevrit3D && <button type="button" style={tl(false)} onClick={() => onOtevrit3D(y.navrh3d_id)}>3D návrh</button>}
          <button type="button" aria-label={`Smazat výměru ${y.nazev}`} style={{ ...tl(false), color: barvy.chyba }} onClick={() => smazat(y)}>Smazat</button>
        </div>
      ))}
    </div>
  );
}
