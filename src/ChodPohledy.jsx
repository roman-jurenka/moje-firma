// ─── Chod aplikace: pohledy Moje práce (zaměstnanci) a Pro vývoj ─────────────
// Texty kroků jsou v chodAplikace.js, automatika a reakce v chodVyvoj.js.
import { useEffect, useState } from "react";
import { supabase } from "./supabase.js";
import { barvy, tlacitkoObrys } from "./ui.js";
import { FAZE, TYPY, nazevFaze, pravidlo, sekceById, ukolyPro } from "./prubehFaze.js";
import { KROKY, UZLY, uzelById } from "./chodAplikace.js";
import { AUTOMATY, NAPOSLEDY, OVERENO, REAKCE, STAVY } from "./chodVyvoj.js";

export const CSS_POHLEDY = `
.ch-zalozky{margin-bottom:14px}
.ch-prace{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px;list-style:none;margin:0;padding:0}
.ch-prace>li,.ch-blok{background:#fff;border:1px solid ${barvy.okraj};border-radius:8px;padding:14px;font-size:14px;line-height:1.5}
.ch-prace>li{border-top:4px solid var(--b)}
.ch-prace h3,.ch-blok h3{margin:0 0 6px;font-size:16px;font-weight:700}
.ch-prace h4{margin:10px 0 2px;font-size:13px;font-weight:700}
.ch-prace ul{margin:0;padding-left:18px}
.ch-denne{background:#fff;border:1px solid ${barvy.okraj};border-radius:8px;padding:6px 14px;margin:0 0 16px;list-style:none}
.ch-denne li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;font-size:14px;flex-wrap:wrap}
.ch-denne li+li{border-top:1px solid ${barvy.okraj}}
.ch-stav{display:inline-block;border-radius:5px;padding:1px 7px;font-size:12px;font-weight:700;white-space:nowrap}
.ch-stav.samo{background:#DCFCE7;color:#166534}.ch-stav.castecne{background:#FEF3C7;color:#854D0E}
.ch-stav.rucne{background:#E5E7EB;color:#374151}.ch-stav.stoji{background:#B91C1C;color:#fff}
.ch-bloky{columns:340px;column-gap:12px}
.ch-blok{break-inside:avoid;margin-bottom:12px}
.ch-detail summary{cursor:pointer;font-weight:700;margin-top:14px;min-height:32px}
.ch-automat{padding:9px 0;border-top:1px solid ${barvy.okraj}}
.ch-automat div{font-size:13px;color:${barvy.textMekky};overflow-wrap:anywhere}
.ch-uzel .ch-b-stoji{color:#B91C1C;font-weight:700}.ch-uzel .ch-b-vazne{color:#9A3412;font-weight:700}
.ch-uzel[aria-pressed=true] small{color:#fff}
.ch-zadrhel{border:1px solid #FCA5A5;border-left:4px solid #B91C1C;background:#FEF2F2;border-radius:6px;padding:9px 11px;margin-top:8px}
.ch-zadrhel.vazne{border-color:#FDBA74;border-left-color:#C2410C;background:#FFF7ED}
.ch-zadrhel p{margin:4px 0 0}
.ch-radek{padding:7px 0;border-top:1px solid ${barvy.okraj}}.ch-radek small{display:block;color:${barvy.textMekky};font-size:12.5px;overflow-wrap:anywhere}
.ch-nazev{border:none;background:none;padding:6px 0;font:inherit;font-weight:700;color:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px;text-align:left}
.ch-reakce{border-left:3px solid ${barvy.akcent};padding-left:10px;margin-top:10px}
@media (max-width:700px){.ch-prace{grid-template-columns:minmax(0,1fr)}.ch-bloky{columns:1}}
`;

const ROLE = [["ob", "Obchod", ["ob"]], ["bo", "Back office", ["bo", "uz"]], ["re", "Realizace", ["re"]]];
// Co se dělá pořád, bez ohledu na krok zakázky: [co, id sekce].
const DENNE = {
  ob: [["Projdi nové poptávky a zavolej", "obchod"], ["Odpověz na e-maily zákazníků", "posta"], ["Zkontroluj dnešní obhlídky", "calendar"]],
  bo: [["Zkontroluj zakázky po termínu", "backoffice"], ["Přiřaď došlé doklady k zakázkám", "invoices"], ["Odpověz na e-maily zákazníků a úřadů", "posta"]],
  re: [["Podívej se, kam se jede", "calendar"], ["Zapiš hodiny a zakázku, na které jsi byl", "attendance"], ["Nahraj fotky z práce", "fotoupload"], ["Vyfoť účtenku", "uctenky"]],
};

const Volby = ({ popis, moznosti, vybrano, onVyber }) => (
  <div className="ch-volby" role="group" aria-label={popis} style={{ marginBottom: 12 }}>
    {moznosti.map(([id, text]) => <button key={id} type="button" className="ch-volba" aria-pressed={id === vybrano} onClick={() => onVyber(id)}>{text}</button>)}
  </div>
);

export function MojePrace({ menu, onSekce, vychozi }) {
  const [role, setRole] = useState(vychozi);
  const [typ, setTyp] = useState("FVE");
  const sekce = ROLE.find((r) => r[0] === role)[2];
  const kroky = sekce.flatMap((s) => FAZE.filter((f) => f.sekce === s && pravidlo(f, typ) !== "-"));
  return (
    <>
      <Volby popis="Oddělení" moznosti={ROLE} vybrano={role} onVyber={setRole} />
      <h2 style={{ fontSize: 16, margin: "0 0 8px" }}>Průběžně</h2>
      <ul className="ch-denne">
        {DENNE[role].map(([co, nav]) => {
          const n = menu.find((x) => x.id === nav);
          return <li key={co}><span>{co}</span>{n && <button type="button" style={tlacitkoObrys("male")} onClick={() => onSekce(nav)}>Otevřít {n.label}</button>}</li>;
        })}
      </ul>
      <h2 style={{ fontSize: 16, margin: "0 0 8px" }}>U každé zakázky</h2>
      <Volby popis="Typ zakázky" moznosti={TYPY.map((t) => [t.id, t.label.split(" — ")[1].replace(/ \(.*/, "")])} vybrano={typ} onVyber={setTyp} />
      {kroky.length === 0 && <p>U tohoto typu zakázky tady není žádný krok.</p>}
      <ol className="ch-prace">
        {kroky.map((f, i) => {
          const info = KROKY[f.id];
          return (
            <li key={f.id} style={{ "--b": sekceById[f.sekce].barva }}>
              <h3>{i + 1}. {nazevFaze(f, typ)}</h3>
              {pravidlo(f, typ) === "o" && <div style={{ color: barvy.textMekky, fontSize: 13 }}>Dělá se jen u některých zakázek.</div>}
              <h4>Co udělat</h4>
              <ul>{ukolyPro(f, typ).map((u) => <li key={u.id}>{u.text}</li>)}</ul>
              {info?.ulozi.length > 0 && <><h4>Kam to uložit</h4><ul>{info.ulozi.map(([co, kam]) => <li key={co}><b>{co}:</b> {kam}</li>)}</ul></>}
            </li>
          );
        })}
      </ol>
    </>
  );
}

const Stav = ({ id }) => <span className={`ch-stav ${id}`}>{STAVY[id].nazev}</span>;

export function Automatizace({ onBlok }) {
  const [stav, setStav] = useState("vse");
  const pocet = (s) => AUTOMATY.filter((a) => a[2] === s).length;
  const videt = AUTOMATY.filter((a) => stav === "vse" || a[2] === stav);
  return (
    <>
      <Volby popis="Stav automatiky" vybrano={stav} onVyber={setStav}
        moznosti={[["vse", `Vše ${AUTOMATY.length}`], ...Object.entries(STAVY).map(([id, s]) => [id, `${s.nazev} ${pocet(id)}`])]} />
      <p style={{ fontSize: 13, color: barvy.textMekky, margin: "0 0 12px" }}>{stav === "vse" ? Object.values(STAVY).map((s) => `${s.nazev}: ${s.popis}`).join(". ") : `${STAVY[stav].nazev}: ${STAVY[stav].popis}`}. Ověřeno {OVERENO}.</p>
      {videt.length === 0 && <p>V tomhle stavu teď nic není.</p>}
      <div className="ch-bloky">
        {UZLY.filter((u) => videt.some((a) => a[0] === u.id)).map((u) => (
          <section key={u.id} className="ch-blok" aria-label={u.nazev}>
            <h3><button type="button" className="ch-nazev" title="Otevřít blok v mapě" onClick={() => onBlok(u.id)}><i className={`ti ${u.ikona}`} aria-hidden="true"></i> {u.nazev}</button></h3>
            {videt.filter((a) => a[0] === u.id).map(([, co, s, kdy, kde, proc, reseni]) => (
              <div key={co} className="ch-automat">
                <span style={{ fontWeight: 600 }}>{co}</span> <Stav id={s} />
                <div>{kdy}</div>
                {kde && <div>V systému: {kde}</div>}
                {proc && <div style={{ color: barvy.text }}><b>{s === "stoji" ? "Proč to stojí" : "Zádrhel"}:</b> {proc}</div>}
                {reseni && <div style={{ color: barvy.text }}><b>Řešení:</b> {reseni}</div>}
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

// Živý údaj z databáze: kdy do bloku naposledy něco přišlo.
function Naposledy({ blok }) {
  const [kdy, setKdy] = useState(null);
  const [tabulka, popis] = NAPOSLEDY[blok] || [];
  useEffect(() => {
    if (!tabulka) return;
    let zruseno = false;
    supabase.from(tabulka).select("created_at").order("created_at", { ascending: false }).limit(1)
      .then(({ data }) => { if (!zruseno && data?.[0]?.created_at) setKdy(new Date(data[0].created_at)); }, () => {});
    return () => { zruseno = true; };
  }, [tabulka]);
  if (!kdy) return null;
  return <div style={{ marginTop: 6 }}><b>{popis}:</b> {kdy.toLocaleString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}</div>;
}

// Stav bloku, zádrhele s řešením a jak bloky reagují na sebe.
export function ReakceBloku({ blok, onVyber }) {
  const spousti = REAKCE.filter((r) => r.blok === blok);
  const reaguje = REAKCE.filter((r) => r.blok !== blok && r.pak.some((p) => p[0] === blok));
  const vse = AUTOMATY.filter((a) => a[0] === blok);
  const vazne = vse.filter((a) => a[5]).sort((a, b) => (b[2] === "stoji") - (a[2] === "stoji"));
  const radky = (nazev, a) => a.length > 0 && <><h3>{nazev}</h3>{a.map(([, co, s, kdy, kde]) => <div key={co} className="ch-radek"><b>{co}</b>{s === "castecne" && <> <Stav id={s} /></>}<small>{kdy}</small>{kde && <small>V systému: {kde}</small>}</div>)}</>;
  return (
    <>
      <Naposledy key={blok} blok={blok} />
      <h3>Kde je zádrhel</h3>
      {vazne.length === 0 && <div>O žádném nevíme (kontrola {OVERENO}).</div>}
      {vazne.map(([, co, s, , , proc, reseni]) => (
        <div key={co} className={`ch-zadrhel${s === "stoji" ? "" : " vazne"}`}>
          <b>{co}</b> <Stav id={s} />
          <p><b>{s === "stoji" ? "Proč to stojí" : "Kde to vázne"}:</b> {proc}</p>
          {reseni && <p><b>Řešení:</b> {reseni}</p>}
        </div>
      ))}
      {radky("Nastavené automaticky", vse.filter((a) => a[2] === "samo" || a[2] === "castecne"))}
      {radky("Dělá člověk", vse.filter((a) => a[2] === "rucne"))}
      {spousti.length > 0 && <h3>Když se tady něco stane</h3>}
      {spousti.map((r) => (
        <div key={r.kdyz} className="ch-reakce"><b>{r.kdyz}</b>
          {r.pak.map(([kam, co, s]) => <button key={kam + co} type="button" className="ch-vazba" onClick={() => onVyber(kam)}><b>{uzelById[kam].nazev}</b> <Stav id={s} /><small>{co}</small></button>)}
        </div>
      ))}
      {reaguje.length > 0 && <h3>Na co tento blok reaguje</h3>}
      {reaguje.map((r) => <button key={r.kdyz} type="button" className="ch-vazba" onClick={() => onVyber(r.blok)}><b>{r.kdyz}</b>{r.pak.filter((p) => p[0] === blok).map(([, co, s]) => <small key={co}>{co} <Stav id={s} /></small>)}</button>)}
    </>
  );
}
