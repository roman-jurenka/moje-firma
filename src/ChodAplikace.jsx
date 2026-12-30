// ─── Chod aplikace: interaktivní diagram ─────────────────────────────────────
// Pro zaměstnance: „Moje práce“ a „Cesta zakázky“. Pro vývoj (jen administrátor):
// „Automatizace“ a „Reakce bloků“. Jen čte, nic neukládá.
// Popisy a vazby jsou v chodAplikace.js, fáze a úkoly v prubehFaze.js.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./supabase.js";
import { barvy, nadpis, tlacitko, tlacitkoObrys } from "./ui.js";
import { FAZE, NASTAVENI_KEY, SEKCE, TYPY, normalizujTyp, nazevFaze, pouzijNastaveni, pravidlo, sekceById, ukolyPro } from "./prubehFaze.js";
import { aktivni, soubezne, stavOddeleni } from "./oddeleniZakazky.js";
import { pravidlaPosunu } from "./chodPravidla.js";
import { Automatizace, CSS_POHLEDY, MojePrace, ReakceBloku } from "./ChodPohledy.jsx";
import { stavBloku } from "./chodVyvoj.js";
import { KROKY, SLOUPCE, UZLY, VAZBY, uzelById } from "./chodAplikace.js";

const dnySlovy = (n) => `${n} ${n === 1 ? "den" : n < 5 ? "dny" : "dní"}`;
const zakazekSlovy = (n) => `${n} ${n === 1 ? "zakázka" : n < 5 ? "zakázky" : "zakázek"}`;

const CSS = `
.ch{text-align:left}
.ch button{font-family:inherit}
.ch button:focus-visible{outline:3px solid ${barvy.akcent};outline-offset:2px}
.ch-volby{display:flex;flex-wrap:wrap;gap:6px}
.ch-volba{border:1px solid #CDD2D8;background:#fff;color:${barvy.text};border-radius:6px;padding:8px 12px;font-size:13px;font-weight:600;cursor:pointer}
.ch-volba[aria-pressed=true]{background:${barvy.primarni};border-color:${barvy.primarni};color:#fff}
.ch-dvojice{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:16px;align-items:start}
.ch-detail{background:#fff;border:1px solid ${barvy.okraj};border-radius:8px;padding:16px;position:sticky;top:12px;scroll-margin-top:64px;font-size:13.5px;line-height:1.5}
.ch-detail h2{margin:0;font-size:18px;font-weight:700}
.ch-detail h3{margin:14px 0 4px;font-size:13px;font-weight:700;color:${barvy.text}}
.ch-detail ul{margin:0;padding-left:18px}
.ch-pas{border-radius:8px;padding:12px;border:1px solid ${barvy.okraj}}
.ch-pas h2{margin:0 0 8px;font-size:14px;font-weight:700}
.ch-kroky{display:flex;flex-wrap:wrap;gap:8px 3px;list-style:none;margin:0;padding:0}
.ch-kroky li{display:flex;align-items:center;gap:3px}
.ch-mezi{width:30px;min-height:44px;border:none;border-radius:6px;background:none;color:${barvy.text};font-size:17px;font-weight:700;cursor:pointer;padding:0}
.ch-mezi span{display:inline-block;width:26px;line-height:26px;border-radius:13px;background:#ffffffb3;border:1px solid #9AA5B1}
.ch-mezi:hover span{border-color:${barvy.akcent}}
.ch-mezi[aria-pressed=true] span,.ch-prechod[aria-pressed=true]{background:${barvy.akcent};border-color:${barvy.akcent};color:#1F2937}
.ch-prechod{border:1px solid #9AA5B1;background:#fff;color:${barvy.text};border-radius:18px;padding:8px 14px;font-size:13px;font-weight:600;cursor:pointer}
.ch-stop li::marker{content:"✕  ";color:${barvy.chyba};font-weight:700}
.ch-pozor li::marker{content:"!  ";color:${barvy.varovani};font-weight:700}
.ch-krok{min-width:100px;min-height:54px;text-align:left;border:2px solid var(--b);background:#fff;color:${barvy.text};border-radius:8px;padding:7px 9px;cursor:pointer;font-size:13.5px;font-weight:700;display:flex;flex-direction:column;gap:2px}
.ch-krok small{font-weight:500;font-size:12px;color:${barvy.textMekky}}
.ch-krok.nekdy{border-style:dashed}
.ch-krok[aria-pressed=true]{background:var(--b);color:#fff;box-shadow:0 0 0 4px var(--s)}
.ch-krok[aria-pressed=true] small{color:#fff}
.ch-soub{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.ch-sipka{text-align:center;font-size:13px;color:${barvy.textMekky};padding:7px 0;font-weight:600}
.ch-sit{position:relative;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0 clamp(28px,5vw,70px);background:#fff;border:1px solid ${barvy.okraj};border-radius:8px;padding:14px 34px 14px 14px}
.ch-sit svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.ch-sloupec{display:flex;flex-direction:column;gap:9px;position:relative}
.ch-uzly{flex:1;display:flex;flex-direction:column;justify-content:space-around;gap:9px}
.ch-sloupec h2{margin:0;min-height:34px;font-size:12.5px;font-weight:700;color:${barvy.textMekky}}
.ch-uzel{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;text-align:left;background:#fff;border:1.5px solid #B8C0C9;border-radius:8px;padding:7px 9px;cursor:pointer;font-size:13px;font-weight:600;color:${barvy.text}}
.ch-uzel small{display:block;font-weight:500;font-size:11.5px;line-height:1.3}
.ch-uzel i{font-size:17px;color:${barvy.primarni};flex:none}
.ch-uzel.hlavni{background:#E8EFF5;border-color:${barvy.primarni};min-height:62px}
.ch-uzel.mimo{color:#6B7280;border-color:#DDE1E6;background:#FAFBFC}
.ch-uzel.mimo i{color:#94A3B8}
.ch-uzel.soused{border-color:${barvy.akcent}}
.ch-uzel[aria-pressed=true]{background:${barvy.primarni};border-color:${barvy.primarni};color:#fff}
.ch-uzel[aria-pressed=true] i{color:#fff}
.ch-vazba{display:block;width:100%;text-align:left;background:#F5F6F8;border:1px solid ${barvy.okraj};border-radius:6px;padding:8px 10px;margin-top:6px;cursor:pointer;font-size:13px;color:${barvy.text}}
.ch-vazba small{display:block;color:${barvy.textMekky};font-size:12px}
@media (prefers-reduced-motion:no-preference){.ch-krok,.ch-uzel{transition:background .15s,opacity .15s}.ch-tece{stroke-dasharray:7 5;animation:ch-tece .9s linear infinite}@keyframes ch-tece{to{stroke-dashoffset:-12}}}
@media (max-width:1100px){.ch-dvojice{grid-template-columns:minmax(0,1fr)}.ch-detail{position:static}}
@media (max-width:700px){.ch-soub{grid-template-columns:1fr}.ch-krok{min-width:0}
.ch-sit{grid-template-columns:1fr;gap:16px}.ch-sit svg,.ch-cary{display:none}.ch-sit{padding:14px}.ch-sloupec h2{min-height:0}.ch-uzly{display:grid;grid-template-columns:1fr 1fr}}
`;

function Odkazy({ sekce, menu, onSekce }) {
  const jde = sekce.map((id) => menu.find((n) => n.id === id)).filter(Boolean);
  if (!jde.length) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 14 }}>
      {jde.map((n) => <button key={n.id} type="button" style={tlacitkoObrys("male")} onClick={() => onSekce(n.id)}><i className={`ti ${n.icon}`} aria-hidden="true"></i> Otevřít {n.label}</button>)}
    </div>
  );
}

function CestaZakazky({ zakazky, menu, onSekce, onZakazka, maPrubeh }) {
  const [typ, setTyp] = useState("FVE");
  const [vybrany, setVybrany] = useState("poptavka");
  const [mezi, setMezi] = useState(false); // vybraná je šipka za krokem = pravidla posunu
  const [bezi, setBezi] = useState(false);
  const detail = useRef(null);
  // pořadí je stejné jako v Průběhu: obchod → příprava → realizace → uzavření
  const kroky = SEKCE.flatMap((s) => FAZE.filter((f) => f.sekce === s.id && pravidlo(f, typ) !== "-"));
  const i = Math.max(0, kroky.findIndex((f) => f.id === vybrany));
  const f = kroky[i];
  const posledni = i >= kroky.length - 1;

  useEffect(() => {
    if (!bezi) return;
    const t = setTimeout(() => { if (posledni) setBezi(false); else setVybrany(kroky[i + 1].id); }, posledni ? 0 : 3500);
    return () => clearTimeout(t);
  });

  // Kde zakázky právě jsou — po smlouvě může být jedna v back office i v realizaci.
  const vKroku = useMemo(() => {
    const m = {};
    for (const z of zakazky) {
      if (normalizujTyp(z.typ) !== typ) continue;
      const st = stavOddeleni(z);
      for (const o of soubezne(z) ? ["bo", "re"] : ["ob"]) if (aktivni(st[o])) (m[st[o].faze] ||= []).push(z);
    }
    return m;
  }, [zakazky, typ]);

  const vyber = (id, pravidla = false) => {
    setBezi(false); setVybrany(id); setMezi(pravidla);
    if (window.innerWidth <= 1100) setTimeout(() => detail.current?.scrollIntoView({ block: "start" }), 0);
  };
  const maPripravu = kroky.some((x) => x.sekce === "bo"), maRealizaci = kroky.some((x) => x.sekce === "re");
  const jeMezi = (x) => mezi && x?.id === f.id;
  const sipka = (x) => <button type="button" className="ch-mezi" aria-pressed={jeMezi(x)} aria-label={`Pravidla po kroku ${nazevFaze(x, typ)}`} title="Mezikroky a pravidla" onClick={() => vyber(x.id, true)}><span aria-hidden="true">→</span></button>;
  const posledniVSekci = (id) => kroky.filter((x) => x.sekce === id).at(-1);
  const prechod = (x, text) => <button type="button" className="ch-prechod" aria-pressed={jeMezi(x)} onClick={() => vyber(x.id, true)}>↓ {text}</button>;
  const pas = (id) => {
    const s = sekceById[id], fz = kroky.filter((x) => x.sekce === id);
    if (!fz.length) return null;
    return (
      <section className="ch-pas" style={{ background: s.svetla, "--b": s.barva, "--s": s.barva + "40" }} aria-label={s.nazev}>
        <h2 style={{ color: s.tmava }}>{s.nazev}</h2>
        <ol className="ch-kroky">
          {fz.map((x, n) => (
            <li key={x.id}>
              <button type="button" className={`ch-krok${pravidlo(x, typ) === "o" ? " nekdy" : ""}`} aria-pressed={!mezi && x.id === f.id} onClick={() => vyber(x.id)}>
                {nazevFaze(x, typ)}
                <small>{[pravidlo(x, typ) === "o" && "jen někdy", vKroku[x.id] && zakazekSlovy(vKroku[x.id].length)].filter(Boolean).join(" · ") || dnySlovy(x.dny)}</small>
              </button>
              {(n < fz.length - 1 || id === "uz" || (id === "bo" && maRealizaci)) && sipka(x)}
            </li>
          ))}
        </ol>
      </section>
    );
  };

  const info = KROKY[f.id] || { sekce: [], ulozi: [], samo: [] };
  const s = sekceById[f.sekce];
  const tady = vKroku[f.id] || [];
  const p = mezi ? pravidlaPosunu(kroky, f, typ) : null;
  const blok = (nadpisBloku, polozky, trida) => polozky.length > 0 && <><h3>{nadpisBloku}</h3><ul className={trida}>{polozky.map((x) => <li key={x}>{x}</li>)}</ul></>;
  return (
    <>
      <div className="ch-volby" role="group" aria-label="Typ zakázky" style={{ marginBottom: 12 }}>
        {TYPY.map((t) => <button key={t.id} type="button" className="ch-volba" aria-pressed={t.id === typ} title={t.label} onClick={() => { setTyp(t.id); setVybrany("poptavka"); setMezi(false); setBezi(false); }}>{t.label.split(" — ")[1].replace(/ \(.*/, "")}</button>)}
      </div>
      <div className="ch-dvojice">
        <div>
          {pas("ob")}
          <div className="ch-sipka">{prechod(posledniVSekci("ob"), maPripravu && maRealizaci ? "příprava a realizace běží souběžně" : "předání dál")}</div>
          <div className="ch-soub" style={maPripravu && maRealizaci ? undefined : { gridTemplateColumns: "1fr" }}>{pas("bo")}{pas("re")}</div>
          <div className="ch-sipka">{prechod(posledniVSekci(maRealizaci ? "re" : "bo"), maRealizaci ? "po dokončení realizace" : "uzavření")}</div>
          {pas("uz")}
          <p style={{ fontSize: 13, color: barvy.textMekky, margin: "10px 0 0" }}>Klepni na krok a uvidíš podrobnosti. Klepni na šipku mezi kroky a uvidíš mezikroky a pravidla, která posun hlídají. Přerušovaný rámeček znamená, že se krok dělá jen u některých zakázek.</p>
        </div>
        <aside className="ch-detail" ref={detail} aria-live="polite">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, alignItems: "center" }}>
            <button type="button" aria-label="Předchozí krok" style={{ ...tlacitkoObrys(), opacity: i ? 1 : 0.4 }} disabled={!i} onClick={() => vyber(kroky[i - 1].id)}>←</button>
            <button type="button" style={{ ...tlacitko(), flex: 1 }} onClick={() => { setMezi(false); if (!bezi && posledni) setVybrany(kroky[0].id); setBezi(!bezi); }}>{bezi ? "Zastavit" : "Přehrát celou cestu"}</button>
            <button type="button" aria-label="Další krok" style={{ ...tlacitkoObrys(), opacity: posledni ? 0.4 : 1 }} disabled={posledni} onClick={() => vyber(kroky[i + 1].id)}>→</button>
          </div>
          <div style={{ color: s.tmava, fontWeight: 700, fontSize: 13 }}>{s.nazev} · krok {i + 1} z {kroky.length}</div>
          {p ? <>
            <h2>{p.nazev}</h2>
            <h3>Mezikroky, všechny musí být hotové</h3>
            <ol style={{ margin: 0, paddingLeft: 20 }}>{p.mezikroky.map((u) => <li key={u.id}>{u.text}{u.auto ? <span style={{ color: barvy.textMekky }}> (odškrtne se sám)</span> : null}</li>)}</ol>
            {blok("Dál to nepustí, dokud platí", p.blokuje, "ch-stop")}
            {blok("Jen upozorní a dá se potvrdit", p.upozorni, "ch-pozor")}
            {blok("Co se stane po posunu", p.poPosunu)}
            {blok("Výjimky", p.vyjimky)}
            <button type="button" style={{ ...tlacitkoObrys("male"), marginTop: 14 }} onClick={() => vyber(f.id)}>← Zpět na krok {nazevFaze(f, typ)}</button>
          </> : <>
          <h2>{nazevFaze(f, typ)}</h2>
          <div style={{ color: barvy.textMekky }}>Běžně trvá {dnySlovy(f.dny)}{pravidlo(f, typ) === "o" ? ", dělá se jen někdy" : ""}.</div>
          <h3>Co je potřeba udělat</h3>
          <ul>{ukolyPro(f, typ).map((u) => <li key={u.id}>{u.text}</li>)}</ul>
          {info.samo.length > 0 && <><h3>Co udělá aplikace sama</h3><ul>{info.samo.map((x) => <li key={x}>{x}</li>)}</ul></>}
          {info.ulozi.length > 0 && <><h3>Kam se to uloží</h3><ul>{info.ulozi.map(([co, kam]) => <li key={co}><b>{co}:</b> {kam}</li>)}</ul></>}
          {tady.length > 0 && (
            <><h3>Teď v tomto kroku: {zakazekSlovy(tady.length)}</h3>
              {tady.slice(0, 5).map((z) => <button key={z.id} type="button" className="ch-vazba" disabled={!maPrubeh} onClick={() => onZakazka(z.id)}>{z.nazev || `Zakázka ${z.id}`}</button>)}
              {tady.length > 5 && <div style={{ marginTop: 6, color: barvy.textMekky }}>a další {tady.length - 5} v Průběhu zakázek</div>}</>
          )}
          <button type="button" style={{ ...tlacitkoObrys("male"), marginTop: 14 }} onClick={() => vyber(f.id, true)}>Pravidla pro posun dál →</button>
          <Odkazy sekce={info.sekce} menu={menu} onSekce={onSekce} />
          </>}
        </aside>
      </div>
    </>
  );
}

function Propojeni({ menu, onSekce, vychozi }) {
  const [vybrany, setVybrany] = useState(vychozi);
  const sit = useRef(null), detail = useRef(null);
  const [cary, setCary] = useState([]);
  const u = uzelById[vybrany];
  const dovnitr = VAZBY.filter((v) => v[1] === vybrany), ven = VAZBY.filter((v) => v[0] === vybrany);
  const sousedi = new Set([...dovnitr.map((v) => v[0]), ...ven.map((v) => v[1])]);

  // Čáry se počítají ze skutečné polohy políček, aby seděly v každé šířce okna.
  useLayoutEffect(() => {
    const el = sit.current;
    const spocitej = () => {
      const r = el.getBoundingClientRect();
      const box = (id) => { const b = el.querySelector(`[data-uzel="${id}"]`).getBoundingClientRect(); return { l: b.left - r.left, p: b.right - r.left, y: b.top - r.top + b.height / 2 }; };
      setCary(VAZBY.map(([a, b]) => {
        const A = box(a), B = box(b), sa = uzelById[a].s, sb = uzelById[b].s;
        if (sa === sb) { const x = A.p, o = 26; return `M${x} ${A.y} C${x + o} ${A.y} ${x + o} ${B.y} ${x + 3} ${B.y}`; }
        const x1 = sa < sb ? A.p : A.l, x2 = sa < sb ? B.l - 3 : B.p + 3, m = (x1 + x2) / 2;
        return `M${x1} ${A.y} C${m} ${A.y} ${m} ${B.y} ${x2} ${B.y}`;
      }));
    };
    const ro = new ResizeObserver(spocitej);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const vyber = (id) => {
    setVybrany(id);
    if (window.innerWidth <= 1100) setTimeout(() => detail.current?.scrollIntoView({ block: "start" }), 0);
  };
  const seznam = (nazev, vazby, k) => vazby.length > 0 && (
    <><h3>{nazev}</h3>
      {vazby.map((v) => <button key={v[k]} type="button" className="ch-vazba" onClick={() => vyber(v[k])}><b>{uzelById[v[k]].nazev}</b> · {v[3] ? "samo" : "ručně"}<small>{v[2]}</small></button>)}</>
  );
  const tahy = VAZBY.map((v, n) => ({ v, d: cary[n], aktivni: v[0] === vybrany || v[1] === vybrany })).sort((a, b) => a.aktivni - b.aktivni);
  return (
    <div className="ch-dvojice">
      <div>
        <div className="ch-sit" ref={sit}>
          <svg aria-hidden="true">
            <defs><marker id="ch-hrot" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8z" fill={barvy.akcent} /></marker></defs>
            {tahy.map(({ v, d, aktivni: a }) => d && <path key={v[0] + v[1]} d={d} fill="none" stroke={a ? barvy.akcent : "#D5DAE0"} strokeWidth={a ? 2.5 : 1.2} className={a && v[3] ? "ch-tece" : undefined} markerEnd={a ? "url(#ch-hrot)" : undefined} />)}
          </svg>
          {SLOUPCE.map((nazev, s) => (
            <div key={nazev} className="ch-sloupec">
              <h2>{nazev}</h2>
              <div className="ch-uzly">
              {UZLY.filter((x) => x.s === s).map((x) => (
                <button key={x.id} type="button" data-uzel={x.id} aria-pressed={x.id === vybrany} onClick={() => vyber(x.id)}
                  className={`ch-uzel${x.hlavni ? " hlavni" : ""}${sousedi.has(x.id) ? " soused" : x.id !== vybrany ? " mimo" : ""}`}>
                  <i className={`ti ${x.ikona}`} aria-hidden="true"></i><span>{x.nazev}<small className={`ch-b-${stavBloku(x.id).id}`}>{stavBloku(x.id).text}</small></span>
                </button>
              ))}
              </div>
            </div>
          ))}
        </div>
        <p style={{ fontSize: 13, color: barvy.textMekky, margin: "10px 0 0" }}>Klepni na blok a uvidíš, co je v něm nastavené automaticky, co stojí a proč, a jak na sebe bloky reagují. <span className="ch-cary">Pohyblivá čára znamená, že to aplikace dělá sama.</span></p>
      </div>
      <aside className="ch-detail" ref={detail} aria-live="polite">
        <h2>{u.nazev}</h2>
        <div>{u.popis}</div>
        {u.kdy && <div style={{ marginTop: 6 }}><b>Samo:</b> {u.kdy}</div>}
        <ReakceBloku blok={vybrany} onVyber={vyber} />
        <details><summary>Všechna propojení bloku ({dovnitr.length + ven.length})</summary>
          {seznam("Přichází sem z", dovnitr, 0)}
          {seznam("Jde dál do", ven, 1)}
        </details>
        <Odkazy sekce={u.nav ? [u.nav] : []} menu={menu} onSekce={onSekce} />
      </aside>
    </div>
  );
}

// menu = položky, které přihlášený vidí; odkaz na jinou sekci se neukáže.
export default function ChodAplikace({ menu, onSekce, onZakazka, vyvoj = false }) {
  const [pohled, setPohled] = useState("prace");
  const [blok, setBlok] = useState("fronta"); // vybraný blok v mapě pro vývoj
  const maPrubeh = menu.some((n) => n.id === "prubeh");
  const [zakazky, setZakazky] = useState([]);
  const [chyba, setChyba] = useState(false);
  useEffect(() => {
    let zruseno = false;
    Promise.all([
      supabase.from("app_settings").select("value").eq("key", NASTAVENI_KEY).maybeSingle(),
      maPrubeh ? supabase.from("zakazky_prubeh").select("*").eq("stav", "otevrena") : { data: [] },
    ]).then(([nast, z]) => {
      if (zruseno) return;
      if (!nast.error) pouzijNastaveni(nast.data?.value || null);
      setChyba(!!z.error);
      setZakazky(z.data || []);
    }, () => { if (!zruseno) setChyba(true); });
    return () => { zruseno = true; };
  }, [maPrubeh]);
  const proVyvoj = pohled === "automaty" || pohled === "reakce";
  const volba = (id, text) => <button type="button" className="ch-volba" aria-pressed={pohled === id} onClick={() => setPohled(id)}>{text}</button>;
  return (
    <div className="ch">
      <style>{CSS + CSS_POHLEDY}</style>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
        <h1 style={nadpis}>Chod aplikace</h1>
        {vyvoj && <div className="ch-volby" role="group" aria-label="Pro koho">
          <button type="button" className="ch-volba" aria-pressed={!proVyvoj} onClick={() => setPohled("prace")}>Pro zaměstnance</button>
          <button type="button" className="ch-volba" aria-pressed={proVyvoj} onClick={() => setPohled("automaty")}>Pro vývoj</button>
        </div>}
      </div>
      <div className="ch-volby ch-zalozky" role="group" aria-label="Pohled">
        {proVyvoj ? <>{volba("automaty", "Co je automatické")}{volba("reakce", "Mapa bloků")}</> : <>{volba("prace", "Moje práce")}{volba("cesta", "Cesta zakázky")}</>}
      </div>
      {chyba && <div role="alert" style={{ color: barvy.chyba, fontSize: 13, marginBottom: 10 }}>Počty zakázek se nepodařilo načíst. Diagram funguje i bez nich.</div>}
      {pohled === "prace" && <MojePrace menu={menu} onSekce={onSekce} vychozi={maPrubeh ? "ob" : "re"} />}
      {pohled === "cesta" && <CestaZakazky zakazky={zakazky} menu={menu} onSekce={onSekce} onZakazka={onZakazka} maPrubeh={maPrubeh} />}
      {vyvoj && pohled === "automaty" && <Automatizace onBlok={(id) => { setBlok(id); setPohled("reakce"); }} />}
      {vyvoj && pohled === "reakce" && <Propojeni menu={menu} onSekce={onSekce} vychozi={blok} />}
    </div>
  );
}
