// ─── Editor technické kontroly FVE (Formuláře zakázky) ───────────────────────
// Stringy, střídače, baterie a měřicí body spojitosti se přidávají po řádcích,
// fotky se zmenší a uloží přímo k vyplněnému formuláři (jdou do PDF i Wordu).
import { useState } from "react";
import { HLAVICKY, ZAVERY, FOTO_SKUPINY, novyString, novyStridac, novaBaterie, novyBod, fotkaNaData } from "./kontrolaFve.js";

const pole = { border: "1px solid #cbd5e1", borderRadius: 8, padding: "6px 8px", fontSize: 13, fontFamily: "inherit", width: "100%", boxSizing: "border-box", background: "#fff" };
const lbl = { display: "block", fontSize: 11.5, fontWeight: 600, color: "#475569", marginBottom: 2 };
const sada = { border: "1px solid #e2e8f0", borderRadius: 10, padding: "8px 12px 12px", margin: 0 };
const legenda = { fontWeight: 800, fontSize: 13, padding: "0 4px" };
const mrizka = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 8 };
const tlMale = { background: "#fff", color: "#0369a1", border: "1px dashed #93c5fd", borderRadius: 8, padding: "5px 10px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" };
const tlSmazat = { background: "none", border: "none", color: "#b91c1c", cursor: "pointer", fontSize: 12.5, fontFamily: "inherit", padding: 0 };

function Pole({ id, label, value, onChange, sirka, dlouhe, typ }) {
  return (
    <div style={sirka ? { gridColumn: `span ${sirka}` } : undefined}>
      <label htmlFor={id} style={lbl}>{label}</label>
      {dlouhe
        ? <textarea id={id} style={{ ...pole, minHeight: 60 }} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} type={typ || "text"} inputMode={typ === "cislo" ? "decimal" : undefined} style={pole} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

function Zaskrt({ label, value, onChange }) {
  return <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, alignSelf: "end", paddingBottom: 6 }}><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /> {label}</label>;
}

export default function KontrolaFveEditor({ h, setH }) {
  const [fotoChyba, setFotoChyba] = useState("");
  const set = (k, v) => setH({ ...h, [k]: v });
  const setRadek = (seznam, i, k, v) => set(seznam, h[seznam].map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const pridat = (seznam, radek) => set(seznam, [...(h[seznam] || []), radek]);
  const odebrat = (seznam, i) => set(seznam, h[seznam].filter((_, j) => j !== i));

  const nahratFotky = async (skupina, popis, files) => {
    setFotoChyba("");
    const nove = [];
    for (const f of [...(files || [])]) {
      try { nove.push({ skupina, popis, ...(await fotkaNaData(f)) }); } catch { setFotoChyba(`Fotku „${f.name}“ se nepodařilo načíst.`); }
    }
    if (nove.length) setH((x) => ({ ...x, fotky: [...(x.fotky || []), ...nove] }));
  };

  return (
    <>
      <fieldset style={sada}>
        <legend style={legenda}>Záhlaví a zápatí</legend>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          {HLAVICKY.map(([k, t]) => (
            <label key={k} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
              <input type="radio" name="kfve-hlavicka" checked={h.hlavicka === k} onChange={() => set("hlavicka", k)} /> {t}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset style={sada}>
        <legend style={legenda}>Základní údaje</legend>
        <div style={mrizka}>
          <Pole id="kfve-adresa" label="Adresa instalace" value={h.adresa} onChange={(v) => set("adresa", v)} sirka={2} />
          <Pole id="kfve-datum" label="Datum" value={h.datum} onChange={(v) => set("datum", v)} />
          <Pole id="kfve-technik" label="Jméno technika" value={h.technik} onChange={(v) => set("technik", v)} />
          <Pole id="kfve-popis" label="Popis zkoušené práce" value={h.popis} onChange={(v) => set("popis", v)} sirka={2} />
          <Pole id="kfve-pristroj" label="Měřicí přístroj, v. č." value={h.pristroj} onChange={(v) => set("pristroj", v)} sirka={2} />
          <Pole id="kfve-ozareni" label="Ozáření (W/m²)" value={h.ozareni} onChange={(v) => set("ozareni", v)} />
          <Pole id="kfve-teplota" label="Teplota panelů (°C)" value={h.teplota} onChange={(v) => set("teplota", v)} />
        </div>
      </fieldset>

      {(h.stringy || []).map((s, i) => {
        const p = (k, label, o = {}) => <Pole id={`kfve-s${i}-${k}`} label={label} value={s[k]} onChange={(v) => setRadek("stringy", i, k, v)} {...o} />;
        return (
          <fieldset key={i} style={sada}>
            <legend style={legenda}>String {i + 1}</legend>
            <div style={mrizka}>
              {p("modul", "Modul", { sirka: 2 })}{p("ks", "Množství (ks)")}
              {p("vocStc", "Voc (stc) (V)")}{p("iscStc", "Isc (stc) (A)")}
              {p("ochranaTyp", "Nadproud. ochrana – typ")}{p("ochranaHodnoty", "In (A) / Un DC (V) / kA")}
              {p("rozvodTyp", "Rozvod – typ")}{p("fazeMm", "Fáze (mm²)")}{p("zemMm", "Zem (mm²)")}
              {p("vocMer", "Voc naměřené (V)")}{p("iscMer", "Isc / Iprov. naměřené (A)")}
              <Zaskrt label="Kontrola polarity OK" value={s.polarita} onChange={(v) => setRadek("stringy", i, "polarita", v)} />
              {p("izolU", "Izolace – zkušební napětí (V)")}{p("izolPlus", "Izolace + proti zemi (MΩ)")}{p("izolMinus", "Izolace − proti zemi (MΩ)")}
            </div>
            {h.stringy.length > 1 && <button type="button" style={{ ...tlSmazat, marginTop: 6 }} onClick={() => odebrat("stringy", i)}>Odebrat string {i + 1}</button>}
          </fieldset>
        );
      })}
      <div><button type="button" style={tlMale} onClick={() => pridat("stringy", novyString(h.stringy?.[h.stringy.length - 1]?.modul || ""))}>+ String</button></div>

      <fieldset style={sada}>
        <legend style={legenda}>Odpojovač pole</legend>
        <div style={mrizka}>
          <Pole id="kfve-odp-h" label="In (A) / Un (V)" value={h.odpojovacHodnoty} onChange={(v) => set("odpojovacHodnoty", v)} />
          <Pole id="kfve-odp-u" label="Umístění" value={h.odpojovacUmisteni} onChange={(v) => set("odpojovacUmisteni", v)} sirka={2} />
          <div>
            <label htmlFor="kfve-odp-f" style={lbl}>Kontrola funkce</label>
            <select id="kfve-odp-f" style={pole} value={h.odpojovacFunkce || ""} onChange={(e) => set("odpojovacFunkce", e.target.value)}><option value="">—</option><option>ANO</option><option>NE</option></select>
          </div>
        </div>
      </fieldset>

      <fieldset style={sada}>
        <legend style={legenda}>Střídače</legend>
        {(h.stridace || []).map((s, i) => (
          <div key={i} style={{ ...mrizka, alignItems: "end", marginBottom: 6 }}>
            <Pole id={`kfve-st${i}-m`} label={`Střídač ${i + 1} – výrobce a model`} value={s.model} onChange={(v) => setRadek("stridace", i, "model", v)} />
            <Pole id={`kfve-st${i}-sn`} label="Výrobní číslo" value={s.sn} onChange={(v) => setRadek("stridace", i, "sn", v)} />
            <div>
              <label htmlFor={`kfve-st${i}-f`} style={lbl}>Správně funguje</label>
              <select id={`kfve-st${i}-f`} style={pole} value={s.funguje || ""} onChange={(e) => setRadek("stridace", i, "funguje", e.target.value)}><option value="">—</option><option>ANO</option><option>NE</option></select>
            </div>
            <button type="button" style={{ ...tlSmazat, justifySelf: "start", paddingBottom: 8 }} onClick={() => odebrat("stridace", i)}>Odebrat</button>
          </div>
        ))}
        <button type="button" style={tlMale} onClick={() => pridat("stridace", novyStridac())}>+ Střídač</button>
      </fieldset>

      <fieldset style={sada}>
        <legend style={legenda}>Baterie</legend>
        {(h.baterie || []).map((b, i) => (
          <div key={i} style={{ ...mrizka, alignItems: "end", marginBottom: 8, paddingBottom: 8, borderBottom: "1px solid #f1f5f9" }}>
            <Pole id={`kfve-b${i}-m`} label={`Baterie ${i + 1} – výrobce a model`} value={b.model} onChange={(v) => setRadek("baterie", i, "model", v)} />
            <Pole id={`kfve-b${i}-k`} label="Kapacita (kWh)" value={b.kwh} onChange={(v) => setRadek("baterie", i, "kwh", v)} />
            <Pole id={`kfve-b${i}-sn`} label="Výrobní číslo" value={b.sn} onChange={(v) => setRadek("baterie", i, "sn", v)} />
            <Pole id={`kfve-b${i}-soh`} label="SOH (%)" value={b.soh} onChange={(v) => setRadek("baterie", i, "soh", v)} />
            <Zaskrt label="Bez chyb BMS" value={b.bms} onChange={(v) => setRadek("baterie", i, "bms", v)} />
            <Zaskrt label="Funguje" value={b.funguje} onChange={(v) => setRadek("baterie", i, "funguje", v)} />
            <button type="button" style={{ ...tlSmazat, justifySelf: "start", paddingBottom: 8 }} onClick={() => odebrat("baterie", i)}>Odebrat</button>
          </div>
        ))}
        <button type="button" style={tlMale} onClick={() => pridat("baterie", novaBaterie())}>+ Baterie</button>
        {(h.baterie || []).length > 0 && (
          <div style={{ ...mrizka, marginTop: 8 }}>
            <Pole id="kfve-b-str" label="Připojeno ke střídači" value={h.baterieStridac} onChange={(v) => set("baterieStridac", v)} />
            <Pole id="kfve-b-um" label="Umístění, větrání, teplota" value={h.baterieUmisteni} onChange={(v) => set("baterieUmisteni", v)} sirka={2} />
          </div>
        )}
      </fieldset>

      <fieldset style={sada}>
        <legend style={legenda}>Spojitost ochranného vodiče a pospojování</legend>
        <div style={{ ...mrizka, marginBottom: 8 }}>
          <Pole id="kfve-sp-bod" label="Vztažný bod" value={h.spojitostBod} onChange={(v) => set("spojitostBod", v)} sirka={2} />
          <Zaskrt label="≥ 200 mA, obě polarity, šňůry vykompenzovány" value={h.spojitostKomp} onChange={(v) => set("spojitostKomp", v)} />
        </div>
        {(h.body || []).map((b, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,2fr) minmax(0,1fr) auto auto", gap: 8, alignItems: "end", marginBottom: 6 }}>
            <Pole id={`kfve-bod${i}-m`} label={i === 0 ? "Měřicí bod" : ""} value={b.misto} onChange={(v) => setRadek("body", i, "misto", v)} />
            <Pole id={`kfve-bod${i}-o`} label={i === 0 ? "Odpor (Ω)" : ""} value={b.ohm} onChange={(v) => setRadek("body", i, "ohm", v)} />
            <Zaskrt label="Vyhovuje" value={b.vyhovuje} onChange={(v) => setRadek("body", i, "vyhovuje", v)} />
            <button type="button" aria-label={`Odebrat bod ${b.misto}`} style={{ ...tlSmazat, paddingBottom: 8 }} onClick={() => odebrat("body", i)}>✕</button>
          </div>
        ))}
        <button type="button" style={tlMale} onClick={() => pridat("body", novyBod())}>+ Měřicí bod</button>
      </fieldset>

      <fieldset style={sada}>
        <legend style={legenda}>Fotodokumentace</legend>
        {FOTO_SKUPINY.map((g) => {
          const fotky = (h.fotky || []).map((f, i) => ({ ...f, i })).filter((f) => f.skupina === g.id);
          return (
            <div key={g.id} style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 4 }}>{g.nazev}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                {[...g.sloty, "Další foto"].map((slot) => (
                  <label key={slot} style={{ ...tlMale, display: "inline-block" }}>
                    📷 {slot}
                    <input type="file" accept="image/*" multiple style={{ display: "none" }} onChange={(e) => { nahratFotky(g.id, slot === "Další foto" ? "" : slot, e.target.files); e.target.value = ""; }} />
                  </label>
                ))}
              </div>
              {fotky.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
                  {fotky.map((f) => (
                    <div key={f.i}>
                      <img src={f.data} alt={f.popis || g.nazev} style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", borderRadius: 6, border: "1px solid #e2e8f0" }} />
                      <input aria-label="Popis fotky" style={{ ...pole, fontSize: 12, padding: "4px 6px", marginTop: 2 }} value={f.popis} placeholder="Popis fotky"
                        onChange={(e) => set("fotky", h.fotky.map((x, j) => (j === f.i ? { ...x, popis: e.target.value } : x)))} />
                      <button type="button" style={tlSmazat} onClick={() => odebrat("fotky", f.i)}>Odebrat</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {fotoChyba && <div role="alert" style={{ fontSize: 12.5, color: "#b91c1c" }}>{fotoChyba}</div>}
      </fieldset>

      <fieldset style={sada}>
        <legend style={legenda}>Celková kontrola</legend>
        <div style={mrizka}>
          <Pole id="kfve-termo" label="Termokamera (panely, kabeláž, rozvaděče, měniče, baterie)" value={h.termo} onChange={(v) => set("termo", v)} sirka={2} dlouhe />
          <Pole id="kfve-kom" label="Komentáře, závady, doporučení" value={h.komentar} onChange={(v) => set("komentar", v)} sirka={2} dlouhe />
          <div style={{ gridColumn: "span 2" }}>
            <span style={lbl}>Závěr</span>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              {ZAVERY.map(([k, t]) => (
                <label key={k} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
                  <input type="radio" name="kfve-zaver" checked={h.zaver === k} onChange={() => set("zaver", k)} /> {t}
                </label>
              ))}
            </div>
          </div>
          <Pole id="kfve-pristi" label="Příští kontrola" value={h.pristiKontrola} onChange={(v) => set("pristiKontrola", v)} />
        </div>
      </fieldset>
    </>
  );
}
