// ─── Servis: servisní tickety navázané na zakázky ────────────────────────────
// Ticket zakládá kancelář i technik v terénu. Stavy Nový → Naplánovaný →
// V řešení → Čeká na díl → Vyřešený → Vyfakturovaný (+ Zrušený). Přiřazený
// technik dostane push notifikaci (trigger v DB) a událost v kalendáři.
// Fotky a práce/materiál se ukládají k zakázce s odkazem na ticket, takže se
// počítají do nákladů zakázky jako všechno ostatní.
// Použití: samostatná záložka menu (Servis) i záložka v detailu zakázky
// (contractId = jen tickety té zakázky).

import { useState, useEffect, useRef } from "react";
import { supabase } from "./supabase.js";
import { telefonKUlozeni } from "./telefon.js";
import * as ui from "./ui.js";
import { nahratFotkuZakazky, pocetFotekText } from "./fotkyZakazky.js";
import { OneDriveThumb, StorageLink } from "./storageUrl.jsx";
import { computeInvoiceTotals, nextInvNum } from "./invoicingUtils.js";
import { konecnaCenaNabidky, vypocetSlevy } from "./slevaNabidky.js";
import { ZARUKA_KEY, VYCHOZI_MESICE, stavZaruky, fmtDen } from "./zaruka.js";
import { TYPY, FAZE, PRVNI_FAZE } from "./prubehFaze.js";
import ServisniZprava from "./ServisniZprava.jsx";

const STAVY_TICKETU = ["Nový", "Naplánovaný", "V řešení", "Čeká na díl", "Vyřešený", "Vyfakturovaný", "Zrušený"];
const STAV_BARVA = {
  "Nový": ui.barvy.primarni, "Naplánovaný": ui.barvy.fialova, "V řešení": ui.barvy.varovani, "Čeká na díl": "#b45309",
  "Vyřešený": ui.barvy.uspech, "Vyfakturovaný": ui.barvy.textMekky, "Zrušený": ui.barvy.neutralni,
};
const UZAVRENE = ["Vyřešený", "Vyfakturovaný", "Zrušený"];
const PRIORITY = [["Nízká", ui.barvy.neutralni], ["Střední", ui.barvy.primarni], ["Vysoká", ui.barvy.chyba]];
const DOPRAVA_KC_KM = 6.5; // stejná sazba jako v Knize jízd

const fmtKc = (n) => `${Math.round(Number(n) || 0).toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} Kč`;
const fmtDatum = (iso) => (iso ? new Date(iso + "T00:00:00").toLocaleDateString("cs-CZ") : "");
const dnes = () => new Date().toLocaleDateString("sv-SE");
const zaDni = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv-SE"); };

const prazdnyFormular = (contractId = "") => ({
  contract_id: contractId ? String(contractId) : "", customer_id: "", zakHledat: "", hledat: "",
  zakRezim: "stavajici", novyZak: { name: "", phone: "", email: "", adresa: "" }, novaZakazka: false, nazev: "", popis: "", priorita: "Střední", placeny: false,
  technik_id: "", termin: "", adresa: "", kontakt: "", telefon: "",
});

export default function Servis({ contracts: zakazkyProps = [], customers: zakazniciProps = [], employees = [], currentUser, setCalendarEvents, contractId = null, onZakaznikZalozen, onZakazkaZalozena, onFakturaVystavena, onOtevritPrubeh, otevritPrubehId = null, onOtevrenoZPrubehu }) {
  // Zákazníci a servisní zakázky založené přímo tady (nový klient) — než se
  // promítnou do seznamů v appce, drží se lokálně.
  const [noviZakaznici, setNoviZakaznici] = useState([]);
  const [noveZakazky, setNoveZakazky] = useState([]);
  const customers = [...zakazniciProps, ...noviZakaznici.filter((c) => !zakazniciProps.some((x) => x.id === c.id))];
  // Datum předání doplněné tady (záruka) — než se promítne do seznamů v appce.
  const [datumyPredani, setDatumyPredani] = useState({});
  const contracts = [...zakazkyProps, ...noveZakazky.filter((c) => !zakazkyProps.some((x) => x.id === c.id))]
    .map((c) => (c.id in datumyPredani ? { ...c, datum_predani: datumyPredani[c.id] } : c));
  const [zarukyNast, setZarukyNast] = useState({});
  const [nastaveniZaruk, setNastaveniZaruk] = useState(false);
  const smiNastavit = ["admin", "manager"].includes(currentUser?.role);
  useEffect(() => {
    supabase.from("app_settings").select("value").eq("key", ZARUKA_KEY).maybeSingle().then(({ data }) => setZarukyNast(data?.value || {}));
  }, []);
  const ulozitDatumPredani = async (contractIdZ, datum) => {
    const { error } = await supabase.from("contracts").update({ datum_predani: datum || null }).eq("id", contractIdZ);
    if (error) { alert("Datum předání se nepodařilo uložit: " + error.message); return; }
    setDatumyPredani((m) => ({ ...m, [contractIdZ]: datum || null }));
  };
  const ulozitZaruky = async (nove) => {
    const { error } = await supabase.from("app_settings").upsert({ key: ZARUKA_KEY, value: nove, updated_at: new Date().toISOString() });
    if (error) { alert("Nastavení záruk se nepodařilo uložit: " + error.message); return; }
    setZarukyNast(nove);
  };
  const vlozeny = !!contractId;
  const [tickety, setTickety] = useState([]);
  const [nacteno, setNacteno] = useState(false);
  const [filtr, setFiltr] = useState("otevrene");
  const [druh, setDruh] = useState("vse"); // vse | placeny | zaruka
  const [nakladyTicketu, setNakladyTicketu] = useState({}); // ticket_id → { naklad, klient }
  const [hledat, setHledat] = useState("");
  const [formular, setFormular] = useState(null);     // nový / upravovaný ticket
  const [detailId, setDetailId] = useState(null);
  const [ukladam, setUkladam] = useState(false);
  // Tři panely (Outlook): na širokém displeji seznam ticketů vlevo, detail vpravo
  const [siroke, setSiroke] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1180px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1180px)");
    const h = (e) => setSiroke(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);

  useEffect(() => {
    let q = supabase.from("service_tickets").select("*").order("created_at", { ascending: false });
    if (contractId) q = q.eq("contract_id", contractId);
    q.then(({ data }) => {
      setTickety(data || []); setNacteno(true);
      // Příchod z Průběhu (servisní zakázka) → rovnou otevřít její ticket.
      const t = otevritPrubehId && (data || []).find((x) => x.prubeh_id === otevritPrubehId);
      if (t) setDetailId(t.id);
      if (otevritPrubehId) onOtevrenoZPrubehu?.();
    });
    // náklady servisu po ticketech (záruka = platíme my, placený = fakturuje se zákazníkovi)
    supabase.from("contract_cost_entries").select("ticket_id, amount_cost, amount_client, date").not("ticket_id", "is", null)
      .then(({ data }) => {
        const m = {};
        for (const x of data || []) {
          const k = x.ticket_id; m[k] = m[k] || { naklad: 0, klient: 0, rok: 0 };
          m[k].naklad += Number(x.amount_cost) || 0; m[k].klient += Number(x.amount_client) || 0;
          if (String(x.date || "").startsWith(String(new Date().getFullYear()))) m[k].rok += Number(x.amount_cost) || 0;
        }
        setNakladyTicketu(m);
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- otevritPrubehId se čte jen při načtení
  }, [contractId]);

  const zakazka = (id) => contracts.find((c) => c.id === Number(id));
  const zakaznik = (id) => customers.find((c) => c.id === Number(id));
  const technik = (id) => employees.find((e) => e.id === Number(id));
  const technici = employees.filter((e) => !e.archived && (!e.status || e.status === "Aktivní"));
  const mojeId = currentUser?.employeeId;

  // ── Kalendář technika: událost se drží v souladu s technikem a termínem ──
  const synchronizovatKalendar = async (t) => {
    const k = zakazka(t.contract_id);
    const z = zakaznik(t.customer_id);
    const chceUdalost = t.technik_id && t.termin && t.stav !== "Zrušený";
    if (!chceUdalost) {
      if (t.calendar_event_id) {
        await supabase.from("calendar_events").delete().eq("id", t.calendar_event_id);
        setCalendarEvents?.((ev) => ev.filter((e) => e.id !== t.calendar_event_id));
        await supabase.from("service_tickets").update({ calendar_event_id: null }).eq("id", t.id);
        return { ...t, calendar_event_id: null };
      }
      return t;
    }
    const udalost = {
      employee_id: Number(t.technik_id), employee_name: technik(t.technik_id)?.name || null, date: t.termin,
      work_type: "Servis", title: `🔧 ${t.cislo} ${t.nazev}`, customer_name: z?.name || null, customer_company: z?.company || null,
      address: t.adresa || k?.address || null, contact_name: t.kontakt || null, contact_phone: t.telefon || null,
      work_description: [t.popis, k ? `Zakázka ${k.code || ""} ${k.name}` : null, t.placeny ? "Placený servis" : "Záruka"].filter(Boolean).join("\n"),
      contract_id: t.contract_id,
    };
    if (t.calendar_event_id) {
      const { data } = await supabase.from("calendar_events").update(udalost).eq("id", t.calendar_event_id).select().single();
      if (data) { setCalendarEvents?.((ev) => ev.map((e) => (e.id === data.id ? data : e))); return t; }
    }
    const { data: nova } = await supabase.from("calendar_events").insert(udalost).select().single();
    if (!nova) return t;
    setCalendarEvents?.((ev) => [...ev, nova]);
    await supabase.from("service_tickets").update({ calendar_event_id: nova.id }).eq("id", t.id);
    return { ...t, calendar_event_id: nova.id };
  };

  // Nový klient / zákazník bez zakázky: založí se servisní zakázka (typ SRV)
  // s kódem stejně jako v Zakázkách (SRV-RRM-INICIÁLY-0001).
  const zalozitServisniZakazku = async (zak, adresa) => {
    const ted = new Date();
    const rok = ted.getFullYear() % 100, mesic = ted.getMonth() + 1;
    const { data: poradi } = await supabase.rpc("next_contract_code_number", { p_type: "SRV", p_year: rok, p_month: mesic });
    const inicialy = (currentUser?.name || "").trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join("").toUpperCase().slice(0, 3) || "XX";
    const kod = poradi != null ? `SRV-${rok}${mesic}-${inicialy}-${String(poradi).padStart(4, "0")}` : null;
    const { data, error } = await supabase.from("contracts").insert({
      name: `Servis · ${zak.name}`, customer_id: zak.id, type: "SRV", status: "Nová", code: kod, address: adresa || zak.address || null,
    }).select().single();
    if (error) throw new Error("Servisní zakázku se nepodařilo založit: " + error.message);
    // Servis je typ zakázky: založí se i v Průběhu (fáze, úkoly, fakturace jako u každé
    // zakázky). Databáze k ní sama vytvoří servisní ticket (evidence) — ten se pak jen doplní.
    const { data: pr, error: prErr } = await supabase.from("zakazky_prubeh").insert({
      nazev: data.name, customer_id: zak.id, typ: "SRV", contract_id: data.id, misto_adresa: data.address,
      faze: PRVNI_FAZE, stav: "otevrena", vlastnik_obchod: currentUser?.name || null,
      dalsi_krok: FAZE[0]?.ukoly?.[0]?.text || null, dalsi_krok_kdo: currentUser?.name || null,
    }).select("id").single();
    if (prErr) throw new Error("Servisní zakázku se nepodařilo založit v Průběhu: " + prErr.message);
    data._prubehId = pr.id;
    setNoveZakazky((z) => [...z, data]);
    onZakazkaZalozena?.(data);
    return data;
  };

  const ulozitTicket = async () => {
    const f = formular;
    const novyKlient = !f.id && f.zakRezim === "novy";
    const zakBezZakazky = !f.id && !novyKlient && f.customer_id && !contracts.some((k) => k.customer_id === Number(f.customer_id));
    const zalozitZakazku = !f.contract_id && (novyKlient || zakBezZakazky || (f.novaZakazka && f.customer_id));
    if (novyKlient && !f.novyZak.name.trim()) { alert("Zadej jméno nového zákazníka."); return; }
    if (!f.contract_id && !zalozitZakazku) { alert("Vyber zákazníka a zakázku, ke které servis patří."); return; }
    if (!f.nazev.trim()) { alert("Napiš krátce, co nefunguje."); return; }
    setUkladam(true);
    let contractIdNovy = f.contract_id ? Number(f.contract_id) : null;
    let prubehIdNovy = null;
    let customerIdNovy = f.customer_id ? Number(f.customer_id) : null;
    try {
      if (novyKlient) {
        const { data: c, error } = await supabase.from("customers").insert({
          name: f.novyZak.name.trim(), phone: telefonKUlozeni(f.novyZak.phone) || null, email: f.novyZak.email.trim() || null,
          address: (f.novyZak.adresa || "").trim() || f.adresa.trim() || "", tag: "Nový",
        }).select().single();
        if (error) throw new Error("Zákazníka se nepodařilo založit: " + error.message);
        setNoviZakaznici((z) => [...z, c]);
        onZakaznikZalozen?.(c);
        customerIdNovy = c.id;
        const k = await zalozitServisniZakazku(c, f.adresa.trim() || (f.novyZak.adresa || "").trim());
        contractIdNovy = k.id; prubehIdNovy = k._prubehId;
      } else if (zalozitZakazku) {
        const k = await zalozitServisniZakazku(zakaznik(customerIdNovy), f.adresa.trim());
        contractIdNovy = k.id; prubehIdNovy = k._prubehId;
      }
    } catch (e) {
      setUkladam(false); alert(e.message); return;
    }
    const k = zakazka(contractIdNovy);
    const zaznam = {
      contract_id: contractIdNovy, customer_id: customerIdNovy || k?.customer_id || null, nazev: f.nazev.trim(), popis: f.popis.trim() || null,
      priorita: f.priorita, placeny: f.placeny, technik_id: f.technik_id ? Number(f.technik_id) : null, termin: f.termin || null,
      adresa: f.adresa.trim() || null, kontakt: f.kontakt.trim() || null, telefon: telefonKUlozeni(f.telefon) || null,
    };
    // S technikem a termínem je ticket rovnou naplánovaný.
    if (!f.id && zaznam.technik_id && zaznam.termin) zaznam.stav = "Naplánovaný";
    // Nová servisní zakázka: ticket už založila databáze spolu se zakázkou v Průběhu → jen doplnit.
    const dotaz = f.id
      ? supabase.from("service_tickets").update(zaznam).eq("id", f.id).select().single()
      : prubehIdNovy
      ? supabase.from("service_tickets").update({ ...zaznam, zalozil: currentUser?.name || null }).eq("prubeh_id", prubehIdNovy).select().single()
      : supabase.from("service_tickets").insert({ ...zaznam, zalozil: currentUser?.name || null }).select().single();
    const { data, error } = await dotaz;
    if (error) { setUkladam(false); alert("Ticket se nepodařilo uložit: " + error.message); return; }
    const t = await synchronizovatKalendar(data);
    setTickety((ts) => (f.id ? ts.map((x) => (x.id === t.id ? t : x)) : [t, ...ts]));
    setUkladam(false);
    setFormular(null);
    setDetailId(t.id);
  };

  const zmenitStav = async (t, stav) => {
    const patch = { stav, vyreseno_at: ["Vyřešený", "Vyfakturovaný"].includes(stav) ? (t.vyreseno_at || new Date().toISOString()) : null };
    const { data, error } = await supabase.from("service_tickets").update(patch).eq("id", t.id).select().single();
    if (error) { alert("Stav se nepodařilo změnit: " + error.message); return; }
    const nove = await synchronizovatKalendar(data);
    setTickety((ts) => ts.map((x) => (x.id === nove.id ? nove : x)));
  };

  const ulozitReseni = async (t, reseni) => {
    const { data, error } = await supabase.from("service_tickets").update({ reseni: reseni.trim() || null }).eq("id", t.id).select().single();
    if (error) { alert("Řešení se nepodařilo uložit: " + error.message); return; }
    setTickety((ts) => ts.map((x) => (x.id === data.id ? data : x)));
  };

  const otevritFormular = (t) => {
    if (!t) { setFormular(prazdnyFormular(contractId)); return; }
    setFormular({
      id: t.id, contract_id: String(t.contract_id), customer_id: t.customer_id ? String(t.customer_id) : "", zakHledat: "", hledat: "", nazev: t.nazev || "", popis: t.popis || "", priorita: t.priorita,
      placeny: t.placeny, technik_id: t.technik_id ? String(t.technik_id) : "", termin: t.termin || "",
      adresa: t.adresa || "", kontakt: t.kontakt || "", telefon: t.telefon || "",
    });
  };

  // ── Seznam ──
  const q = hledat.trim().toLowerCase();
  const viditelne = tickety
    .filter((t) => filtr === "vse"
      || (filtr === "otevrene" && !UZAVRENE.includes(t.stav))
      || (filtr === "moje" && !UZAVRENE.includes(t.stav) && mojeId && t.technik_id === mojeId)
      || (filtr === "vyresene" && UZAVRENE.includes(t.stav)))
    .filter((t) => druh === "vse" || (druh === "placeny" ? t.placeny : !t.placeny))
    .filter((t) => !q || [t.cislo, t.nazev, t.popis, zakazka(t.contract_id)?.name, zakazka(t.contract_id)?.code, zakaznik(t.customer_id)?.name, technik(t.technik_id)?.name]
      .some((x) => String(x || "").toLowerCase().includes(q)));
  const pocet = (fn) => tickety.filter(fn).length;
  const filtry = [
    ["otevrene", "Otevřené", pocet((t) => !UZAVRENE.includes(t.stav))],
    ...(mojeId ? [["moje", "Moje", pocet((t) => !UZAVRENE.includes(t.stav) && t.technik_id === mojeId)]] : []),
    ["vyresene", "Vyřešené", pocet((t) => UZAVRENE.includes(t.stav))],
    ["vse", "Vše", tickety.length],
  ];
  const detail = tickety.find((t) => t.id === detailId);
  // souhrn záruka × placený (náklady z práce a materiálu zapsaných k ticketům)
  const souhrnDruhu = (placeny) => {
    const ts = tickety.filter((t) => !!t.placeny === placeny);
    return { pocet: ts.length, naklad: ts.reduce((s0, t) => s0 + (nakladyTicketu[t.id]?.naklad || 0), 0), rok: ts.reduce((s0, t) => s0 + (nakladyTicketu[t.id]?.rok || 0), 0), klient: ts.reduce((s0, t) => s0 + (nakladyTicketu[t.id]?.klient || 0), 0) };
  };
  const sZaruka = souhrnDruhu(false), sPlaceny = souhrnDruhu(true);
  const kc0 = (v) => `${Math.round(v).toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} Kč`;

  return (
    <div style={{ textAlign: "left" }}>
      {!vlozeny ? (
        // Tlačítko uprostřed — vpravo nahoře ho překrývala plovoucí tlačítka appky (zpět, obnovit, hledat).
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 12, marginBottom: 18 }}>
          <h1 style={ui.nadpis}>Servis</h1>
          <button type="button" style={ui.tlacitko()} onClick={() => otevritFormular(null)}><i className="ti ti-plus" aria-hidden="true"></i> Nový ticket</button>
          <span aria-hidden="true" />
        </div>
      ) : (
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
          <button type="button" style={ui.tlacitko(undefined, "male")} onClick={() => otevritFormular(null)}><i className="ti ti-plus" aria-hidden="true"></i> Nový servisní ticket</button>
        </div>
      )}

      {!vlozeny && (() => {
        const brzy = contracts.map((c) => ({ c, z: stavZaruky(c, zarukyNast) })).filter((x) => x.z?.brzyKonci).sort((a, b) => a.z.zbyvaDni - b.z.zbyvaDni);
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
            {brzy.length > 0 && (
              <div style={{ ...ui.karta, padding: "10px 12px", borderLeft: "4px solid #F5821F" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#c2410c", marginBottom: 4 }}>⏳ Záruka brzy končí — příležitost nabídnout kontrolu</div>
                {brzy.slice(0, 6).map(({ c, z }) => (
                  <div key={c.id} style={{ fontSize: 13, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <span>{[c.code, c.name].filter(Boolean).join(" · ")} · {zakaznik(c.customer_id)?.name || ""}</span>
                    <span style={{ color: ui.barvy.textSlaby }}>do {fmtDen(z.do)} · {z.zbyvaDni === 0 ? "dnes" : `za ${z.zbyvaDni} dní`}</span>
                  </div>
                ))}
              </div>
            )}
            {smiNastavit && (
              <div>
                <button type="button" style={ui.tlacitkoObrys("male")} aria-expanded={nastaveniZaruk} onClick={() => setNastaveniZaruk((v) => !v)}>
                  <i className="ti ti-settings" aria-hidden="true"></i> Délka záruk
                </button>
                {nastaveniZaruk && (
                  <div style={{ ...ui.karta, padding: 12, marginTop: 6 }}>
                    <div style={{ fontSize: 12, color: ui.barvy.textSlaby, marginBottom: 8 }}>Záruka v měsících od předání díla, podle typu zakázky. Prázdné = {VYCHOZI_MESICE} měsíců.</div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
                      {TYPY.map((t) => (
                        <label key={t.id} style={{ fontSize: 12, display: "flex", flexDirection: "column", gap: 2 }}>
                          <span>{t.label}</span>
                          <input id={`zaruka-${t.id}`} style={ui.pole} inputMode="numeric" placeholder={String(VYCHOZI_MESICE)} defaultValue={zarukyNast[t.id] || ""}
                            onBlur={(e) => { const v = Number(e.target.value); const nove = { ...zarukyNast }; if (v > 0) nove[t.id] = v; else delete nove[t.id]; if (JSON.stringify(nove) !== JSON.stringify(zarukyNast)) ulozitZaruky(nove); }} />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {tickety.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 8, marginBottom: 12 }}>
          <div style={{ ...ui.karta, padding: "10px 12px", borderLeft: "4px solid #b45309" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#92400e" }}>🛡 Záruka — platíme my</div>
            <div style={{ fontSize: 13 }}><b>{sZaruka.pocet}</b> servisů · náklady celkem <b>{kc0(sZaruka.naklad)}</b> · letos <b>{kc0(sZaruka.rok)}</b></div>
          </div>
          <div style={{ ...ui.karta, padding: "10px 12px", borderLeft: "4px solid #15803d" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#166534" }}>💰 Placený — platí zákazník</div>
            <div style={{ fontSize: 13 }}><b>{sPlaceny.pocet}</b> servisů · zákazníkům <b>{kc0(sPlaceny.klient)}</b> · náklady {kc0(sPlaceny.naklad)}</div>
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
        <span style={{ fontSize: 12, color: ui.barvy.textSlaby }}>Druh:</span>
        {[["vse", "Vše"], ["zaruka", "🛡 Záruka"], ["placeny", "💰 Placený"]].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setDruh(id)} aria-pressed={druh === id}
            style={druh === id ? ui.tlacitko(ui.barvy.primarniTmava, "male") : ui.tlacitkoObrys("male")}>{label}</button>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        {filtry.map(([id, label, n]) => (
          <button key={id} type="button" onClick={() => setFiltr(id)} aria-pressed={filtr === id}
            style={filtr === id ? ui.tlacitko(ui.barvy.primarniTmava, "male") : ui.tlacitkoObrys("male")}>{label} ({n})</button>
        ))}
        {!vlozeny && <input style={{ ...ui.pole, maxWidth: 280, marginLeft: "auto" }} value={hledat} placeholder="Hledat ticket, zakázku, zákazníka…" onChange={(e) => setHledat(e.target.value)} />}
      </div>

      {!nacteno ? <div style={{ color: ui.barvy.textSlaby }}>Načítám…</div>
        : viditelne.length === 0 ? (
          <div style={{ ...ui.karta, textAlign: "center", color: ui.barvy.textSlaby }}>
            {tickety.length === 0 ? "Zatím žádné servisní tickety." : "Tady teď nic není."}
          </div>
        ) : (
          <div style={siroke && !vlozeny ? { display: "grid", gridTemplateColumns: "minmax(300px, 0.9fr) minmax(0, 1.4fr)", gap: 12, alignItems: "start" } : undefined}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, ...(siroke && !vlozeny ? { maxHeight: "calc(100dvh - var(--horni-lista) - 40px)", overflowY: "auto", position: "sticky", top: "var(--horni-lista)" } : {}) }}>
            {viditelne.map((t) => {
              const k = zakazka(t.contract_id);
              const poTerminu = t.termin && t.termin < dnes() && !UZAVRENE.includes(t.stav);
              return (
                <button key={t.id} type="button" onClick={() => setDetailId(t.id)} aria-current={siroke && !vlozeny && (detail || viditelne[0])?.id === t.id ? "true" : undefined}
                  style={{ ...ui.karta, padding: "12px 16px", textAlign: "left", cursor: "pointer", fontFamily: "inherit", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap",
                    ...(siroke && !vlozeny && (detail || viditelne[0])?.id === t.id ? { background: "#E8F0F8", borderColor: "#0E3B5E66" } : {}),
                    borderLeft: `4px solid ${PRIORITY.find(([p]) => p === t.priorita)?.[1] || ui.barvy.okraj}` }}>
                  <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: ui.barvy.textSlaby, fontWeight: 700 }}>{t.cislo} · {t.placeny ? "Placený" : "Záruka"}{nakladyTicketu[t.id]?.naklad ? ` · náklad ${kc0(nakladyTicketu[t.id].naklad)}` : ""}{t.priorita === "Vysoká" ? " · spěchá" : ""}</div>
                    <div style={{ fontWeight: 700, fontSize: 15, color: ui.barvy.text }}>{t.nazev}</div>
                    {!vlozeny && <div style={{ fontSize: 12, color: ui.barvy.textMekky }}>{[k?.code, k?.name, zakaznik(t.customer_id)?.name].filter(Boolean).join(" · ")}</div>}
                  </div>
                  <div style={{ fontSize: 12, color: poTerminu ? ui.barvy.chyba : ui.barvy.textMekky, fontWeight: poTerminu ? 700 : 400, minWidth: 130 }}>
                    <div><i className="ti ti-user" aria-hidden="true"></i> {technik(t.technik_id)?.name || "bez technika"}</div>
                    <div><i className="ti ti-calendar" aria-hidden="true"></i> {t.termin ? fmtDatum(t.termin) : "bez termínu"}</div>
                  </div>
                  <span style={ui.stitek(STAV_BARVA[t.stav])}>{t.stav}</span>
                </button>
              );
            })}
          </div>
          {siroke && !vlozeny && (() => {
            const d = detail && viditelne.some((x) => x.id === detail.id) ? detail : viditelne[0];
            return d && !formular ? (
              <div style={{ position: "sticky", top: "var(--horni-lista)", maxHeight: "calc(100dvh - var(--horni-lista) - 40px)", overflowY: "auto", border: `1px solid ${ui.barvy.okraj}`, borderRadius: 8, background: "#fff" }}>
                <DetailTicketu key={d.id} vPanelu t={d} zakazka={zakazka(d.contract_id)} zakaznik={zakaznik(d.customer_id)} technik={technik(d.technik_id)}
                  employees={employees} currentUser={currentUser} onZavrit={() => setDetailId(null)} onUpravit={() => otevritFormular(d)}
                  onStav={(st) => zmenitStav(d, st)} onReseni={(rr) => ulozitReseni(d, rr)}
                  onZmena={(nove) => setTickety((ts) => ts.map((x) => (x.id === nove.id ? nove : x)))} onFakturaVystavena={onFakturaVystavena} onOtevritPrubeh={onOtevritPrubeh} />
              </div>
            ) : null;
          })()}
          </div>
        )}

      {formular && (
        <FormularTicketu formular={formular} setFormular={setFormular} zakazky={contracts} zakaznici={customers} zakazka={zakazka} zakaznik={zakaznik}
          zarukyNast={zarukyNast} onDatumPredani={ulozitDatumPredani}
          technici={technici} pevnaZakazka={vlozeny} ukladam={ukladam} onUlozit={ulozitTicket} />
      )}

      {detail && !formular && !(siroke && !vlozeny) && (
        <DetailTicketu key={detail.id} t={detail} zakazka={zakazka(detail.contract_id)} zakaznik={zakaznik(detail.customer_id)} technik={technik(detail.technik_id)}
          employees={employees} currentUser={currentUser} onZavrit={() => setDetailId(null)} onUpravit={() => otevritFormular(detail)}
          onStav={(s) => zmenitStav(detail, s)} onReseni={(r) => ulozitReseni(detail, r)}
          onZmena={(nove) => setTickety((ts) => ts.map((x) => (x.id === nove.id ? nove : x)))} onFakturaVystavena={onFakturaVystavena} onOtevritPrubeh={onOtevritPrubeh} />
      )}
    </div>
  );
}

// ── Formulář nového / upravovaného ticketu ──
function FormularTicketu({ formular: f, setFormular, zakazky, zakaznici, zakazka, zakaznik, technici, pevnaZakazka, ukladam, onUlozit, zarukyNast = {}, onDatumPredani }) {
  // U nového ticketu se druh (záruka / placený) předvyplní podle záruky
  // vybrané zakázky — dokud ho člověk nepřepne ručně.
  const druhZeZaruky = (k) => {
    if (f.id || f.placenyRucne || !k) return {};
    const z = stavZaruky(k, zarukyNast);
    return z ? { placeny: !z.vZaruce } : {};
  };
  const set = (patch) => {
    const k = patch.contract_id && patch.contract_id !== f.contract_id ? zakazka(patch.contract_id) : null;
    setFormular({ ...f, ...druhZeZaruky(k), ...patch });
  };
  const vybrana = zakazka(f.contract_id);
  const zaruka = vybrana ? stavZaruky(vybrana, zarukyNast) : null;
  // Zákazník: vybraný ručně, nebo ten ze zvolené zakázky.
  const vybranyZak = zakaznik(f.customer_id) || zakaznik(vybrana?.customer_id);
  const predvyplnit = (k, z) => ({
    adresa: f.adresa || k?.address || z?.address || "", kontakt: f.kontakt || z?.name || "", telefon: f.telefon || z?.phone || "",
  });
  const vybratZakazku = (k) => {
    const z = zakaznik(k.customer_id) || vybranyZak;
    set({ contract_id: String(k.id), customer_id: z ? String(z.id) : "", ...predvyplnit(k, z) });
  };
  // Po výběru zákazníka se nabídnou jen jeho zakázky; má-li jedinou, vybere se sama.
  const vybratZakaznika = (z) => {
    const jehoZakazky = zakazky.filter((k) => k.customer_id === z.id);
    if (jehoZakazky.length === 1) {
      set({ customer_id: String(z.id), contract_id: String(jehoZakazky[0].id), hledat: "", ...predvyplnit(jehoZakazky[0], z) });
    } else {
      set({ customer_id: String(z.id), contract_id: "", hledat: "", ...predvyplnit(null, z) });
    }
  };
  const q = f.hledat.trim().toLowerCase();
  const nalezene = zakazky
    .filter((k) => !vybranyZak || k.customer_id === vybranyZak.id)
    .filter((k) => !q || [k.name, k.code, zakaznik(k.customer_id)?.name, k.address].some((x) => String(x || "").toLowerCase().includes(q)))
    .slice(0, 6);
  const qz = (f.zakHledat || "").trim().toLowerCase();
  const nalezeniZak = zakaznici
    .filter((z) => !z.archived)
    .filter((z) => !qz || [z.name, z.company, z.phone, z.email].some((x) => String(x || "").toLowerCase().includes(qz)))
    .slice(0, 6);
  const polozkaSeznamu = { textAlign: "left", background: ui.barvy.poleBg, border: `1px solid ${ui.barvy.okraj}`, borderRadius: 8, padding: "8px 10px", cursor: "pointer", fontFamily: "inherit" };
  const vybranyBox = { display: "flex", alignItems: "center", gap: 10, background: "#f0f9ff", border: "1px solid #bae6fd", borderRadius: 10, padding: "8px 12px" };

  return (
    <div role="dialog" aria-modal="true" aria-label={f.id ? "Upravit ticket" : "Nový servisní ticket"} style={ui.okno}
      onClick={(e) => { if (e.target === e.currentTarget) setFormular(null); }}>
      <div style={{ ...ui.oknoObsah, width: 560, textAlign: "left", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ fontSize: 18, fontWeight: 800 }}>{f.id ? "Upravit ticket" : "Nový servisní ticket"}</div>

        {/* Zákazník — stávající (hledání) nebo nový klient, který se právě ozval */}
        {!f.id && !pevnaZakazka && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {[["stavajici", "ti-user-search", "Stávající zákazník"], ["novy", "ti-user-plus", "Nový zákazník"]].map(([id, icon, label]) => {
              const aktivni = f.zakRezim === id;
              return (
                <button key={id} type="button" aria-pressed={aktivni}
                  onClick={() => set({ zakRezim: id, ...(id === "novy" ? { customer_id: "", contract_id: "", novaZakazka: false } : {}) })}
                  style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "12px 8px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 700,
                    border: `2px solid ${aktivni ? ui.barvy.primarni : ui.barvy.okraj}`, background: aktivni ? "#e0f2fe" : "#fff", color: aktivni ? ui.barvy.primarni : "#334155" }}>
                  <i className={`ti ${icon}`} aria-hidden="true" style={{ fontSize: 22 }}></i>{label}
                </button>
              );
            })}
          </div>
        )}

        {f.zakRezim === "novy" && !f.id ? (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div style={{ gridColumn: "1 / -1" }}><label style={ui.popisek} htmlFor="st-nz-jmeno">Jméno zákazníka *</label>
                <input id="st-nz-jmeno" style={ui.pole} autoFocus value={f.novyZak.name} placeholder="Jan Novák"
                  onChange={(e) => set({ novyZak: { ...f.novyZak, name: e.target.value }, kontakt: f.kontakt === f.novyZak.name ? e.target.value : f.kontakt })} /></div>
              <div><label style={ui.popisek} htmlFor="st-nz-tel">Telefon</label>
                <input id="st-nz-tel" type="tel" style={ui.pole} value={f.novyZak.phone}
                  onChange={(e) => set({ novyZak: { ...f.novyZak, phone: e.target.value }, telefon: f.telefon === f.novyZak.phone ? e.target.value : f.telefon })} /></div>
              <div><label style={ui.popisek} htmlFor="st-nz-mail">E-mail</label>
                <input id="st-nz-mail" type="email" style={ui.pole} value={f.novyZak.email}
                  onChange={(e) => set({ novyZak: { ...f.novyZak, email: e.target.value } })} /></div>
              {/* Adresa zákazníka — uloží se k zákazníkovi i zakázce a předvyplní adresu servisu */}
              <div style={{ gridColumn: "1 / -1" }}><label style={ui.popisek} htmlFor="st-nz-adr">Adresa zákazníka</label>
                <input id="st-nz-adr" style={ui.pole} value={f.novyZak.adresa || ""} placeholder="ulice, obec"
                  onChange={(e) => set({ novyZak: { ...f.novyZak, adresa: e.target.value }, adresa: f.adresa === (f.novyZak.adresa || "") ? e.target.value : f.adresa })} /></div>
            </div>
            <div style={{ fontSize: 13, color: ui.barvy.textMekky, background: "#f0f9ff", border: "1px solid #bae6fd", borderRadius: 10, padding: "8px 12px" }}>
              <i className="ti ti-info-circle" aria-hidden="true"></i> Založí se zákazník a k němu servisní zakázka (SRV) — najdeš je pak i v Zákaznících, Zakázkách a Průběhu.
            </div>
          </>
        ) : (
          <>
            <div>
              <label style={ui.popisek}>Zákazník</label>
              {vybranyZak ? (
                <div style={vybranyBox}>
                  <i className="ti ti-user" aria-hidden="true" style={{ fontSize: 18, color: ui.barvy.primarni }}></i>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700 }}>{vybranyZak.name}{vybranyZak.company ? ` · ${vybranyZak.company}` : ""}</div>
                    <div style={{ fontSize: 12, color: ui.barvy.textSlaby }}>{[vybranyZak.phone, vybranyZak.address].filter(Boolean).join(" · ")}</div>
                  </div>
                  {!pevnaZakazka && !f.id && <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => set({ customer_id: "", contract_id: "", zakHledat: "", novaZakazka: false })}>Změnit</button>}
                </div>
              ) : (
                <>
                  <input style={ui.pole} autoFocus value={f.zakHledat || ""} placeholder="Hledat zákazníka podle jména, telefonu nebo firmy…" onChange={(e) => set({ zakHledat: e.target.value })} />
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6, maxHeight: 180, overflowY: "auto" }}>
                    {nalezeniZak.length === 0 && <div style={{ fontSize: 13, color: ui.barvy.textSlaby, padding: 6 }}>Nikdo nenalezen — zkus „Nový zákazník“.</div>}
                    {nalezeniZak.map((z) => {
                      const pocet = zakazky.filter((k) => k.customer_id === z.id).length;
                      return (
                        <button key={z.id} type="button" onClick={() => vybratZakaznika(z)} style={polozkaSeznamu}>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>{z.name}</div>
                          <div style={{ fontSize: 12, color: ui.barvy.textSlaby }}>{[z.company, z.phone, pocet ? `${pocet} ${pocet === 1 ? "zakázka" : pocet < 5 ? "zakázky" : "zakázek"}` : "bez zakázky"].filter(Boolean).join(" · ")}</div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <div>
              <label style={ui.popisek}>Zakázka *</label>
              {vybrana ? (
                <div style={vybranyBox}>
                  <i className="ti ti-file-invoice" aria-hidden="true" style={{ fontSize: 18, color: ui.barvy.primarni }}></i>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700 }}>{[vybrana.code, vybrana.name].filter(Boolean).join(" · ")}</div>
                    <div style={{ fontSize: 12, color: ui.barvy.textSlaby }}>{[vybrana.address, vybrana.status].filter(Boolean).join(" · ")}</div>
                  </div>
                  {!pevnaZakazka && !f.id && <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => set({ contract_id: "" })}>Změnit</button>}
                </div>
              ) : vybranyZak && (f.novaZakazka || !zakazky.some((k) => k.customer_id === vybranyZak.id)) ? (
                <div style={{ ...vybranyBox, background: "#f0fdf4", borderColor: "#bbf7d0" }}>
                  <i className="ti ti-file-plus" aria-hidden="true" style={{ fontSize: 18, color: ui.barvy.uspech }}></i>
                  <div style={{ flex: 1, fontSize: 13 }}>Založí se nová servisní zakázka (SRV) pro {vybranyZak.name}.</div>
                  {f.novaZakazka && <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => set({ novaZakazka: false })}>Vybrat existující</button>}
                </div>
              ) : (
                <>
                  <input style={ui.pole} value={f.hledat} placeholder={vybranyZak ? `Zakázky zákazníka ${vybranyZak.name}…` : "…nebo rovnou hledat zakázku, kód, adresu"} onChange={(e) => set({ hledat: e.target.value })} />
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6, maxHeight: 200, overflowY: "auto" }}>
                    {nalezene.length === 0 && <div style={{ fontSize: 13, color: ui.barvy.textSlaby, padding: 6 }}>Žádná zakázka nenalezena.</div>}
                    {nalezene.map((k) => (
                      <button key={k.id} type="button" onClick={() => vybratZakazku(k)} style={polozkaSeznamu}>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{[k.code, k.name].filter(Boolean).join(" · ")}</div>
                        <div style={{ fontSize: 12, color: ui.barvy.textSlaby }}>{[zakaznik(k.customer_id)?.name, k.address, k.status].filter(Boolean).join(" · ")}</div>
                      </button>
                    ))}
                    {vybranyZak && !pevnaZakazka && (
                      <button type="button" onClick={() => set({ novaZakazka: true })} style={{ ...polozkaSeznamu, background: "#fff", borderStyle: "dashed", color: ui.barvy.primarni, fontWeight: 600 }}>
                        <i className="ti ti-plus" aria-hidden="true"></i> Nová servisní zakázka pro {vybranyZak.name}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </>
        )}

        <div><label style={ui.popisek} htmlFor="st-nazev">Co nefunguje *</label>
          <input id="st-nazev" style={ui.pole} value={f.nazev} placeholder="např. Střídač hlásí chybu izolace" onChange={(e) => set({ nazev: e.target.value })} /></div>
        <div><label style={ui.popisek} htmlFor="st-popis">Popis</label>
          <textarea id="st-popis" style={{ ...ui.pole, minHeight: 70, resize: "vertical" }} value={f.popis} placeholder="Co zákazník hlásí, od kdy, kód chyby…" onChange={(e) => set({ popis: e.target.value })} /></div>

        {vybrana && (
          <div role="status" style={{ borderRadius: 10, padding: "8px 10px", fontSize: 13, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center",
            background: !zaruka ? "#f8fafc" : zaruka.vZaruce ? "#f0fdf4" : "#fef2f2", border: `1px solid ${!zaruka ? "#e2e8f0" : zaruka.vZaruce ? "#bbf7d0" : "#fecaca"}` }}>
            {zaruka ? (
              <>
                <b style={{ color: zaruka.vZaruce ? "#15803d" : "#b91c1c" }}>{zaruka.vZaruce ? `🛡 V záruce do ${fmtDen(zaruka.do)}` : `Po záruce od ${fmtDen(zaruka.do)}`}</b>
                <span style={{ color: ui.barvy.textSlaby }}>předáno {fmtDen(zaruka.od)} · {zaruka.mesice} měsíců</span>
                {zaruka.brzyKonci && <span style={{ color: "#c2410c", fontWeight: 700 }}>končí za {zaruka.zbyvaDni} dní</span>}
              </>
            ) : <span style={{ color: ui.barvy.textSlaby }}>Datum předání díla neznáme — doplň ho a záruka se spočítá sama:</span>}
            <input type="date" aria-label="Datum předání díla" style={{ ...ui.pole, width: "auto", padding: "4px 8px", marginLeft: "auto" }}
              value={vybrana.datum_predani || ""} onChange={(e) => {
                onDatumPredani?.(vybrana.id, e.target.value);
                const z = stavZaruky({ ...vybrana, datum_predani: e.target.value || null }, zarukyNast);
                if (z && !f.id && !f.placenyRucne) setFormular({ ...f, placeny: !z.vZaruce });
              }} />
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div><label style={ui.popisek}>Priorita</label>
            <div style={{ display: "flex", gap: 4 }}>
              {PRIORITY.map(([p, c]) => (
                <button key={p} type="button" aria-pressed={f.priorita === p} onClick={() => set({ priorita: p })}
                  style={{ ...(f.priorita === p ? ui.tlacitko(c, "male") : ui.tlacitkoObrys("male")), flex: 1 }}>{p}</button>
              ))}
            </div></div>
          <div><label style={ui.popisek}>Druh</label>
            <div style={{ display: "flex", gap: 4 }}>
              {[[false, "Záruka"], [true, "Placený"]].map(([v, label]) => (
                <button key={label} type="button" aria-pressed={f.placeny === v} onClick={() => set({ placeny: v, placenyRucne: true })}
                  style={{ ...(f.placeny === v ? ui.tlacitko(ui.barvy.primarniTmava, "male") : ui.tlacitkoObrys("male")), flex: 1 }}>{label}</button>
              ))}
            </div></div>
          <div><label style={ui.popisek} htmlFor="st-technik">Technik</label>
            <select id="st-technik" style={ui.pole} value={f.technik_id} onChange={(e) => set({ technik_id: e.target.value })}>
              <option value="">— zatím nikdo —</option>
              {technici.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select></div>
          <div><label style={ui.popisek} htmlFor="st-termin">Termín</label>
            <input id="st-termin" type="date" style={ui.pole} value={f.termin} onChange={(e) => set({ termin: e.target.value })} /></div>
        </div>

        <div><label style={ui.popisek} htmlFor="st-adresa">Adresa</label>
          <input id="st-adresa" style={ui.pole} value={f.adresa} placeholder="předvyplní se ze zakázky" onChange={(e) => set({ adresa: e.target.value })} /></div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div><label style={ui.popisek} htmlFor="st-kontakt">Kontakt na místě</label>
            <input id="st-kontakt" style={ui.pole} value={f.kontakt} onChange={(e) => set({ kontakt: e.target.value })} /></div>
          <div><label style={ui.popisek} htmlFor="st-tel">Telefon</label>
            <input id="st-tel" type="tel" style={ui.pole} value={f.telefon} onChange={(e) => set({ telefon: e.target.value })} /></div>
        </div>
        {f.technik_id && <div style={{ fontSize: 12, color: ui.barvy.textSlaby }}>Technik dostane upozornění do telefonu{f.termin ? " a servis se mu zapíše do kalendáře" : ""}.</div>}

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" style={ui.tlacitkoObrys()} onClick={() => setFormular(null)}>Zrušit</button>
          <button type="button" style={ui.tlacitko()} disabled={ukladam} onClick={onUlozit}>{ukladam ? "Ukládám…" : f.id ? "Uložit změny" : "Založit ticket"}</button>
        </div>
      </div>
    </div>
  );
}

// ── Detail ticketu: stav, řešení, fotky, práce a materiál ──
function DetailTicketu({ t, zakazka, zakaznik, technik, employees, currentUser, onZavrit, onUpravit, onStav, onReseni, onZmena, onFakturaVystavena, onOtevritPrubeh, vPanelu = false }) {
  const [reseni, setReseni] = useState(t.reseni || "");
  const [fotky, setFotky] = useState([]);
  const [naklady, setNaklady] = useState([]);
  const [zprava, setZprava] = useState(false); // otevřená servisní zpráva k podpisu
  const [nahravam, setNahravam] = useState(false);
  const [polozka, setPolozka] = useState(null);
  const fotoInput = useRef(null);

  useEffect(() => {
    supabase.from("contract_photos").select("*").eq("ticket_id", t.id).order("created_at", { ascending: false }).then(({ data }) => setFotky(data || []));
    supabase.from("contract_cost_entries").select("*").eq("ticket_id", t.id).order("date").then(({ data }) => setNaklady(data || []));
  }, [t.id]);

  const nahrat = async (files) => {
    setNahravam(true);
    let n = 0;
    for (const f of files) {
      try {
        const row = await nahratFotkuZakazky(f, { slozka: zakazka?.name || t.cislo, contractId: t.contract_id, ticketId: t.id, kategorie: "Servis", nahral: currentUser?.employeeId || null });
        setFotky((p) => [row, ...p]); n++;
      } catch (e) { alert(`Fotku „${f.name}“ se nepodařilo nahrát: ${e.message}`); }
    }
    setNahravam(false);
    if (n) alert(`Nahráno ${pocetFotekText(n)}.`);
  };

  // Nová položka práce / materiálu / dopravy. Sazby technika se předvyplní;
  // u záruky zákazník neplatí (cena pro klienta 0), náklad se ale počítá.
  const novaPolozka = (typ) => {
    const tech = employees.find((e) => e.id === (t.technik_id || currentUser?.employeeId));
    const vychozi = {
      "práce": { popis: "Servisní práce", jednotka: "h", naklad: tech?.hourly_rate_cost || "", klient: tech?.hourly_rate_client || "" },
      "materiál": { popis: "", jednotka: "ks", naklad: "", klient: "" },
      "doprava": { popis: "Doprava", jednotka: "km", naklad: DOPRAVA_KC_KM, klient: DOPRAVA_KC_KM },
    }[typ];
    setPolozka({ typ, mnozstvi: "", ...vychozi, klient: t.placeny ? vychozi.klient : 0 });
  };
  const ulozitPolozku = async () => {
    const p = polozka;
    const mn = Number(String(p.mnozstvi).replace(",", "."));
    if (!(mn > 0)) { alert("Zadej množství."); return; }
    const naklad = Number(String(p.naklad).replace(",", ".")) || 0;
    const klient = Number(String(p.klient).replace(",", ".")) || 0;
    const { data, error } = await supabase.from("contract_cost_entries").insert({
      contract_id: t.contract_id, ticket_id: t.id, cost_type: p.typ, is_extra: false, date: dnes(),
      description: `[${t.cislo}] ${p.popis || p.typ}`, quantity: mn, unit: p.jednotka,
      unit_price_cost: naklad, unit_price_client: klient, amount_cost: mn * naklad, amount_client: mn * klient,
      employee_id: p.typ === "práce" ? (t.technik_id || currentUser?.employeeId || null) : null,
      // Placený servis: položka je rovnou schválená k fakturaci (fakturuje se
      // z ticketu, nebo souhrnně v zakázce „K fakturaci“). Záruka: zákazník
      // nic neplatí, takže se nemá kde objevit k fakturaci — rovnou vyřízená.
      approved: true, billed: !t.placeny, billed_at: t.placeny ? null : new Date().toISOString(),
    }).select().single();
    if (error) { alert("Položku se nepodařilo uložit: " + error.message); return; }
    setNaklady((n) => [...n, data]);
    setPolozka(null);
  };
  const smazatPolozku = async (id) => {
    if (!confirm("Smazat položku?")) return;
    const { error } = await supabase.from("contract_cost_entries").delete().eq("id", id);
    if (!error) setNaklady((n) => n.filter((x) => x.id !== id));
  };
  const soucetNaklad = naklady.reduce((s, x) => s + (Number(x.amount_cost) || 0), 0);
  const soucetKlient = naklady.reduce((s, x) => s + (Number(x.amount_client) || 0), 0);

  const sekce = { borderTop: `1px solid ${ui.barvy.okraj}`, paddingTop: 12, display: "flex", flexDirection: "column", gap: 8 };
  const nadpisSekce = { fontWeight: 800, fontSize: 14 };

  return (
    <div role={vPanelu ? "region" : "dialog"} aria-modal={vPanelu ? undefined : "true"} aria-label={`Ticket ${t.cislo}`} style={vPanelu ? undefined : ui.okno} onClick={(e) => { if (!vPanelu && e.target === e.currentTarget) onZavrit(); }}>
      <div style={vPanelu ? { padding: 16, textAlign: "left", display: "flex", flexDirection: "column", gap: 12 } : { ...ui.oknoObsah, width: 640, textAlign: "left", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: 12, color: ui.barvy.textSlaby, fontWeight: 700 }}>{t.cislo} · {t.placeny ? "Placený servis" : "Záruka"} · priorita {t.priorita.toLowerCase()}</div>
            <div style={{ fontSize: 19, fontWeight: 800 }}>{t.nazev}</div>
            <div style={{ fontSize: 13, color: ui.barvy.textMekky }}>{[zakazka?.code, zakazka?.name, zakaznik?.name].filter(Boolean).join(" · ")}</div>
          </div>
          <button type="button" aria-label="Zavřít" onClick={onZavrit} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: ui.barvy.textSlaby }}><i className="ti ti-x" aria-hidden="true"></i></button>
        </div>

        <div role="group" aria-label="Stav ticketu" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {STAVY_TICKETU.map((s) => (
            <button key={s} type="button" aria-pressed={t.stav === s} onClick={() => t.stav !== s && onStav(s)}
              style={t.stav === s ? ui.tlacitko(STAV_BARVA[s], "male") : { ...ui.tlacitkoObrys("male"), color: ui.barvy.textMekky, borderColor: ui.barvy.okraj }}>{s}</button>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 13 }}>
          <div><span style={ui.popisek}>Technik</span>{technik?.name || "—"}</div>
          <div><span style={ui.popisek}>Termín</span>{t.termin ? fmtDatum(t.termin) : "—"}</div>
          <div><span style={ui.popisek}>Adresa</span>{t.adresa || zakazka?.address || "—"}</div>
          <div><span style={ui.popisek}>Kontakt</span>{[t.kontakt, t.telefon].filter(Boolean).join(" · ") || "—"}</div>
          {t.popis && <div style={{ gridColumn: "1 / -1" }}><span style={ui.popisek}>Popis</span><div style={{ whiteSpace: "pre-wrap" }}>{t.popis}</div></div>}
          <div style={{ gridColumn: "1 / -1", fontSize: 11, color: ui.barvy.textSlaby }}>Založil {t.zalozil || "?"} {new Date(t.created_at).toLocaleDateString("cs-CZ")}</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button type="button" style={ui.tlacitkoObrys("male")} onClick={onUpravit}><i className="ti ti-pencil" aria-hidden="true"></i> Upravit (technik, termín…)</button>
          {onOtevritPrubeh && t.prubeh_id && <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => onOtevritPrubeh(t.prubeh_id)} title="Servisní zakázka v Průběhu: fáze, úkoly, fakturace"><i className="ti ti-list-check" aria-hidden="true"></i> Průběh zakázky</button>}
          <button type="button" style={ui.tlacitko(ui.barvy.akcent, "male")} onClick={() => setZprava(true)}>📝 Servisní zpráva k podpisu</button></div>
        {zprava && <ServisniZprava t={t} zakazka={zakazka} zakaznik={zakaznik} technik={technik} naklady={naklady} fotky={fotky} currentUser={currentUser} onZavrit={() => setZprava(false)} />}

        <div style={sekce}>
          <div style={nadpisSekce}>Řešení</div>
          <textarea style={{ ...ui.pole, minHeight: 60, resize: "vertical" }} value={reseni} placeholder="Co se udělalo, vyměněné díly, sériová čísla…" onChange={(e) => setReseni(e.target.value)} />
          {reseni !== (t.reseni || "") && <div><button type="button" style={ui.tlacitko(undefined, "male")} onClick={() => onReseni(reseni)}>Uložit řešení</button></div>}
        </div>

        <div style={sekce}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={nadpisSekce}>Fotky ({fotky.length})</span>
            <button type="button" style={ui.tlacitkoObrys("male")} disabled={nahravam} onClick={() => fotoInput.current?.click()}>
              <i className="ti ti-camera" aria-hidden="true"></i> {nahravam ? "Nahrávám…" : "Nahrát fotky"}</button>
            <input ref={fotoInput} type="file" accept="image/*" multiple style={{ display: "none" }}
              onChange={(e) => { const fs = [...e.target.files]; e.target.value = ""; nahrat(fs); }} />
          </div>
          {fotky.length > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {fotky.map((p) => (
                <StorageLink key={p.id} href={p.url} target="_blank" rel="noopener noreferrer"
                  style={{ display: "block", width: 72, height: 72, borderRadius: 8, overflow: "hidden", border: `1px solid ${ui.barvy.okraj}` }}>
                  <OneDriveThumb itemId={p.item_id} fallbackUrl={p.url} cesta={p.storage_path} alt="fotka" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </StorageLink>
              ))}
            </div>
          )}
        </div>

        <div style={sekce}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
            <span style={nadpisSekce}>Práce a materiál</span>
            <div style={{ display: "flex", gap: 6 }}>
              {[["práce", "ti-clock", "Práce"], ["materiál", "ti-package", "Materiál"], ["doprava", "ti-car", "Doprava"]].map(([typ, ikona, label]) => (
                <button key={typ} type="button" style={ui.tlacitkoObrys("male")} onClick={() => novaPolozka(typ)}><i className={`ti ${ikona}`} aria-hidden="true"></i> {label}</button>
              ))}
            </div>
          </div>
          {polozka && (
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", gap: 6, alignItems: "end", background: ui.barvy.poleBg, border: `1px solid ${ui.barvy.okraj}`, borderRadius: 10, padding: 10 }}>
              <div><label style={ui.popisek}>Popis</label><input style={ui.pole} autoFocus={polozka.typ === "materiál"} value={polozka.popis} onChange={(e) => setPolozka({ ...polozka, popis: e.target.value })} /></div>
              <div><label style={ui.popisek}>Množství ({polozka.jednotka})</label><input style={ui.pole} inputMode="decimal" autoFocus={polozka.typ !== "materiál"} value={polozka.mnozstvi} onChange={(e) => setPolozka({ ...polozka, mnozstvi: e.target.value })} /></div>
              <div><label style={ui.popisek}>Náklad / {polozka.jednotka}</label><input style={ui.pole} inputMode="decimal" value={polozka.naklad} onChange={(e) => setPolozka({ ...polozka, naklad: e.target.value })} /></div>
              <div><label style={ui.popisek}>Zákazník / {polozka.jednotka}</label><input style={ui.pole} inputMode="decimal" value={polozka.klient} disabled={!t.placeny} title={t.placeny ? "" : "Záruka — zákazník neplatí"} onChange={(e) => setPolozka({ ...polozka, klient: e.target.value })} /></div>
              <div style={{ gridColumn: "1 / -1", display: "flex", gap: 6, justifyContent: "flex-end" }}>
                <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => setPolozka(null)}>Zrušit</button>
                <button type="button" style={ui.tlacitko(undefined, "male")} onClick={ulozitPolozku}>Přidat</button>
              </div>
            </div>
          )}
          {naklady.length === 0 ? <div style={{ fontSize: 13, color: ui.barvy.textSlaby }}>Zatím nic zapsáno. Položky se počítají do nákladů zakázky.</div> : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>{["Datum", "Položka", "Množství", "Náklad", t.placeny ? "Zákazník" : "", ""].map((h, i) => <th key={i} style={ui.th}>{h}</th>)}</tr></thead>
              <tbody>
                {naklady.map((x) => (
                  <tr key={x.id}>
                    <td style={ui.td}>{fmtDatum(x.date)}</td>
                    <td style={ui.td}>{String(x.description || "").replace(`[${t.cislo}] `, "")}</td>
                    <td style={ui.td}>{x.quantity} {x.unit}</td>
                    <td style={ui.td}>{fmtKc(x.amount_cost)}</td>
                    <td style={ui.td}>{t.placeny ? fmtKc(x.amount_client) : ""}</td>
                    <td style={ui.td}><button type="button" aria-label="Smazat položku" onClick={() => smazatPolozku(x.id)} style={{ background: "none", border: "none", color: ui.barvy.chyba, cursor: "pointer" }}><i className="ti ti-trash" aria-hidden="true"></i></button></td>
                  </tr>
                ))}
                <tr>
                  <td style={{ ...ui.td, fontWeight: 700 }} colSpan={3}>Celkem</td>
                  <td style={{ ...ui.td, fontWeight: 700 }}>{fmtKc(soucetNaklad)}</td>
                  <td style={{ ...ui.td, fontWeight: 700 }}>{t.placeny ? fmtKc(soucetKlient) : ""}</td>
                  <td style={ui.td}></td>
                </tr>
              </tbody>
            </table>
          )}
        </div>

        <NaceneniAFaktura t={t} zakaznik={zakaznik} naklady={naklady} setNaklady={setNaklady} onZmena={onZmena} onFakturaVystavena={onFakturaVystavena} />
      </div>
    </div>
  );
}

// ── Nacenění před opravou a faktura (jen placený servis) ──
// Nacenit: v Nacenění se založí nabídka typu SRV k zákazníkovi a otevře se.
// Faktura: když zákazník nabídku schválil, fakturuje se podle ní (sekce
// nabídky / cena bez DPH); jinak podle skutečnosti — práce, materiál a doprava
// zapsané u ticketu (cena pro zákazníka). Položky ticketu se pak označí jako
// vyfakturované, ať se znovu nenabídnou v zakázce „K fakturaci“.
const prazdnaNabidka = (t) => ({
  interni: { sazbaMd: 3200, sazbaBod: 0, sazbaHod: 0, radky: [], polozky: [] },
  zakaznik: { cilovaCena: "", marzePct: "", dph: 21, sekce: [] },
  denniPlan: [], fve: null,
  notes: [`Servis ${t.cislo}: ${t.nazev}`, t.popis].filter(Boolean).join("\n"),
});

// DPH z nabídky, jen povolené sazby (jinak 21 %).
const dphZNabidky = (d) => ([0, 12, 21].includes(d) ? d : 21);

function NaceneniAFaktura({ t, zakaznik, naklady, setNaklady, onZmena, onFakturaVystavena }) {
  const [nabidka, setNabidka] = useState(null);
  const [faktura, setFaktura] = useState(null);
  const [panel, setPanel] = useState(null);           // { dph, splatnost } — příprava faktury
  const [pracuji, setPracuji] = useState(false);

  useEffect(() => {
    if (!t.quote_id) return;
    supabase.from("quotes").select("id, name, cislo, status, type, data").eq("id", t.quote_id).maybeSingle().then(({ data }) => setNabidka(data));
  }, [t.quote_id]);
  useEffect(() => {
    if (!t.invoice_id) return;
    supabase.from("invoices").select("id, number, amount, tax, status").eq("id", t.invoice_id).maybeSingle().then(({ data }) => setFaktura(data));
  }, [t.invoice_id]);

  const otevritNabidku = (id) => window.dispatchEvent(new CustomEvent("gotoTab", { detail: { tab: "pricing", quoteId: id } }));

  const nacenit = async () => {
    setPracuji(true);
    const { data: q, error } = await supabase.from("quotes").insert({
      name: `Servis ${t.cislo} · ${t.nazev}`, customer_id: t.customer_id, type: "SRV", status: "Návrh", data: prazdnaNabidka(t),
    }).select().single();
    if (error) { setPracuji(false); alert("Nabídku se nepodařilo založit: " + error.message); return; }
    const { data: nove, error: e2 } = await supabase.from("service_tickets").update({ quote_id: q.id }).eq("id", t.id).select().single();
    setPracuji(false);
    if (e2) { alert("Nabídka je založená, ale nepodařilo se ji připojit k ticketu: " + e2.message); return; }
    onZmena(nove);
    otevritNabidku(q.id);
  };

  const schvalena = nabidka?.status === "Schváleno";
  const cenaNabidky = konecnaCenaNabidky(nabidka?.data).bez; // po případné slevě
  const zn = nabidka?.data?.zakaznik || {};
  const slevaNab = vypocetSlevy(zn.cilovaCena, zn.cenaSDph, zn.dph ?? 21, zn.sleva);
  const nevyfakturovane = naklady.filter((x) => !x.billed && Number(x.amount_client) > 0);

  // Položky faktury podle zvoleného základu.
  const polozkyFaktury = (dph) => {
    if (schvalena) {
      const sekce = (nabidka.data?.zakaznik?.sekce || []).filter((s) => Number(s.castka) > 0);
      return sekce.length
        ? [
          ...sekce.map((s) => ({ desc: s.nazev || "Servis", qty: 1, unit: "ks", price: Math.round(Number(s.castka)), vatRate: dph })),
          ...(slevaNab ? [{ desc: slevaNab.popisek, qty: 1, unit: "ks", price: -slevaNab.bez, vatRate: dph }] : []),
        ]
        : [{ desc: `Servis dle nabídky ${nabidka.cislo || nabidka.name}`, qty: 1, unit: "ks", price: cenaNabidky, vatRate: dph }];
    }
    return nevyfakturovane.map((x) => ({
      desc: String(x.description || x.cost_type).replace(`[${t.cislo}] `, ""), qty: Number(x.quantity) || 1, unit: x.unit || "ks",
      price: Number(x.unit_price_client) || 0, vatRate: dph,
    }));
  };

  const pripravit = () => setPanel({ dph: dphZNabidky(Number(nabidka?.data?.zakaznik?.dph)), splatnost: zakaznik?.payment_terms_days || 14 });

  const vystavit = async () => {
    const polozky = polozkyFaktury(Number(panel.dph));
    const { total, totalTax } = computeInvoiceTotals(polozky);
    if (!polozky.length || total <= 0) { alert("Není co fakturovat — zapiš práci/materiál s cenou pro zákazníka, nebo nech zákazníka schválit nabídku."); return; }
    if (!t.customer_id) { alert("Ticket nemá zákazníka — doplň ho přes Upravit."); return; }
    setPracuji(true);
    const vystaveno = dnes();
    const splatno = zaDni(Number(panel.splatnost) || 14);
    let row = null;
    // Číslo faktury stejně jako ve Fakturaci; při srážce dvou faktur zkusit další.
    for (let pokus = 0; pokus < 5 && !row; pokus++) {
      const { data: cisla } = await supabase.from("invoices").select("number, cislo_ucetni");
      const cislo = nextInvNum(cisla || []);
      const { data, error } = await supabase.from("invoices").insert({
        number: cislo, customer_id: t.customer_id, amount: total - totalTax, tax: totalTax, status: "Čeká",
        issued: vystaveno, due: splatno, items: polozky, invoice_type: "vydaná", is_deposit: false,
        order_ref: t.cislo, variable_symbol: cislo.replace(/\D/g, ""), contract_id: t.contract_id,
      }).select().single();
      if (!error) row = data;
      else if (error.code !== "23505") { setPracuji(false); alert("Fakturu se nepodařilo vystavit: " + error.message); return; }
    }
    if (!row) { setPracuji(false); alert("Fakturu se nepodařilo vystavit (číslo faktury se opakovaně srazilo), zkus to znovu."); return; }
    await supabase.from("invoice_events").insert({ invoice_id: row.id, type: "vystavena" });
    // Všechny dosud nevyfakturované položky ticketu jsou tímto vyřízené.
    const idPolozek = naklady.filter((x) => !x.billed).map((x) => x.id);
    if (idPolozek.length) {
      const ted = new Date().toISOString();
      await supabase.from("contract_cost_entries").update({ billed: true, billed_at: ted }).in("id", idPolozek);
      setNaklady((n) => n.map((x) => (idPolozek.includes(x.id) ? { ...x, billed: true, billed_at: ted } : x)));
    }
    const { data: nove } = await supabase.from("service_tickets")
      .update({ invoice_id: row.id, stav: "Vyfakturovaný", vyreseno_at: t.vyreseno_at || new Date().toISOString() }).eq("id", t.id).select().single();
    if (nove) onZmena(nove);
    setFaktura(row);
    onFakturaVystavena?.(row);
    setPanel(null);
    setPracuji(false);
  };

  const sekce = { borderTop: `1px solid ${ui.barvy.okraj}`, paddingTop: 12, display: "flex", flexDirection: "column", gap: 8 };
  if (!t.placeny) {
    return (
      <div style={sekce}>
        <div style={{ fontWeight: 800, fontSize: 14 }}>Nacenění a faktura</div>
        <div style={{ fontSize: 13, color: ui.barvy.textSlaby }}>Záruční oprava — zákazník neplatí, nefakturuje se. (Druh jde změnit přes Upravit.)</div>
      </div>
    );
  }
  const nahled = panel ? computeInvoiceTotals(polozkyFaktury(Number(panel.dph))) : null;
  const pocetText = (n) => `${n} ${n === 1 ? "položka" : n < 5 ? "položky" : "položek"}`;

  return (
    <div style={sekce}>
      <div style={{ fontWeight: 800, fontSize: 14 }}>Nacenění a faktura</div>

      {!t.quote_id ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, color: ui.barvy.textMekky, flex: 1 }}>Před opravou můžeš servis nacenit a poslat zákazníkovi nabídku ke schválení.</span>
          <button type="button" style={ui.tlacitkoObrys("male")} disabled={pracuji} onClick={nacenit}><i className="ti ti-calculator" aria-hidden="true"></i> Nacenit</button>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: ui.barvy.poleBg, border: `1px solid ${ui.barvy.okraj}`, borderRadius: 10, padding: "8px 12px" }}>
          <i className="ti ti-calculator" aria-hidden="true" style={{ fontSize: 18, color: ui.barvy.primarni }}></i>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{nabidka ? [nabidka.cislo, nabidka.name].filter(Boolean).join(" · ") : "Nabídka"}</div>
            <div style={{ fontSize: 12, color: ui.barvy.textSlaby }}>{nabidka ? (cenaNabidky ? `${fmtKc(cenaNabidky)} bez DPH` : "zatím bez ceny") : "načítám…"}</div>
          </div>
          {nabidka && <span style={ui.stitek(schvalena ? ui.barvy.uspech : nabidka.status === "Zamítnuto" ? ui.barvy.chyba : ui.barvy.primarni)}>{nabidka.status}</span>}
          <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => otevritNabidku(t.quote_id)}>Otevřít v Nacenění</button>
        </div>
      )}

      {t.invoice_id ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, padding: "8px 12px" }}>
          <i className="ti ti-receipt" aria-hidden="true" style={{ fontSize: 18, color: ui.barvy.uspech }}></i>
          <div style={{ flex: 1, fontSize: 13 }}>
            Vyfakturováno{faktura ? `: faktura ${faktura.number} · ${fmtKc(Number(faktura.amount) + Number(faktura.tax || 0))} s DPH · ${faktura.status}` : ""}
          </div>
          <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => window.dispatchEvent(new CustomEvent("gotoTab", { detail: { tab: "invoices" } }))}>Otevřít Fakturaci</button>
        </div>
      ) : !panel ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, color: ui.barvy.textMekky, flex: 1 }}>
            {schvalena ? "Zákazník nabídku schválil — faktura se vystaví podle nabídky."
              : nevyfakturovane.length ? `Faktura se vystaví podle skutečnosti (${pocetText(nevyfakturovane.length)} práce a materiálu).`
                : "Zatím není co fakturovat — zapiš práci a materiál, nebo nech zákazníka schválit nabídku."}
          </span>
          <button type="button" style={ui.tlacitko(undefined, "male")} disabled={!schvalena && !nevyfakturovane.length} onClick={pripravit}>
            <i className="ti ti-receipt" aria-hidden="true"></i> Vystavit fakturu</button>
        </div>
      ) : (
        <div style={{ background: ui.barvy.poleBg, border: `1px solid ${ui.barvy.okraj}`, borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>Faktura {schvalena ? "podle schválené nabídky" : "podle skutečnosti"}</div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{["Položka", "Množství", "Cena / j. bez DPH", "Celkem bez DPH"].map((h) => <th key={h} style={ui.th}>{h}</th>)}</tr></thead>
            <tbody>
              {nahled.lines.map((l, i) => (
                <tr key={i}><td style={ui.td}>{l.desc}</td><td style={ui.td}>{l.qty} {l.unit}</td><td style={ui.td}>{fmtKc(l.price)}</td><td style={ui.td}>{fmtKc(l.zaklad)}</td></tr>
              ))}
            </tbody>
          </table>
          <div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" }}>
            <div><label style={ui.popisek}>DPH</label>
              <select style={{ ...ui.pole, width: 110 }} value={panel.dph} onChange={(e) => setPanel({ ...panel, dph: Number(e.target.value) })}>
                <option value={21}>21 %</option><option value={12}>12 %</option><option value={0}>0 %</option>
              </select></div>
            <div><label style={ui.popisek}>Splatnost (dní)</label>
              <input style={{ ...ui.pole, width: 110 }} type="number" min="0" value={panel.splatnost} onChange={(e) => setPanel({ ...panel, splatnost: e.target.value })} /></div>
            <div style={{ marginLeft: "auto", textAlign: "right", fontSize: 13 }}>
              <div>Bez DPH {fmtKc(nahled.total - nahled.totalTax)} · DPH {fmtKc(nahled.totalTax)}</div>
              <div style={{ fontWeight: 800, fontSize: 16 }}>Celkem {fmtKc(nahled.total)}</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" style={ui.tlacitkoObrys("male")} onClick={() => setPanel(null)}>Zrušit</button>
            <button type="button" style={ui.tlacitko(ui.barvy.uspech, "male")} disabled={pracuji} onClick={vystavit}>{pracuji ? "Vystavuji…" : "Vystavit fakturu"}</button>
          </div>
          <div style={{ fontSize: 11, color: ui.barvy.textSlaby }}>Fakturu pak najdeš ve Fakturaci (PDF, odeslání, platby). Ticket se přepne na Vyfakturovaný.</div>
        </div>
      )}
    </div>
  );
}
