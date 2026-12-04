import React, { useState, useRef, useEffect, useCallback } from "react";
import { supabase } from "./supabase.js";
import Contracts from "./Contracts.jsx";
import ZakazkaSheet from "./ZakazkaSheet.jsx";
import FotoUpload from "./FotoUpload.jsx";
import Pricing from "./Pricing.jsx";
import Prubeh from "./Prubeh.jsx";
import KopieDochazky from "./KopieDochazky.jsx";
import OneDrivePanel from "./OneDrivePanel.jsx";
import PodpisyModule, { SignFlow } from "./Podpisy.jsx";
import FinanceModule, { ReceiptsModule } from "./Finance.jsx";
import HlaseniModule from "./Hlaseni.jsx";
import Servis from "./Servis.jsx";
import RychlaObrazovka, { PracePruh } from "./RychlaObrazovka.jsx";
import PushKarta from "./PushKarta.jsx";
import InvoiceCreateFlow, { InvoicePreviewModal } from "./Invoicing.jsx";
import { downloadInvoicePDF, downloadReminderPDF, getInvoicePaymentInfo, exportInvoicesToExcel, nextInvNum, cisloFaktury, nastavFirmu, FIRMA_KEY } from "./invoicingUtils.js";
import UdajeFirmy from "./UdajeFirmy.jsx";
import { exportIsdoc } from "./isdoc.js";
import ParovaniPlateb from "./ParovaniPlateb.jsx";
import FrontaFaktur from "./FrontaFaktur.jsx";
import { zakazkaVeVyberu } from "./zakazkyVyber.js";
import { seraditPodleShody } from "./hledani.js";
import HledaniVsude from "./HledaniVsude.jsx";
import MujDen from "./MujDen.jsx";
import UkolyFazi from "./UkolyFazi.jsx";
import PenizeVisi from "./PenizeVisi.jsx";
import { nactiPrirazku, prodejniCena } from "./prirazkaMaterialu.js";
import FirmaAres from "./FirmaAres.jsx";
import { aktualizovatZakaznikyZAres, cisteIco } from "./ares.js";
import { blokyDne, aktualniBlok, souhrnDne, hodinyDne, efektivniHodinyZaznamu, PAUZA_NAD_H, svatky, nastavBezPauzy } from "./denniZapis.js";
import DenniZapis from "./DenniZapis.jsx";
import SchvalovaniDochazky from "./SchvalovaniDochazky.jsx";
import MzdovePodklady from "./MzdovePodklady.jsx";
import ZiskovostZakazek from "./ZiskovostZakazek.jsx";
import JizdyGps from "./JizdyGps.jsx";
import ZasobyMist from "./ZasobyMist.jsx";
import { handleOAuthCallback, isConnected, uploadFileObject, maybeAutoBackup } from "./onedrive.js";
import * as outlookCal from "./outlookCalendar.js";
import { tryOrQueue, initOfflineSync, subscribeOfflineQueue, retryOfflineQueueNow } from "./offlineQueue.js";
import { compressImage } from "./imageUtils.js";
import { StorageImg } from "./storageUrl.jsx";
import * as ui from "./ui.js";
import { DOVEDNOSTI, dovednost, NA_STAROSTI, naStarosti, umi, seraditPodleDovednosti } from "./dovednosti.js";
import { PodkladyNahled } from "./PodkladyZakazky.jsx";
import Navrh3D from "./Navrh3D.jsx";
import StatikaFve from "./StatikaFve.jsx";
import TechnickeKontroly from "./TechnickeKontroly.jsx";
import ElektroCad from "./ElektroCad.jsx";
import Posta from "./Posta.jsx";
import AutoDne from "./AutoDne.jsx";
import NastaveniPauzy from "./NastaveniPauzy.jsx";
import Instagram from "./Instagram.jsx";
import FacebookLeady from "./FacebookLeady.jsx";

// ─── ZNAČKA ProudOS — modrý jistič s oranžovým bleskem ───────────────────────
function ProudOSMark({ size = 28, outline = true }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ flexShrink: 0 }} aria-hidden="true">
      <circle cx="50" cy="50" r="46" fill="#1d4ed8" />
      <circle cx="50" cy="50" r="40" fill="#0369a1" />
      <path d="M62,14 L32,54 L46,54 L36,88 L70,44 L52,44 Z" fill="#F5821F"
        stroke={outline ? "#ffffff" : "none"} strokeWidth={outline ? 3 : 0} strokeLinejoin="round" />
    </svg>
  );
}

// ─── MINI KALENDÁŘ ───────────────────────────────────────────────────────────

const CZ_MONTHS = ["Leden","Únor","Březen","Duben","Květen","Červen","Červenec","Srpen","Září","Říjen","Listopad","Prosinec"];
const CZ_DAYS   = ["Po","Út","St","Čt","Pá","So","Ne"];

function MiniCalendar({ value, onChange, onClose }) {
  const today = new Date();
  const initD = value ? new Date(value + "T00:00:00") : today;
  const [view, setView] = useState({ year: initD.getFullYear(), month: initD.getMonth() });

  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const firstDay    = new Date(view.year, view.month, 1).getDay();
  const startOffset = (firstDay + 6) % 7; // Pondělí = 0
  const cells = [...Array(startOffset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  const selD = value ? new Date(value + "T00:00:00") : null;

  const pick = (day) => {
    const m = String(view.month + 1).padStart(2, "0");
    const d = String(day).padStart(2, "0");
    onChange(`${view.year}-${m}-${d}`);
    onClose?.();
  };

  const prev = () => setView(v => v.month === 0 ? { year: v.year - 1, month: 11 } : { ...v, month: v.month - 1 });
  const next = () => setView(v => v.month === 11 ? { year: v.year + 1, month: 0  } : { ...v, month: v.month + 1 });

  return (
    <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 12, width: 232, userSelect: "none", boxShadow: "0 8px 32px #00000088" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <button onClick={prev} style={{ background: "none", border: "none", color: "#475569", cursor: "pointer", fontSize: 18, lineHeight: 1 }}>‹</button>
        <span style={{ color: "#1A1A1A", fontWeight: 700, fontSize: 13 }}>{CZ_MONTHS[view.month]} {view.year}</span>
        <button onClick={next} style={{ background: "none", border: "none", color: "#475569", cursor: "pointer", fontSize: 18, lineHeight: 1 }}>›</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 2 }}>
        {CZ_DAYS.map(d => (
          <div key={d} style={{ textAlign: "center", fontSize: 10, color: "#475569", paddingBottom: 4, fontWeight: 600 }}>{d}</div>
        ))}
        {cells.map((day, i) => {
          if (!day) return <div key={i} />;
          const isToday = day === today.getDate() && view.month === today.getMonth() && view.year === today.getFullYear();
          const isSel   = selD && day === selD.getDate() && view.month === selD.getMonth() && view.year === selD.getFullYear();
          return (
            <div key={i} onClick={() => pick(day)}
              style={{ textAlign: "center", fontSize: 12, padding: "5px 2px", borderRadius: 6, cursor: "pointer",
                background: isSel ? "#0369a1" : isToday ? "#0369a122" : "transparent",
                color: isSel ? "#fff" : isToday ? "#3b82f6" : "#cbd5e1",
                fontWeight: isSel || isToday ? 700 : 400 }}>
              {day}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DatePicker({ value, onChange, placeholder = "Vyberte datum", style = {} }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  return (
    <div ref={ref} style={{ position: "relative", ...style }}>
      <button type="button" onClick={() => setOpen(o => !o)}
        style={{ width: "100%", padding: "9px 12px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8,
          color: value ? "#e2e8f0" : "#475569", fontSize: 13, cursor: "pointer", textAlign: "left",
          display: "flex", alignItems: "center", gap: 8 }}>
        <span>📅</span>
        <span>{value ? fmtDateCz(value) : placeholder}</span>
      </button>
      {open && (
        <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, zIndex: 9999 }}>
          <MiniCalendar value={value} onChange={onChange} onClose={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

// ─── VYHLEDÁVACÍ VÝBĚR (náhrada nativního <select>) ──────────────────────────
// Nativní <select> u dlouhých seznamů (zakázky) umí najít položku jen podle
// prvního napsaného písmene — pro hledání celým slovem to nestačí. Tahle
// komponenta je textové pole s dropdownem, které filtruje podle všech
// napsaných slov kdekoliv v názvu (ne jen na začátku).
function SearchSelect({ options, value, onChange, placeholder = "— vyberte —", style = {}, allowClear = true }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const selected = options.find(o => String(o.id) === String(value));
  // bez ohledu na velikost písmen a diakritiku („si“ najde i „Šindelář“);
  // o.hledat = další text k prohledání (kód zakázky, zákazník…)
  // s tolerancí překlepů, nejpodobnější nahoře
  const filtered = seraditPodleShody(options, q, o => `${o.label || ""} ${o.popis || ""} ${o.hledat || ""}`);
  return (
    <div ref={ref} style={{ position: "relative", ...style }}>
      <input
        style={S.select}
        value={open ? q : (selected?.label || "")}
        placeholder={placeholder}
        onFocus={() => { setOpen(true); setQ(""); }}
        onChange={e => { setQ(e.target.value); if (!open) setOpen(true); }}
      />
      {open && (
        <div style={{ position: "absolute", top: "calc(100% + 2px)", left: 0, right: 0, zIndex: 9999, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 8, maxHeight: 240, overflowY: "auto", boxShadow: "0 6px 16px #00000022" }}>
          {allowClear && value && (
            <div onClick={() => { onChange(""); setQ(""); setOpen(false); }}
              style={{ padding: "8px 12px", fontSize: 13, color: "#64748b", cursor: "pointer", borderBottom: "1px solid #f1f5f9" }}>— zrušit výběr —</div>
          )}
          {filtered.length === 0 && <div style={{ padding: "10px 12px", fontSize: 13, color: "#64748b" }}>Nic nenalezeno.</div>}
          {filtered.map(o => (
            <div key={o.id} onClick={() => { onChange(String(o.id)); setQ(""); setOpen(false); }}
              style={{ padding: "8px 12px", fontSize: 13, color: "#1A1A1A", cursor: "pointer", background: String(o.id) === String(value) ? "#eff6ff" : "transparent" }}
              onMouseDown={e => e.preventDefault()}>
              {o.label}
              {o.popis && <div style={{ fontSize: 11, color: "#64748b", marginTop: 1 }}>{o.popis}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── AUTH & USERS ────────────────────────────────────────────────────────────
// Žádná hesla tady! Ta žijí jen v Supabase Auth (login.md v README má postup
// založení účtů). Tohle je jen mapování jméno/username -> e-mail pro Auth,
// a kosmetická role pro tlačítko "Rychlé přihlášení" před přihlášením.
const AUTH_USERS = [
  { username: "roman",   email: "roman@proudos.app",   role: "admin",    name: "Roman Jurenka" },
  { username: "sarlota", email: "sarlota@proudos.app", role: "employee", name: "Šarlota Jurenková" },
  { username: "vaclav",  email: "vaclav@proudos.app",  role: "employee", name: "Václav Jahn" },
  { username: "david",   email: "david@proudos.app",   role: "employee", name: "David Winige" },
  { username: "honza",   email: "honza@proudos.app",   role: "employee", name: "Honza Vlček" },
];

const ROLES = {
  admin:    { label: "Administrátor", color: "#f87171", nav: ["dashboard","customers","pricing","deals","prubeh","contracts","tasks","invoices","warehouse","hr","projects","costs","finance","reports","ai","attendance","calendar","knjiga","onedrive","permissions","hlaseni","podpisy","profile","navod"] },
  manager:  { label: "Manažer",       color: "#f59e0b", nav: ["dashboard","customers","pricing","deals","prubeh","contracts","tasks","invoices","projects","costs","finance","reports","ai","attendance","calendar","knjiga","podpisy","profile","navod"] },
  hr:       { label: "HR",            color: "#a78bfa", nav: ["dashboard","hr","costs","attendance","calendar","knjiga","uctenky","podpisy","profile","navod"] },
  employee: { label: "Zaměstnanec",   color: "#0369a1", nav: ["dashboard","fotoupload","attendance","calendar","knjiga","uctenky","podpisy","profile"] },
};

// Šablony bloků spravuje i Šárlota (jméno se v profilu píše s i bez čárky)
const jeSarlota = (u) => String(u?.name || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim() === "sarlota jurenkova";

// Simulovaná docházka — záznamy příchod/odchod
const today = new Date();
const fmt = (d) => d.toISOString().slice(0, 10);
const pad = (n) => String(n).padStart(2, "0");
// Poslední den měsíce ("2026-09" → "2026-09-30"). Dřív se do dotazů natvrdo psalo "-31",
// což databáze u měsíců s méně dny odmítla (např. 2026-09-31) a seznam zůstal prázdný.
const monthEnd = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return ym + "-" + pad(new Date(y, m, 0).getDate());
};
// Čitelné zobrazení data pro uživatele — den v týdnu, den, měsíc slovem, rok (bez pomlček).
// fmt()/ISO řetězec zůstává beze změny pro ukládání a query, tohle je jen pro DISPLAY.
const DNY_ZKR = ["Ne", "Po", "Út", "St", "Čt", "Pá", "So"];
const MESICE_2P = ["ledna", "února", "března", "dubna", "května", "června", "července", "srpna", "září", "října", "listopadu", "prosince"];
const fmtDateCz = (v) => {
  if (!v) return "";
  const d = new Date(v.length === 10 ? v + "T00:00:00" : v);
  if (isNaN(d.getTime())) return v; // neplatné/textové hodnoty necháme beze změny
  return `${DNY_ZKR[d.getDay()]} ${d.getDate()}. ${MESICE_2P[d.getMonth()]} ${d.getFullYear()}`;
};
// Slíbený termín platby, který už proběhl a faktura pořád není zaplacená
// ("zlomený slib") — použito k výraznému odlišení v seznamu pohledávek.
const isPromiseBroken = (v) => {
  if (!v) return false;
  const d = new Date(v.length === 10 ? v + "T00:00:00" : v);
  if (isNaN(d.getTime())) return false;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return d < today;
};

// Úkoly se dřív nikde neřadily podle termínu (hlavní seznam, dashboard
// majitele i zaměstnance) — zobrazovaly se v náhodném pořadí vložení do DB,
// takže nejnaléhavější úkol mohl klidně být poslední v seznamu. Tenhle
// komparátor (nejdřív prošlé/nejbližší termíny nahoře, úkoly bez termínu až
// na konci, hotové úkoly úplně naspod) a helper na zvýraznění "po termínu"
// se používá na všech třech místech, ať mají stejnou logiku.
const isTaskOverdue = (t) => {
  if (!t || t.done || !t.due) return false;
  const d = new Date(t.due.length === 10 ? t.due + "T00:00:00" : t.due);
  if (isNaN(d.getTime())) return false;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return d < today;
};
const sortTasksByDue = (list) => {
  return [...(list || [])].sort((a, b) => {
    if (!!a.done !== !!b.done) return a.done ? 1 : -1; // hotové vždy naspod
    if (!a.due && !b.due) return 0;
    if (!a.due) return 1;  // bez termínu až za úkoly s termínem
    if (!b.due) return -1;
    return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; // nejbližší/nejvíc prošlé nahoře
  });
};

// ─── Opakující se úkoly ─────────────────────────────────────────────────────
const RECURRENCE_LABELS = { denne: "Denně", tydne: "Týdně", mesicne: "Měsíčně" };
function nextRecurrenceDate(dueStr, recurrence) {
  if (!dueStr) return null;
  const d = new Date(dueStr.length === 10 ? dueStr + "T00:00:00" : dueStr);
  if (isNaN(d.getTime())) return null;
  if (recurrence === "denne") d.setDate(d.getDate() + 1);
  else if (recurrence === "tydne") d.setDate(d.getDate() + 7);
  else if (recurrence === "mesicne") d.setMonth(d.getMonth() + 1);
  else return null;
  return d.toISOString().slice(0, 10);
}
// Při dokončení opakujícího se úkolu rovnou založí další instanci s posunutým
// termínem — dokud nepřekročí recurrence_until (pokud je nastaveno).
async function spawnNextRecurrence(task, setTasks) {
  if (!task.recurrence) return;
  const nextDue = nextRecurrenceDate(task.due, task.recurrence);
  if (!nextDue) return;
  if (task.recurrence_until && nextDue > task.recurrence_until) return;
  const { data: row } = await supabase.from("tasks").insert({
    title: task.title, due: nextDue, priority: task.priority, done: false,
    customer_id: task.customer_id || null, contract_id: task.contract_id || null, deal_id: task.deal_id || null,
    created_by: task.created_by || "", assigned_to: task.assigned_to || "",
    visible_to: task.visible_to || [], recurrence: task.recurrence, recurrence_until: task.recurrence_until || null,
  }).select().single();
  if (row && setTasks) setTasks(prev => [...prev, { ...row, customerId: row.customer_id }]);
}

const initialAttendance = [
  // Markéta (emp 1)
  { id: 1, employeeId: 1, date: "2026-04-07", checkin: "08:02", checkout: "16:45" },
  { id: 2, employeeId: 1, date: "2026-04-08", checkin: "07:55", checkout: "17:10" },
  { id: 3, employeeId: 1, date: "2026-04-09", checkin: "08:10", checkout: "16:30" },
  { id: 4, employeeId: 1, date: "2026-04-10", checkin: "08:00", checkout: "17:00" },
  // Ondřej (emp 2)
  { id: 5, employeeId: 2, date: "2026-04-07", checkin: "09:00", checkout: "18:00" },
  { id: 6, employeeId: 2, date: "2026-04-08", checkin: "09:15", checkout: "18:30" },
  { id: 7, employeeId: 2, date: "2026-04-09", checkin: "08:45", checkout: "17:45" },
  { id: 8, employeeId: 2, date: "2026-04-10", checkin: "09:00", checkout: "18:00" },
  // Lucie (emp 3)
  { id: 9,  employeeId: 3, date: "2026-04-07", checkin: "08:30", checkout: "16:00" },
  { id: 10, employeeId: 3, date: "2026-04-08", checkin: "08:25", checkout: "16:10" },
  { id: 11, employeeId: 3, date: "2026-04-09", checkin: "08:30", checkout: "15:55" },
  // Pavel (emp 4)
  { id: 12, employeeId: 4, date: "2026-04-07", checkin: "06:00", checkout: "14:00" },
  { id: 13, employeeId: 4, date: "2026-04-08", checkin: "06:05", checkout: "14:15" },
];

// ─── INITIAL DATA ────────────────────────────────────────────────────────────

const initialCustomers = [
  { id: 1, name: "Jan Novák", company: "TechSoft s.r.o.", email: "jan@techsoft.cz", phone: "+420 601 234 567", tag: "VIP" },
  { id: 2, name: "Petra Dvořáčková", company: "Media Group a.s.", email: "petra@mediagroup.cz", phone: "+420 602 345 678", tag: "Aktivní" },
  { id: 3, name: "Tomáš Krejčí", company: "BuildEx Prague", email: "tomas@buildex.cz", phone: "+420 603 456 789", tag: "Nový" },
];

const initialDeals = [
  { id: 1, name: "Roční licence software", value: 120000, stage: "Jednání", customerId: 1 },
  { id: 2, name: "Reklamní kampaň Q2", value: 85000, stage: "Nový", customerId: 2 },
  { id: 3, name: "Stavební projekt Brno", value: 450000, stage: "Vyhráno", customerId: 3 },
];

const initialCommunication = [
  { id: 1, type: "Email", date: "2026-04-08", note: "Zaslána nabídka na roční licenci.", customerId: 1 },
  { id: 2, type: "Hovor", date: "2026-04-09", note: "Diskuse o podmínkách kampaně.", customerId: 2 },
  { id: 3, type: "Schůzka", date: "2026-04-10", note: "Osobní prezentace projektu.", customerId: 3 },
];

const initialTasks = [
  { id: 1, title: "Follow-up email", due: "2026-04-14", priority: "Vysoká", done: false, customerId: 1 },
  { id: 2, title: "Připravit prezentaci", due: "2026-04-16", priority: "Střední", done: false, customerId: 2 },
  { id: 3, title: "Podepsat smlouvu", due: "2026-04-12", priority: "Vysoká", done: true, customerId: 3 },
];

const initialInvoices = [
  { id: 1, number: "FAK-2026-001", customerId: 1, amount: 120000, tax: 25200, status: "Zaplacena", issued: "2026-04-01", due: "2026-04-15", items: [{ desc: "Roční licence", qty: 1, price: 120000 }] },
  { id: 2, number: "FAK-2026-002", customerId: 2, amount: 85000, tax: 17850, status: "Čeká", issued: "2026-04-05", due: "2026-04-20", items: [{ desc: "Reklamní kampaň", qty: 1, price: 85000 }] },
  { id: 3, number: "FAK-2026-003", customerId: 3, amount: 450000, tax: 94500, status: "Po splatnosti", issued: "2026-03-20", due: "2026-04-03", items: [{ desc: "Stavební projekt", qty: 1, price: 450000 }] },
];

const initialProducts = [
  { id: 1, name: "Software licence", sku: "SW-001", category: "Software", price: 12000, stock: 50, minStock: 10, unit: "ks" },
  { id: 2, name: "Serverový rack", sku: "HW-012", category: "Hardware", price: 45000, stock: 3, minStock: 5, unit: "ks" },
  { id: 3, name: "Kancelářský papír A4", sku: "KA-003", category: "Kancelář", price: 120, stock: 200, minStock: 50, unit: "balík" },
  { id: 4, name: "Marketingový balíček", sku: "MK-007", category: "Služby", price: 8500, stock: 999, minStock: 0, unit: "ks" },
];

const initialEmployees = [
  { id: 1, name: "Markéta Horáčková", position: "Obchodní manažer", department: "Obchod", email: "marketa@firma.cz", salary: 65000, status: "Aktivní", start: "2022-03-01" },
  { id: 2, name: "Ondřej Beneš", position: "Vývojář", department: "IT", email: "ondrej@firma.cz", salary: 85000, status: "Aktivní", start: "2021-07-15" },
  { id: 3, name: "Lucie Marková", position: "HR specialista", department: "HR", email: "lucie@firma.cz", salary: 55000, status: "Aktivní", start: "2023-01-10" },
  { id: 4, name: "Pavel Šimánek", position: "Skladník", department: "Logistika", email: "pavel@firma.cz", salary: 42000, status: "Dovolená", start: "2020-11-01" },
];

const initialProjects = [
  { id: 1, name: "Vývoj mobilní aplikace", customerId: 1, status: "Probíhá", progress: 65, budget: 200000, spent: 130000, deadline: "2026-06-30", assignees: [1, 2],
    steps: [
      { id: 101, title: "Analýza požadavků", done: true, note: "Schváleno zákazníkem", order: 1 },
      { id: 102, title: "UI/UX design", done: true, note: "Figma prototyp hotov", order: 2 },
      { id: 103, title: "Vývoj backendu", done: true, note: "API endpointy připraveny", order: 3 },
      { id: 104, title: "Vývoj frontendu", done: false, note: "", order: 4 },
      { id: 105, title: "Testování", done: false, note: "", order: 5 },
      { id: 106, title: "Nasazení & předání", done: false, note: "", order: 6 },
    ]
  },
  { id: 2, name: "Rekonstrukce webu", customerId: 2, status: "Plánováno", progress: 10, budget: 80000, spent: 8000, deadline: "2026-07-15", assignees: [2],
    steps: [
      { id: 201, title: "Briefing se zákazníkem", done: true, note: "Proběhlo 2.4.2026", order: 1 },
      { id: 202, title: "Návrh struktury webu", done: false, note: "", order: 2 },
      { id: 203, title: "Grafický návrh", done: false, note: "", order: 3 },
      { id: 204, title: "Programování", done: false, note: "", order: 4 },
      { id: 205, title: "Spuštění", done: false, note: "", order: 5 },
    ]
  },
  { id: 3, name: "Stavba skladu Brno", customerId: 3, status: "Dokončeno", progress: 100, budget: 450000, spent: 442000, deadline: "2026-04-01", assignees: [1, 4],
    steps: [
      { id: 301, title: "Projektová dokumentace", done: true, note: "Schválena stavebním úřadem", order: 1 },
      { id: 302, title: "Zemní práce", done: true, note: "Dokončeno 15.2.2026", order: 2 },
      { id: 303, title: "Hrubá stavba", done: true, note: "Dokončeno 10.3.2026", order: 3 },
      { id: 304, title: "Instalace & vybavení", done: true, note: "Dokončeno 28.3.2026", order: 4 },
      { id: 305, title: "Předání zákazníkovi", done: true, note: "Podpis protokolu 1.4.2026", order: 5 },
    ]
  },
];

const initialTemplates = [
  { id: 1, name: "Vývoj softwaru", icon: "💻", steps: ["Analýza požadavků", "Návrh architektury", "UI/UX design", "Vývoj backendu", "Vývoj frontendu", "Testování (QA)", "Nasazení", "Předání & dokumentace"] },
  { id: 2, name: "Webový projekt", icon: "🌐", steps: ["Briefing se zákazníkem", "Návrh struktury", "Grafický návrh", "Programování", "Obsah & texty", "Testování", "Spuštění"] },
  { id: 3, name: "Stavební projekt", icon: "🏗️", steps: ["Projektová dokumentace", "Stavební povolení", "Zemní práce", "Hrubá stavba", "Instalace", "Dokončovací práce", "Předání zákazníkovi"] },
  { id: 4, name: "Marketingová kampaň", icon: "📣", steps: ["Definice cílů", "Analýza trhu", "Tvorba strategie", "Kreativní zpracování", "Spuštění kampaně", "Monitorování", "Vyhodnocení"] },
  { id: 5, name: "Implementace systému", icon: "⚙️", steps: ["Analýza stávajícího stavu", "Požadavky & specifikace", "Konfigurace systému", "Migrace dat", "Testování", "Školení uživatelů", "Go-live & podpora"] },
];

const COST_CATEGORIES = ["Mzdy", "Nájem", "Marketing", "IT & Software", "Logistika", "Ostatní"];
const CAT_COLORS = { "Mzdy": "#0369a1", "Nájem": "#f59e0b", "Marketing": "#f87171", "IT & Software": "#0369a1", "Logistika": "#34d399", "Ostatní": "#a78bfa" };
const MONTHS = ["Led", "Úno", "Bře", "Dub", "Kvě", "Čvn", "Čvc", "Srp", "Zář", "Říj", "Lis", "Pro"];

const initialCosts = [
  { id: 1, date: "2026-01-05", category: "Mzdy", description: "Mzdy leden", amount: 247000, recurring: true },
  { id: 2, date: "2026-01-10", category: "Nájem", description: "Nájem kancelář Q1", amount: 45000, recurring: true },
  { id: 3, date: "2026-01-15", category: "IT & Software", description: "Microsoft 365 licence", amount: 12000, recurring: true },
  { id: 4, date: "2026-01-20", category: "Marketing", description: "Google Ads leden", amount: 18000, recurring: false },
  { id: 5, date: "2026-02-05", category: "Mzdy", description: "Mzdy únor", amount: 247000, recurring: true },
  { id: 6, date: "2026-02-14", category: "Logistika", description: "Přepravní náklady", amount: 8500, recurring: false },
  { id: 7, date: "2026-02-20", category: "Marketing", description: "Veletrh Praha", amount: 35000, recurring: false },
  { id: 8, date: "2026-03-05", category: "Mzdy", description: "Mzdy březen", amount: 247000, recurring: true },
  { id: 9, date: "2026-03-10", category: "Nájem", description: "Nájem kancelář", amount: 45000, recurring: true },
  { id: 10, date: "2026-03-18", category: "IT & Software", description: "Nový server", amount: 85000, recurring: false },
  { id: 11, date: "2026-03-25", category: "Ostatní", description: "Kancelářské potřeby", amount: 6200, recurring: false },
  { id: 12, date: "2026-04-05", category: "Mzdy", description: "Mzdy duben", amount: 247000, recurring: true },
  { id: 13, date: "2026-04-08", category: "Marketing", description: "LinkedIn Ads", amount: 22000, recurring: false },
  { id: 14, date: "2026-04-10", category: "Logistika", description: "Sklad Brno provoz", amount: 15000, recurring: true },
];

// ─── CONSTANTS ───────────────────────────────────────────────────────────────

const STAGES = ["Nový", "Jednání", "Nabídka", "Vyhráno", "Prohráno"];
const STAGE_COLORS = { Nový: "#0369a1", Jednání: "#f59e0b", Nabídka: "#a78bfa", Vyhráno: "#34d399", Prohráno: "#f87171" };
// Stejné typy jako TYPY_ZAKAZEK v Contracts.jsx (kód zakázky se generuje z
// tohohle ID) — poptávka může typ nastavit rovnou, ať se při převodu na
// zakázku nezadává znovu.
const JOB_TYPES = [
  { id: "FVE", label: "FVE — Fotovoltaika" },
  { id: "FVR", label: "FVR — FVE rozšíření" },
  { id: "FVO", label: "FVO — FVE ohřev vody" },
  { id: "REA", label: "REA — Realizace na objednávku" },
  { id: "HRM", label: "HRM — Hromosvody" },
  { id: "ELK", label: "ELK — Elektroinstalace" },
  { id: "SRV", label: "SRV — Servis" },
  { id: "TKF", label: "TKF — Technická kontrola FVE" },
];
const TAG_COLORS = { VIP: "#f59e0b", Aktivní: "#34d399", Nový: "#0369a1" };
const PRIO_COLORS = { Vysoká: "#f87171", Střední: "#f59e0b", Nízká: "#34d399" };
const INV_COLORS = { Zaplacena: "#34d399", Čeká: "#f59e0b", "Po splatnosti": "#f87171", Storno: "#475569" };
const PROJ_COLORS = { Probíhá: "#0369a1", Plánováno: "#0369a1", Dokončeno: "#34d399", Pozastaveno: "#f87171" };
const avatarColors = ["#0369a1", "#f59e0b", "#34d399", "#f87171", "#a78bfa", "#0369a1"];

// Menu seřazené podle toho, jak se ve firmě pracuje. Odebrané moduly (starý
// Obchodní případ, AI asistent, Projekty, samostatné Listy zakázek) mají data
// v databázi dál; zakázkový list se otevírá ze zakázky, Náklady jsou záložkou
// ve Finančním toku, Profil a OneDrive jsou pod jménem uživatele v menu.
// Id záložek se nemění — používají je Oprávnění i pravidla v databázi.
const NAV = [
  { id: "dashboard", label: "Přehled", icon: "ti-layout-dashboard", group: "Přehled" },
  { id: "customers", label: "Zákazníci", icon: "ti-users", group: "Obchod" },
  { id: "pricing", label: "Nacenění", icon: "ti-calculator", group: "Obchod" },
  { id: "navrh3d", label: "3D návrh FVE", icon: "ti-3d-cube-sphere", group: "Obchod" },
  { id: "statika", label: "Statika FVE", icon: "ti-building-bridge", group: "Obchod" },
  { id: "elektrocad", label: "Elektro CAD", icon: "ti-schema", group: "Obchod" },
  { id: "instagram", label: "Instagram", icon: "ti-brand-instagram", group: "Obchod" },
  { id: "facebook", label: "Facebook leady", icon: "ti-brand-facebook", group: "Obchod" },
  // Zakázky: práce na zakázce od poptávky po předání je v Průběhu; modul
  // „contracts“ je ekonomika a archiv (rozpočet, náklady, fakturace).
  { id: "posta", label: "Pošta", icon: "ti-mail", group: "Obchod" },
  // Obchod / Back office / Realizace: pohledy oddělení nad Průběhem (ten je celkový pohled).
  { id: "obchod", label: "Obchod", icon: "ti-briefcase", group: "Zakázky" },
  { id: "backoffice", label: "Back office", icon: "ti-files", group: "Zakázky" },
  { id: "realizace", label: "Realizace", icon: "ti-tools", group: "Zakázky" },
  { id: "prubeh", label: "Průběh zakázek", icon: "ti-route", group: "Zakázky" },
  { id: "calendar", label: "Kalendář", icon: "ti-calendar", group: "Zakázky" },
  { id: "tasks", label: "Úkoly", icon: "ti-checkbox", group: "Zakázky" },
  { id: "servis", label: "Servis", icon: "ti-tool", group: "Zakázky" },
  { id: "tkf", label: "Technické kontroly", icon: "ti-clipboard-check", group: "Zakázky" },
  { id: "warehouse", label: "Sklad", icon: "ti-package", group: "Zakázky" },
  { id: "attendance", label: "Docházka", icon: "ti-clock", group: "Terén" },
  { id: "fotoupload", label: "Fotky", icon: "ti-camera", group: "Terén" },
  { id: "knjiga", label: "Kniha jízd", icon: "ti-car", group: "Terén" },
  { id: "uctenky", label: "Účtenky", icon: "ti-receipt-2", group: "Terén" },
  { id: "podpisy", label: "Podpisy", icon: "ti-signature", group: "Terén" },
  { id: "invoices", label: "Fakturace", icon: "ti-receipt", group: "Finance" },
  { id: "contracts", label: "Ekonomika zakázek", icon: "ti-file-invoice", group: "Finance" },
  { id: "finance", label: "Finanční tok", icon: "ti-cash", group: "Finance" },
  { id: "reports", label: "Reporty", icon: "ti-chart-line", group: "Finance" },
  { id: "hr", label: "Zaměstnanci", icon: "ti-user", group: "Správa" },
  { id: "permissions", label: "Oprávnění", icon: "ti-lock", group: "Správa" },
  { id: "hlaseni", label: "Hlášení", icon: "ti-bell-ringing", group: "Správa" },
  { id: "navod", label: "Návod", icon: "ti-help", group: "Správa" },
];

// ─── STYLES ──────────────────────────────────────────────────────────────────

const S = {
  app: { fontFamily: ui.pismo, background: ui.barvy.pozadi, minHeight: "100dvh", color: ui.barvy.text, display: "flex" },
  // Světlé menu jako v Outlooku: šedý panel, aktivní položka bílá s navy proužkem.
  sidebar: (open) => ({ width: 220, background: "#F0F1F3", borderRight: "1px solid #E1E3E6", padding: "0", display: "flex", flexDirection: "column", position: "fixed", top: 0, bottom: 0, left: 0, overflowY: "auto", zIndex: 200, transition: "transform 0.25s ease" }),
  logo: { padding: "18px 18px 12px", fontSize: 18, fontWeight: 800, color: "#1F2937", letterSpacing: "-0.5px", borderBottom: "1px solid #E1E3E6" },
  logoA: { color: "#0E3B5E" },
  logoB: { color: "#F5821F" },
  groupLabel: { padding: "14px 18px 3px", fontSize: 10.5, color: "#6B7280", letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 700 },
  navItem: (a) => ({ padding: "7px 14px", margin: "1px 8px", borderRadius: 4, cursor: "pointer", display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: a ? 600 : 500, color: a ? "#0E3B5E" : "#374151", background: a ? "#fff" : "transparent", boxShadow: a ? "inset 3px 0 0 #0E3B5E" : "none", transition: "background 0.12s" }),
  main: { marginLeft: 0, padding: "28px 32px", flex: 1, minHeight: "100dvh" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28 },
  h1: ui.nadpis,
  btn: (c) => ui.tlacitko(c),
  btnGhost: ui.tlacitkoObrys(),
  card: ui.karta,
  grid4: { display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, marginBottom: 24 },
  grid3: { display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14, marginBottom: 24 },
  grid2: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 },
  statCard: (c) => ({ background: "#ffffff", borderRadius: 12, padding: "18px 22px", border: `1px solid ${c}33`, boxShadow: "0 1px 4px #0000000a" }),
  statLabel: { fontSize: 11, color: "#475569", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.06em" },
  statValue: (c) => ({ fontSize: 26, fontWeight: 800, color: c }),
  table: { width: "100%", borderCollapse: "collapse" },
  th: ui.th,
  td: ui.td,
  tag: (c) => ui.stitek(c),
  search: { background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: "9px 13px", color: "#1A1A1A", fontSize: 13, outline: "none", width: 240 },
  modal: ui.okno,
  modalBox: { ...ui.oknoObsah, width: 440 },
  input: { ...ui.pole, marginBottom: 10 },
  select: { ...ui.pole, marginBottom: 10 },
  label: ui.popisek,
  avatar: (c) => ({ width: 34, height: 34, borderRadius: "50%", background: c, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 13, color: "#fff", flexShrink: 0 }),
  progress: (pct, c) => ({ height: 6, borderRadius: 3, background: "#e2e8f0", overflow: "hidden", position: "relative" }),
  progressBar: (pct, c) => ({ height: "100%", width: `${pct}%`, background: c, borderRadius: 3, transition: "width 0.4s" }),
  kanbanCol: { background: "#f8fafc", borderRadius: 12, padding: 14, minWidth: 170, flex: 1, border: "1px solid #e2e8f0" },
  kanbanCard: { background: "#ffffff", borderRadius: 8, padding: 12, marginBottom: 8, border: "1px solid #e2e8f0", boxShadow: "0 1px 3px #0000000a" },
  commItem: { display: "flex", gap: 12, padding: "12px 0", borderBottom: "1px solid #f1f5f9" },
  commDot: (t) => ({ width: 9, height: 9, borderRadius: "50%", background: t === "Email" ? "#0369a1" : t === "Hovor" ? "#16a34a" : "#F5821F", marginTop: 4, flexShrink: 0 }),
  divider: { height: 1, background: "#e2e8f0", margin: "12px 0" },
  badge: (c) => ({ background: c + "22", color: c, borderRadius: 20, padding: "3px 10px", fontSize: 11, fontWeight: 700 }),
};

// ─── HELPERS ─────────────────────────────────────────────────────────────────

// Plat a hodinové sazby nejsou v tabulce employees čitelné pro každého —
// vrací je jen funkce get_employees_full (všechny řádky HR a vedení, ostatním
// jen jejich vlastní). Zbytek údajů o zaměstnancích vidí každý přihlášený.
const EMPLOYEE_COLUMNS = "id, name, position, department, email, phone, status, start_date, created_at, role, archived, vacation_days, vacation_used, bio, specialization, notes_warning, photo_url, dovednosti, bez_pauzy, bez_pauzy_od";
const loadEmployeesWithRates = async () => {
  const [{ data, error }, { data: rates }] = await Promise.all([
    supabase.from("employees").select(EMPLOYEE_COLUMNS).order("id"),
    supabase.rpc("get_employees_full"),
  ]);
  const byId = Object.fromEntries((rates || []).map(r => [r.id, r]));
  nastavBezPauzy(data || []);
  return {
    data: (data || []).map(e => ({
      ...e,
      salary: byId[e.id]?.salary ?? null,
      hourly_rate_cost: byId[e.id]?.hourly_rate_cost ?? null,
      hourly_rate_client: byId[e.id]?.hourly_rate_client ?? null,
    })),
    error,
  };
};

const getInitial = (name) => name?.charAt(0).toUpperCase() || "?";
const fmtKc = (v) => `${Number(v).toLocaleString("cs-CZ")} Kč`;

// ─── CONTRACT PHOTO PICKER ────────────────────────────────────────────────────
function ContractPhotoPicker({ onSelect, onClose }) {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    supabase.from("contract_photos").select("*, contracts(name)").order("created_at", { ascending: false }).limit(100)
      .then(({ data }) => { setPhotos(data || []); setLoading(false); });
  }, []);

  const filtered = photos.filter(p =>
    !search || (p.description || "").toLowerCase().includes(search.toLowerCase()) ||
    (p.contracts?.name || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={S.modal}>
      <div style={{ ...S.modalBox, width: 700, maxHeight: "80vh", display: "flex", flexDirection: "column" }}>
        <ModalHeader title="📁 Fotky ze zakázek" onClose={onClose} />
        <input style={{ ...S.input, marginBottom: 12 }} placeholder="Hledat podle popisu nebo zakázky..." value={search} onChange={e => setSearch(e.target.value)} />
        {loading ? (
          <div style={{ textAlign: "center", padding: 40, color: "#64748b" }}>Načítám…</div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: 40, color: "#64748b" }}>Žádné fotky</div>
        ) : (
          <div style={{ overflowY: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 10 }}>
            {filtered.map(p => (
              <div key={p.id} onClick={() => onSelect(p.url)} style={{ cursor: "pointer", borderRadius: 8, overflow: "hidden", border: "2px solid #e2e8f0", transition: "border 0.15s" }}
                onMouseEnter={e => e.currentTarget.style.borderColor = "#0369a1"}
                onMouseLeave={e => e.currentTarget.style.borderColor = "#e2e8f0"}>
                <StorageImg src={p.url} alt="" style={{ width: "100%", height: 100, objectFit: "cover", display: "block" }} />
                <div style={{ padding: "4px 6px", fontSize: 11, color: "#475569", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {p.contracts?.name || "—"}
                </div>
                {p.description && <div style={{ padding: "0 6px 4px", fontSize: 10, color: "#64748b", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.description}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Hláška o zápisu, který databáze odmítla (viz hlídač v src/supabase.js).
// Stejná chyba se ukáže nejvýš jednou za 5 minut — offline fronta zkouší
// zaseknutou položku každých 30 s a hláška by jinak vyskakovala pořád.
const DB_CHYBA_TEXTY = {
  "42501": "Na tuhle akci nemáte oprávnění.",
  "23503": "Záznam je navázaný na jiná data, proto ho nejde změnit ani smazat.",
  "23502": "Chybí povinný údaj.",
  "22P02": "Některé pole má neplatnou hodnotu.",
};
const dbChybaNaposledy = new Map();
function DbChybaHlaska() {
  const [chyba, setChyba] = useState(null);
  useEffect(() => {
    let timer;
    const h = (e) => {
      const d = e.detail || {};
      const text = DB_CHYBA_TEXTY[d.code] || d.message || "Neznámá chyba.";
      const klic = d.tabulka + "|" + text;
      if (Date.now() - (dbChybaNaposledy.get(klic) || 0) < 5 * 60000) return;
      dbChybaNaposledy.set(klic, Date.now());
      console.error("Zápis do databáze se nepovedl:", d);
      setChyba({ text, tabulka: d.tabulka });
      clearTimeout(timer);
      timer = setTimeout(() => setChyba(null), 8000);
    };
    window.addEventListener("dbChyba", h);
    return () => { window.removeEventListener("dbChyba", h); clearTimeout(timer); };
  }, []);
  if (!chyba) return null;
  return (
    <div role="alert" onClick={() => setChyba(null)}
      style={{ position: "fixed", left: "50%", bottom: 20, transform: "translateX(-50%)", zIndex: 1000, maxWidth: "min(92vw, 520px)",
        background: "#fee2e2", color: "#991b1b", border: "1px solid #fca5a5", borderRadius: 10, padding: "12px 16px",
        boxShadow: "0 8px 30px #0000002a", fontSize: 13, cursor: "pointer" }}>
      <strong>⚠️ Neuloženo.</strong> {chyba.text}
      <div style={{ fontSize: 11, color: "#b91c1c", marginTop: 4 }}>Tabulka: {chyba.tabulka} · klepnutím zavřete</div>
    </div>
  );
}

function ModalHeader({ title, onClose }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
      <div style={{ fontWeight: 700, fontSize: 17, color: "#1A1A1A" }}>{title}</div>
      <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: "#64748b", lineHeight: 1 }}>✕</button>
    </div>
  );
}

function ModalActions({ onSave, onClose, saveLabel = "Uložit" }) {
  return (
    <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
      <button style={S.btn()} onClick={onSave}>{saveLabel}</button>
      <button style={S.btnGhost} onClick={onClose}>Zrušit</button>
    </div>
  );
}

// Pole, u kterých se ukazuje "doplnit" štítek, když jsou u zákazníka prázdná —
// sdílené mezi kontrolou (má se formulář vůbec zobrazit?) a samotným
// formulářem (co zvýraznit).
const CUSTOMER_COMPLETION_FIELDS = ["company", "email", "phone", "address"];
function customerNeedsCompletion(customer) {
  if (!customer) return false;
  if (!customer.id) return true; // nový zákazník — vždy má co doplnit
  return CUSTOMER_COMPLETION_FIELDS.some(k => !customer[k]);
}

// Formulář "Doplnit údaje zákazníka" — použitý po Rychlém zadání v Kalendáři
// i po Rychlé poptávce. Umí založit i úplně nového zákazníka (customer.id
// chybí → INSERT) i doplnit staršího (customer.id je → UPDATE).
// Jméno se v DB ukládá jako jedno pole (name). U firem ho ale ve formuláři
// zobrazujeme rozdělené na Jméno/Příjmení kontaktní osoby — rozdělí/spojí
// se tu, aby zbytek appky (kanban, rychlé zadání, ICS feed…) nemusel řešit
// dvě pole.
function splitContactName(fullName) {
  const parts = String(fullName || "").trim().split(/\s+/);
  if (parts.length <= 1) return { first: parts[0] || "", last: "" };
  return { first: parts.slice(0, -1).join(" "), last: parts[parts.length - 1] };
}
// IČO / DIČ / sídlo (z ARES) — ukládají se jen u zákazníka typu Firma
function udajeFirmy(v) {
  if (v.customer_type !== "Firma") return {};
  return { ico: cisteIco(v.ico) || null, dic: String(v.dic || "").trim() || null, sidlo: String(v.sidlo || "").trim() || null, ares_at: v.ares_at || null };
}
function joinContactName(first, last) {
  return [first.trim(), last.trim()].filter(Boolean).join(" ");
}

function CustomerCompleteModal({ customer, onClose, onSaved }) {
  const initialType = customer?.customer_type || (customer?.company ? "Firma" : "Koncový zákazník");
  const initialSplit = splitContactName(customer?.name);
  const [vals, setVals] = useState({
    name: customer?.name || "",
    contactFirst: initialSplit.first,
    contactLast: initialSplit.last,
    company: customer?.company || "",
    email: customer?.email || "",
    phone: customer?.phone || "",
    address: customer?.address || "",
    tag: customer?.tag || "Nový",
    customer_type: initialType,
    ico: customer?.ico || "", dic: customer?.dic || "", sidlo: customer?.sidlo || "", ares_at: customer?.ares_at || null,
  });
  const [saving, setSaving] = useState(false);
  const isFirma = vals.customer_type === "Firma";

  const save = async () => {
    const name = isFirma ? joinContactName(vals.contactFirst, vals.contactLast) : vals.name;
    if (!name.trim()) { alert("Jméno je potřeba vyplnit."); return; }
    setSaving(true);
    const payload = { name, company: vals.company, email: vals.email, phone: vals.phone, address: vals.address, tag: vals.tag, customer_type: vals.customer_type, ...udajeFirmy(vals) };
    let result;
    if (customer?.id) {
      const { data, error } = await supabase.from("customers").update(payload).eq("id", customer.id).select().single();
      result = { data, error };
    } else {
      const { data, error } = await supabase.from("customers").insert(payload).select().single();
      result = { data, error };
    }
    setSaving(false);
    if (result.error) { alert("Nepodařilo se uložit: " + result.error.message); return; }
    onSaved(result.data);
  };

  if (!customer) return null;
  return (
    <div style={S.modal}>
      <div style={S.modalBox}>
        <ModalHeader title="Doplnit údaje zákazníka" onClose={onClose} />
        <div style={{ fontSize: 12, color: "#475569", marginBottom: 12 }}>
          Co appka zná, je vyplněné. Zbytek doplň, nebo zavři a udělej to později v Zákaznících.
        </div>
        <label style={S.label}>Typ zákazníka</label>
        <select style={S.select} value={vals.customer_type} onChange={e => setVals({ ...vals, customer_type: e.target.value })}>
          <option value="Koncový zákazník">👤 Koncový zákazník</option>
          <option value="Firma">🏢 Firma</option>
        </select>

        {isFirma && (
          <div>
            <label style={S.label}>
              Firma
              {!customer.company && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
            </label>
            <input style={S.input} value={vals.company} onChange={e => setVals({ ...vals, company: e.target.value })} />
            <FirmaAres hodnoty={vals} onZmena={p => setVals(v => ({ ...v, ...p }))} />
          </div>
        )}

        {isFirma ? (
          <>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", margin: "10px 0 4px" }}>Kontaktní osoba</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label style={S.label}>
                  Jméno
                  {!initialSplit.first && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
                </label>
                <input style={S.input} value={vals.contactFirst} onChange={e => setVals({ ...vals, contactFirst: e.target.value })} />
              </div>
              <div>
                <label style={S.label}>
                  Příjmení
                  {!initialSplit.last && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
                </label>
                <input style={S.input} value={vals.contactLast} onChange={e => setVals({ ...vals, contactLast: e.target.value })} />
              </div>
            </div>
            <label style={S.label}>
              Telefon
              {!customer.phone && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
            </label>
            <input style={S.input} value={vals.phone} onChange={e => setVals({ ...vals, phone: e.target.value })} />
          </>
        ) : (
          <>
            <label style={S.label}>
              Jméno
              {!customer.name && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
            </label>
            <input style={S.input} value={vals.name} onChange={e => setVals({ ...vals, name: e.target.value })} />
            <label style={S.label}>
              Telefon
              {!customer.phone && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
            </label>
            <input style={S.input} value={vals.phone} onChange={e => setVals({ ...vals, phone: e.target.value })} />
          </>
        )}

        <label style={S.label}>
          Email
          {!customer.email && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
        </label>
        <input style={S.input} value={vals.email} onChange={e => setVals({ ...vals, email: e.target.value })} />
        <label style={S.label}>
          Adresa
          {!customer.address && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
        </label>
        <input style={S.input} value={vals.address} onChange={e => setVals({ ...vals, address: e.target.value })} />

        <label style={S.label}>Štítek</label>
        <select style={S.select} value={vals.tag} onChange={e => setVals({ ...vals, tag: e.target.value })}>
          {["Nový", "Aktivní", "VIP"].map(t => <option key={t}>{t}</option>)}
        </select>
        <ModalActions onSave={save} onClose={onClose} saveLabel={saving ? "Ukládám…" : "Uložit"} />
      </div>
    </div>
  );
}

// ─── MAIN APP ────────────────────────────────────────────────────────────────

function MainApp({ currentUser, setCurrentUser, onLogout }) {
  const [tab, setTabStav] = useState("dashboard");
  // Historie obrazovek pro tlačítko Zpět (a systémové Zpět na telefonu):
  // každé přepnutí záložky se zapamatuje, Zpět vrací na předchozí.
  const tabRef = useRef("dashboard");
  const historieTabu = useRef([]);
  const [predchoziTab, setPredchoziTab] = useState(null);
  const setTab = useCallback((novy) => {
    const akt = tabRef.current;
    const cil = typeof novy === "function" ? novy(akt) : novy;
    if (!cil || cil === akt) return;
    historieTabu.current = [...historieTabu.current, akt].slice(-50);
    setPredchoziTab(akt);
    tabRef.current = cil;
    setTabStav(cil);
    try { window.history.pushState({ appTab: cil }, ""); } catch (e) { console.warn("Historie prohlížeče nedostupná:", e); }
  }, []);
  const krokZpet = useCallback(() => {
    const h = historieTabu.current;
    if (!h.length) return;
    const predchozi = h[h.length - 1];
    historieTabu.current = h.slice(0, -1);
    setPredchoziTab(historieTabu.current[historieTabu.current.length - 1] || null);
    tabRef.current = predchozi;
    setTabStav(predchozi);
  }, []);
  useEffect(() => {
    window.addEventListener("popstate", krokZpet);
    return () => window.removeEventListener("popstate", krokZpet);
  }, [krokZpet]);
  // Tlačítko Zpět jde přes historii prohlížeče, ať sedí i systémové Zpět.
  const zpetNaPredchozi = () => {
    if (window.history.state?.appTab) window.history.back();
    else krokZpet();
  };
  const [postaOtevrit, setPostaOtevrit] = useState(null); // {id} — otevřít zprávu v Poště (z oznámení)
  const [postaNeprectene, setPostaNeprectene] = useState(0);
  const [prubehInitialId, setPrubehInitialId] = useState(null); // otevřít konkrétní zakázku v Průběhu (z Nacenění)
  // Rychlá obrazovka (Odchod / Fotky) – otevírá ji klepnutí na notifikaci o odpracovaném čase (?rychle=…)
  const [rychle, setRychle] = useState(false);
  useEffect(() => {
    const zpracuj = (v) => { if (v === "fotky") setTab("fotoupload"); else if (v) setRychle(true); };
    // ?otevrit=prubeh:123 / tasks / calendar — klepnutí na oznámení (zakázka je u tebe, nový úkol…)
    const otevrit = (o) => {
      const [t, id] = String(o || "").split(":");
      if (t === "prubeh") { setPrubehInitialId(id ? Number(id) : null); setTab("prubeh"); }
      else if (t === "posta") { setPostaOtevrit(id ? { id: Number(id) } : null); setTab("posta"); }
      else if (["tasks", "calendar", "notifications", "servis"].includes(t)) setTab(t);
    };
    const hledat = new URLSearchParams(window.location.search);
    const p = hledat.get("rychle"), o = hledat.get("otevrit");
    if (p || o) { if (p) zpracuj(p); else otevrit(o); window.history.replaceState(null, "", window.location.pathname); }
    // Klepnutí na notifikaci: service worker uloží signál do cache (spolehlivější než zpráva/URL na iOS).
    const signal = async () => {
      try {
        const c = await caches.open("proudos-signal");
        const r = await c.match("/__rychle");
        if (!r) return;
        await c.delete("/__rychle");
        const { v, t } = await r.json();
        if (Date.now() - t < 120000) zpracuj(v);
      } catch { /* cache není k dispozici */ }
    };
    // Signál může do cache dorazit o zlomek sekundy později než appka vyskočí do popředí (iOS) – chvíli se proto ptáme opakovaně.
    let poll = null;
    const spust = () => {
      signal();
      clearInterval(poll);
      let n = 0;
      poll = setInterval(() => { signal(); if (++n >= 15) clearInterval(poll); }, 1000);
    };
    spust();
    const naPopredi = () => { if (document.visibilityState === "visible") spust(); };
    document.addEventListener("visibilitychange", naPopredi);
    window.addEventListener("focus", spust);
    window.addEventListener("pageshow", spust);
    const h = (e) => {
      if (e.data?.type !== "otevri") return;
      try {
        const sp = new URL(e.data.url, window.location.origin).searchParams;
        if (sp.get("otevrit")) otevrit(sp.get("otevrit"));
        else if (sp.get("rychle")) zpracuj(sp.get("rychle"));
      } catch { /* neplatná adresa */ }
      spust();
    };
    navigator.serviceWorker?.addEventListener("message", h);
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", naPopredi);
      window.removeEventListener("focus", spust);
      window.removeEventListener("pageshow", spust);
      navigator.serviceWorker?.removeEventListener("message", h);
    };
  }, [setTab]);
  const [sheetContractId, setSheetContractId] = useState(null);
  const [sheetContractName, setSheetContractName] = useState("");

  // Zachyť event z Contracts.jsx — přepni na záložku sheets
  useEffect(() => {
    const handler = (e) => {
      setSheetContractId(e.detail.contractId);
      setSheetContractName(e.detail.contractName);
      setTab("sheets");
    };
    window.addEventListener("openSheet", handler);
    return () => window.removeEventListener("openSheet", handler);
  }, [setTab]);

  // Obecný event pro přepnutí hlavní záložky odjinud (např. tlačítko
  // "Otevřít modul Fakturace" na záložce Faktury u zakázky v Contracts.jsx).
  // detail.quoteId = rovnou otevřít konkrétní nabídku v Nacenění (např. ze servisního ticketu).
  const [pricingInitialId, setPricingInitialId] = useState(null);
  // „Nacenit“ z Obchodu: nová nabídka předvyplněná ze zakázky + návrat zpět do Obchodu.
  const [pricingNavrh, setPricingNavrh] = useState(null);
  const [navratZNaceneni, setNavratZNaceneni] = useState(null);
  useEffect(() => { if (tab !== "pricing") Promise.resolve().then(() => setNavratZNaceneni(null)); }, [tab]);
  useEffect(() => {
    const handler = (e) => {
      if (e.detail?.quoteId) setPricingInitialId(e.detail.quoteId);
      if (e.detail?.tab) setTab(e.detail.tab);
    };
    window.addEventListener("gotoTab", handler);
    return () => window.removeEventListener("gotoTab", handler);
  }, [setTab]);
  const [customers, setCustomers] = useState([]);
  const [deals, setDeals] = useState([]);
  const [communication, setCommunication] = useState([]);
  const [dealMsgs, setDealMsgs] = useState([]);
  const [contractMsgs, setContractMsgs] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [products, setProducts] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [projects, setProjects] = useState([]);
  const [costs, setCosts] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [contractInitialDeal, setContractInitialDeal] = useState(null);
  const [contractInitialId, setContractInitialId] = useState(null); // otevřít konkrétní zakázku (z Průběhu zakázek)
  const [costEntries, setCostEntries] = useState([]);
  const [deliveryNotes, setDeliveryNotes] = useState([]); // dodací listy (materiál s vlastní marží) — pro KPI zisku
  const [deliveryNoteItems, setDeliveryNoteItems] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [templates, setTemplates] = useState(initialTemplates);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Přehled vedení: „Můj den“ (příchod/odchod, moje zakázky) ↔ „Přehled firmy“
  const [prehledFirmy, setPrehledFirmy] = useState(() => { try { return localStorage.getItem("proudos_prehled_firmy") === "1"; } catch { return false; } });
  const prepnoutPrehled = (v) => { setPrehledFirmy(v); try { localStorage.setItem("proudos_prehled_firmy", v ? "1" : "0"); } catch { /* bez paměti */ } };
  const [financePod, setFinancePod] = useState("tok");
  // Obnovit celou aplikaci: stáhne nejnovější verzi (service worker) a znovu
  // načte všechna data. Neuložené změny na obrazovce by se ztratily → potvrzení.
  const [obnovuji, setObnovuji] = useState(false);
  const obnovitAplikaci = async () => {
    if (!window.confirm("Obnovit celou aplikaci?\n\nNačte se nejnovější verze a čerstvá data. Neuložené změny na obrazovce se ztratí.")) return;
    setObnovuji(true);
    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      await reg?.update?.();
    } catch (e) {
      console.warn("Kontrola nové verze selhala:", e);
    }
    window.location.reload();
  };

  // Věci, co čekají na pozornost (faktury po splatnosti, sklad pod minimem,
  // žádosti o úpravu docházky ke schválení) — zobrazují se v "Oznámení"
  // vedle ručně vkládaných notifikací, ať se to nemusí hledat po appce.
  // Počet žádostí se nedá spočítat z dat, co MainApp už má načtená, proto se
  // dotahuje samostatně jen jako count.
  const [pendingReqCount, setPendingReqCount] = useState(0);

  // Globální vyhledávání — jedno pole prohledávající zákazníky, zakázky,
  // faktury a sklad najednou, ať se nemusí pokaždé přepínat záložka a hledat
  // znovu lokálně. Výsledky jen odkážou na správnou záložku (bez hlubokého
  // linkování na konkrétní záznam — to je case pro příště).
  const [gSearchOpen, setGSearchOpen] = useState(false);
  const loadPendingReqCount = () => {
    supabase.from("attendance_change_requests").select("id", { count: "exact", head: true })
      .eq("status", "čeká na schválení")
      .then(({ count }) => setPendingReqCount(count || 0));
  };
  useEffect(loadPendingReqCount, []);

  const closeModal = () => setModal(null);

  // ── Load all data from Supabase ──
  // Vytažené z mount efektu do vlastní funkce, ať se dá znovu spustit i
  // později — používá se jako "dorovnávací" reload po tom, co se automaticky
  // odešle fronta zápisů uložených offline (viz initOfflineSync níže), aby se
  // po obnovení signálu appka sama doplnila o mezitím vzniklé záznamy.
  const loadAllData = useCallback(async () => {
      setLoading(true);
      const [c, d, cm, t, inv, p, e, pr, co, att, ct, ce, notif, cal, dm, cmsg, dn, dni] = await Promise.all([
        supabase.from("customers").select("*").order("id"),
        supabase.from("deals").select("*").order("id"),
        supabase.from("communication").select("*").order("id"),
        supabase.from("tasks").select("*").order("id"),
        supabase.from("invoices").select("*").order("id"),
        supabase.from("products").select("*").order("id"),
        loadEmployeesWithRates(),
        supabase.from("projects").select("*, project_steps(*)").order("id"),
        supabase.from("costs").select("*").order("id"),
        supabase.rpc("get_attendance_full"),
        supabase.from("contracts").select("id, name, status, customer_id, code, type, address, datum_predani, deal_id, budget_prace, budget_material, budget_doprava, budget_vice_prace, budget_vice_material, budget_vice_doprava").order("name"),
        supabase.from("contract_cost_entries").select("id, employee_id, amount_cost, amount_client, contract_id, attendance_id, cost_type, is_extra, approved, billed").order("id"),
        supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(50),
        supabase.from("calendar_events").select("*").order("date"),
        supabase.from("deal_messages").select("*").order("created_at", { ascending: false }),
        supabase.from("contract_messages").select("*").order("created_at", { ascending: false }),
        supabase.from("delivery_notes").select("id, contract_id, margin").order("id"),
        supabase.from("delivery_note_items").select("delivery_note_id, quantity, unit_price").order("id"),
      ]);
      setCustomers((c.data || []).map(x => ({ ...x, customerId: x.customer_id })));
      setDeals((d.data || []).map(x => ({ ...x, customerId: x.customer_id })));
      setCommunication((cm.data || []).map(x => ({ ...x, customerId: x.customer_id })));
      setTasks((t.data || []).map(x => ({ ...x, customerId: x.customer_id })));
      setInvoices((inv.data || []).map(x => ({ ...x, customerId: x.customer_id })));
      setProducts((p.data || []).map(x => ({ ...x, minStock: x.min_stock })));
      setEmployees((e.data || []).map(x => ({ ...x, start: x.start_date })));
      setProjects((pr.data || []).map(x => ({ ...x, customerId: x.customer_id, steps: (x.project_steps || []).sort((a,b)=>a.step_order-b.step_order).map(s => ({ ...s, order: s.step_order })) })));
      setCosts(co.data || []);
      setAttendance((att.data || []).map(x => ({ ...x, employeeId: x.employee_id })));
      setContracts(ct.data || []);
      setCostEntries(ce.data || []);
      setNotifications(notif.data || []);
      setCalendarEvents(cal.data || []);
      setDealMsgs(dm.data || []);
      setContractMsgs(cmsg.data || []);
      setDeliveryNotes(dn.data || []);
      setDeliveryNoteItems(dni.data || []);
      // Log errors
      [c,d,cm,t,inv,p,e,pr,co,att,ct,ce,notif,cal,dm,cmsg,dn,dni].forEach((res, i) => {
        if (res.error) console.error("Load error table", i, res.error.message);
      });
      setLoading(false);
  }, []);

  useEffect(() => {
    // Návrat z přihlášení do Instagramu (state „ig-…“) — kód převezme záložka Instagram
    if (new URLSearchParams(window.location.search).get("state")?.startsWith("ig-")) {
      setTab("instagram");
    // Návrat z přihlášení Facebookem (state „fb-…“) — kód převezme záložka Facebook leady
    } else if (new URLSearchParams(window.location.search).get("state")?.startsWith("fb-")) {
      setTab("facebook");
    // Zpracuj OneDrive OAuth callback hned při načtení appky
    } else if (window.location.search.includes("code=")) {
      handleOAuthCallback().then(ok => {
        if (ok) {
          console.log("✅ OneDrive připojeno");
          setTab("onedrive"); // přepni na OneDrive záložku po přihlášení
        }
      });
      // Osobní připojení Outlook kalendáře/úkolů — nezávislý OAuth flow na
      // stejné redirect_uri (rozpozná se podle vlastního uloženého PKCE state,
      // takže se s tím výše nepřebíjí).
      outlookCal.handleOAuthCallback().then(ok => {
        if (ok) {
          console.log("✅ Outlook kalendář připojen");
          setTab("calendar");
        }
      });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAllData();
  }, [loadAllData, setTab]);

  // ── Plánovaná automatická záloha na OneDrive ──
  // Appka nemá vlastní server/cron, takže zálohu jednou denně potichu spustí
  // na pozadí první člověk z vedení, který ten den appku otevře (viz onedrive.js
  // maybeAutoBackup — hlídá si přes Supabase, že už se dnes nezálohovalo a že
  // zrovna neběží záloha z jiného zařízení). Zaměstnanec z terénu faktury ani
  // sazby nevidí, jeho záloha by byla neúplná — proto jen admin / přístup k
  // fakturám. Se startem se počká pár vteřin, ať to nesoutěží o síť s počátečním
  // načtením dat.
  const smiZalohovat = currentUser.role === "admin" || (currentUser.navOverride || ROLES[currentUser.role]?.nav || []).includes("invoices");
  useEffect(() => {
    if (!smiZalohovat) return;
    const t = setTimeout(() => { maybeAutoBackup(supabase); }, 8000);
    return () => clearTimeout(t);
  }, [smiZalohovat]);

  // ── Odolnost proti výpadku signálu (docházka, km, fotky, podpisy) ──
  // Handlery skutečně provedou zápis, který se dřív ztratil, když selhala
  // síť — viz src/offlineQueue.js. Registrují se jednou při startu appky;
  // fronta se pak zkouší odeslat automaticky (návrat online, návrat do
  // appky, každých 30 s) i ručně přes odznak v horní liště.
  const [offlineQueueItems, setOfflineQueueItems] = useState([]);
  const [isOnline, setIsOnline] = useState(typeof navigator === "undefined" || navigator.onLine);
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => { window.removeEventListener("online", goOnline); window.removeEventListener("offline", goOffline); };
  }, []);
  // Údaje firmy pro faktury (hlavička, účet, kontakty) — Fakturace → Údaje firmy
  useEffect(() => {
    supabase.from("app_settings").select("value").eq("key", FIRMA_KEY).maybeSingle()
      .then(({ data }) => { if (data?.value) nastavFirmu(data.value); });
  }, []);

  useEffect(() => {
    const unsub = subscribeOfflineQueue(setOfflineQueueItems);
    initOfflineSync({
      attendance_checkin: async (payload) => {
        const { error } = await supabase.from("attendance").insert(payload.entry);
        if (error && error.code !== "23505") throw error; // 23505 = stejný příchod už v databázi je
        if (payload.vehicleLog) {
          const { error: vErr } = await supabase.from("vehicle_log").insert(payload.vehicleLog);
          if (vErr) throw vErr;
        }
      },
      attendance_checkout: async (payload) => {
        const { error } = await supabase.from("attendance").update({ checkout: payload.checkout }).eq("id", payload.id);
        if (error) throw error;
      },
      // Přepnout zakázku: ukončit běžící blok dne (i kdyby ještě neměl id) a začít nový
      attendance_switch: async (payload) => {
        let q = supabase.from("attendance").update({ checkout: payload.checkout, ...(payload.popis != null ? { popis_prace: payload.popis } : {}) });
        q = typeof payload.closeId === "number" ? q.eq("id", payload.closeId)
          : q.eq("employee_id", payload.entry.employee_id).eq("date", payload.entry.date).is("checkout", null);
        const { error } = await q;
        if (error) throw error;
        const { error: e2 } = await supabase.from("attendance").insert(payload.entry);
        if (e2) throw e2;
      },
      vehicle_log_new: async (payload) => {
        const { error } = await supabase.from("vehicle_log").insert(payload.row);
        if (error) throw error;
      },
      vehicle_log_km: async (payload) => {
        const { error } = await supabase.from("vehicle_log").update(payload.patch).eq("id", payload.id);
        if (error) throw error;
      },
      contract_photo: async (payload) => {
        let url, storagePath, itemId = null;
        if (isConnected()) {
          const res = await uploadFileObject(payload.folder, payload.file, { prejmenovat: true });
          url = res.webUrl; itemId = res.itemId; storagePath = "onedrive:" + (res.name || payload.file.name);
        } else {
          const ext = (payload.file.name || "foto.jpg").split(".").pop();
          const path = `${payload.contractId}/${crypto.randomUUID()}.${ext}`;
          const { error } = await supabase.storage.from("zakazky-fotky").upload(path, payload.file);
          if (error) throw error;
          url = supabase.storage.from("zakazky-fotky").getPublicUrl(path).data.publicUrl;
          storagePath = path;
        }
        const { error: insErr } = await supabase.from("contract_photos").insert({
          contract_id: payload.contractId, date: payload.date, storage_path: storagePath, url, item_id: itemId,
          description: payload.description || null, category: payload.category || null, uploaded_by: payload.uploadedBy || null,
        });
        if (insErr) throw insErr;
      },
      signature: async (payload) => {
        const { error } = await supabase.from("signed_documents").update(payload.patch).eq("id", payload.docId);
        if (error) throw error;
      },
      warehouse_movement: async (payload) => { await performWarehouseMovement(payload); },
      warehouse_movement_misto: async (payload) => { await performWarehouseMovementMisto(payload); },
    }, loadAllData);
    return unsub;
  }, [loadAllData]);

  // Nová záložka Průběh zakázek: kdo má povolené Zakázky, vidí i ji (i s
  // vlastním nastavením záložek v Oprávnění, kde by jinak chyběla).
  const zakladTabs = currentUser.navOverride || ROLES[currentUser.role]?.nav || [];
  const sPrubehem = (zakladTabs.includes("contracts") || zakladTabs.includes("deals")) && !zakladTabs.includes("prubeh") ? [...zakladTabs, "prubeh"] : zakladTabs;
  // Obchodní případy nahradil Průběh zakázek — starou záložku vidí už jen admin
  // (data v ní zůstávají, Průběh je používá na pozadí).
  const bezDeals = currentUser.role === "admin" ? sPrubehem : sPrubehem.filter(t => t !== "deals");
  // Náklady jsou teď záložkou ve Finančním toku — kdo má jen Náklady, vidí Finanční tok s nimi.
  const sFinanci = bezDeals.includes("costs") && !bezDeals.includes("finance") ? [...bezDeals, "finance"] : bezDeals;
  // Servis vidí každý, kdo pracuje se zakázkami nebo v terénu (kancelář i technici).
  const sServisem = !sFinanci.includes("servis") && (sFinanci.includes("contracts") || sFinanci.includes("attendance")) ? [...sFinanci, "servis"] : sFinanci;
  // 3D návrh FVE a hromosvodu a Statiku FVE vidí každý, kdo naceňuje.
  const sNacenenim = sServisem.includes("pricing") ? [...new Set([...sServisem, "navrh3d", "statika", "elektrocad"])] : sServisem;
  // Instagram (plán příspěvků z fotek realizací) vidí obchod — kdo má Zákazníky.
  // Facebook leady (poptávky z reklam) vidí taky obchod.
  const allowedTabs = sNacenenim.includes("customers") ? [...new Set([...sNacenenim, "instagram", "facebook"])] : sNacenenim;
  // Pošta (firemní schránka WEDOS) — vidí kancelář, tj. kdo má Faktury (admin vše).
  const sPostouZaklad = allowedTabs.includes("invoices") && !allowedTabs.includes("posta") ? [...allowedTabs, "posta"] : allowedTabs;
  // Kdo vidí Průběh zakázek, vidí i pohledy oddělení (Obchod, Back office, Realizace).
  // Technické kontroly FVE (zakázky TKF) vidí taky každý, kdo vidí Průběh.
  const sPostou = sPostouZaklad.includes("prubeh") ? [...new Set([...sPostouZaklad, "obchod", "backoffice", "realizace", "tkf"])] : sPostouZaklad;
  const visibleNav = NAV.filter(n => sPostou.includes(n.id));
  // počet nepřečtených e-mailů u položky Pošta v menu (obnova každé 2 minuty)
  const maPostu = sPostou.includes("posta");
  useEffect(() => {
    if (!maPostu) return;
    const nacti = () => supabase.from("posta_zpravy").select("id", { count: "exact", head: true }).eq("slozka", "prijate").eq("smazano", false).eq("precteno", false)
      .then(({ count }) => setPostaNeprectene(count || 0), () => {});
    const t0 = setTimeout(nacti, 0), t = setInterval(nacti, 120_000);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, [maPostu, tab]);
  const groups = [...new Set(visibleNav.map(n => n.group))];

  const todayStr = fmt(new Date());
  const myEmpId = currentUser.employeeId;
  // Den může mít víc bloků (Přepnout zakázku) — „dnešní záznam“ = běžící blok, jinak poslední.
  const todayRecord = aktualniBlok(blokyDne(attendance, myEmpId, todayStr));

  // Pojistka proti dvojímu klepnutí na Příchod (hook musí být před podmíněným return)
  const zapisDochazkyBezi = useRef(false);
  if (loading) return (
    <div style={{ minHeight: "100vh", background: "#f0f4f8", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "DM Sans, sans-serif" }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 28, fontWeight: 800, color: "#1A1A1A", marginBottom: 16 }}><span style={{ color: "#0369a1" }}>Proud</span><span style={{ color: "#F5821F" }}>OS</span></div>
        <div style={{ color: "#475569", fontSize: 14 }}>Načítám data z databáze...</div>
        <div style={{ marginTop: 20, display: "flex", gap: 6, justifyContent: "center" }}>
          {[0,1,2].map(i => <div key={i} style={{ width: 10, height: 10, borderRadius: "50%", background: "#0369a1", animation: `pulse 1.2s ease-in-out ${i*0.2}s infinite` }} />)}
        </div>
        <style>{`@keyframes pulse{0%,100%{opacity:0.3;transform:scale(0.8)}50%{opacity:1;transform:scale(1)}}`}</style>
      </div>
    </div>
  );

  // totals
  const totalRevenue = invoices.filter(i => i.status === "Zaplacena").reduce((s, i) => s + i.amount, 0);
  const pendingRevenue = invoices.filter(i => i.status === "Čeká").reduce((s, i) => s + i.amount, 0);
  const overdueRevenue = invoices.filter(i => i.status === "Po splatnosti").reduce((s, i) => s + i.amount, 0);
  // Náklad a marže materiálu z dodacích listů — dřív se do celofiremního
  // zisku vůbec nepočítaly (stejná chyba jako u marže jednotlivé zakázky,
  // opravená v Contracts.jsx/ZakazkaSheet.jsx). Počítá se za všechny dodací
  // listy napříč zakázkami, symetricky náklad i odpovídající prodejní cena.
  const dnMaterialCostTotal = deliveryNoteItems.reduce((s, i) => s + Number(i.quantity || 1) * Number(i.unit_price || 0), 0);
  const dnMaterialClientTotal = deliveryNotes.reduce((s, n) => {
    const cost = deliveryNoteItems.filter(i => i.delivery_note_id === n.id).reduce((sum, i) => sum + Number(i.quantity || 1) * Number(i.unit_price || 0), 0);
    return s + cost * (1 + Number(n.margin || 30) / 100);
  }, 0);
  const lowStock = products.filter(p => p.stock <= p.minStock);
  const overdueBellInvoices = invoices
    .filter(i => (i.invoice_type || "vydaná") === "vydaná")
    .map(i => ({ inv: i, info: getInvoicePaymentInfo(i) }))
    .filter(({ info }) => info.isOverdue)
    .sort((a, b) => b.info.daysOverdue - a.info.daysOverdue);
  // Úkoly s termínem dnes nebo zítra (nedokončené) — patří do "Vyžaduje pozornost",
  // ať se blížící termín neztratí jen v seznamu úkolů.
  const dueSoonTasks = (() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
    const todayStr = fmt(today), tomorrowStr = fmt(tomorrow);
    return tasks.filter(t => !t.done && t.due && (t.due === todayStr || t.due === tomorrowStr));
  })();
  const bellCount = overdueBellInvoices.length + lowStock.length + pendingReqCount + dueSoonTasks.length;

  const totalPayroll = employees.filter(e => e.status === "Aktivní").reduce((s, e) => s + e.salary, 0);


  const toggleTaskGlobal = async (id) => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    const willBeDone = !task.done;
    await supabase.from("tasks").update({ done: willBeDone }).eq("id", id);
    setTasks(prev => prev.map(t => t.id === id ? { ...t, done: willBeDone } : t));
    if (willBeDone) spawnNextRecurrence(task, setTasks);
  };

  // Volitelný parametr: ID zakázky vybrané na rychlé obrazovce před zapsáním příchodu.
  // (Tlačítko FAB volá checkin jako onClick, proto bereme jen číslo, ne event.)
  // Pojistka proti dvojímu klepnutí: dokud zápis neskončí, další klepnutí se ignoruje
  // (15. 10. 2026 vznikly dva stejné příchody 0,09 s po sobě → výkaz +18 h).
  const checkin = async (contractId) => {
    if (zapisDochazkyBezi.current) return;
    zapisDochazkyBezi.current = true;
    try { await checkinZapis(contractId); } finally { zapisDochazkyBezi.current = false; }
  };
  const checkinZapis = async (contractId) => {
    const now = new Date();
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    // Odchod už je zapsaný — dřív se dalším klepnutím přepsal na aktuální čas.
    // Teď se nejdřív zeptá a případně zapíše nový příchod (nová část dne).
    if (todayRecord?.checkout && !window.confirm(`Odchod je dnes už zapsaný (${String(todayRecord.checkout).slice(0, 5)}). Zapsat nový příchod?`)) return;
    if (todayRecord && !todayRecord.checkout) {
      await supabase.from("attendance").update({ checkout: time }).eq("id", todayRecord.id);
      setAttendance(attendance.map(a => a.id === todayRecord.id ? { ...a, checkout: time } : a));
    } else {
      await uzavritOtevreneDny(attendance, myEmpId, todayStr, setAttendance);
      const novy = { employee_id: myEmpId, date: todayStr, checkin: time, checkout: null };
      if (typeof contractId === "number" && Number.isFinite(contractId)) novy.contract_id = contractId;
      const { data: row } = await supabase.from("attendance")
        .insert(novy)
        .select().single();
      if (row) setAttendance(prev => [...prev, { ...row, employeeId: row.employee_id }]);
    }
  };

  // Zakázka dnešního záznamu docházky (výběr z rychlé obrazovky po klepnutí na notifikaci).
  const nastavDnesniZakazku = async (cid) => {
    if (!todayRecord) return;
    const { error } = await supabase.from("attendance").update({ contract_id: cid }).eq("id", todayRecord.id);
    if (error) { alert("Zakázku se nepodařilo uložit: " + error.message); return; }
    setAttendance(prev => prev.map(a => a.id === todayRecord.id ? { ...a, contract_id: cid } : a));
  };
  const zakazkyProRychlou = (contracts || []).filter(c => zakazkaVeVyberu(c));

  return (
    <>
      {/* Horní lišta (Outlook): menu, logo, hledání přes celou šířku, zpět, obnovit, offline, oznámení, profil */}
      <header className="app-lista" role="banner">
        <button type="button" className="app-lista-ikona app-lista-menu" onClick={() => setSidebarOpen(true)} aria-label="Otevřít menu"><i className="ti ti-menu-2" aria-hidden="true"></i></button>
        <button type="button" className="app-lista-logo" onClick={() => { setTab("dashboard"); setSidebarOpen(false); }} aria-label="ProudOS — Přehled">
          <ProudOSMark size={22} /><span>Proud<span style={{ color: "#F5821F" }}>OS</span></span>
        </button>
        <button type="button" className="app-lista-hledat" onClick={() => setGSearchOpen(o => !o)} aria-label="Hledat napříč appkou (Ctrl+K)">
          <i className="ti ti-search" aria-hidden="true"></i><span>Hledat zakázku, fakturu, zákazníka…</span><kbd>Ctrl K</kbd>
        </button>
        <button type="button" className="app-lista-ikona" onClick={zpetNaPredchozi} disabled={!predchoziTab}
          title={predchoziTab ? `Zpět na: ${NAV.find(n => n.id === predchoziTab)?.label || "předchozí obrazovku"}` : "Zpět (zatím není kam)"} aria-label="Zpět na předchozí obrazovku">
          <i className="ti ti-arrow-left" aria-hidden="true"></i>
        </button>
        <button type="button" className="app-lista-ikona" onClick={obnovitAplikaci} disabled={obnovuji} title="Obnovit aplikaci" aria-label="Obnovit aplikaci">
          <i className="ti ti-refresh" aria-hidden="true" style={obnovuji ? { animation: "app-spin 0.8s linear infinite" } : undefined}></i>
        </button>
        {(!isOnline || offlineQueueItems.length > 0) && (
          <button type="button" className="app-lista-offline" onClick={() => retryOfflineQueueNow()}
            title={!isOnline ? "Appka je offline — zápisy se ukládají do zařízení a odešlou se samy po obnovení signálu" : "Klikni pro okamžité odeslání čekajících záznamů"}>
            <i className={`ti ${isOnline ? "ti-cloud-upload" : "ti-cloud-off"}`} aria-hidden="true"></i>
            <span>{!isOnline ? "Offline" : `${offlineQueueItems.length} čeká`}</span>
          </button>
        )}
        <button type="button" className="app-lista-ikona" onClick={() => setTab("notifications")} aria-label="Oznámení" style={{ position: "relative" }}>
          <i className="ti ti-bell" aria-hidden="true"></i>
          {(notifications.filter(n => !n.read && n.user_name === currentUser?.name).length + bellCount) > 0 && (
            <span className="app-lista-pocet">{notifications.filter(n => !n.read && n.user_name === currentUser?.name).length + bellCount}</span>
          )}
        </button>
        <button type="button" className="app-lista-profil" onClick={() => setTab("profile")} title={`${currentUser.name} — můj profil`} aria-label="Můj profil">{getInitial(currentUser.name)}</button>
      </header>
      <HledaniVsude open={gSearchOpen} setOpen={setGSearchOpen}
        customers={customers} contracts={contracts || []} invoices={invoices} products={products}
        allowedTabs={allowedTabs}
        onOtevrit={(druh, x) => {
          if (druh === "prubeh") { setPrubehInitialId(x.id); setTab("prubeh"); }
          else if (druh === "zakazka") { setContractInitialId(x.id); setTab("contracts"); }
          else if (druh === "zakaznik") { setSearch(x.company || x.name || ""); setTab("customers"); }
          else if (druh === "faktura") setTab("invoices");
          else if (druh === "servis") setTab("servis");
          else if (druh === "produkt") setTab("warehouse");
          else if (druh === "sn") {
            if (x.prubeh_id && allowedTabs.includes("prubeh")) { setPrubehInitialId(x.prubeh_id); setTab("prubeh"); }
            else if (x.contract_id) { setContractInitialId(x.contract_id); setTab("contracts"); }
          }
          setSidebarOpen(false);
        }} />
      <DbChybaHlaska />
      {/* Rychlý check-in/check-out — na mobilu je postranní panel schovaný za
          hamburgerem, takže bez tohohle by ho terénní pracovník musel nejdřív
          otevřít. Palcem dosažitelné tlačítko vpravo dole, viditelné jen na
          mobilu (viz .mobile-checkin-fab v <style> níže). */}
      {rychle && (
        <RychlaObrazovka
          todayRecord={todayRecord}
          jmeno={currentUser.name}
          zakazky={zakazkyProRychlou}
          onZakazka={nastavDnesniZakazku}
          onZapsat={checkin}
          onFotky={() => { setRychle(false); setTab("fotoupload"); }}
          onClose={() => setRychle(false)}
        />
      )}
      {myEmpId && (
        <button className="mobile-checkin-fab" onClick={checkin}
          style={{
            display: "none", position: "fixed", bottom: 18, right: 18, zIndex: 150,
            background: todayRecord?.checkout ? "#34d399" : todayRecord?.checkin ? "#f59e0b" : "#0369a1",
            color: "#fff", border: "none", borderRadius: 28, padding: "14px 20px",
            fontSize: 14, fontWeight: 700, boxShadow: "0 4px 16px #0004", alignItems: "center", gap: 8,
          }}
        >
          <i className={`ti ${todayRecord?.checkout ? "ti-check" : todayRecord?.checkin ? "ti-player-stop" : "ti-player-play"}`} aria-hidden="true"></i>
          {todayRecord?.checkout ? `Odchod ${String(todayRecord.checkout).slice(0, 5)}` : todayRecord?.checkin ? `Zapsat odchod` : "Zapsat příchod"}
        </button>
      )}
    <div style={S.app}>
      <style>{`
        /* Boční menu: na počítači pevně vlevo (obsah je odsazený o 220 px),
           na mobilu schované a otevírá se hamburgerem nebo tlačítkem "Více". */
        /* Plovoucí tlačítka vpravo nahoře (zpět, obnovit, hledat) zabírají horních ~52 px —
           obsah i lepivé lišty začínají až pod nimi, aby je tlačítka nepřekrývala. */
        :root { --horni-lista: 64px; --lista-h: 52px; }
        /* Horní lišta (Outlook) */
        .app-lista { position: fixed; top: 0; left: 0; right: 0; z-index: 160; height: calc(var(--lista-h) + env(safe-area-inset-top)); padding: env(safe-area-inset-top) 12px 0; box-sizing: border-box; background: #0E3B5E; color: #fff; display: flex; align-items: center; gap: 6px; }
        .app-lista button { font-family: inherit; }
        .app-lista-logo { display: flex; align-items: center; gap: 8px; background: none; border: none; color: #fff; font-size: 17px; font-weight: 800; letter-spacing: -0.4px; cursor: pointer; padding: 0 6px; min-width: 196px; }
        .app-lista-hledat { flex: 1; max-width: 640px; display: flex; align-items: center; gap: 10px; background: rgba(255,255,255,0.14); border: 1px solid rgba(255,255,255,0.12); border-radius: 6px; color: #DCE6EF; padding: 7px 12px; font-size: 13.5px; cursor: text; text-align: left; min-width: 0; margin-right: auto; }
        .app-lista-hledat:hover { background: rgba(255,255,255,0.2); }
        .app-lista-hledat span { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .app-lista-hledat kbd { font-family: inherit; font-size: 10.5px; border: 1px solid rgba(255,255,255,0.3); border-radius: 4px; padding: 1px 5px; color: #DCE6EF; }
        .app-lista-ikona { width: 36px; height: 36px; border-radius: 6px; border: none; background: transparent; color: #fff; font-size: 18px; display: flex; align-items: center; justify-content: center; cursor: pointer; flex: none; }
        .app-lista-ikona:hover:not(:disabled) { background: rgba(255,255,255,0.14); }
        .app-lista-ikona:disabled { opacity: 0.4; cursor: default; }
        .app-lista-menu { display: none; }
        .app-lista-pocet { position: absolute; top: 3px; right: 2px; background: #F5821F; color: #fff; border-radius: 999px; font-size: 10px; font-weight: 800; padding: 0 5px; line-height: 15px; }
        .app-lista-offline { display: flex; align-items: center; gap: 6px; background: #FFF7ED; color: #9A3412; border: none; border-radius: 999px; padding: 5px 11px; font-size: 12px; font-weight: 700; cursor: pointer; flex: none; }
        .app-lista-profil { width: 30px; height: 30px; border-radius: 50%; border: none; background: #F5821F; color: #fff; font-weight: 800; font-size: 12px; cursor: pointer; margin-left: 4px; flex: none; }
        .app-lista :focus-visible { outline: 2px solid #F5821F; outline-offset: 2px; }
        @media (min-width: 769px) {
          .sidebar-nav { top: calc(var(--lista-h) + env(safe-area-inset-top)) !important; }
          .sidebar-logo { display: none !important; }
        }
        @media (max-width: 768px) {
          .app-lista { padding: env(safe-area-inset-top) 6px 0; gap: 2px; }
          .app-lista-menu { display: flex; }
          .app-lista-logo { min-width: 0; font-size: 0; padding: 0 4px; }
          .app-lista-hledat kbd { display: none; }
          .app-lista-hledat { margin: 0 4px; padding: 7px 10px; border-radius: 999px; }
          .app-lista-profil, .app-lista-offline span { display: none; }
          .app-lista-offline { padding: 6px 8px; }
          .app-lista-ikona { width: 34px; }
        }
        /* Tlačítka i plovoucí Příchod/Odchod jsou pod vrstvou oken (z-index 200+), ať nezakrývají jejich ✕ a tlačítka. */
        .sidebar-nav { transform: translateX(-100%); padding-top: env(safe-area-inset-top) !important; padding-bottom: env(safe-area-inset-bottom) !important; }
        @media (min-width: 769px) {
          .sidebar-nav { transform: none; }
          .main-content { margin-left: 220px !important; padding-top: calc(var(--horni-lista) + env(safe-area-inset-top)) !important; }
        }
        /* iPhone: appka spuštěná z ikony na ploše jede přes celou obrazovku i pod výřez a home indikátor
           (viewport-fit=cover), proto vše pevně umístěné odsazujeme o bezpečné okraje. Mimo iPhone jsou
           env() hodnoty 0, takže se nic nemění. */
        .pwa-top-btn { top: calc(14px + env(safe-area-inset-top)) !important; }
        @keyframes app-spin { to { transform: rotate(360deg); } }
        .pwa-top-left { top: calc(10px + env(safe-area-inset-top)) !important; }
        .safe-top-strip { position: fixed; top: 0; left: 0; right: 0; height: env(safe-area-inset-top); background: #0E3B5E; z-index: 600; pointer-events: none; }
        /* Spodní lišta na telefonu (Gmail): světlá, aktivní ikona v pilulce */
        .mobile-tabbar { background: #F0F4F9 !important; border-top: 1px solid #E3E6EA; box-shadow: none !important; }
        .mobile-tabbar-item { color: #444746 !important; font-weight: 600; }
        .mobile-tabbar-item i { padding: 2px 16px; border-radius: 999px; font-size: 20px !important; }
        .mobile-tabbar-item.active { color: #001D35 !important; }
        .mobile-tabbar-item.active i { background: #C2E7FF; }
        /* Spodní navigační lišta jako v nativní appce (jen mobil) */
        .mobile-tabbar { display: none; position: fixed; left: 0; right: 0; bottom: 0; z-index: 140; background: #0E3B5E; padding-bottom: env(safe-area-inset-bottom); box-shadow: 0 -2px 12px #0003; }
        .mobile-tabbar-item { flex: 1; min-width: 0; background: none; border: none; color: #B9CBDA; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 2px 6px; font-size: 10.5px; font-weight: 600; font-family: inherit; cursor: pointer; }
        .mobile-tabbar-item i { font-size: 22px; }
        .mobile-tabbar-item span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .mobile-tabbar-item.active { color: #F5821F; }
        .sidebar-nav.open { transform: translateX(0); }
        @media (min-width: 769px) {
          .sidebar-backdrop { display: none !important; }
        }
        @media (max-width: 768px) {
          .hamburger-btn { display: flex !important; }
          .mobile-checkin-fab { display: flex !important; }
          .sidebar-close { display: flex !important; }
          .main-content { padding: calc(60px + env(safe-area-inset-top)) 12px calc(84px + env(safe-area-inset-bottom)) !important; }
          .mobile-tabbar { display: flex; }
          /* plovoucí tlačítko příchod/odchod nad lištou vlevo */
          .mobile-checkin-fab { left: 12px !important; right: auto !important; bottom: calc(72px + env(safe-area-inset-bottom)) !important; }
          .sidebar-hover-zone { display: none !important; }

          /* Grid layouts → single column */
          .stat-grid, .kpi-grid { grid-template-columns: 1fr 1fr !important; gap: 8px !important; }
          .emp-card-grid { grid-template-columns: 1fr !important; }
          .emp-detail-grid { grid-template-columns: 1fr !important; }
          .two-col-grid { grid-template-columns: 1fr !important; }
          .three-col-grid { grid-template-columns: 1fr !important; }

          /* Tables: horizontal scroll */
          .table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }

          /* Cards: remove min-width constraints */
          .card-min { min-width: unset !important; }

          /* Modals: full width */
          .modal-inner { width: 96vw !important; max-width: 96vw !important; margin: 16px auto !important; }

          /* Header: stack items */
          .page-header { flex-wrap: wrap !important; gap: 8px !important; }

          /* Filter bars */
          .filter-bar { flex-wrap: wrap !important; gap: 6px !important; }

          /* Contracts detail */
          .contract-detail-grid { grid-template-columns: 1fr !important; }

          /* Inputs full width on mobile */
          .mobile-full { width: 100% !important; box-sizing: border-box; }

          /* Formulářová pole pod 16px vyvolávají na iOS Safari/WKWebView
             automatické přiblížení stránky při kliknutí do pole — appka pak
             "poskočí" a je potřeba ručně oddálit. Na mobilu proto vynutíme
             alespoň 16px bez ohledu na to, jaké fontSize má dané pole na
             desktopu (kde menší písmo naopak vejde víc dat do tabulek). */
          input, select, textarea { font-size: 16px !important; }

          /* Obecná záchranná síť pro celou appku — spousta míst (Zakázky,
             Finanční tok, Nacenění, Podpisy...) používá vlastní vícesloupcové
             mřížky přes inline styl bez zvláštní třídy. Místo ručního
             dolaďování každé z nich zvlášť je tu srazíme na jeden sloupec
             podle atributového selektoru na inline "grid-template-columns"
             (v DOM se camelCase gridTemplateColumns vždy převede na tenhle
             tvar), aby nic nepřetékalo mimo obrazovku. */
          /* Vyjímka: kalendáře s 7 sloupci (dny v týdnu) mají zůstat 7
             sloupců i na mobilu, jen užší — na jeden sloupec by byly
             nepoužitelné. */
          [style*="grid-template-columns"]:not([style*="repeat(7"]) { grid-template-columns: 1fr !important; }

          /* Tabulky bez wrapperu (téměř všechny v appce) — necháme je
             tabulkově vykreslit, ale umožníme vodorovné posouvání, aby se
             nerozbily rozlité přes okraj obrazovky. */
          table { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; white-space: nowrap; }
        }
      `}</style>
      <button className="hamburger-btn pwa-top-left" hidden onClick={() => setSidebarOpen(true)} style={{ display: "none", position: "fixed", top: 10, left: 10, zIndex: 300, background: "#0E3B5E", border: "none", borderRadius: 8, padding: "8px 12px", cursor: "pointer", fontSize: 22, color: "#fff", alignItems: "center", justifyContent: "center" }}><i className="ti ti-menu-2" aria-hidden="true"></i></button>
      <div className="safe-top-strip" aria-hidden="true" />
      {/* Spodní navigační lišta (jen mobil): 4 nejčastější sekce podle oprávnění + "Více" otevře celé menu */}
      <nav className="mobile-tabbar" aria-label="Hlavní navigace">
        {["dashboard", "prubeh", "calendar", "attendance", "knjiga", "uctenky", "contracts", "tasks", "servis"]
          .map(id => visibleNav.find(n => n.id === id)).filter(Boolean).slice(0, 4)
          .map(n => (
            <button key={n.id} className={`mobile-tabbar-item${tab === n.id ? " active" : ""}`}
              onClick={() => { setTab(n.id); setSearch(""); setSidebarOpen(false); }}>
              <i className={`ti ${n.icon}`} aria-hidden="true"></i><span>{n.label}</span>
            </button>
          ))}
        <button className="mobile-tabbar-item" onClick={() => setSidebarOpen(true)}>
          <i className="ti ti-menu-2" aria-hidden="true"></i><span>Více</span>
        </button>
      </nav>
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} style={{ position: "fixed", inset: 0, background: "#0007", zIndex: 150 }} />}

      {/* SIDEBAR */}
      <div className={`sidebar-nav${sidebarOpen ? " open" : ""}`} style={S.sidebar()}>
        <div className="sidebar-logo" style={{ ...S.logo, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <ProudOSMark size={26} />
            <span><span style={S.logoA}>Proud</span><span style={S.logoB}>OS</span></span>
          </span>
          <button className="sidebar-close" onClick={() => setSidebarOpen(false)} style={{ display: "none", background: "none", border: "none", color: "#94a3b8", fontSize: 22, cursor: "pointer", padding: 0 }}><i className="ti ti-x" aria-hidden="true"></i></button>
        </div>

        {/* User info + role */}
        <div style={{ padding: "12px 16px", margin: "0 12px 8px", background: "#f8fafc", borderRadius: 10, border: "1px solid #e2e8f0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: "50%", background: "#0369a1", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 13, color: "#fff", flexShrink: 0 }}>
              {getInitial(currentUser.name)}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#1A1A1A", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{currentUser.name}</div>
              <span style={{ ...S.tag(ROLES[currentUser.role]?.color || "#0369a1"), fontSize: 10 }}>{ROLES[currentUser.role]?.label}</span>
            </div>
          </div>
          {/* Quick checkin */}
          {myEmpId && (
            <button onClick={checkin} style={{ ...S.btn(todayRecord?.checkin && !todayRecord?.checkout ? "#f59e0b" : todayRecord?.checkout ? "#34d399" : "#0369a1"), width: "100%", marginTop: 10, fontSize: 11, padding: "7px" }}>
              {todayRecord?.checkout ? `✓ Odchod ${String(todayRecord.checkout).slice(0, 5)}` : todayRecord?.checkin ? `⏱ Zapsat odchod (${String(todayRecord.checkin).slice(0, 5)})` : "▶ Zapsat příchod"}
            </button>
          )}
          {/* Osobní nastavení — dřív samostatné položky menu */}
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            {[["profile", "Můj profil", "ti-user-circle", true],
              ["onedrive", "OneDrive", "ti-cloud", currentUser.role === "admin" || allowedTabs.includes("onedrive")]]
              .filter(([, , , vidi]) => vidi)
              .map(([id, label, icon]) => (
                <button key={id} onClick={() => { setTab(id); setSidebarOpen(false); }}
                  style={{ ...ui.tlacitkoObrys("male"), flex: 1, padding: "4px 6px", fontSize: 11, background: tab === id ? "#e0f2fe" : "transparent" }}>
                  <i className={`ti ${icon}`} aria-hidden="true" style={{ marginRight: 4 }}></i>{label}
                </button>
              ))}
          </div>
        </div>

        {groups.map(g => (
          <div key={g}>
            <div style={S.groupLabel}>{g}</div>
            {visibleNav.filter(n => n.group === g).map(n => (
              <div key={n.id} style={S.navItem(tab === n.id)} onClick={() => { setTab(n.id); setSearch(""); setSidebarOpen(false); }}>
                <i className={`ti ${n.icon}`} style={{ fontSize: 16, width: 18, textAlign: "center" }} aria-hidden="true"></i> {n.label}
                {n.id === "posta" && postaNeprectene > 0 && <span style={{ marginLeft: "auto", background: "#F5821F", color: "#fff", borderRadius: 10, padding: "0 7px", fontSize: 11, fontWeight: 700, lineHeight: "18px" }} aria-label={`${postaNeprectene} nepřečtených`}>{postaNeprectene}</span>}
              </div>
            ))}
          </div>
        ))}

        {/* Notifikace + Logout */}
        <div style={{ marginTop: "auto", padding: "12px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
          <button onClick={() => setTab("notifications")} style={{ ...S.btnGhost, width: "100%", fontSize: 12, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span><i className="ti ti-bell" aria-hidden="true" style={{ marginRight: 6 }}></i>Oznámení</span>
            {(notifications.filter(n => !n.read && n.user_name === currentUser?.name).length + bellCount) > 0 && (
              <span style={{ background: "#f87171", borderRadius: 10, padding: "1px 7px", color: "#fff", fontSize: 10, fontWeight: 700 }}>
                {notifications.filter(n => !n.read && n.user_name === currentUser?.name).length + bellCount}
              </span>
            )}
          </button>
          <button onClick={onLogout} style={{ ...S.btnGhost, width: "100%", fontSize: 12, color: "#f87171", borderColor: "#f8717133" }}>
            <i className="ti ti-logout" aria-hidden="true" style={{ marginRight: 6 }}></i>Odhlásit se
          </button>
        </div>
      </div>

      {/* MAIN */}
      <div className="main-content" style={S.main}>

        {/* ── DASHBOARD ── */}
        {tab === "dashboard" && myEmpId && !(currentUser?.role === "employee" || currentUser?.role === "hr") && (
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
            <div role="radiogroup" aria-label="Zobrazení přehledu" style={{ display: "inline-flex", background: "#E9EEF6", borderRadius: 999, padding: 3 }}>
              {[[false, "🙋 Můj den"], [true, "🏢 Přehled firmy"]].map(([v, t]) => (
                <button key={t} type="button" role="radio" aria-checked={prehledFirmy === v} onClick={() => prepnoutPrehled(v)}
                  style={{ border: "none", borderRadius: 999, padding: "7px 16px", fontFamily: "inherit", fontWeight: 700, fontSize: 13.5, cursor: "pointer", background: prehledFirmy === v ? "#fff" : "transparent", color: prehledFirmy === v ? "#0E3B5E" : "#5F6368", boxShadow: prehledFirmy === v ? "0 1px 3px #0002" : "none", transition: "all .15s" }}>{t}</button>
              ))}
            </div>
          </div>
        )}
        {tab === "dashboard" && myEmpId && !prehledFirmy && !(currentUser?.role === "employee" || currentUser?.role === "hr") && (
          <MujDen currentUser={currentUser} employees={employees} attendance={attendance} setAttendance={setAttendance} todayRecord={todayRecord} onPrichod={checkin} setTab={setTab}
            tasks={tasks} onToggleTask={toggleTaskGlobal} onOtevritPrubeh={allowedTabs.includes("prubeh") ? (id) => { setPrubehInitialId(id); setTab("prubeh"); } : null} />
        )}
        {tab === "dashboard" && myEmpId && prehledFirmy && todayRecord && !todayRecord.checkout && !(currentUser?.role === "employee" || currentUser?.role === "hr") && (
          <PracePruh todayRecord={todayRecord} onOtevrit={() => setRychle(true)} onFotky={() => setTab("fotoupload")} />
        )}
        {tab === "dashboard" && (currentUser?.role === "employee" || currentUser?.role === "hr"
          ? <>
            {myEmpId && <MujDen currentUser={currentUser} employees={employees} attendance={attendance} setAttendance={setAttendance} todayRecord={todayRecord} onPrichod={checkin} setTab={setTab}
              onOtevritPrubeh={allowedTabs.includes("prubeh") ? (id) => { setPrubehInitialId(id); setTab("prubeh"); } : null} />}
            <EmployeeDashboard
              currentUser={currentUser} attendance={attendance} tasks={tasks} setTasks={setTasks}
              employees={employees} toggleTask={toggleTaskGlobal} setTab={setTab}
              setNotifications={setNotifications}
            />
            </>
          : (!myEmpId || prehledFirmy) && <Dashboard
              customers={customers} deals={deals} tasks={tasks} invoices={invoices}
              products={products} employees={employees} projects={projects}
              totalRevenue={totalRevenue} pendingRevenue={pendingRevenue}
              overdueRevenue={overdueRevenue} lowStock={lowStock}
              totalPayroll={totalPayroll}
              costs={costs} toggleTask={toggleTaskGlobal} setTab={setTab}
              contracts={contracts} attendance={attendance} costEntries={costEntries}
              dnMaterialCost={dnMaterialCostTotal} dnMaterialClient={dnMaterialClientTotal}
              onOtevritPrubeh={(id) => { setPrubehInitialId(id); setTab("prubeh"); }}
              onOpenSheet={(id, name) => { setSheetContractId(id); setSheetContractName(name); setTab("sheets"); }}
            />
        )}

        {/* ── ZÁKAZNÍCI ── */}
        {tab === "customers" && <Customers
          customers={customers} setCustomers={setCustomers}
          invoices={invoices} deals={deals} communication={communication} setCommunication={setCommunication}
          contracts={contracts} tasks={tasks} dealMsgs={dealMsgs} contractMsgs={contractMsgs}
          search={search} setSearch={setSearch}
          modal={modal} setModal={setModal} closeModal={closeModal}
        />}

        {/* ── NACENĚNÍ ── */}
        {tab === "pricing" && <Pricing
          customers={customers} employees={employees} currentUser={currentUser}
          initialQuoteId={pricingInitialId} onClearInitial={() => setPricingInitialId(null)}
          navrhZObchodu={pricingNavrh} onClearNavrh={() => setPricingNavrh(null)}
          onZpetDoObchodu={navratZNaceneni ? () => { const t = navratZNaceneni; setNavratZNaceneni(null); setTab(t); } : null}
          onConvertToDeal={(deal, cust, prubehId) => {
            if (deal) setDeals(prev => (prev.some(d => d.id === deal.id) ? prev : [deal, ...prev]));
            if (allowedTabs.includes("prubeh")) { setPrubehInitialId(prubehId || null); setTab("prubeh"); } else setTab("deals");
          }}
        />}

        {/* ── DEALY ── */}
        {tab === "deals" && <Deals
          deals={deals} setDeals={setDeals} customers={customers} setCustomers={setCustomers}
          employees={employees} tasks={tasks} currentUser={currentUser} contracts={contracts}
          modal={modal} setModal={setModal} closeModal={closeModal}
          onConvertToContract={(deal) => { setContractInitialDeal(deal); setTab("contracts"); }}
        />}

        {/* ── KOMUNIKACE ── */}
        {tab === "communication" && <Communication
          communication={communication} setCommunication={setCommunication}
          customers={customers} deals={deals} contracts={contracts}
          dealMsgs={dealMsgs} setDealMsgs={setDealMsgs} contractMsgs={contractMsgs} setContractMsgs={setContractMsgs}
          currentUser={currentUser}
          modal={modal} setModal={setModal} closeModal={closeModal}
        />}

        {/* ── ÚKOLY ── */}
        {tab === "tasks" && <Tasks
          onOtevritPrubeh={allowedTabs.includes("prubeh") ? (id) => { setPrubehInitialId(id); setTab("prubeh"); } : null}
          tasks={tasks} setTasks={setTasks} customers={customers}
          employees={employees} deals={deals} contracts={contracts}
          currentUser={currentUser}
          notifications={notifications} setNotifications={setNotifications}
          modal={modal} setModal={setModal} closeModal={closeModal}
        />}

        {/* ── FAKTURACE ── */}
        {tab === "invoices" && <Invoices
          invoices={invoices} setInvoices={setInvoices} customers={customers} currentUser={currentUser}
          contracts={contracts} costEntries={costEntries} setCostEntries={setCostEntries}
          modal={modal} setModal={setModal} closeModal={closeModal}
        />}

        {/* ── SKLAD ── */}
        {tab === "warehouse" && <Warehouse
          products={products} setProducts={setProducts}
          contracts={contracts} currentUser={currentUser}
          modal={modal} setModal={setModal} closeModal={closeModal}
        />}

        {/* ── HR ── */}
        {tab === "hr" && <HR currentUser={currentUser}
          employees={employees} setEmployees={setEmployees}
          modal={modal} setModal={setModal} closeModal={closeModal}
          costEntries={costEntries} attendance={attendance}
          tasks={tasks} setTasks={setTasks}
        />}

        {/* ── PROJEKTY ── */}
        {tab === "projects" && <Projects
          projects={projects} setProjects={setProjects}
          customers={customers} employees={employees} contracts={contracts}
          templates={templates} setTemplates={setTemplates}
          modal={modal} setModal={setModal} closeModal={closeModal}
          setTab={setTab}
        />}

        {/* ── NÁKLADY ── */}
        {tab === "costs" && <Costs
          costs={costs} setCosts={setCosts} contracts={contracts}
          modal={modal} setModal={setModal} closeModal={closeModal}
        />}

        {/* ── FINANČNÍ TOK + NÁKLADY (dřív samostatná položka menu) ── */}
        {tab === "finance" && (() => {
          const maTok = bezDeals.includes("finance");
          const maNaklady = allowedTabs.includes("costs");
          const pod = maTok && maNaklady ? financePod : maNaklady ? "naklady" : "tok";
          return (
            <>
              {maTok && maNaklady && (
                <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
                  {[["tok", "Finanční tok"], ["naklady", "Náklady"]].map(([id, label]) => (
                    <button key={id} onClick={() => setFinancePod(id)} style={pod === id ? S.btn() : S.btnGhost}>{label}</button>
                  ))}
                </div>
              )}
              {pod === "tok"
                ? <FinanceModule currentUser={currentUser} employees={employees} contracts={contracts} />
                : <Costs costs={costs} setCosts={setCosts} contracts={contracts} modal={modal} setModal={setModal} closeModal={closeModal} />}
            </>
          );
        })()}

        {tab === "uctenky" && <ReceiptsModule currentUser={currentUser} contracts={contracts || []} customers={customers} />}

        {tab === "navrh3d" && allowedTabs.includes("navrh3d") && <Navrh3D currentUser={currentUser} />}
        {tab === "posta" && sPostou.includes("posta") && <Posta key={postaOtevrit?.id || "posta"} customers={customers} currentUser={currentUser} otevritId={postaOtevrit?.id || null} />}
        {tab === "tkf" && sPostou.includes("tkf") && <TechnickeKontroly customers={customers} contracts={contracts} currentUser={currentUser}
          onZakazkaZalozena={(k) => setContracts(prev => [k, ...prev])} onOtevritPrubeh={(id) => { setPrubehInitialId(id); setTab("prubeh"); }} />}
        {tab === "statika" && allowedTabs.includes("statika") && <StatikaFve contracts={contracts} customers={customers} currentUser={currentUser} />}
        {tab === "elektrocad" && allowedTabs.includes("elektrocad") && <ElektroCad contracts={contracts} customers={customers} currentUser={currentUser} />}
        {tab === "instagram" && allowedTabs.includes("instagram") && <Instagram currentUser={currentUser} />}
        {tab === "facebook" && allowedTabs.includes("facebook") && <FacebookLeady currentUser={currentUser} onOtevritPrubeh={(id) => { setPrubehInitialId(id); setTab("prubeh"); }} />}

        {tab === "servis" && <Servis contracts={contracts} customers={customers} employees={employees} currentUser={currentUser} setCalendarEvents={setCalendarEvents}
          onZakaznikZalozen={(c) => setCustomers(prev => (prev.some(x => x.id === c.id) ? prev.map(x => (x.id === c.id ? { ...x, ...c, customerId: c.customer_id } : x)) : [...prev, { ...c, customerId: c.customer_id }]))}
          onZakazkaZalozena={(k) => setContracts(prev => [...prev, k])}
          onFakturaVystavena={(inv) => setInvoices(prev => [...prev, { ...inv, customerId: inv.customer_id }])} />}

        {tab === "hlaseni" && <HlaseniModule currentUser={currentUser} />}

        {/* Návod pro administrativu — statická stránka public/navod-administrativa.html */}
        {tab === "navod" && allowedTabs.includes("navod") && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>❓ Návod pro administrativu</h1>
              <a href="/navod-administrativa.html" target="_blank" rel="noopener noreferrer" style={{ color: "#0369a1", fontWeight: 700, fontSize: 14 }}>Otevřít v novém okně ↗</a>
            </div>
            <iframe src="/navod-administrativa.html" title="Návod pro administrativu"
              style={{ width: "100%", height: "calc(100dvh - 150px)", minHeight: 500, border: "1px solid #e2e8f0", borderRadius: 12, background: "#fff" }} />
          </div>
        )}

        {tab === "reports" && <Reports
          customers={customers} deals={deals} invoices={invoices}
          costs={costs} employees={employees} projects={projects}
          contracts={contracts} costEntries={costEntries}
          dnMaterialCost={dnMaterialCostTotal} dnMaterialClient={dnMaterialClientTotal}
        />}

        {tab === "ai" && <AIAssistant
          customers={customers} deals={deals} invoices={invoices}
          costs={costs} employees={employees} projects={projects}
          tasks={tasks} communication={communication}
        />}

        {tab === "attendance" && <Attendance
          currentUser={currentUser} attendance={attendance} setAttendance={setAttendance}
          employees={employees} contracts={contracts} products={products} setTab={setTab} customers={customers}
        />}

        {tab === "podpisy" && <PodpisyModule employees={employees} currentUser={currentUser} />}

        {tab === "calendar" && <CalendarModule
          currentUser={currentUser} employees={employees} contracts={contracts}
          customers={customers} setCustomers={setCustomers} tasks={tasks} invoices={invoices}
          calendarEvents={calendarEvents} setCalendarEvents={setCalendarEvents}
          setTab={setTab}
        />}

        {tab === "knjiga" && <KnihaJizd
          currentUser={currentUser} employees={employees} contracts={contracts}
        />}

        {tab === "onedrive" && (
          <OneDrivePanel supabase={supabase} />
        )}
        {tab === "fotoupload" && (
          <FotoUpload currentUser={currentUser} setTab={setTab} />
        )}
        {tab === "profile" && <Profile
          currentUser={currentUser} attendance={attendance} employees={employees} tasks={tasks}
        />}
        {tab === "permissions" && <PermissionsPanel currentUser={currentUser} />}

        {/* ── NOTIFIKACE ── */}
        {tab === "notifications" && (
          <div>
            <div style={S.header}><h1 style={S.h1}>Oznámení</h1>
              <button style={{ ...S.btn("#334155"), padding: "7px 14px" }} onClick={async () => {
                const myName = currentUser?.name || "";
                await supabase.from("notifications").update({ read: true }).eq("user_name", myName).eq("read", false);
                setNotifications(notifications.map(n => n.user_name === myName ? { ...n, read: true } : n));
              }}>Označit vše jako přečtené</button>
            </div>
            {bellCount > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: "#334155", marginBottom: 8 }}>Vyžaduje pozornost</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {overdueBellInvoices.map(({ inv, info }) => (
                    <div key={`inv-${inv.id}`} onClick={() => setTab("invoices")}
                      style={{ ...S.card, borderLeft: "3px solid #f87171", padding: "10px 16px", cursor: "pointer", fontSize: 13 }}>
                      <i className="ti ti-alert-triangle" aria-hidden="true" style={{ color: "#f87171", marginRight: 8 }}></i>
                      Faktura {cisloFaktury(inv)} — {info.daysOverdue} dní po splatnosti ({fmtKc(info.outstanding)})
                    </div>
                  ))}
                  {lowStock.map(p => (
                    <div key={`stock-${p.id}`} onClick={() => setTab("warehouse")}
                      style={{ ...S.card, borderLeft: "3px solid #f59e0b", padding: "10px 16px", cursor: "pointer", fontSize: 13 }}>
                      <i className="ti ti-package" aria-hidden="true" style={{ color: "#f59e0b", marginRight: 8 }}></i>
                      Sklad — {p.name} pod minimem ({p.stock}/{p.minStock})
                    </div>
                  ))}
                  {pendingReqCount > 0 && (
                    <div onClick={() => setTab("attendance")}
                      style={{ ...S.card, borderLeft: "3px solid #0369a1", padding: "10px 16px", cursor: "pointer", fontSize: 13 }}>
                      <i className="ti ti-calendar-check" aria-hidden="true" style={{ color: "#0369a1", marginRight: 8 }}></i>
                      {pendingReqCount} {pendingReqCount === 1 ? "žádost čeká" : "žádostí čeká"} na schválení v docházce
                    </div>
                  )}
                  {dueSoonTasks.map(t => (
                    <div key={`task-${t.id}`} onClick={() => setTab("tasks")}
                      style={{ ...S.card, borderLeft: "3px solid #f59e0b", padding: "10px 16px", cursor: "pointer", fontSize: 13 }}>
                      <i className="ti ti-checkbox" aria-hidden="true" style={{ color: "#f59e0b", marginRight: 8 }}></i>
                      Úkol „{t.title}" — termín {fmtDateCz(t.due)}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {notifications.filter(n => !n.user_name || n.user_name === currentUser?.name).map(n => (
                <div key={n.id} role={n.link_type ? "button" : undefined} tabIndex={n.link_type ? 0 : undefined}
                  onClick={async () => {
                    const cil = { prubeh: "prubeh", task: "tasks", calendar: "calendar", posta: "posta" }[n.link_type];
                    if (!cil) return;
                    if (!n.read) { await supabase.from("notifications").update({ read: true }).eq("id", n.id); setNotifications(prev => prev.map(x => x.id === n.id ? { ...x, read: true } : x)); }
                    if (cil === "prubeh") setPrubehInitialId(n.link_id);
                    if (cil === "posta") setPostaOtevrit(n.link_id ? { id: n.link_id } : null);
                    setTab(cil);
                  }}
                  style={{ ...S.card, borderLeft: `3px solid ${n.read ? "#cbd5e1" : "#0369a1"}`, padding: "14px 18px", cursor: n.link_type ? "pointer" : "default" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <div style={{ fontWeight: 700, color: n.read ? "#475569" : "#0f172a", marginBottom: 4 }}>{n.title}</div>
                      <div style={{ color: "#475569", fontSize: 13 }}>{n.message}</div>
                    </div>
                    <div style={{ fontSize: 11, color: "#475569", whiteSpace: "nowrap", marginLeft: 12 }}>{new Date(n.created_at).toLocaleString("cs")}</div>
                  </div>
                </div>
              ))}
              {notifications.length === 0 && <Empty />}
            </div>
          </div>
        )}

        {/* ── PRŮBĚH ZAKÁZEK (Obchod → Back office → Realizace) ── */}
        {tab === "prubeh" && <Prubeh
          customers={customers} employees={employees} currentUser={currentUser}
          tasks={tasks} setTasks={setTasks} calendarEvents={calendarEvents} setCalendarEvents={setCalendarEvents}
          dealMsgs={dealMsgs} setDealMsgs={setDealMsgs} contractMsgs={contractMsgs} setContractMsgs={setContractMsgs}
          initialId={prubehInitialId} onClearInitial={() => setPrubehInitialId(null)}
          onDealZalozen={(d) => setDeals(prev => (prev.some(x => x.id === d.id) ? prev : [d, ...prev]))}
          onZakaznikZalozen={(c) => setCustomers(prev => (prev.some(x => x.id === c.id) ? prev.map(x => (x.id === c.id ? { ...x, ...c, customerId: c.customer_id } : x)) : [...prev, { ...c, customerId: c.customer_id }]))}
          onOtevritZakazku={(id) => { setContractInitialId(id); setTab("contracts"); }}
          onOtevritNaceneni={(id) => { if (id) setPricingInitialId(id); setTab("pricing"); }}
        />}

        {/* ── OBCHOD / BACK OFFICE / REALIZACE (pohledy oddělení nad Průběhem) ── */}
        {["obchod", "backoffice", "realizace"].includes(tab) && sPostou.includes(tab) && <Prubeh
          key={tab} pohled={{ obchod: "ob", backoffice: "bo", realizace: "re" }[tab]}
          customers={customers} employees={employees} currentUser={currentUser}
          tasks={tasks} setTasks={setTasks} calendarEvents={calendarEvents} setCalendarEvents={setCalendarEvents}
          dealMsgs={dealMsgs} setDealMsgs={setDealMsgs} contractMsgs={contractMsgs} setContractMsgs={setContractMsgs}
          onDealZalozen={(d) => setDeals(prev => (prev.some(x => x.id === d.id) ? prev : [d, ...prev]))}
          onZakaznikZalozen={(c) => setCustomers(prev => (prev.some(x => x.id === c.id) ? prev.map(x => (x.id === c.id ? { ...x, ...c, customerId: c.customer_id } : x)) : [...prev, { ...c, customerId: c.customer_id }]))}
          onOtevritZakazku={(id) => { setContractInitialId(id); setTab("contracts"); }}
          onOtevritNaceneni={(id) => { if (id) setPricingInitialId(id); setNavratZNaceneni(tab); setTab("pricing"); }}
          onNacenit={(navrh) => { setPricingNavrh(navrh); setNavratZNaceneni(tab); setTab("pricing"); }}
        />}

        {/* ── ZAKÁZKY ── */}
        {tab === "contracts" && <Contracts
          customers={customers} employees={employees}
          currentUser={currentUser}
          initialDeal={contractInitialDeal}
          initialContractId={contractInitialId}
          onClearInitialContract={() => setContractInitialId(null)}
          onOtevritPrubeh={allowedTabs.includes("prubeh") ? () => setTab("prubeh") : null}
        />}
        {tab === "sheets" && <ZakazkaSheet
          customers={customers}
          currentUser={currentUser}
          initialContractId={sheetContractId}
          initialContractName={sheetContractName}
          onClearInitial={() => { setSheetContractId(null); setSheetContractName(""); }}
        />}
      </div>
    </div>
    </>
  );
}

// ─── DASHBOARD ───────────────────────────────────────────────────────────────


// ─── DASHBOARD ZAMĚSTNANCE ───────────────────────────────────────────────────

function EmployeeDashboard({ currentUser, attendance, tasks, setTasks, employees, toggleTask, setTab, setNotifications }) {
  const myName = currentUser?.name || "";
  const emp = employees.find(e => e.name === myName) || {};
  const [newTask, setNewTask] = useState({ title: "", due: "", priority: "Střední" });
  const [addingTask, setAddingTask] = useState(false);
  const [taskSaving, setTaskSaving] = useState(false);

  const saveQuickTask = async () => {
    if (!newTask.title.trim()) return;
    setTaskSaving(true);
    const row_data = {
      title: newTask.title, due: newTask.due || null, priority: newTask.priority,
      done: false, created_by: myName, assigned_to: myName,
      visible_to: [myName],
    };
    const { data: row } = await supabase.from("tasks").insert(row_data).select().single();
    if (row) {
      setTasks(prev => [...prev, row]);
    }
    setNewTask({ title: "", due: "", priority: "Střední" });
    setAddingTask(false);
    setTaskSaving(false);
  };

  // Dovolená
  const vacTotal = currentUser.vacationDays || 0;
  const vacUsed  = currentUser.vacationUsed || 0;
  const vacLeft  = vacTotal - vacUsed;
  const vacPct   = vacTotal > 0 ? Math.round((vacUsed / vacTotal) * 100) : 0;

  // Odpracováno tento měsíc
  // Pozor: checkin/checkout jsou jen časy dne ("07:00"), datum záznamu je v
  // poli date — porovnávat měsíc/týden proti checkinu byla chyba, proto se
  // hodiny nikdy nespočítaly (žádný záznam tomu filtru neodpovídal).
  const nowM = new Date().toISOString().slice(0, 7); // "2026-06"
  const myAtt = attendance.filter(a =>
    (a.employeeId === currentUser.employeeId || a.employee_id === currentUser.employeeId) &&
    a.date?.startsWith(nowM) && a.checkout
  );
  const hoursThisMonth = myAtt.reduce((s, a) => s + Math.max(0, calcHours(a.checkin, a.checkout) - 1), 0);

  // Odpracováno tento týden
  const startOfWeek = (() => {
    const d = new Date();
    const day = d.getDay() || 7;
    d.setDate(d.getDate() - day + 1);
    return d.toISOString().slice(0, 10);
  })();
  const hoursThisWeek = myAtt.filter(a => a.date >= startOfWeek)
    .reduce((s, a) => s + Math.max(0, calcHours(a.checkin, a.checkout) - 1), 0);

  // Poslední záznamy docházky
  const recentAtt = [...myAtt].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);

  // Moje úkoly — seřazené podle termínu (nejnaléhavější nahoře), dřív v
  // náhodném pořadí (audit appky, bod 9).
  const myTasks = sortTasksByDue(tasks.filter(t =>
    !t.done && (
      t.assigned_to === myName ||
      t.assignedTo === myName ||
      (t.visible_to || []).includes(myName) ||
      (t.visible_to || []).length === 0
    )
  )).slice(0, 5);

  const fmtH = (h) => `${Math.floor(h)}h ${Math.round((h % 1) * 60)}m`;

  return (
    <>
      <div style={S.header}>
        <div>
          <h1 style={S.h1}>Dobrý den, {myName.split(" ")[0]} 👋</h1>
          <div style={{ color: "#475569", fontSize: 13 }}>{new Date().toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>
        </div>
      </div>

      {/* Hlavní karty */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14, marginBottom: 24 }}>
        {/* Dovolená */}
        <div style={{ ...S.statCard("#34d399"), gridColumn: "span 1" }}>
          <div style={S.statLabel}>🏖 Zbývající dovolená</div>
          <div style={{ fontSize: 38, fontWeight: 900, color: "#34d399", lineHeight: 1.1 }}>{vacLeft}</div>
          <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>dní z {vacTotal} celkem</div>
          <div style={{ marginTop: 10, background: "#e2e8f0", borderRadius: 6, height: 6, overflow: "hidden" }}>
            <div style={{ width: `${vacPct}%`, background: "#34d399", height: "100%", borderRadius: 6, transition: "width 0.4s" }} />
          </div>
          <div style={{ fontSize: 11, color: "#334155", marginTop: 4 }}>Vyčerpáno {vacUsed} dní ({vacPct}%)</div>
        </div>

        {/* Hodiny tento měsíc */}
        <div style={S.statCard("#0369a1")}>
          <div style={S.statLabel}>📅 Odpracováno tento měsíc</div>
          <div style={{ fontSize: 38, fontWeight: 900, color: "#0369a1", lineHeight: 1.1 }}>{Math.floor(hoursThisMonth)}</div>
          <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>hodin ({fmtH(hoursThisMonth)})</div>
          <div style={{ fontSize: 11, color: "#334155", marginTop: 8 }}>{myAtt.length} směn tento měsíc</div>
        </div>

        {/* Hodiny tento týden */}
        <div style={S.statCard("#3b82f6")}>
          <div style={S.statLabel}>📆 Odpracováno tento týden</div>
          <div style={{ fontSize: 38, fontWeight: 900, color: "#3b82f6", lineHeight: 1.1 }}>{Math.floor(hoursThisWeek)}</div>
          <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>hodin ({fmtH(hoursThisWeek)})</div>
          <div style={{ fontSize: 11, color: "#334155", marginTop: 8 }}>
            {myAtt.filter(a => a.date >= startOfWeek).length} směn tento týden
          </div>
        </div>
      </div>

      <div style={S.grid2}>
        {/* Moje úkoly */}
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>📋 Moje úkoly</span>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button style={{ ...S.btn(), padding: "5px 12px", fontSize: 12 }} onClick={() => setAddingTask(!addingTask)}>
                {addingTask ? "✕" : "+ Přidat"}
              </button>
              <span style={{ color: "#0369a1", fontSize: 12, cursor: "pointer" }} onClick={() => setTab("tasks")}>Vše →</span>
            </div>
          </div>

          {/* Formulář pro nový úkol */}
          {addingTask && (
            <div style={{ background: "#f8fafc", borderRadius: 10, padding: 14, marginBottom: 14 }}>
              <input style={{ ...S.input, marginBottom: 8 }} placeholder="Název úkolu..."
                value={newTask.title} onChange={e => setNewTask({ ...newTask, title: e.target.value })}
                onKeyDown={e => e.key === "Enter" && saveQuickTask()} autoFocus />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                <DatePicker value={newTask.due} onChange={v => setNewTask({ ...newTask, due: v })} placeholder="Termín (volitelné)" />
                <select style={S.select} value={newTask.priority} onChange={e => setNewTask({ ...newTask, priority: e.target.value })}>
                  {["Vysoká","Střední","Nízká"].map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button style={S.btn()} onClick={saveQuickTask} disabled={taskSaving}>
                  {taskSaving ? "⏳" : "Uložit úkol"}
                </button>
                <button style={S.btnGhost} onClick={() => setAddingTask(false)}>Zrušit</button>
              </div>
            </div>
          )}

          {myTasks.length === 0
            ? <div style={{ color: "#334155", fontSize: 13 }}>Žádné otevřené úkoly ✓</div>
            : myTasks.map(t => (
              <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <input type="checkbox" checked={false} onChange={() => toggleTask(t.id)} style={{ accentColor: "#0369a1", flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, color: "#1A1A1A" }}>{t.title}</div>
                  {t.due && (
                    <div style={{ fontSize: 11, color: isTaskOverdue(t) ? "#ef4444" : "#475569", fontWeight: isTaskOverdue(t) ? 700 : 400 }}>
                      {isTaskOverdue(t) ? "⚠️" : "📅"} {fmtDateCz(t.due)}
                    </div>
                  )}
                </div>
                {t.priority && <span style={S.tag(PRIO_COLORS[t.priority] || "#475569")}>{t.priority}</span>}
              </div>
            ))
          }
        </div>

        {/* Poslední docházka */}
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 14, display: "flex", justifyContent: "space-between" }}>
            🕐 Poslední docházka
            <span style={{ color: "#0369a1", fontSize: 12, cursor: "pointer" }} onClick={() => setTab("attendance")}>Vše →</span>
          </div>
          {recentAtt.length === 0
            ? <div style={{ color: "#334155", fontSize: 13 }}>Žádné záznamy</div>
            : recentAtt.map((a, i) => {
              const h = Math.max(0, calcHours(a.checkin, a.checkout) - 1);
              return (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, paddingBottom: 10, borderBottom: i < recentAtt.length - 1 ? "1px solid #e2e8f0" : "none" }}>
                  <div>
                    <div style={{ fontSize: 13, color: "#1A1A1A" }}>{new Date(a.date + "T00:00:00").toLocaleDateString("cs-CZ", { weekday: "short", day: "numeric", month: "numeric" })}</div>
                    <div style={{ fontSize: 11, color: "#475569" }}>
                      {a.checkin} – {a.checkout}
                      {a.contract_name && <span style={{ color: "#0369a1", marginLeft: 6 }}>· {a.contract_name}</span>}
                    </div>
                  </div>
                  <span style={S.badge("#0369a1")}>{fmtH(h)}</span>
                </div>
              );
            })
          }
        </div>
      </div>
    </>
  );
}

const DASH_WIDGETS = [
  { id: "zakazky", label: "Zakázky a fakturace", icon: "ti-file-invoice" },
  { id: "dochazka", label: "Docházka / HR", icon: "ti-users" },
  { id: "sklad", label: "Sklad / materiál", icon: "ti-package" },
  { id: "rozpracovane", label: "Rozpracované zakázky", icon: "ti-progress" },
];

// Sekce, podle kterých se u zakázky sleduje rozpočet vs. skutečné čerpání.
const CONTRACT_COST_SECTIONS = [
  { key: "prace", label: "Práce", costType: "práce", budgetKey: "budget_prace", budgetExtraKey: "budget_vice_prace", color: "#0369a1" },
  { key: "material", label: "Materiál", costType: "materiál", budgetKey: "budget_material", budgetExtraKey: "budget_vice_material", color: "#f59e0b" },
  { key: "doprava", label: "Doprava", costType: "doprava", budgetKey: "budget_doprava", budgetExtraKey: "budget_vice_doprava", color: "#a78bfa" },
];

function widgetCardHeader(icon, label, color, action) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: "#1A1A1A", display: "flex", alignItems: "center", gap: 7 }}>
        <i className={`ti ${icon}`} style={{ color, fontSize: 15 }} aria-hidden="true"></i> {label}
      </span>
      {action}
    </div>
  );
}

function Dashboard({ customers, deals, tasks, invoices, products, employees, projects,
  totalRevenue, pendingRevenue, overdueRevenue, lowStock, totalPayroll, costs, toggleTask, setTab, contracts, attendance, onOpenSheet, costEntries, dnMaterialCost, dnMaterialClient, onOtevritPrubeh }) {
  const [sheetSearch, setSheetSearch] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [hiddenWidgets, setHiddenWidgets] = useState(() => {
    try { return JSON.parse(localStorage.getItem("proudos_dash_hidden") || "[]"); } catch { return []; }
  });
  const toggleWidget = (id) => {
    setHiddenWidgets(prev => {
      const next = prev.includes(id) ? prev.filter(w => w !== id) : [...prev, id];
      try { localStorage.setItem("proudos_dash_hidden", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  // Náklady se v appce vedou na několika nezávislých místech: obecné firemní
  // náklady (tady, "Náklady"), náklady konkrétní zakázky (práce/materiál/
  // doprava v Zakázkách), přijaté faktury od dodavatelů (Fakturace) a ruční
  // Finanční tok (skutečné pohyby na účtu). Do hlavního čísla "Náklady"/
  // "Zisk" počítáme první tři — obecné firemní náklady, náklady zakázek a
  // přijaté faktury — protože appka náklady v praxi zapisuje hlavně u
  // zakázek a bez nich bylo číslo zisku zavádějící podhodnocené. Přijatá
  // faktura (např. souhrnná faktura od dodavatele materiálu na víc zakázek
  // najednou) se počítá celá jako firemní náklad bez ohledu na to, jestli má
  // přiřazenou jednu zakázku — rozpad na konkrétní zakázky řeší samostatně
  // dodací listy vypsané u jednotlivých zakázek. Pozor: pokud se stejný
  // nákup zapíše ručně i do "Náklady", počítal by se dvakrát — každý nákup
  // patří jen na jedno místo. Finanční tok záměrně nepřičítáme: je to spíš
  // "co prošlo účtem" než "co nás to stálo" a hrozilo by dvojí počítání
  // stejného výdaje (jednou jako náklad, podruhé jako pohyb na účtu při
  // placení).
  const receivedInvoicesCost = (invoices || []).filter(i => i.invoice_type === "přijatá" && i.status !== "Storno")
    .reduce((s, i) => s + (Number(i.amount) || 0) + (Number(i.tax) || 0), 0);
  const jobCosts = (costEntries || []).reduce((s, e) => s + (Number(e.amount_cost) || 0), 0) + (dnMaterialCost || 0);
  const totalCosts = costs.reduce((s, c) => s + c.amount, 0) + jobCosts + receivedInvoicesCost;
  const todayStr = fmt(new Date());
  const thisMonth = todayStr.slice(0, 7);
  const thisMonthJobCosts = (costEntries || []).filter(e => (e.date || "").startsWith(thisMonth)).reduce((s, e) => s + (Number(e.amount_cost) || 0), 0);
  const thisMonthReceivedInvoices = (invoices || []).filter(i => i.invoice_type === "přijatá" && i.status !== "Storno" && (i.issued || "").startsWith(thisMonth))
    .reduce((s, i) => s + (Number(i.amount) || 0) + (Number(i.tax) || 0), 0);
  const thisMonthCosts = costs.filter(c => c.date.startsWith(thisMonth)).reduce((s, c) => s + c.amount, 0) + thisMonthJobCosts + thisMonthReceivedInvoices;
  // Zisk počítá i marži z dodacích listů (prodejní cena materiálu nad rámec
  // nákladu) — dřív se do nákladů promítl jen náklad z dodacích listů (přes
  // jobCosts výše), ale odpovídající výnos ne, takže byl zisk podhodnocený.
  const profit = totalRevenue + (dnMaterialClient || 0) - totalCosts;
  const activeEmployees = employees.filter(e => e.status === "Aktivní");
  const presentToday = (attendance || []).filter(a => a.date === todayStr && a.checkin);
  const openInvoices = invoices.filter(i => i.status === "Čeká" || i.status === "Po splatnosti");
  const inProgressContracts = (contracts || []).filter(c => c.status === "Probíhá");

  // Automatické hlídání splatnosti — počítá se z data splatnosti, ne jen z
  // ručně nastaveného stavu, takže se na nic nezapomene. Pohledávky (vydané
  // faktury, co nám dluží zákazníci) a závazky (přijaté, co dlužíme
  // dodavatelům) se počítají zvlášť, ať se v souhrnu nemíchají dohromady.
  const overdueReceivables = invoices
    .filter(i => (i.invoice_type || "vydaná") === "vydaná")
    .map(i => ({ inv: i, info: getInvoicePaymentInfo(i) }))
    .filter(({ info }) => info.isOverdue).sort((a, b) => b.info.daysOverdue - a.info.daysOverdue);
  const overdueReceivablesSum = overdueReceivables.reduce((s, { info }) => s + info.outstanding, 0);
  const overduePayables = invoices
    .filter(i => (i.invoice_type || "vydaná") === "přijatá")
    .map(i => ({ inv: i, info: getInvoicePaymentInfo(i) }))
    .filter(({ info }) => info.isOverdue).sort((a, b) => b.info.daysOverdue - a.info.daysOverdue);
  const overduePayablesSum = overduePayables.reduce((s, { info }) => s + info.outstanding, 0);

  // Tržby (zaplacené faktury) za posledních 6 měsíců pro mini graf
  const monthKeys = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(todayStr + "T00:00:00");
    d.setMonth(d.getMonth() - (5 - i));
    return d.toISOString().slice(0, 7);
  });
  const revenueByMonth = monthKeys.map(mk =>
    invoices.filter(i => i.status === "Zaplacena" && (i.issued || "").startsWith(mk)).reduce((s, i) => s + i.amount, 0)
  );
  const maxRevenue = Math.max(1, ...revenueByMonth);

  const stats = [
    { label: "Zákazníci", value: customers.length, color: "#0369a1" },
    { label: "Zaplaceno (příjmy)", value: fmtKc(totalRevenue), color: "#34d399" },
    { label: "Náklady celkem", value: fmtKc(totalCosts), color: "#f87171", sub: `firemní ${fmtKc(costs.reduce((s, c) => s + c.amount, 0))} + zakázky ${fmtKc(jobCosts)} (vč. dodacích listů) + přijaté faktury ${fmtKc(receivedInvoicesCost)}` },
    { label: "Zisk", value: fmtKc(profit), color: profit >= 0 ? "#34d399" : "#f87171", sub: dnMaterialClient ? `vč. marže z dodacích listů ${fmtKc(dnMaterialClient)}` : undefined },
    { label: "Náklady tento měsíc", value: fmtKc(thisMonthCosts), color: "#f59e0b" },
    { label: "Produkty skladu", value: products.length, color: "#0369a1" },
    { label: "Zaměstnanci", value: employees.length, color: "#a78bfa" },
    { label: "Mzdové náklady", value: fmtKc(totalPayroll), color: "#f59e0b" },
    { label: "Na pracovišti dnes", value: `${presentToday.length} / ${activeEmployees.length}`, color: "#0369a1" },
    { label: "Pohledávky po splatnosti", value: `${overdueReceivables.length} (${fmtKc(overdueReceivablesSum)})`, color: "#f87171" },
    { label: "Závazky po splatnosti", value: `${overduePayables.length} (${fmtKc(overduePayablesSum)})`, color: "#fb923c" },
  ];

  return (
    <>
      <div style={S.header}>
        <h1 style={S.h1}>Dashboard</h1>
        <button style={{ ...S.btnGhost, fontSize: 12, padding: "7px 14px" }} onClick={() => setEditMode(!editMode)}>
          {editMode ? <><i className="ti ti-check" aria-hidden="true" style={{ marginRight: 6 }}></i>Hotovo</> : <><i className="ti ti-layout-grid-add" aria-hidden="true" style={{ marginRight: 6 }}></i>Přizpůsobit rozvržení</>}
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginBottom: 24 }}>
        {stats.map(s => (
          <div key={s.label} style={S.statCard(s.color)}>
            <div style={S.statLabel}>{s.label}</div>
            <div style={S.statValue(s.color)}>{s.value}</div>
            {s.sub && <div style={{ fontSize: 10, color: "#94a3b8", marginTop: 2 }}>{s.sub}</div>}
          </div>
        ))}
      </div>

      <PenizeVisi invoices={invoices} customers={customers} setTab={setTab} onOtevritPrubeh={onOtevritPrubeh} />

      {overdueReceivables.length > 0 && (
        <div style={{ ...S.card, marginBottom: 24, cursor: "pointer" }} onClick={() => setTab("invoices")}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10, color: "#f87171" }}>⚠️ Nejvíc po splatnosti — dluží nám (pohledávky)</div>
          {overdueReceivables.slice(0, 5).map(({ inv, info }) => {
            const cust = customers.find(c => c.id === inv.customerId);
            return (
              <div key={inv.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid #f1f5f9", fontSize: 13 }}>
                <span>{cisloFaktury(inv)} — {cust?.name || "—"}</span>
                <span><strong style={{ color: "#ef4444" }}>{info.daysOverdue} dní</strong> · {fmtKc(info.outstanding)}</span>
              </div>
            );
          })}
          {overdueReceivables.length > 5 && <div style={{ fontSize: 12, color: "#64748b", marginTop: 8 }}>… a dalších {overdueReceivables.length - 5}</div>}
        </div>
      )}

      {overduePayables.length > 0 && (
        <div style={{ ...S.card, marginBottom: 24, cursor: "pointer" }} onClick={() => setTab("invoices")}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10, color: "#fb923c" }}>⚠️ Nejvíc po splatnosti — dlužíme (závazky)</div>
          {overduePayables.slice(0, 5).map(({ inv, info }) => {
            const cust = customers.find(c => c.id === inv.customerId);
            return (
              <div key={inv.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid #f1f5f9", fontSize: 13 }}>
                <span>{cisloFaktury(inv)} — {cust?.name || "—"}</span>
                <span><strong style={{ color: "#f59e0b" }}>{info.daysOverdue} dní</strong> · {fmtKc(info.outstanding)}</span>
              </div>
            );
          })}
          {overduePayables.length > 5 && <div style={{ fontSize: 12, color: "#64748b", marginTop: 8 }}>… a dalších {overduePayables.length - 5}</div>}
        </div>
      )}

      {/* Přizpůsobitelné widgety */}
      {editMode && (
        <div style={{ ...S.card, marginBottom: 16, display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center" }}>
          <span style={{ fontSize: 12, color: "#475569", fontWeight: 700 }}>Zobrazit widgety:</span>
          {DASH_WIDGETS.map(w => (
            <label key={w.id} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#1A1A1A", cursor: "pointer" }}>
              <input type="checkbox" checked={!hiddenWidgets.includes(w.id)} onChange={() => toggleWidget(w.id)} />
              <i className={`ti ${w.icon}`} aria-hidden="true"></i> {w.label}
            </label>
          ))}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 14 }}>
        {/* Zakázky a fakturace */}
        {!hiddenWidgets.includes("zakazky") && (
          <div style={S.card}>
            {widgetCardHeader("ti-file-invoice", "Zakázky a fakturace", "#0369a1",
              <span style={{ color: "#0369a1", fontSize: 12, cursor: "pointer" }} onClick={() => setTab("invoices")}>Vše →</span>)}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
              <div style={{ background: "#f8fafc", borderRadius: 8, padding: "8px 10px" }}>
                <div style={{ fontSize: 11, color: "#475569" }}>Tržby tento měsíc</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#1A1A1A" }}>{fmtKc(revenueByMonth[5])}</div>
              </div>
              <div style={{ background: "#f8fafc", borderRadius: 8, padding: "8px 10px" }}>
                <div style={{ fontSize: 11, color: "#475569" }}>Otevřené faktury</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#F5821F" }}>{openInvoices.length}</div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 5, height: 44 }}>
              {revenueByMonth.map((v, i) => (
                <div key={i} title={fmtKc(v)} style={{ flex: 1, background: i === 5 ? "#0369a1" : "#bfdbfe", borderRadius: "3px 3px 0 0", height: `${Math.max(4, (v / maxRevenue) * 100)}%` }} />
              ))}
            </div>
          </div>
        )}

        {/* Docházka / HR */}
        {!hiddenWidgets.includes("dochazka") && (
          <div style={S.card}>
            {widgetCardHeader("ti-users", "Docházka / HR", "#0369a1",
              <span style={{ color: "#0369a1", fontSize: 12, cursor: "pointer" }} onClick={() => setTab("attendance")}>Vše →</span>)}
            {activeEmployees.length === 0 ? <div style={{ color: "#64748b", fontSize: 13 }}>Žádní aktivní zaměstnanci</div> :
              activeEmployees.map(e => {
                const rec = presentToday.find(a => a.employeeId === e.id);
                return (
                  <div key={e.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13, marginBottom: 9, opacity: rec ? 1 : 0.55 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 7, color: "#1A1A1A" }}>
                      <span style={{ width: 7, height: 7, borderRadius: "50%", background: rec ? (rec.checkout ? "#64748b" : "#34d399") : "#cbd5e1" }} />
                      {e.name}
                    </span>
                    <span style={{ color: "#475569", fontSize: 12 }}>
                      {rec ? (rec.checkout ? `Odešel/a ${rec.checkout}` : `Od ${rec.checkin}`) : "Nezapsáno"}
                    </span>
                  </div>
                );
              })
            }
          </div>
        )}

        {/* Sklad / materiál */}
        {!hiddenWidgets.includes("sklad") && (
          <div style={S.card}>
            {widgetCardHeader("ti-package", "Sklad / materiál", "#0369a1",
              <span style={{ color: "#0369a1", fontSize: 12, cursor: "pointer" }} onClick={() => setTab("warehouse")}>Sklad →</span>)}
            {lowStock.length === 0 ? <div style={{ color: "#64748b", fontSize: 13 }}>Vše skladem v pořádku ✓</div> :
              lowStock.slice(0, 4).map(p => {
                const critical = p.stock <= p.minStock * 0.5;
                return (
                  <div key={p.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13, marginBottom: 9 }}>
                    <span style={{ color: "#1A1A1A" }}>{p.name}</span>
                    <span style={S.tag(critical ? "#f87171" : "#f59e0b")}>zbývá {p.stock} {p.unit}</span>
                  </div>
                );
              })
            }
          </div>
        )}

      </div>

      <div style={S.grid2}>
        {/* Rozpracované zakázky — finanční stav po sekcích a úkoly */}
        {!hiddenWidgets.includes("rozpracovane") && (
          <div style={{ ...S.card, gridColumn: "1 / -1" }}>
            {widgetCardHeader("ti-progress", "Rozpracované zakázky — finanční stav", "#0369a1",
              <span style={{ color: "#0369a1", fontSize: 12, cursor: "pointer" }} onClick={() => setTab("contracts")}>Vše →</span>)}
            {inProgressContracts.length === 0 ? <div style={{ color: "#64748b", fontSize: 13 }}>Žádné rozpracované zakázky</div> :
              inProgressContracts.map(c => {
                const contractTasks = (tasks || []).filter(t => t.contract_id === c.id);
                const doneTasks = contractTasks.filter(t => t.done).length;
                return (
                  <div key={c.id} style={{ marginBottom: 16, paddingBottom: 16, borderBottom: "1px solid #f1f5f9" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
                      <span style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 13, cursor: "pointer" }} onClick={() => onOpenSheet(c.id, c.name)}>
                        {c.name} {c.code && <span style={{ fontWeight: 400, color: "#64748b", fontSize: 11 }}>({c.code})</span>}
                      </span>
                      {contractTasks.length > 0 && (
                        <span style={{ fontSize: 11, color: "#475569" }}>Úkoly: {doneTasks}/{contractTasks.length}</span>
                      )}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10 }}>
                      {CONTRACT_COST_SECTIONS.map(sec => {
                        const budget = (Number(c[sec.budgetKey]) || 0) + (Number(c[sec.budgetExtraKey]) || 0);
                        const spent = (costEntries || []).filter(e => e.contract_id === c.id && e.cost_type === sec.costType).reduce((s, e) => s + (Number(e.amount_cost) || 0), 0);
                        const pct = budget > 0 ? (spent / budget) * 100 : (spent > 0 ? 100 : 0);
                        const over = budget > 0 && spent > budget;
                        return (
                          <div key={sec.key}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#475569", marginBottom: 3 }}>
                              <span>{sec.label}</span>
                              <span style={{ color: over ? "#f87171" : "#475569", fontWeight: over ? 700 : 400 }}>{fmtKc(spent)} / {fmtKc(budget)}</span>
                            </div>
                            <div style={{ background: "#f1f5f9", borderRadius: 6, height: 6, overflow: "hidden" }}>
                              <div style={{ width: `${Math.min(100, pct)}%`, height: "100%", background: over ? "#f87171" : sec.color, borderRadius: 6 }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            }
          </div>
        )}

        {/* ZAKÁZKOVÝ LIST — rychlé vyhledání */}
        <div style={{ ...S.card, gridColumn: "1 / -1", marginBottom: 0 }}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
            <span>📋</span> Zakázkový list — rychlé vyhledání
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <input
              style={{ ...S.input, flex: 1, marginBottom: 0 }}
              placeholder="Hledat zakázku podle jména zákazníka nebo čísla OP..."
              value={sheetSearch}
              onChange={e => setSheetSearch(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && sheetSearch.trim()) {
                  const q = sheetSearch.toLowerCase();
                  const found = (contracts || []).find(c =>
                    c.name?.toLowerCase().includes(q) ||
                    c.code?.toLowerCase().includes(q) ||
                    c.address?.toLowerCase().includes(q)
                  );
                  if (found) { onOpenSheet(found.id, found.name); setSheetSearch(""); }
                }
              }}
            />
            <button style={{ ...S.btn("#0369a1"), padding: "9px 18px", flexShrink: 0 }}
              onClick={() => {
                const q = sheetSearch.toLowerCase();
                const found = (contracts || []).find(c =>
                  c.name?.toLowerCase().includes(q) ||
                  c.code?.toLowerCase().includes(q) ||
                  c.address?.toLowerCase().includes(q)
                );
                if (found) { onOpenSheet(found.id, found.name); setSheetSearch(""); }
              }}>
              Otevřít →
            </button>
          </div>
          {/* Výsledky při psaní */}
          {sheetSearch.trim() && (
            <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
              {(contracts || [])
                .filter(c => c.name?.toLowerCase().includes(sheetSearch.toLowerCase()) || c.code?.toLowerCase().includes(sheetSearch.toLowerCase()) || c.address?.toLowerCase().includes(sheetSearch.toLowerCase()))
                .slice(0, 5)
                .map(c => (
                  <div key={c.id} onClick={() => { onOpenSheet(c.id, c.name); setSheetSearch(""); }}
                    style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", background: "#f8fafc", borderRadius: 8, cursor: "pointer", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: 16 }}>📋</span>
                    <div>
                      <div style={{ fontWeight: 600, color: "#1A1A1A", fontSize: 13 }}>{c.name}</div>
                      {c.code && <div style={{ fontSize: 11, color: "#475569" }}>{c.code}</div>}
                    </div>
                    <span style={{ marginLeft: "auto", color: "#0369a1", fontSize: 12 }}>Otevřít →</span>
                  </div>
                ))
              }
              {(contracts || []).filter(c => c.name?.toLowerCase().includes(sheetSearch.toLowerCase()) || c.code?.toLowerCase().includes(sheetSearch.toLowerCase())).length === 0 && (
                <div style={{ color: "#475569", fontSize: 12, padding: "8px 12px" }}>Žádná zakázka nenalezena</div>
              )}
            </div>
          )}
        </div>

        {/* Nejbližší úkoly */}
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 14, display: "flex", justifyContent: "space-between" }}>
            Nejbližší úkoly <span style={{ color: "#0369a1", fontSize: 12, cursor: "pointer" }} onClick={() => setTab("tasks")}>Vše →</span>
          </div>
          {sortTasksByDue(tasks.filter(t => !t.done)).slice(0, 4).map(t => (
            <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <input type="checkbox" checked={t.done} onChange={() => toggleTask(t.id)} style={{ accentColor: "#0369a1" }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, color: "#1A1A1A" }}>{t.title}</div>
                <div style={{ fontSize: 11, color: isTaskOverdue(t) ? "#ef4444" : "#475569", fontWeight: isTaskOverdue(t) ? 700 : 400 }}>
                  {isTaskOverdue(t) ? "⚠️ " : ""}{fmtDateCz(t.due)}
                </div>
              </div>
              <span style={S.tag(PRIO_COLORS[t.priority] || "#475569")}>{t.priority}</span>
            </div>
          ))}
        </div>

        {/* Poslední faktury */}
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 14, display: "flex", justifyContent: "space-between" }}>
            Poslední faktury <span style={{ color: "#0369a1", fontSize: 12, cursor: "pointer" }} onClick={() => setTab("invoices")}>Vše →</span>
          </div>
          {invoices.slice(-3).reverse().map(inv => {
            const cust = customers.find(c => c.id === inv.customerId);
            return (
              <div key={inv.id} style={{ display: "flex", justifyContent: "space-between", marginBottom: 12, alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: 13, color: "#1A1A1A" }}>{cisloFaktury(inv)}</div>
                  <div style={{ fontSize: 11, color: "#475569" }}>{cust?.name}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#1A1A1A" }}>{fmtKc(inv.amount)}</div>
                  <span style={S.tag(INV_COLORS[inv.status])}>{inv.status}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

// ─── ZÁKAZNÍCI ────────────────────────────────────────────────────────────────

// Sjednotí tři oddělené zdroje komunikace — starý komunikační log (tabulka
// communication), zprávy k obchodním případům (deal_messages) a zprávy k
// zakázkám (contract_messages) — do jedné časové osy. Bez customerId vrátí
// vše (pro souhrnný pohled "Vše" v modulu Komunikace), s customerId jen
// záznamy daného zákazníka (pro detail v modulu Zákazníci).
function getCustomerCommunication({ communication, dealMsgs, contractMsgs, deals, contracts }, customerId = null) {
  const items = [];
  (communication || []).forEach(c => {
    if (customerId != null && c.customerId !== customerId) return;
    items.push({ id: "log-" + c.id, kind: "log", label: c.type, text: c.note, customerId: c.customerId, date: c.date, ts: c.date ? new Date(c.date).getTime() : 0 });
  });
  (dealMsgs || []).forEach(m => {
    const deal = (deals || []).find(d => d.id === m.deal_id);
    if (!deal) return;
    const dCustomerId = deal.customerId ?? deal.customer_id;
    if (customerId != null && dCustomerId !== customerId) return;
    items.push({ id: "deal-" + m.id, kind: "deal", label: "💼 " + deal.name, text: m.message, author: m.user_name, customerId: dCustomerId, date: m.created_at, ts: m.created_at ? new Date(m.created_at).getTime() : 0 });
  });
  (contractMsgs || []).forEach(m => {
    const contract = (contracts || []).find(c => c.id === m.contract_id);
    if (!contract) return;
    if (customerId != null && contract.customer_id !== customerId) return;
    items.push({ id: "contract-" + m.id, kind: "contract", label: "🔧 " + contract.name, text: m.message, author: m.user_name, customerId: contract.customer_id, date: m.created_at, ts: m.created_at ? new Date(m.created_at).getTime() : 0 });
  });
  return items.sort((a, b) => b.ts - a.ts);
}

function Customers({ customers, setCustomers, invoices, deals, communication, setCommunication, contracts, tasks, dealMsgs, contractMsgs, search, setSearch, modal, setModal, closeModal }) {
  const [newC, setNewC] = useState({ name: "", company: "", email: "", phone: "", tag: "Nový", customer_type: "Koncový zákazník", ico: "", dic: "", sidlo: "", ares_at: null });
  const [editC, setEditC] = useState({ name: "", company: "", email: "", phone: "", tag: "Nový", customer_type: "Koncový zákazník", ico: "", dic: "", sidlo: "", ares_at: null });
  // Údaje firem z ARES: při otevření Zákazníků se na pozadí ověří firmy s IČO,
  // které se neověřovaly déle než 30 dní (název, DIČ, sídlo se samy aktualizují).
  useEffect(() => {
    let zruseno = false;
    aktualizovatZakaznikyZAres(customers).then(zmenene => {
      if (zruseno || !zmenene.length) return;
      setCustomers(prev => prev.map(c => { const z = zmenene.find(x => x.id === c.id); return z ? { ...c, ...z } : c; }));
    });
    return () => { zruseno = true; };
    // jen jednou při otevření Zákazníků
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [showArchived, setShowArchived] = useState(false);
  const [siroke, setSiroke] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1180px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1180px)");
    const h = (e) => setSiroke(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  const [typeFilter, setTypeFilter] = useState("Vše");
  const [tagFilter, setTagFilter] = useState("Vše");
  const [sortBy, setSortBy] = useState("name");
  const [exportBusy, setExportBusy] = useState(false);
  const archivedCount = customers.filter(c => c.archived).length;
  const filtered = customers
    .filter(c =>
      !!c.archived === showArchived &&
      ((c.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (c.company || "").toLowerCase().includes(search.toLowerCase())) &&
      (typeFilter === "Vše" || c.customer_type === typeFilter) &&
      (tagFilter === "Vše" || c.tag === tagFilter)
    )
    .map(c => ({ ...c, _invCount: invoices.filter(inv => inv.customerId === c.id).length }))
    .sort((a, b) => {
      if (sortBy === "invoices") return b._invCount - a._invCount;
      if (sortBy === "newest") return (b.created_at || "").localeCompare(a.created_at || "");
      if (sortBy === "company") return (a.company || "").localeCompare(b.company || "", "cs");
      return (a.name || "").localeCompare(b.name || "", "cs");
    });

  const handleExportCustomers = async () => {
    setExportBusy(true);
    try {
      const XLSX = await import("xlsx");
      const rows = filtered.map(c => {
        const custInv = invoices.filter(inv => inv.customerId === c.id && inv.status !== "Storno");
        const invoiced = custInv.reduce((s, i) => s + (Number(i.amount) || 0) + (Number(i.tax) || 0), 0);
        const openDeals = deals.filter(d => d.customerId === c.id && d.stage !== "Vyhráno" && d.stage !== "Prohráno").length;
        return {
          "Jméno": c.name || "", "Typ": c.customer_type || "", "Firma": c.company || "",
          "Email": c.email || "", "Telefon": c.phone || "", "Štítek": c.tag || "",
          "Počet faktur": custInv.length, "Celkem fakturováno": invoiced, "Otevřené poptávky": openDeals,
        };
      });
      const ws = XLSX.utils.json_to_sheet(rows);
      ws["!cols"] = [{ wch: 22 }, { wch: 14 }, { wch: 22 }, { wch: 26 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 16 }, { wch: 16 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Zákazníci");
      XLSX.writeFile(wb, `Zakaznici-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (e) {
      alert("Export se nepodařil: " + (e?.message || e));
    } finally {
      setExportBusy(false);
    }
  };

  const save = async () => {
    if (!newC.name) return;
    const { data: row } = await supabase.from("customers").insert({
      name: newC.name, company: newC.company, email: newC.email,
      phone: newC.phone, tag: newC.tag, customer_type: newC.customer_type, ...udajeFirmy(newC),
    }).select().single();
    if (row) setCustomers([...customers, row]);
    setNewC({ name: "", company: "", email: "", phone: "", tag: "Nový", customer_type: "Koncový zákazník", ico: "", dic: "", sidlo: "", ares_at: null });
    closeModal();
  };

  const openEdit = (c) => {
    setEditC({ id: c.id, name: c.name || "", company: c.company || "", email: c.email || "", phone: c.phone || "", tag: c.tag || "Nový", customer_type: c.customer_type || "Koncový zákazník", ico: c.ico || "", dic: c.dic || "", sidlo: c.sidlo || "", ares_at: c.ares_at || null });
    setModal({ type: "editCustomer", data: c });
  };

  const saveEdit = async () => {
    if (!editC.name) return;
    const firma = udajeFirmy(editC);
    await supabase.from("customers").update({
      name: editC.name, company: editC.company, email: editC.email,
      phone: editC.phone, tag: editC.tag, customer_type: editC.customer_type, ...firma,
    }).eq("id", editC.id);
    setCustomers(customers.map(c => c.id === editC.id ? { ...c, ...editC, ...firma } : c));
    closeModal();
  };

  const [quickMsg, setQuickMsg] = useState("");
  const sendQuickComm = async (customerId) => {
    if (!quickMsg.trim()) return;
    const { data: row } = await supabase.from("communication").insert({
      type: "Poznámka", date: new Date().toISOString().slice(0, 10), note: quickMsg.trim(),
      customer_id: customerId,
    }).select().single();
    if (row) setCommunication([...communication, { ...row, customerId: row.customer_id }]);
    setQuickMsg("");
  };

  // Zákazník se nikdy fyzicky nemaže — jen se archivuje, aby zůstaly zachované
  // vazby na jeho zakázky, poptávky, faktury i komunikaci v historii.
  const archiveCustomer = async (id) => {
    if (!confirm("Smazat zákazníka? Jeho zakázky, poptávky a faktury zůstanou zachované v historii, zákazník se jen skryje ze seznamu.")) return;
    await supabase.from("customers").update({ archived: true }).eq("id", id);
    setCustomers(customers.map(c => c.id === id ? { ...c, archived: true } : c));
    closeModal();
  };

  const restoreCustomer = async (id) => {
    await supabase.from("customers").update({ archived: false }).eq("id", id);
    setCustomers(customers.map(c => c.id === id ? { ...c, archived: false } : c));
    closeModal();
  };

  // Na širokém displeji detail zákazníka v panelu vedle tabulky (Outlook), jinak v okně.
  const detailZakaznika = (vPanelu) => {
        const c = modal.data;
        const custInv = invoices.filter(i => i.customerId === c.id);
        const custDeals = deals.filter(d => d.customerId === c.id);
        const custContracts = (contracts || []).filter(z => z.customer_id === c.id);
        const custComm = getCustomerCommunication({ communication, dealMsgs, contractMsgs, deals, contracts }, c.id);
        const custTasks = (tasks || []).filter(t => t.customerId === c.id);
        const custOpenTasks = custTasks.filter(t => !t.done);
        const CONTRACT_STATUS_COLOR = { "Příprava": "#f59e0b", "Probíhá": "#0369a1", "Dokončeno": "#34d399", "Pozastaveno": "#ef4444" };
        const custInvoicedTotal = custInv.filter(i => i.status !== "Storno").reduce((s, i) => s + (Number(i.amount) || 0) + (Number(i.tax) || 0), 0);
        const custOpenDealsCount = custDeals.filter(d => d.stage !== "Vyhráno" && d.stage !== "Prohráno").length;
        return (
          <div style={vPanelu ? { position: "sticky", top: "var(--horni-lista)", maxHeight: "calc(100dvh - var(--horni-lista) - 40px)", overflowY: "auto", background: "#fff", border: "1px solid #E3E6EA", borderRadius: 8 } : S.modal} onClick={vPanelu ? undefined : closeModal}>
            <div style={vPanelu ? { padding: 16 } : { ...S.modalBox, width: 600 }} onClick={e => e.stopPropagation()}>
              <ModalHeader title={c.name} onClose={closeModal} />
              <div style={{ color: "#475569", fontSize: 13, marginBottom: 16 }}>
                {c.company && <span style={{ fontWeight: 600, color: "#64748b" }}>{c.company} · </span>}
                {c.email && <a href={`mailto:${c.email}`} style={{ color: "#0369a1" }}>{c.email}</a>}
                {c.phone && <span> · <a href={`tel:${c.phone}`} style={{ color: "#16a34a" }}>📞 {c.phone}</a></span>}
                {c.email_contact && c.email_contact !== c.email && <span> · <a href={`mailto:${c.email_contact}`} style={{ color: "#a78bfa" }}>✉️ {c.email_contact}</a></span>}
                {(c.ico || c.dic || c.sidlo) && (
                  <div style={{ marginTop: 4, fontSize: 12 }}>
                    {[c.ico && `IČO ${c.ico}`, c.dic && `DIČ ${c.dic}`, c.sidlo && `sídlo ${c.sidlo}`].filter(Boolean).join(" · ")}
                    {c.ares_at && <span style={{ color: "#15803d" }}> · ✓ ARES {new Date(c.ares_at).toLocaleDateString("cs-CZ")}</span>}
                  </div>
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: "10px 14px" }}>
                  <div style={{ fontSize: 11, color: "#64748b" }}>Celkem fakturováno</div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: "#1A1A1A" }}>{fmtKc(custInvoicedTotal)}</div>
                </div>
                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: "10px 14px" }}>
                  <div style={{ fontSize: 11, color: "#64748b" }}>Otevřené poptávky</div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: "#1A1A1A" }}>{custOpenDealsCount}</div>
                </div>
              </div>
              <div style={{ marginBottom: 16, display: "flex", gap: 8 }}>
                {!c.archived && (
                  <button onClick={() => openEdit(c)} style={{ ...S.btnGhost, padding: "6px 14px", fontSize: 12 }}>✏️ Upravit zákazníka</button>
                )}
                {c.archived ? (
                  <button onClick={() => restoreCustomer(c.id)} style={{ ...S.btn("#34d399"), padding: "6px 14px", fontSize: 12 }}>↺ Obnovit zákazníka</button>
                ) : (
                  <button onClick={() => archiveCustomer(c.id)} style={{ ...S.btn("#ef4444"), padding: "6px 14px", fontSize: 12 }}>🗑️ Smazat zákazníka</button>
                )}
              </div>

              <SectionTitle>💬 Poslední komunikace ({custComm.length})</SectionTitle>
              <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                <input style={{ ...S.input, marginBottom: 0, flex: 1 }} placeholder="Rychlá zpráva / poznámka ke kontaktu..." value={quickMsg}
                  onChange={e => setQuickMsg(e.target.value)} onKeyDown={e => e.key === "Enter" && sendQuickComm(c.id)} />
                <button style={{ ...S.btn(), padding: "0 14px" }} onClick={() => sendQuickComm(c.id)}>Odeslat</button>
              </div>
              {custComm.length === 0 ? <Empty /> : custComm.slice(0, 5).map(m => (
                <div key={m.id} style={{ padding: "8px 0", borderBottom: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#64748b" }}>
                    <span>{m.label}{m.author ? " · " + m.author : ""}</span>
                    <span>{m.kind === "log" ? (fmtDateCz ? fmtDateCz(m.date) : m.date) : new Date(m.date).toLocaleString("cs")}</span>
                  </div>
                  <div style={{ color: "#e2e8f0", fontSize: 13 }}>{m.text}</div>
                </div>
              ))}

              <SectionTitle style={{ marginTop: 16 }}>✅ Otevřené úkoly ({custOpenTasks.length})</SectionTitle>
              {custOpenTasks.length === 0 ? <Empty /> : custOpenTasks.map(t => (
                <div key={t.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #e2e8f0" }}>
                  <span style={{ color: "#e2e8f0", fontSize: 13 }}>{t.title}</span>
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <span style={{ color: "#64748b", fontSize: 12 }}>{t.due ? (fmtDateCz ? fmtDateCz(t.due) : t.due) : "—"}</span>
                    <span style={S.tag(PRIO_COLORS[t.priority] || "#475569")}>{t.priority}</span>
                  </div>
                </div>
              ))}

              <SectionTitle style={{ marginTop: 16 }}>🔧 Zakázky ({custContracts.length})</SectionTitle>
              {custContracts.length === 0 ? <Empty /> : custContracts.map(z => (
                <div key={z.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 0", borderBottom: "1px solid #e2e8f0" }}>
                  <div>
                    <div style={{ fontSize: 13, color: "#1A1A1A", fontWeight: 600 }}>{z.name}</div>
                    {z.code && <div style={{ fontSize: 11, color: "#475569" }}>{z.code}{z.address ? " · " + z.address : ""}</div>}
                  </div>
                  <span style={S.tag(CONTRACT_STATUS_COLOR[z.status] || "#475569")}>{z.status || "—"}</span>
                </div>
              ))}

              <SectionTitle style={{ marginTop: 16 }}>💼 Poptávky ({custDeals.length})</SectionTitle>
              {custDeals.length === 0 ? <Empty /> : custDeals.map(d => (
                <div key={d.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #e2e8f0" }}>
                  <span style={{ color: "#e2e8f0", fontSize: 13 }}>{d.name}</span>
                  <span style={S.tag(STAGE_COLORS[d.stage])}>{d.stage}</span>
                </div>
              ))}

              <SectionTitle style={{ marginTop: 16 }}>🧾 Faktury ({custInv.length})</SectionTitle>
              {custInv.length === 0 ? <Empty /> : custInv.map(inv => (
                <div key={inv.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #e2e8f0" }}>
                  <span style={{ color: "#e2e8f0", fontSize: 13 }}>{cisloFaktury(inv)}</span>
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <span style={{ color: "#1A1A1A", fontWeight: 700, fontSize: 13 }}>{fmtKc(inv.amount)}</span>
                    <span style={S.tag(INV_COLORS[inv.status])}>{inv.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
  };

  return (
    <>
      <div style={S.header}>
        <h1 style={S.h1}>Zákazníci</h1>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input style={S.search} placeholder="🔍 Hledat..." value={search} onChange={e => setSearch(e.target.value)} />
          <button style={showArchived ? S.btn("#334155") : S.btnGhost} onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? "← Zpět na aktivní" : `🗑️ Smazaní (${archivedCount})`}
          </button>
          {!showArchived && <button style={S.btn()} onClick={() => setModal({ type: "addCustomer" })}>+ Přidat</button>}
        </div>
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap", alignItems: "center" }}>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} style={{ ...S.select, marginBottom: 0, width: 170, padding: "8px 12px" }}>
          {["Vše", "Koncový zákazník", "Firma"].map(t => <option key={t}>{t}</option>)}
        </select>
        <select value={tagFilter} onChange={e => setTagFilter(e.target.value)} style={{ ...S.select, marginBottom: 0, width: 150, padding: "8px 12px" }}>
          {["Vše", "Nový", "Aktivní", "VIP"].map(t => <option key={t}>{t}</option>)}
        </select>
        <select value={sortBy} onChange={e => setSortBy(e.target.value)} style={{ ...S.select, marginBottom: 0, width: 190, padding: "8px 12px" }}>
          <option value="name">Řadit: Jméno (A–Z)</option>
          <option value="company">Řadit: Firma (A–Z)</option>
          <option value="invoices">Řadit: Počet faktur</option>
          <option value="newest">Řadit: Nejnovější</option>
        </select>
        {(typeFilter !== "Vše" || tagFilter !== "Vše") && (
          <button onClick={() => { setTypeFilter("Vše"); setTagFilter("Vše"); }} style={{ ...S.btnGhost, padding: "8px 14px", fontSize: 12 }}>
            ✕ Zrušit filtr
          </button>
        )}
        <button disabled={exportBusy || filtered.length === 0} onClick={handleExportCustomers} style={{ ...S.btnGhost, padding: "8px 14px", fontSize: 12 }}>
          {exportBusy ? "…" : "📊 Export do Excelu"}
        </button>
        <span style={{ fontSize: 12, color: "#64748b", marginLeft: "auto" }}>{filtered.length} z {customers.filter(c => !!c.archived === showArchived).length}</span>
      </div>
      <div style={siroke && modal?.type === "customerDetail" ? { display: "grid", gridTemplateColumns: "minmax(0, 1.25fr) minmax(380px, 1fr)", gap: 12, alignItems: "start" } : undefined}>
      <div style={{ ...S.card, minWidth: 0, overflowX: "auto" }}>
        <table style={S.table}>
          <thead><tr>{["Jméno", "Typ", "Firma", "Email", "Telefon", "Faktury", "Štítek", ""].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={8} style={{ ...S.td, color: "#334155", textAlign: "center", padding: 20 }}>{showArchived ? "Žádní smazaní zákazníci." : "Žádní zákazníci."}</td></tr>
            )}
            {filtered.map((c, i) => {
              const custInvoices = invoices.filter(inv => inv.customerId === c.id);
              return (
                <tr key={c.id} style={{ cursor: "pointer", opacity: c.archived ? 0.6 : 1, background: siroke && modal?.type === "customerDetail" && modal.data?.id === c.id ? "#E8F0F8" : undefined }} onClick={() => setModal({ type: "customerDetail", data: c })}>
                  <td style={S.td}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={S.avatar(avatarColors[i % 6])}>{getInitial(c.name)}</div>
                      <span style={{ color: "#1A1A1A", fontWeight: 600 }}>{c.name}</span>
                    </div>
                  </td>
                  <td style={S.td}>
                    <span style={S.tag(c.customer_type === "Firma" ? "#0d9488" : "#475569")}>
                      {c.customer_type === "Firma" ? "🏢 Firma" : "👤 Koncový"}
                    </span>
                  </td>
                  <td style={S.td}>{c.company}</td>
                  <td style={S.td}>{c.email}</td>
                  <td style={S.td}>{c.phone || "—"}</td>
                  <td style={S.td}>{custInvoices.length} faktur</td>
                  <td style={S.td}><span style={S.tag(TAG_COLORS[c.tag] || "#0369a1")}>{c.tag}</span></td>
                  <td style={S.td}>
                    <div style={{ display: "flex", gap: 6 }}>
                      {!c.archived && (
                        <button onClick={e => { e.stopPropagation(); openEdit(c); }} style={{ ...S.btnGhost, padding: "4px 10px", fontSize: 11 }}>✏️ Upravit</button>
                      )}
                      {c.archived ? (
                        <button onClick={e => { e.stopPropagation(); restoreCustomer(c.id); }} style={{ ...S.btn("#34d399"), padding: "4px 10px", fontSize: 11 }}>↺ Obnovit</button>
                      ) : (
                        <button onClick={e => { e.stopPropagation(); archiveCustomer(c.id); }} style={{ ...S.btn("#ef4444"), padding: "4px 10px", fontSize: 11 }}>🗑️ Smazat</button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {siroke && modal?.type === "customerDetail" && detailZakaznika(true)}
      </div>

      {modal?.type === "addCustomer" && (
        <div style={S.modal}>
          <div style={S.modalBox}>
            <ModalHeader title="Nový zákazník" onClose={closeModal} />
            <label style={S.label}>Typ zákazníka</label>
            <select style={S.select} value={newC.customer_type} onChange={e => setNewC({ ...newC, customer_type: e.target.value })}>
              <option value="Koncový zákazník">👤 Koncový zákazník</option>
              <option value="Firma">🏢 Firma</option>
            </select>
            {[["Jméno", "name"], ["Firma", "company"], ["Email", "email"], ["Telefon", "phone"]].map(([l, k]) => (
              <div key={k}><label style={S.label}>{l}</label><input style={S.input} value={newC[k]} onChange={e => setNewC({ ...newC, [k]: e.target.value })} /></div>
            ))}
            {newC.customer_type === "Firma" && <FirmaAres hodnoty={newC} onZmena={p => setNewC(v => ({ ...v, ...p }))} />}
            <label style={S.label}>Štítek</label>
            <select style={S.select} value={newC.tag} onChange={e => setNewC({ ...newC, tag: e.target.value })}>
              {["Nový", "Aktivní", "VIP"].map(t => <option key={t}>{t}</option>)}
            </select>
            <ModalActions onSave={save} onClose={closeModal} />
          </div>
        </div>
      )}

      {modal?.type === "editCustomer" && (
        <div style={S.modal}>
          <div style={S.modalBox}>
            <ModalHeader title="Upravit zákazníka" onClose={closeModal} />
            <label style={S.label}>Typ zákazníka</label>
            <select style={S.select} value={editC.customer_type} onChange={e => setEditC({ ...editC, customer_type: e.target.value })}>
              <option value="Koncový zákazník">👤 Koncový zákazník</option>
              <option value="Firma">🏢 Firma</option>
            </select>
            {[["Jméno", "name"], ["Firma", "company"], ["Email", "email"], ["Telefon", "phone"]].map(([l, k]) => (
              <div key={k}><label style={S.label}>{l}</label><input style={S.input} value={editC[k]} onChange={e => setEditC({ ...editC, [k]: e.target.value })} /></div>
            ))}
            {editC.customer_type === "Firma" && <FirmaAres hodnoty={editC} onZmena={p => setEditC(v => ({ ...v, ...p }))} />}
            <label style={S.label}>Štítek</label>
            <select style={S.select} value={editC.tag} onChange={e => setEditC({ ...editC, tag: e.target.value })}>
              {["Nový", "Aktivní", "VIP"].map(t => <option key={t}>{t}</option>)}
            </select>
            <ModalActions onSave={saveEdit} onClose={closeModal} />
          </div>
        </div>
      )}

      {modal?.type === "customerDetail" && !siroke && detailZakaznika(false)}
    </>
  );
}

// ─── DEALS ────────────────────────────────────────────────────────────────────

function Deals({ deals, setDeals, customers, setCustomers, employees, tasks, modal, setModal, closeModal, onConvertToContract, currentUser, contracts }) {
  const [newD, setNewD] = useState({ name: "", value: "", stage: "Nový", customerId: "", assigned_to: "" });
  const [dragId, setDragId] = useState(null);
  const [selectedDeal, setSelectedDeal] = useState(null);
  const [lostReasonDraft, setLostReasonDraft] = useState("");
  // Poptávka smí mít nanejvýš jednu zakázku — tenhle set drží ID poptávek,
  // které už zakázku mají (i v DB je na to unikátní index jako pojistka),
  // ať jde tlačítko "Převést na zakázku" schovat a jde filtrovat seznam.
  const convertedDealIds = new Set((contracts || []).map(c => c.deal_id).filter(Boolean));
  const [convertedFilter, setConvertedFilter] = useState("vse");
  const [dealSearch, setDealSearch] = useState("");

  // Detail poptávky má dvě záložky: Aktuální stav (fáze, úkoly, převod na
  // zakázku) a Úprava informací (doplnění/oprava poptávky i zákazníka na
  // jednom místě, ne přes samostatné okno).
  const [detailTab, setDetailTab] = useState("stav");
  const [infoEditVals, setInfoEditVals] = useState({
    name: "", value: "", assigned_to: "",
    type: "", site_address: "", site_contact_name: "", site_contact_phone: "",
  });
  const [custInfoVals, setCustInfoVals] = useState({ name: "", contactFirst: "", contactLast: "", company: "", email: "", phone: "", address: "", customer_type: "Koncový zákazník", ico: "", dic: "", sidlo: "", ares_at: null });
  const [savingInfo, setSavingInfo] = useState(false);

  const openDealDetail = (d) => {
    setSelectedDeal(prev => (prev?.id === d.id ? null : d));
    setDetailTab("stav");
    const c = customers.find(x => x.id === (d.customerId || d.customer_id));
    const split = splitContactName(c?.name);
    setInfoEditVals({
      name: d.name || "", value: d.value || "", assigned_to: d.assigned_to || "",
      type: d.type || "", site_address: d.site_address || "",
      site_contact_name: d.site_contact_name || "", site_contact_phone: d.site_contact_phone || "",
    });
    setCustInfoVals({
      name: c?.name || "", contactFirst: split.first, contactLast: split.last, company: c?.company || "", email: c?.email || "",
      phone: c?.phone || "", address: c?.address || "", customer_type: c?.customer_type || "Koncový zákazník",
      ico: c?.ico || "", dic: c?.dic || "", sidlo: c?.sidlo || "", ares_at: c?.ares_at || null,
    });
  };

  const saveDealInfo = async () => {
    const patch = {
      name: infoEditVals.name, value: Number(infoEditVals.value) || 0, assigned_to: infoEditVals.assigned_to,
      type: infoEditVals.type || null, site_address: infoEditVals.site_address || null,
      site_contact_name: infoEditVals.site_contact_name || null, site_contact_phone: infoEditVals.site_contact_phone || null,
    };
    const { error } = await supabase.from("deals").update(patch).eq("id", selectedDeal.id);
    if (error) { alert("Nepodařilo se uložit: " + error.message); return; }
    setDeals(prev => prev.map(d => d.id === selectedDeal.id ? { ...d, ...patch } : d));
    setSelectedDeal(prev => ({ ...prev, ...patch }));
  };

  const saveCustomerInfo = async (custId) => {
    const isFirma = custInfoVals.customer_type === "Firma";
    const name = isFirma ? joinContactName(custInfoVals.contactFirst, custInfoVals.contactLast) : custInfoVals.name;
    if (!name.trim()) { alert("Jméno zákazníka je potřeba vyplnit."); return; }
    setSavingInfo(true);
    const payload = { name, company: custInfoVals.company, email: custInfoVals.email, phone: custInfoVals.phone, address: custInfoVals.address, customer_type: custInfoVals.customer_type, ...udajeFirmy(custInfoVals) };
    const { data, error } = await supabase.from("customers").update(payload).eq("id", custId).select().single();
    setSavingInfo(false);
    if (error) { alert("Nepodařilo se uložit: " + error.message); return; }
    setCustomers(prev => prev.map(c => c.id === custId ? data : c));
  };

  // Rychlá poptávka — pro telefonát: napíšu pár slov, appka rovnou založí
  // poptávku a pokud volajícího nezná, založí i nový kontakt do Zákazníků.
  const [quickDealText, setQuickDealText] = useState("");
  const [quickDealToast, setQuickDealToast] = useState("");
  // Po Rychlé poptávce appka nabídne doplnění údajů zákazníka (nový, nebo
  // starší s mezerami v profilu) — jen zavolej setCompletingCustomer.
  const [completingCustomer, setCompletingCustomer] = useState(null);
  const handleCustomerCompleted = (savedCustomer) => {
    setCustomers(prev => prev.some(c => c.id === savedCustomer.id)
      ? prev.map(c => c.id === savedCustomer.id ? savedCustomer : c)
      : [...prev, savedCustomer]);
    setCompletingCustomer(null);
  };

  const quickAddDeal = async () => {
    const text = quickDealText.trim();
    if (!text) return;
    const parsed = parseShorthandDeal(text, { customers });
    let customerId = parsed.customer?.id;
    let customerLabel = parsed.customer?.name || parsed.customer?.company || "";
    let resolvedCustomer = parsed.customer || null;
    if (!customerId) {
      const { data: newCust, error } = await supabase.from("customers")
        .insert({ name: parsed.newCustomerName, phone: parsed.phone || null }).select().single();
      if (error) { alert("Nepodařilo se založit zákazníka: " + error.message); return; }
      setCustomers(prev => [...prev, newCust]);
      customerId = newCust.id;
      customerLabel = newCust.name + " (nový)";
      resolvedCustomer = newCust;
    }
    // Spárovaná firma, která už u nás nějakou poptávku/zakázku má = další
    // zakázka od firmy, kterou už známe — appka to rovnou označí.
    const isRepeat = !!(parsed.customer?.id && parsed.customer?.customer_type === "Firma"
      && deals.some(d => (d.customerId || d.customer_id) === parsed.customer.id));
    const { data: deal, error: dealErr } = await supabase.from("deals").insert({
      name: parsed.description || text, value: parsed.value, stage: "Nový",
      customer_id: customerId, assigned_to: currentUser?.name || "", is_repeat: isRepeat,
    }).select().single();
    if (dealErr) { alert("Nepodařilo se uložit poptávku: " + dealErr.message); return; }
    setDeals(prev => [...prev, { ...deal, customerId: deal.customer_id }]);
    setQuickDealText("");
    setQuickDealToast(`✅ Uloženo: ${customerLabel}${parsed.phone ? " · " + parsed.phone : ""}${isRepeat ? " · 🔁 další zakázka" : ""}`);
    setTimeout(() => setQuickDealToast(""), 5000);

    if (customerNeedsCompletion(resolvedCustomer)) setCompletingCustomer(resolvedCustomer);
  };

  const save = async () => {
    if (!newD.name) return;
    const selCust = customers.find(c => c.id === Number(newD.customerId));
    const isRepeat = !!(selCust?.customer_type === "Firma" && deals.some(d => (d.customerId || d.customer_id) === selCust.id));
    const { data: row } = await supabase.from("deals").insert({
      name: newD.name, value: Number(newD.value), stage: newD.stage,
      customer_id: Number(newD.customerId), assigned_to: newD.assigned_to, is_repeat: isRepeat,
    }).select().single();
    if (row) setDeals([...deals, { ...row, customerId: row.customer_id }]);
    setNewD({ name: "", value: "", stage: "Nový", customerId: "", assigned_to: "" });
    closeModal();
  };

  const moveStage = async (deal, newStage) => {
    await supabase.from("deals").update({ stage: newStage }).eq("id", deal.id);
    setDeals(deals.map(d => d.id === deal.id ? { ...d, stage: newStage } : d));
    if (selectedDeal?.id === deal.id) setSelectedDeal({ ...selectedDeal, stage: newStage });
    if (newStage === "Prohráno") {
      setLostReasonDraft(deal.lost_reason || "");
      setModal({ type: "dealLostReason", data: { ...deal, stage: newStage } });
    }
  };

  const saveLostReason = async () => {
    const id = modal.data.id;
    await supabase.from("deals").update({ lost_reason: lostReasonDraft }).eq("id", id);
    setDeals(deals.map(d => d.id === id ? { ...d, lost_reason: lostReasonDraft } : d));
    if (selectedDeal?.id === id) setSelectedDeal({ ...selectedDeal, lost_reason: lostReasonDraft });
    closeModal();
  };

  const deleteDeal = async (id) => {
    await supabase.from("deals").delete().eq("id", id);
    setDeals(deals.filter(d => d.id !== id));
    setSelectedDeal(null);
  };

  const onDragStart = (e, id) => { setDragId(id); e.dataTransfer.effectAllowed = "move"; };
  const onDrop = async (e, stage) => {
    e.preventDefault();
    if (!dragId) return;
    const deal = deals.find(d => d.id === dragId);
    if (deal && deal.stage !== stage) await moveStage(deal, stage);
    setDragId(null);
  };

  return (
    <>
      <div style={S.header}>
        <h1 style={S.h1}>Obchodní příležitosti</h1>
        <button style={S.btn()} onClick={() => setModal({ type: "addDeal" })}>+ Přidat poptávku</button>
      </div>

      {/* Rychlá poptávka — pro zápis telefonátu za pár vteřin */}
      <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 12, marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            value={quickDealText}
            onChange={e => setQuickDealText(e.target.value)}
            onKeyDown={e => e.key === "Enter" && quickAddDeal()}
            placeholder="⚡ Rychlá poptávka: např. „Novák, 604123456, elektroinstalace RD Zábřeh, 150 tis Kč“"
            style={{ ...S.input, marginBottom: 0, flex: 1, minWidth: 220 }}
          />
          <button onClick={quickAddDeal} style={S.btn()}>Uložit</button>
        </div>
        <div style={{ fontSize: 12, color: "#475569", marginTop: 6 }}>
          Zákazníka appka pozná podle jména/firmy z evidence; pokud ho nezná, rovnou založí nový kontakt.
        </div>
        {quickDealToast && <div style={{ marginTop: 6, fontSize: 12, color: "#15803d", fontWeight: 600 }}>{quickDealToast}</div>}
      </div>

      {completingCustomer && (
        <CustomerCompleteModal customer={completingCustomer} onClose={() => setCompletingCustomer(null)} onSaved={handleCustomerCompleted} />
      )}

      <div style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap", alignItems: "center" }}>
        {[["vse", "Vše"], ["neprevedeno", "Nepřevedeno na zakázku"], ["prevedeno", "Převedeno na zakázku"]].map(([k, l]) => (
          <button key={k} onClick={() => setConvertedFilter(k)}
            style={{
              background: convertedFilter === k ? "#0369a1" : "#fff", color: convertedFilter === k ? "#fff" : "#475569",
              border: "1px solid " + (convertedFilter === k ? "#0369a1" : "#e2e8f0"), borderRadius: 8,
              padding: "6px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer",
            }}>
            {l}
          </button>
        ))}
        <input value={dealSearch} onChange={e => setDealSearch(e.target.value)}
          placeholder="🔍 Hledat podle zákazníka nebo názvu…"
          style={{ ...S.select, marginBottom: 0, flex: 1, minWidth: 200, maxWidth: 320, padding: "6px 12px" }} />
        {dealSearch && (
          <button onClick={() => setDealSearch("")} style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer", fontSize: 12 }}>✕ Zrušit</button>
        )}
      </div>

      {(() => {
        // KPI nad kanbanem — respektuje aktivní filtry (převedeno/hledání),
        // ať ukazuje součet přesně za to, co je zrovna vidět dole.
        const matchesSearch = (d) => {
          if (!dealSearch.trim()) return true;
          const cust = customers.find(c => c.id === (d.customerId || d.customer_id));
          const haystack = `${d.name || ""} ${cust?.name || ""} ${cust?.company || ""}`.toLowerCase();
          return haystack.includes(dealSearch.trim().toLowerCase());
        };
        const visibleDeals = deals.filter(d => {
          if (convertedFilter === "prevedeno" && !convertedDealIds.has(d.id)) return false;
          if (convertedFilter === "neprevedeno" && convertedDealIds.has(d.id)) return false;
          return matchesSearch(d);
        });
        const openDeals = visibleDeals.filter(d => d.stage !== "Vyhráno" && d.stage !== "Prohráno");
        const wonDeals = visibleDeals.filter(d => d.stage === "Vyhráno");
        const pipelineValue = openDeals.reduce((s, d) => s + (Number(d.value) || 0), 0);
        const wonValue = wonDeals.reduce((s, d) => s + (Number(d.value) || 0), 0);
        const kpis = [
          { label: "V pipeline", value: openDeals.length, sub: fmtKc(pipelineValue) },
          { label: "Vyhráno", value: wonDeals.length, sub: fmtKc(wonValue) },
          { label: "Celkem zobrazeno", value: visibleDeals.length, sub: `Ø ${fmtKc(visibleDeals.length ? visibleDeals.reduce((s, d) => s + (Number(d.value) || 0), 0) / visibleDeals.length : 0)}` },
        ];
        return (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginBottom: 16 }}>
            {kpis.map(k => (
              <div key={k.label} style={{ ...S.card, padding: "12px 16px" }}>
                <div style={{ fontSize: 11, color: "#64748b" }}>{k.label}</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: "#1A1A1A" }}>{k.value}</div>
                <div style={{ fontSize: 12, color: "#475569" }}>{k.sub}</div>
              </div>
            ))}
          </div>
        );
      })()}

      <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 16 }}>
        {STAGES.map(stage => {
          const stageDeals = deals.filter(d => d.stage === stage).filter(d => {
            if (convertedFilter === "prevedeno" && !convertedDealIds.has(d.id)) return false;
            if (convertedFilter === "neprevedeno" && convertedDealIds.has(d.id)) return false;
            if (!dealSearch.trim()) return true;
            const cust = customers.find(c => c.id === (d.customerId || d.customer_id));
            const haystack = `${d.name || ""} ${cust?.name || ""} ${cust?.company || ""}`.toLowerCase();
            return haystack.includes(dealSearch.trim().toLowerCase());
          });
          return (
          <div key={stage} style={{ ...S.kanbanCol, minHeight: 300 }}
            onDragOver={e => e.preventDefault()}
            onDrop={e => onDrop(e, stage)}>
            <div style={{ fontWeight: 700, color: STAGE_COLORS[stage], marginBottom: 12, fontSize: 11, letterSpacing: "0.08em" }}>
              {stage.toUpperCase()} <span style={{ color: "#475569" }}>({stageDeals.length})</span>
            </div>
            {stageDeals.map(d => {
              const cust = customers.find(c => c.id === d.customerId || c.id === d.customer_id);
              const isConverted = convertedDealIds.has(d.id);
              return (
                <div key={d.id}
                  style={{ ...S.kanbanCard, opacity: dragId === d.id ? 0.4 : 1, cursor: "grab", outline: selectedDeal?.id === d.id ? "2px solid #0369a1" : "none" }}
                  draggable onDragStart={e => onDragStart(e, d.id)}
                  onClick={() => openDealDetail(d)}>
                  <div style={{ fontWeight: 600, color: "#1A1A1A", fontSize: 13, marginBottom: 3 }}>{d.name}</div>
                  {cust && <div style={{ fontSize: 11, color: "#64748b", marginBottom: 3 }}>{cust.customer_type === "Firma" ? "🏢" : "👤"} {cust.name}</div>}
                  {d.is_repeat && <div style={{ fontSize: 10, color: "#0d9488", fontWeight: 700, marginBottom: 3 }}>🔁 Další zakázka</div>}
                  {isConverted && <div style={{ fontSize: 10, color: "#16a34a", fontWeight: 700, marginBottom: 3 }}>✅ Zakázka založena</div>}
                  {d.assigned_to && <div style={{ fontSize: 11, color: "#0369a1", marginBottom: 4 }}>👤 {d.assigned_to}</div>}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ color: STAGE_COLORS[stage], fontWeight: 800, fontSize: 14 }}>{d.value ? fmtKc(d.value) : "—"}</div>
                    {stage === "Vyhráno" && onConvertToContract && (
                      isConverted ? (
                        <span title="Zakázka už byla založena, další jde vytvořit jen ze zakázek modulu"
                          style={{ background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: 6, color: "#475569", fontSize: 11, padding: "4px 10px", fontWeight: 700 }}>
                          ✅ Založeno
                        </span>
                      ) : (
                        <button title="Převést na zakázku" onClick={e => { e.stopPropagation(); onConvertToContract(d); }}
                          style={{ background: "#0d948822", border: "1px solid #0d9488", borderRadius: 6, color: "#2dd4bf", fontSize: 11, padding: "4px 10px", cursor: "pointer", fontWeight: 700 }}>
                          🔧 → Zakázka
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          );
        })}
      </div>

      {/* Detail poptávky — vyskakovací formulář (modal) */}
      {selectedDeal && (() => {
        const cust = customers.find(c => c.id === selectedDeal.customerId || c.id === selectedDeal.customer_id);
        const dealTasks = (tasks || []).filter(t => t.deal_id === selectedDeal.id);
        const dealIsConverted = convertedDealIds.has(selectedDeal.id);
        return (
          <div style={{ position: "fixed", inset: 0, background: "#0007", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 300, padding: 16 }}
            onClick={() => setSelectedDeal(null)}>
          <div onClick={e => e.stopPropagation()} style={{ ...S.card, borderLeft: "3px solid " + (STAGE_COLORS[selectedDeal.stage] || "#0369a1"), width: 560, maxWidth: "92vw", boxSizing: "border-box", maxHeight: "88vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 16 }}>{selectedDeal.name}</div>
                {cust && (
                  <div style={{ color: "#475569", fontSize: 13, marginTop: 2 }}>
                    {cust.customer_type === "Firma" ? "🏢" : "👤"} {cust.name}{cust.phone ? " · " + cust.phone : ""}
                    {selectedDeal.is_repeat && <span style={{ color: "#0d9488", fontWeight: 700, marginLeft: 8 }}>🔁 Další zakázka</span>}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {selectedDeal.stage === "Vyhráno" && onConvertToContract && (
                  dealIsConverted ? (
                    <span title="Zakázka z téhle poptávky už byla založena"
                      style={{ background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: 8, color: "#475569", padding: "7px 16px", fontWeight: 700, fontSize: 13 }}>
                      ✅ Zakázka založena
                    </span>
                  ) : (
                    <button style={{ ...S.btn("#0d9488"), padding: "7px 16px", fontWeight: 700 }}
                      onClick={() => { onConvertToContract(selectedDeal); setSelectedDeal(null); }}>
                      🔧 Převést na zakázku
                    </button>
                  )
                )}
                <button style={{ ...S.btn("#ef4444"), padding: "6px 12px", fontSize: 12 }}
                  onClick={() => deleteDeal(selectedDeal.id)}>✕ Smazat</button>
                <button style={{ ...S.btn("#334155"), padding: "6px 12px" }} onClick={() => setSelectedDeal(null)}>✕</button>
              </div>
            </div>

            <div style={{ display: "flex", gap: 6, marginBottom: 16, borderBottom: "1px solid #e2e8f0" }}>
              {[["stav", "Aktuální stav"], ["uprava", "Úprava informací"]].map(([k, l]) => (
                <button key={k} onClick={() => setDetailTab(k)}
                  style={{
                    background: "none", border: "none", cursor: "pointer", padding: "8px 4px", marginRight: 16,
                    fontSize: 13, fontWeight: 700, color: detailTab === k ? "#0369a1" : "#475569",
                    borderBottom: detailTab === k ? "2px solid #0369a1" : "2px solid transparent",
                  }}>
                  {l}
                </button>
              ))}
            </div>

            {detailTab === "stav" && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginBottom: 14 }}>
                  <div><div style={{ fontSize: 11, color: "#475569" }}>Hodnota</div><div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 15 }}>{selectedDeal.value ? fmtKc(selectedDeal.value) : "—"}</div></div>
                  <div><div style={{ fontSize: 11, color: "#475569" }}>Vede případ</div><div style={{ fontWeight: 600, color: "#e2e8f0", fontSize: 13 }}>{selectedDeal.assigned_to || "—"}</div></div>
                  <div><div style={{ fontSize: 11, color: "#475569" }}>Fáze</div><span style={S.tag(STAGE_COLORS[selectedDeal.stage])}>{selectedDeal.stage}</span></div>
                </div>

                {selectedDeal.stage === "Prohráno" && selectedDeal.lost_reason && (
                  <div style={{ background: "#ef444422", border: "1px solid #ef4444", borderRadius: 8, padding: "10px 14px", marginBottom: 14 }}>
                    <div style={{ fontSize: 11, color: "#f87171", fontWeight: 700, marginBottom: 3 }}>DŮVOD PROHRY</div>
                    <div style={{ color: "#e2e8f0", fontSize: 13 }}>{selectedDeal.lost_reason}</div>
                  </div>
                )}

                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 11, color: "#475569", marginBottom: 6 }}>Přesunout do fáze:</div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {STAGES.map(s => (
                      <button key={s} onClick={() => moveStage(selectedDeal, s)}
                        style={{ ...S.btn(selectedDeal.stage === s ? STAGE_COLORS[s] : "#0E3B5E"), padding: "5px 12px", fontSize: 11, opacity: selectedDeal.stage === s ? 1 : 0.65 }}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                {dealTasks.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11, color: "#475569", marginBottom: 6 }}>Úkoly ({dealTasks.length})</div>
                    {dealTasks.map(t => (
                      <div key={t.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "5px 0", borderBottom: "1px solid #e2e8f0" }}>
                        <span>{t.done ? "✅" : "⏳"}</span>
                        <span style={{ color: "#e2e8f0", fontSize: 13, textDecoration: t.done ? "line-through" : "none" }}>{t.title}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {detailTab === "uprava" && (
              <>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 8 }}>POPTÁVKA</div>
                <label style={S.label}>Název / popis</label>
                <input style={S.input} value={infoEditVals.name} onChange={e => setInfoEditVals({ ...infoEditVals, name: e.target.value })} />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <div>
                    <label style={S.label}>Odhadovaná hodnota (Kč)</label>
                    <input style={S.input} type="number" value={infoEditVals.value} onChange={e => setInfoEditVals({ ...infoEditVals, value: e.target.value })} />
                  </div>
                  <div>
                    <label style={S.label}>Zodpovídá</label>
                    <select style={S.select} value={infoEditVals.assigned_to} onChange={e => setInfoEditVals({ ...infoEditVals, assigned_to: e.target.value })}>
                      <option value="">— vyberte —</option>{(employees || []).map(e => <option key={e.id} value={e.name}>{e.name}</option>)}
                    </select>
                  </div>
                </div>

                {cust && (
                  <div style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 14, marginTop: 16 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 8 }}>ZÁKAZNÍK</div>
                    <label style={S.label}>Typ zákazníka</label>
                    <select style={S.select} value={custInfoVals.customer_type} onChange={e => setCustInfoVals({ ...custInfoVals, customer_type: e.target.value })}>
                      <option value="Koncový zákazník">👤 Koncový zákazník</option>
                      <option value="Firma">🏢 Firma</option>
                    </select>

                    {custInfoVals.customer_type === "Firma" && (
                      <div>
                        <label style={S.label}>
                          Firma
                          {!custInfoVals.company && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
                        </label>
                        <input style={S.input} value={custInfoVals.company} onChange={e => setCustInfoVals({ ...custInfoVals, company: e.target.value })} />
                        <FirmaAres hodnoty={custInfoVals} onZmena={p => setCustInfoVals(v => ({ ...v, ...p }))} />
                      </div>
                    )}

                    {custInfoVals.customer_type === "Firma" ? (
                      <>
                        <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", margin: "10px 0 4px" }}>Kontaktní osoba</div>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                          <div>
                            <label style={S.label}>
                              Jméno
                              {!custInfoVals.contactFirst && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
                            </label>
                            <input style={S.input} value={custInfoVals.contactFirst} onChange={e => setCustInfoVals({ ...custInfoVals, contactFirst: e.target.value })} />
                          </div>
                          <div>
                            <label style={S.label}>
                              Příjmení
                              {!custInfoVals.contactLast && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
                            </label>
                            <input style={S.input} value={custInfoVals.contactLast} onChange={e => setCustInfoVals({ ...custInfoVals, contactLast: e.target.value })} />
                          </div>
                        </div>
                        <label style={S.label}>
                          Telefon
                          {!custInfoVals.phone && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
                        </label>
                        <input style={S.input} value={custInfoVals.phone} onChange={e => setCustInfoVals({ ...custInfoVals, phone: e.target.value })} />
                      </>
                    ) : (
                      <>
                        <label style={S.label}>
                          Jméno
                          {!custInfoVals.name && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
                        </label>
                        <input style={S.input} value={custInfoVals.name} onChange={e => setCustInfoVals({ ...custInfoVals, name: e.target.value })} />
                        <label style={S.label}>
                          Telefon
                          {!custInfoVals.phone && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
                        </label>
                        <input style={S.input} value={custInfoVals.phone} onChange={e => setCustInfoVals({ ...custInfoVals, phone: e.target.value })} />
                      </>
                    )}

                    <label style={S.label}>
                      Email
                      {!custInfoVals.email && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
                    </label>
                    <input style={S.input} value={custInfoVals.email} onChange={e => setCustInfoVals({ ...custInfoVals, email: e.target.value })} />
                    <label style={S.label}>
                      Adresa
                      {!custInfoVals.address && <span style={{ background: "#fef3c7", color: "#b45309", borderRadius: 8, padding: "1px 6px", fontSize: 10, marginLeft: 6, fontWeight: 700 }}>doplnit</span>}
                    </label>
                    <input style={S.input} value={custInfoVals.address} onChange={e => setCustInfoVals({ ...custInfoVals, address: e.target.value })} />

                    <button style={{ ...S.btn(), marginTop: 6 }} onClick={() => saveCustomerInfo(cust.id)} disabled={savingInfo}>{savingInfo ? "Ukládám…" : "Uložit zákazníka"}</button>
                  </div>
                )}

                <div style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 14, marginTop: 14 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", marginBottom: 8 }}>INFORMACE O ZAKÁZCE</div>
                  <label style={S.label}>Typ zakázky</label>
                  <select style={S.select} value={infoEditVals.type} onChange={e => setInfoEditVals({ ...infoEditVals, type: e.target.value })}>
                    <option value="">— nezadáno —</option>
                    {JOB_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                  <label style={S.label}>Adresa místa výkonu</label>
                  <input style={S.input} value={infoEditVals.site_address} onChange={e => setInfoEditVals({ ...infoEditVals, site_address: e.target.value })} placeholder="Může se lišit od adresy zákazníka" />

                  <div style={{ fontSize: 12, fontWeight: 700, color: "#475569", margin: "10px 0 4px" }}>Kontakt na místě</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <label style={S.label}>Jméno</label>
                      <input style={S.input} value={infoEditVals.site_contact_name} onChange={e => setInfoEditVals({ ...infoEditVals, site_contact_name: e.target.value })} placeholder="Např. nájemník, správce" />
                    </div>
                    <div>
                      <label style={S.label}>Telefon</label>
                      <input style={S.input} value={infoEditVals.site_contact_phone} onChange={e => setInfoEditVals({ ...infoEditVals, site_contact_phone: e.target.value })} />
                    </div>
                  </div>

                  <button style={{ ...S.btn(), marginTop: 6 }} onClick={saveDealInfo}>Uložit poptávku</button>
                </div>
              </>
            )}
          </div>
          </div>
        );
      })()}

      {modal?.type === "addDeal" && (
        <div style={S.modal}><div style={S.modalBox}>
          <ModalHeader title="Nová poptávka" onClose={closeModal} />
          <label style={S.label}>Název / popis</label>
          <input style={S.input} value={newD.name} onChange={e => setNewD({ ...newD, name: e.target.value })} placeholder="např. Elektroinstalace rodinný dům" />
          <label style={S.label}>Odhadovaná hodnota (Kč)</label>
          <input style={S.input} type="number" value={newD.value} onChange={e => setNewD({ ...newD, value: e.target.value })} />
          <label style={S.label}>Fáze</label>
          <select style={S.select} value={newD.stage} onChange={e => setNewD({ ...newD, stage: e.target.value })}>{STAGES.map(s => <option key={s}>{s}</option>)}</select>
          <label style={S.label}>Zákazník</label>
          <SearchSelect
            options={customers.map(c => ({ id: c.id, label: c.company ? `${c.name} (${c.company})` : c.name }))}
            value={newD.customerId}
            placeholder="— vyberte — (piš pro hledání)"
            onChange={val => setNewD({ ...newD, customerId: val })} />
          <label style={S.label}>Zodpovídá</label>
          <select style={S.select} value={newD.assigned_to} onChange={e => setNewD({ ...newD, assigned_to: e.target.value })}>
            <option value="">— vyberte —</option>{(employees || []).map(e => <option key={e.id} value={e.name}>{e.name}</option>)}
          </select>
          <ModalActions onSave={save} onClose={closeModal} />
        </div></div>
      )}

      {modal?.type === "dealLostReason" && (
        <div style={S.modal}><div style={S.modalBox}>
          <ModalHeader title="Důvod prohry" onClose={closeModal} />
          <div style={{ color: "#475569", fontSize: 13, marginBottom: 10 }}>{modal.data.name}</div>
          <label style={S.label}>Proč jsme obchodní případ prohráli?</label>
          <textarea style={{ ...S.input, minHeight: 80, resize: "vertical" }} value={lostReasonDraft} onChange={e => setLostReasonDraft(e.target.value)} placeholder="např. cena, termín, konkurence..." />
          <ModalActions onSave={saveLostReason} onClose={closeModal} />
        </div></div>
      )}
    </>
  );
}

// ─── KOMUNIKACE ───────────────────────────────────────────────────────────────

function Communication({ communication, setCommunication, customers, deals, contracts, dealMsgs, setDealMsgs, contractMsgs, setContractMsgs, currentUser, modal, setModal, closeModal }) {
  const [tab, setTab] = useState("all");
  const [newC, setNewC] = useState({ type: "Email", date: "", note: "", customerId: "" });
  const [threadDeal, setThreadDeal] = useState(null);
  const [threadContract, setThreadContract] = useState(null);
  const [newMsg, setNewMsg] = useState("");
  const [commSearch, setCommSearch] = useState("");

  const save = async () => {
    if (!newC.note) return;
    const { data: row } = await supabase.from("communication").insert({
      type: newC.type, date: newC.date, note: newC.note,
      customer_id: Number(newC.customerId),
    }).select().single();
    if (row) setCommunication([...communication, { ...row, customerId: row.customer_id }]);
    setNewC({ type: "Email", date: "", note: "", customerId: "" });
    closeModal();
  };

  const sendDealMsg = async () => {
    if (!newMsg.trim() || !threadDeal) return;
    const { data: row } = await supabase.from("deal_messages").insert({
      deal_id: threadDeal.id, user_name: currentUser?.name || "?", message: newMsg.trim(),
    }).select().single();
    if (row) setDealMsgs([row, ...dealMsgs]);
    setNewMsg("");
  };

  const sendContractMsg = async () => {
    if (!newMsg.trim() || !threadContract) return;
    const { data: row } = await supabase.from("contract_messages").insert({
      contract_id: threadContract.id, user_name: currentUser?.name || "?", message: newMsg.trim(),
    }).select().single();
    if (row) setContractMsgs([row, ...contractMsgs]);
    setNewMsg("");
  };

  const TABS = [
    { id: "all", label: "Vše" },
    { id: "deals", label: `Obchodní případy (${[...new Set(dealMsgs.map(m => m.deal_id))].length})` },
    { id: "contracts", label: `Zakázky (${[...new Set(contractMsgs.map(m => m.contract_id))].length})` },
    { id: "log", label: "Komunikační log" },
  ];

  return (
    <>
      <div style={S.header}><h1 style={S.h1}>Komunikace</h1>
        <button style={S.btn()} onClick={() => setModal({ type: "addComm" })}>+ Přidat záznam</button>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 6, marginBottom: 18, flexWrap: "wrap", alignItems: "center" }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => { setTab(t.id); setThreadDeal(null); setThreadContract(null); }}
            style={{ ...S.btn(tab === t.id ? "#0369a1" : "#0E3B5E"), padding: "7px 16px", fontSize: 12 }}>
            {t.label}
          </button>
        ))}
        {!threadDeal && !threadContract && (
          <input value={commSearch} onChange={e => setCommSearch(e.target.value)}
            placeholder="🔍 Hledat podle zákazníka, firmy nebo textu…"
            style={{ ...S.select, marginBottom: 0, flex: 1, minWidth: 200, maxWidth: 320, marginLeft: "auto", padding: "6px 12px" }} />
        )}
      </div>

      {/* TAB: deals — vlákna příležitostí, seřazená podle poslední aktivity */}
      {tab === "deals" && !threadDeal && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px,1fr))", gap: 12 }}>
          {(deals || [])
            .map(deal => ({ deal, msgs: dealMsgs.filter(m => m.deal_id === deal.id) }))
            .filter(({ msgs }) => msgs.length > 0)
            .filter(({ deal, msgs }) => {
              if (!commSearch.trim()) return true;
              const q = commSearch.trim().toLowerCase();
              return (deal.name || "").toLowerCase().includes(q) || msgs.some(m => (m.message || "").toLowerCase().includes(q));
            })
            .sort((a, b) => new Date(b.msgs[0].created_at) - new Date(a.msgs[0].created_at))
            .map(({ deal, msgs }) => {
            const last = msgs[0];
            return (
              <div key={deal.id} style={{ ...S.card, cursor: "pointer" }} onClick={() => { setThreadDeal(deal); setNewMsg(""); }}>
                <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 13, marginBottom: 4 }}>💼 {deal.name}</div>
                <div style={{ fontSize: 11, color: "#0369a1", marginBottom: 4 }}>{msgs.length} zpráv</div>
                <div style={{ fontSize: 12, color: "#475569", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{last.user_name}: {last.message}</div>
                <div style={{ fontSize: 10, color: "#475569", marginTop: 4 }}>{new Date(last.created_at).toLocaleString("cs")}</div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "deals" && threadDeal && (
        <div>
          <button onClick={() => setThreadDeal(null)} style={{ ...S.btn("#334155"), padding: "6px 14px", marginBottom: 14 }}>← Zpět</button>
          <div style={S.card}>
            <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 14 }}>💼 {threadDeal.name}</div>
            <div style={{ maxHeight: 380, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
              {dealMsgs.filter(m => m.deal_id === threadDeal.id).slice().reverse().map(m => (
                <div key={m.id} style={{ background: "#0E3B5E", borderRadius: 10, padding: "9px 13px" }}>
                  <div style={{ fontSize: 11, color: "#2E9BE0", fontWeight: 600, marginBottom: 3 }}>{m.user_name} · {new Date(m.created_at).toLocaleString("cs")}</div>
                  <div style={{ color: "#1A1A1A", fontSize: 13 }}>{m.message}</div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input style={{ ...S.input, marginBottom: 0, flex: 1 }} placeholder="Zpráva..." value={newMsg}
                onChange={e => setNewMsg(e.target.value)} onKeyDown={e => e.key === "Enter" && sendDealMsg()} />
              <button style={{ ...S.btn(), padding: "0 14px" }} onClick={sendDealMsg}>Odeslat</button>
            </div>
          </div>
        </div>
      )}

      {/* TAB: contracts — vlákna zakázek, seřazená podle poslední aktivity */}
      {tab === "contracts" && !threadContract && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px,1fr))", gap: 12 }}>
          {(contracts || [])
            .map(contract => ({ contract, msgs: contractMsgs.filter(m => m.contract_id === contract.id) }))
            .filter(({ msgs }) => msgs.length > 0)
            .filter(({ contract, msgs }) => {
              if (!commSearch.trim()) return true;
              const q = commSearch.trim().toLowerCase();
              return (contract.name || "").toLowerCase().includes(q) || msgs.some(m => (m.message || "").toLowerCase().includes(q));
            })
            .sort((a, b) => new Date(b.msgs[0].created_at) - new Date(a.msgs[0].created_at))
            .map(({ contract, msgs }) => {
            const last = msgs[0];
            return (
              <div key={contract.id} style={{ ...S.card, cursor: "pointer" }} onClick={() => { setThreadContract(contract); setNewMsg(""); }}>
                <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 13, marginBottom: 4 }}>🔧 {contract.name}</div>
                <div style={{ fontSize: 11, color: "#34d399", marginBottom: 4 }}>{msgs.length} zpráv</div>
                <div style={{ fontSize: 12, color: "#475569", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{last.user_name}: {last.message}</div>
                <div style={{ fontSize: 10, color: "#475569", marginTop: 4 }}>{new Date(last.created_at).toLocaleString("cs")}</div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "contracts" && threadContract && (
        <div>
          <button onClick={() => setThreadContract(null)} style={{ ...S.btn("#334155"), padding: "6px 14px", marginBottom: 14 }}>← Zpět</button>
          <div style={S.card}>
            <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 14 }}>🔧 {threadContract.name}</div>
            <div style={{ maxHeight: 380, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
              {contractMsgs.filter(m => m.contract_id === threadContract.id).slice().reverse().map(m => (
                <div key={m.id} style={{ background: "#0E3B5E", borderRadius: 10, padding: "9px 13px" }}>
                  <div style={{ fontSize: 11, color: "#34d399", fontWeight: 600, marginBottom: 3 }}>{m.user_name} · {new Date(m.created_at).toLocaleString("cs")}</div>
                  <div style={{ color: "#1A1A1A", fontSize: 13 }}>{m.message}</div>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input style={{ ...S.input, marginBottom: 0, flex: 1 }} placeholder="Zpráva..." value={newMsg}
                onChange={e => setNewMsg(e.target.value)} onKeyDown={e => e.key === "Enter" && sendContractMsg()} />
              <button style={{ ...S.btn(), padding: "0 14px" }} onClick={sendContractMsg}>Odeslat</button>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Vše — sjednocená časová osa (log + zprávy k dealům + zprávy k zakázkám) */}
      {tab === "all" && (() => {
        const unifiedAll = getCustomerCommunication({ communication, dealMsgs, contractMsgs, deals, contracts });
        // Hledání se dřív nedalo použít vůbec — zobrazovalo se natvrdo jen
        // posledních 100 záznamů bez možnosti najít starší. Teď se filtr
        // aplikuje nejdřív a limit 100 platí až na výsledek hledání.
        const unified = commSearch.trim()
          ? unifiedAll.filter(m => {
              const cust = customers.find(cu => cu.id === m.customerId);
              const q = commSearch.trim().toLowerCase();
              return (cust?.name || "").toLowerCase().includes(q) || (cust?.company || "").toLowerCase().includes(q) || (m.text || "").toLowerCase().includes(q);
            })
          : unifiedAll;
        return (
          <div style={S.card}>
            {commSearch.trim() && <div style={{ fontSize: 12, color: "#64748b", marginBottom: 8 }}>{unified.length} nalezeno</div>}
            {unified.slice(0, 100).map(m => {
              const cust = customers.find(cu => cu.id === m.customerId);
              const dotColor = m.kind === "deal" ? "#0369a1" : m.kind === "contract" ? "#34d399" : (m.label === "Email" ? "#0369a1" : m.label === "Hovor" ? "#34d399" : "#f59e0b");
              return (
                <div key={m.id} style={S.commItem}>
                  <div style={{ width: 9, height: 9, borderRadius: "50%", background: dotColor, marginTop: 4, flexShrink: 0 }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 3 }}>
                      <span style={{ fontWeight: 600, color: "#1A1A1A", fontSize: 13 }}>{cust?.name || "—"}</span>
                      <span style={S.tag(dotColor)}>{m.label}{m.author ? " · " + m.author : ""}</span>
                      <span style={{ color: "#475569", fontSize: 11, marginLeft: "auto" }}>{m.kind === "log" ? fmtDateCz(m.date) : new Date(m.date).toLocaleString("cs")}</span>
                    </div>
                    <div style={{ color: "#475569", fontSize: 13 }}>{m.text}</div>
                  </div>
                </div>
              );
            })}
            {unified.length === 0 && <Empty />}
          </div>
        );
      })()}

      {/* TAB: komunikační log — jen starý ruční log (bez zpráv k dealům/zakázkám) */}
      {tab === "log" && (() => {
        const filteredLog = communication.filter(c => {
          if (!commSearch.trim()) return true;
          const cust = customers.find(cu => cu.id === c.customerId);
          const q = commSearch.trim().toLowerCase();
          return (cust?.name || "").toLowerCase().includes(q) || (cust?.company || "").toLowerCase().includes(q) || (c.note || "").toLowerCase().includes(q);
        });
        return (
        <div style={S.card}>
          {filteredLog.map(c => {
            const cust = customers.find(cu => cu.id === c.customerId);
            return (
              <div key={c.id} style={S.commItem}>
                <div style={S.commDot(c.type)} />
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 3 }}>
                    <span style={{ fontWeight: 600, color: "#1A1A1A", fontSize: 13 }}>{cust?.name || "—"}</span>
                    <span style={S.tag(c.type === "Email" ? "#0369a1" : c.type === "Hovor" ? "#34d399" : "#f59e0b")}>{c.type}</span>
                    <span style={{ color: "#475569", fontSize: 11, marginLeft: "auto" }}>{fmtDateCz(c.date)}</span>
                  </div>
                  <div style={{ color: "#475569", fontSize: 13 }}>{c.note}</div>
                </div>
              </div>
            );
          })}
          {filteredLog.length === 0 && <Empty />}
        </div>
        );
      })()}

      {modal?.type === "addComm" && (
        <div style={S.modal}><div style={S.modalBox}>
          <ModalHeader title="Nový záznam" onClose={closeModal} />
          <label style={S.label}>Typ</label>
          <select style={S.select} value={newC.type} onChange={e => setNewC({ ...newC, type: e.target.value })}>{["Email", "Hovor", "Schůzka"].map(t => <option key={t}>{t}</option>)}</select>
          <label style={S.label}>Datum</label><input style={S.input} type="date" value={newC.date} onChange={e => setNewC({ ...newC, date: e.target.value })} />
          <label style={S.label}>Poznámka</label><input style={S.input} value={newC.note} onChange={e => setNewC({ ...newC, note: e.target.value })} />
          <label style={S.label}>Zákazník</label>
          <select style={S.select} value={newC.customerId} onChange={e => setNewC({ ...newC, customerId: e.target.value })}>
            <option value="">— vyberte —</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <ModalActions onSave={save} onClose={closeModal} />
        </div></div>
      )}
    </>
  );
}

// ─── ÚKOLY ───────────────────────────────────────────────────────────────────

function Tasks({ tasks, setTasks, customers, employees, deals, contracts, currentUser, notifications, setNotifications, modal, setModal, closeModal, onOtevritPrubeh }) {
  const [newT, setNewT] = useState({ title: "", due: "", priority: "Střední", customerId: "", contractId: "", dealId: "", assignedTo: "", visibleTo: [], photo_url: "", created_by: "", recurrence: "", recurrenceUntil: "" });
  const [showTaskPhotoPicker, setShowTaskPhotoPicker] = useState(false);
  const [taskUploading, setTaskUploading] = useState(false);
  const [taskPhotoPanel, setTaskPhotoPanel] = useState(false);
  const [filter, setFilter] = useState("all");
  const [taskPhotos, setTaskPhotos] = useState([]); // [{url, name}]
  const [detailTask, setDetailTask] = useState(null);
  const [lightboxUrl, setLightboxUrl] = useState(null);
  const [quickTaskText, setQuickTaskText] = useState("");
  const [quickTaskToast, setQuickTaskToast] = useState("");
  const [selectedIds, setSelectedIds] = useState(new Set());

  // Rychlé zadání — jako u Kalendáře/Rychlé poptávky: appka z volného textu
  // pozná termín (dnes/zítra/den v týdnu/DD.MM.), prioritu (klíčová slova
  // nebo "!!!") a přiřazeného zaměstnance (jméno v textu). Dřív šel úkol
  // zadat jen přes formulář s 9+ poli.
  const quickAddTask = async () => {
    const text = quickTaskText.trim();
    if (!text) return;
    const parsed = parseShorthandTask(text, { employees, todayDate: new Date() });
    const row_data = {
      title: parsed.title, due: parsed.due || null, priority: parsed.priority, done: false,
      created_by: currentUser?.name || "?", assigned_to: parsed.assignedTo || "",
    };
    const { data: row, error } = await supabase.from("tasks").insert(row_data).select().single();
    if (error) { alert("Nepodařilo se uložit úkol: " + error.message); return; }
    setTasks(prev => [...prev, { ...row, customerId: row.customer_id }]);
    if (parsed.assignedTo) {
      const notif = { user_name: parsed.assignedTo, title: "Nový úkol", message: `${currentUser?.name || "?"} ti zadal: ${parsed.title}`, link_type: "task", link_id: row.id };
      const { data: n } = await supabase.from("notifications").insert(notif).select().single();
      if (n && setNotifications) setNotifications(prev => [n, ...prev]);
    }
    setQuickTaskText("");
    setQuickTaskToast(`✅ Uloženo${parsed.due ? " · termín " + fmtDateCz(parsed.due) : ""}${parsed.assignedTo ? " · " + parsed.assignedTo : ""}${parsed.priority !== "Střední" ? " · " + parsed.priority : ""}`);
    setTimeout(() => setQuickTaskToast(""), 5000);
  };

  const toggleSelect = (id) => setSelectedIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const bulkMarkDone = async (done) => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    await supabase.from("tasks").update({ done }).in("id", ids);
    setTasks(prev => prev.map(t => ids.includes(t.id) ? { ...t, done } : t));
    setSelectedIds(new Set());
  };

  const bulkDelete = async () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    if (!confirm(`Opravdu smazat ${ids.length} vybraných úkolů?`)) return;
    await supabase.from("tasks").delete().in("id", ids);
    setTasks(prev => prev.filter(t => !ids.includes(t.id)));
    setSelectedIds(new Set());
  };

  // Osobní Outlook připojení (stejné jako v kalendáři) — úkoly přiřazené mně
  // se posílají do Microsoft To Do, jednosměrně z appky ven.
  const [outlookConn, setOutlookConn] = useState(null);
  const [outlookBusy, setOutlookBusy] = useState(false);
  useEffect(() => { outlookCal.getConnection().then(setOutlookConn); }, []);

  const syncMyTasksToOutlook = async () => {
    const myName = currentUser?.name || "";
    if (!outlookConn || !myName) return;
    setOutlookBusy(true);
    const mine = tasks.filter(t => t.assigned_to === myName && !t.done);
    try {
      for (const t of mine) {
        const outlookId = await outlookCal.pushTask(t);
        if (outlookId !== t.outlook_task_id) {
          await supabase.from("tasks").update({ outlook_task_id: outlookId }).eq("id", t.id);
          setTasks(prev => prev.map(x => x.id === t.id ? { ...x, outlook_task_id: outlookId } : x));
        }
      }
      alert(`Hotovo — synchronizováno ${mine.length} úkolů do Outlooku.`);
    } catch (e) {
      alert("Synchronizace s Outlookem selhala: " + e.message);
    } finally {
      setOutlookBusy(false);
    }
  };

  const loadHeic2any = () => new Promise((resolve) => {
    if (window.heic2any) return resolve(window.heic2any);
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.js";
    s.onload = () => resolve(window.heic2any);
    document.head.appendChild(s);
  });

  const uploadTaskPhoto = async (file) => {
    if (!file) return;
    setTaskUploading(true);
    const origName = file.name.replace(/\.[^.]+$/, "");
    let uploadFile = file;
    let ext = file.name.split(".").pop().toLowerCase();
    if (ext === "heic" || ext === "heif" || file.type === "image/heic" || file.type === "image/heif") {
      try {
        const heic2any = await loadHeic2any();
        const blob = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.85 });
        uploadFile = new File([blob], origName + ".jpg", { type: "image/jpeg" });
        ext = "jpg";
      } catch (e) {
        alert("Chyba převodu HEIC: " + e.message);
        setTaskUploading(false);
        return;
      }
    }
    const path = `task_global_${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("zakazky-fotky").upload(path, uploadFile, { upsert: true });
    if (error) {
      alert("Chyba nahrání fotky: " + error.message);
    } else {
      const { data: { publicUrl } } = supabase.storage.from("zakazky-fotky").getPublicUrl(path);
      setTaskPhotos(prev => [...prev, { url: publicUrl, name: origName }]);
    }
    setTaskUploading(false);
  };

  const save = async () => {
    if (!newT.title) return;
    const row_data = {
      title: newT.title, due: newT.due, priority: newT.priority, done: false,
      customer_id: Number(newT.customerId) || null,
      contract_id: Number(newT.contractId) || null,
      deal_id: Number(newT.dealId) || null,
      created_by: currentUser?.name || "?",
      assigned_to: newT.assignedTo || "",
      photo_url: newT.photo_url || (taskPhotos.length > 0 ? taskPhotos[0].url : ""),
      photos: taskPhotos.length > 0 ? taskPhotos : null,
      visible_to: newT.visibleTo || [],
      recurrence: newT.recurrence || null,
      recurrence_until: newT.recurrence && newT.recurrenceUntil ? newT.recurrenceUntil : null,
    };
    const { data: row } = await supabase.from("tasks").insert(row_data).select().single();
    if (row) {
      setTasks([...tasks, { ...row, customerId: row.customer_id }]);
      // Notifikace přiřazenému
      if (newT.assignedTo) {
        const notif = { user_name: newT.assignedTo, title: "Nový úkol", message: `${currentUser?.name || "?"} ti zadal: ${newT.title}`, link_type: "task", link_id: row.id };
        const { data: n } = await supabase.from("notifications").insert(notif).select().single();
        if (n && setNotifications) setNotifications(prev => [n, ...prev]);
      }
      // Vlastní úkol (zadal jsem ho sám sobě) rovnou pošli do Outlooku
      if (outlookConn && row.assigned_to === (currentUser?.name || "")) {
        try {
          const outlookId = await outlookCal.pushTask(row);
          await supabase.from("tasks").update({ outlook_task_id: outlookId }).eq("id", row.id);
          setTasks(prev => prev.map(t => t.id === row.id ? { ...t, outlook_task_id: outlookId } : t));
        } catch (e) { console.error("Outlook push selhal:", e); }
      }
    }
    setNewT({ title: "", due: "", priority: "Střední", customerId: "", contractId: "", dealId: "", assignedTo: "", visibleTo: [], photo_url: "", created_by: "", recurrence: "", recurrenceUntil: "" });
    setTaskPhotos([]);
    setTaskPhotoPanel(false);
    closeModal();
  };

  const toggle = async (id) => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    const willBeDone = !task.done;
    await supabase.from("tasks").update({ done: willBeDone }).eq("id", id);
    setTasks(tasks.map(t => t.id === id ? { ...t, done: willBeDone } : t));
    if (willBeDone) spawnNextRecurrence(task, setTasks);
    if (outlookConn && task.assigned_to === (currentUser?.name || "")) {
      try {
        const outlookId = await outlookCal.pushTask({ ...task, done: willBeDone });
        if (outlookId !== task.outlook_task_id) {
          await supabase.from("tasks").update({ outlook_task_id: outlookId }).eq("id", id);
          setTasks(prev => prev.map(t => t.id === id ? { ...t, outlook_task_id: outlookId } : t));
        }
      } catch (e) { console.error("Outlook push selhal:", e); }
    }
  };

  const myName = currentUser?.name || "";
  const visibleTasks = tasks.filter(t => {
    if (!t.visible_to || t.visible_to.length === 0) return true;
    return t.visible_to.includes(myName) || t.created_by === myName;
  });

  const filteredUnsorted = filter === "mine"
    ? visibleTasks.filter(t => t.created_by === myName || t.assigned_to === myName || (t.visible_to || []).includes(myName))
    : filter === "done" ? visibleTasks.filter(t => t.done)
    : filter === "open" ? visibleTasks.filter(t => !t.done)
    : visibleTasks;
  // Řazeno podle termínu (nejnaléhavější nahoře), hotové úkoly naspod —
  // dřív se úkoly zobrazovaly v náhodném pořadí vložení do DB (audit appky, bod 9).
  const filtered = sortTasksByDue(filteredUnsorted);

  return (
    <>
      <div style={S.header}><h1 style={S.h1}>Úkoly & připomínky</h1><button style={S.btn()} onClick={() => setModal({ type: "addTask" })}>+ Přidat</button></div>

      {/* Rychlé zadání — pro zápis za pár vteřin, bez formuláře s 9 poli */}
      <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 12, marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            value={quickTaskText}
            onChange={e => setQuickTaskText(e.target.value)}
            onKeyDown={e => e.key === "Enter" && quickAddTask()}
            placeholder="⚡ Rychlý úkol: např. „Objednat materiál pro Honzu zítra !!!“"
            style={{ ...S.input, marginBottom: 0, flex: 1, minWidth: 220 }}
          />
          <button onClick={quickAddTask} style={S.btn()}>Uložit</button>
        </div>
        <div style={{ fontSize: 12, color: "#475569", marginTop: 6 }}>
          Appka z textu pozná termín (dnes/zítra/den v týdnu/datum), prioritu (!!! nebo slovo jako "urgentní") a přiřazeného kolegu podle jména.
        </div>
        {quickTaskToast && <div style={{ marginTop: 6, fontSize: 12, color: "#15803d", fontWeight: 600 }}>{quickTaskToast}</div>}
      </div>

      {/* Jeden seznam: úkoly fází z Průběhu, kde jsem na řadě, + úkoly níže */}
      <UkolyFazi ja={myName} onOtevrit={onOtevritPrubeh} />

      <div style={{ display: "flex", gap: 6, marginBottom: 16, alignItems: "center", flexWrap: "wrap" }}>
        {[["all", "Vše"], ["open", "Otevřené"], ["mine", "Moje"], ["done", "Hotové"]].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)}
            style={{ ...S.btn(filter === k ? "#0369a1" : "#0E3B5E"), padding: "6px 14px", fontSize: 12 }}>{l}</button>
        ))}
        <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
          {outlookConn ? (
            <>
              <span style={{ background: "#dcfce7", color: "#15803d", border: "1px solid #86efac", borderRadius: 20, padding: "4px 10px", fontSize: 11, fontWeight: 600 }}>
                ✓ Outlook: {outlookConn.connected_email}
              </span>
              <button onClick={syncMyTasksToOutlook} disabled={outlookBusy} style={{ ...S.btnGhost, fontSize: 12, padding: "5px 10px" }}>
                {outlookBusy ? "Synchronizuji…" : "🔄 Synchronizovat"}
              </button>
            </>
          ) : (
            <button onClick={() => outlookCal.login()} style={{ ...S.btnGhost, fontSize: 12, padding: "5px 10px" }}>🔗 Připojit Outlook</button>
          )}
        </div>
      </div>

      {selectedIds.size > 0 && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 10, padding: "8px 14px", marginBottom: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: "#0369a1" }}>Vybráno: {selectedIds.size}</span>
          <button onClick={() => bulkMarkDone(true)} style={{ ...S.btnGhost, padding: "5px 12px", fontSize: 12 }}>✓ Označit hotovo</button>
          <button onClick={() => bulkMarkDone(false)} style={{ ...S.btnGhost, padding: "5px 12px", fontSize: 12 }}>○ Označit nehotovo</button>
          <button onClick={bulkDelete} style={{ ...S.btn("#ef4444"), padding: "5px 12px", fontSize: 12 }}>🗑️ Smazat</button>
          <button onClick={() => setSelectedIds(new Set())} style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer", fontSize: 12, marginLeft: "auto" }}>✕ Zrušit výběr</button>
        </div>
      )}

      <div style={S.card}>
        <table style={S.table}>
          <thead><tr>{["", "", "Úkol", "Zákazník", "Zakázka / Deal", "Termín", "Zadal", "Priorita"].map((h, i) => <th key={i} style={S.th}>{h}</th>)}</tr></thead>
          <tbody>
            {filtered.map(t => {
              const cust = customers.find(c => c.id === (t.customerId || t.customer_id));
              const contr = (contracts || []).find(c => c.id === t.contract_id);
              const deal  = (deals || []).find(d => d.id === t.deal_id);
              return (
                <tr key={t.id} style={{ opacity: t.done ? 0.4 : 1, cursor: "pointer" }} onClick={() => setDetailTask(t)}>
                  <td style={S.td} onClick={e => e.stopPropagation()}><input type="checkbox" checked={selectedIds.has(t.id)} onChange={() => toggleSelect(t.id)} style={{ accentColor: "#0369a1" }} /></td>
                  <td style={S.td} onClick={e => e.stopPropagation()}><input type="checkbox" checked={t.done} onChange={() => toggle(t.id)} style={{ accentColor: "#0369a1" }} /></td>
                  <td style={{ ...S.td, textDecoration: t.done ? "line-through" : "none", color: "#1A1A1A", fontWeight: 500 }}>
                    {t.title}
                    {t.recurrence && <span title={`Opakuje se: ${RECURRENCE_LABELS[t.recurrence] || t.recurrence}`} style={{ fontSize: 10, color: "#f59e0b", marginLeft: 6 }}>🔁 {RECURRENCE_LABELS[t.recurrence] || t.recurrence}</span>}
                    {t.visible_to?.length > 0 && <span style={{ fontSize: 10, color: "#0369a1", marginLeft: 6 }}>👁 {t.visible_to.join(", ")}</span>}
                  </td>
                  <td style={S.td}>{cust?.name || "—"}</td>
                  <td style={S.td}>
                    {contr && <span style={S.tag("#34d399")}>🔧 {contr.name}</span>}
                    {deal && <span style={S.tag("#f59e0b")}>💼 {deal.name}</span>}
                    {!contr && !deal && "—"}
                  </td>
                  <td style={{ ...S.td, color: isTaskOverdue(t) ? "#ef4444" : "#1A1A1A", fontWeight: isTaskOverdue(t) ? 700 : 400 }}>
                    {isTaskOverdue(t) ? "⚠️ " : ""}{fmtDateCz(t.due)}
                  </td>
                  <td style={{ ...S.td, color: "#0369a1", fontSize: 11 }}>{t.created_by || "—"}</td>
                  <td style={S.td}><span style={S.tag(PRIO_COLORS[t.priority] || "#475569")}>{t.priority}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && <Empty />}
      </div>

      {/* Lightbox */}
      {lightboxUrl && (
        <div style={{ ...S.modal, zIndex: 300 }} onClick={() => setLightboxUrl(null)}>
          <div style={{ maxWidth: "90vw", maxHeight: "90vh", position: "relative" }}>
            <StorageImg src={lightboxUrl} alt="" style={{ maxWidth: "90vw", maxHeight: "90vh", objectFit: "contain", borderRadius: 12, boxShadow: "0 20px 60px #000a" }} />
            <button onClick={() => setLightboxUrl(null)} style={{ position: "absolute", top: -16, right: -16, background: "#ef4444", color: "#fff", border: "none", borderRadius: "50%", width: 32, height: 32, fontSize: 16, cursor: "pointer" }}>✕</button>
          </div>
        </div>
      )}

      {/* Detail úkolu */}
      {detailTask && (
        <div style={S.modal}>
          <div style={{ ...S.modalBox, width: 560 }}>
            <ModalHeader title={detailTask.title} onClose={() => setDetailTask(null)} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
              <div><div style={S.statLabel}>Termín</div><div style={{ color: "#1A1A1A", fontWeight: 600 }}>{fmtDateCz(detailTask.due) || "—"}</div></div>
              <div><div style={S.statLabel}>Priorita</div><span style={S.tag(PRIO_COLORS[detailTask.priority] || "#475569")}>{detailTask.priority}</span></div>
              <div><div style={S.statLabel}>Zadal</div><div style={{ color: "#64748b", fontSize: 13 }}>{detailTask.created_by || "—"}</div></div>
              <div><div style={S.statLabel}>Přiřazeno</div><div style={{ color: "#64748b", fontSize: 13 }}>{detailTask.assigned_to || "—"}</div></div>
              {detailTask.recurrence && (
                <div><div style={S.statLabel}>Opakování</div><div style={{ color: "#f59e0b", fontSize: 13 }}>🔁 {RECURRENCE_LABELS[detailTask.recurrence] || detailTask.recurrence}{detailTask.recurrence_until ? ` do ${fmtDateCz(detailTask.recurrence_until)}` : ""}</div></div>
              )}
            </div>
            {detailTask.description && (
              <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: "10px 14px", marginBottom: 12, color: "#1A1A1A", fontSize: 14, lineHeight: 1.6 }}>
                {detailTask.description}
              </div>
            )}
            {(() => {
              const photos = detailTask.photos || (detailTask.photo_url ? [{ url: detailTask.photo_url, name: "Fotka" }] : []);
              if (photos.length === 0) return null;
              return (
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#475569", letterSpacing: 1, marginBottom: 8 }}>FOTKY ({photos.length})</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: 8 }}>
                    {photos.map((ph, i) => (
                      <div key={i} onClick={() => setLightboxUrl(ph.url)} style={{ cursor: "pointer", borderRadius: 8, overflow: "hidden", border: "2px solid #334155" }}>
                        <StorageImg src={ph.url} alt={ph.name} style={{ width: "100%", height: 90, objectFit: "cover", display: "block" }} />
                        {ph.name && <div style={{ padding: "3px 6px", fontSize: 11, color: "#94a3b8", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", background: "#0E3B5E" }}>{ph.name}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
              <button style={S.btnGhost} onClick={() => setDetailTask(null)}>Zavřít</button>
            </div>
          </div>
        </div>
      )}

      {modal?.type === "addTask" && (
        <div style={S.modal}><div style={S.modalBox}>
          <ModalHeader title="Nový úkol" onClose={closeModal} />
          <label style={S.label}>Název úkolu</label>
          <input style={S.input} value={newT.title} onChange={e => setNewT({ ...newT, title: e.target.value })} />
          <label style={S.label}>Popis</label>
          <textarea style={{ ...S.input, minHeight: 72, resize: "vertical" }} placeholder="Podrobnosti, poznámky..." value={newT.description} onChange={e => setNewT({ ...newT, description: e.target.value })} />
          <label style={S.label}>Termín</label>
          <DatePicker value={newT.due} onChange={v => setNewT({ ...newT, due: v })} />
          <label style={S.label}>Priorita</label>
          <select style={S.select} value={newT.priority} onChange={e => setNewT({ ...newT, priority: e.target.value })}>
            {["Vysoká", "Střední", "Nízká"].map(p => <option key={p}>{p}</option>)}
          </select>
          <label style={S.label}>Opakování</label>
          <select style={S.select} value={newT.recurrence} onChange={e => setNewT({ ...newT, recurrence: e.target.value })}>
            <option value="">— jednorázový úkol —</option>
            {Object.entries(RECURRENCE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          {newT.recurrence && (
            <>
              <label style={S.label}>Opakovat do (volitelné)</label>
              <DatePicker value={newT.recurrenceUntil} onChange={v => setNewT({ ...newT, recurrenceUntil: v })} />
            </>
          )}
          <label style={S.label}>Zákazník</label>
          <select style={S.select} value={newT.customerId} onChange={e => setNewT({ ...newT, customerId: e.target.value })}>
            <option value="">— volitelné —</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label style={S.label}>Zakázka</label>
          <select style={S.select} value={newT.contractId} onChange={e => setNewT({ ...newT, contractId: e.target.value })}>
            <option value="">— volitelné —</option>{(contracts || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label style={S.label}>Obchodní případ</label>
          <select style={S.select} value={newT.dealId} onChange={e => setNewT({ ...newT, dealId: e.target.value })}>
            <option value="">— volitelné —</option>{(deals || []).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <label style={S.label}>Upozornit zaměstnance (notifikace)</label>
          <select style={S.select} value={newT.assignedTo} onChange={e => setNewT({ ...newT, assignedTo: e.target.value })}>
            <option value="">— volitelné —</option>{(employees || []).map(e => <option key={e.id} value={e.name}>{e.name}</option>)}
          </select>
          <label style={S.label}>Viditelné pro (zaměstnance)</label>
          <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: "10px 12px", marginBottom: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <input type="checkbox"
                checked={newT.visibleTo.length === 0}
                onChange={() => setNewT({ ...newT, visibleTo: [] })}
                style={{ accentColor: "#0369a1" }} />
              <span style={{ fontSize: 12, color: "#475569", fontWeight: 600 }}>Všichni zaměstnanci</span>
            </div>
            <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
              {(employees || []).map(e => {
                const checked = newT.visibleTo.includes(e.name);
                const toggle = () => {
                  const next = checked
                    ? newT.visibleTo.filter(n => n !== e.name)
                    : [...newT.visibleTo, e.name];
                  setNewT({ ...newT, visibleTo: next });
                };
                return (
                  <label key={e.id} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input type="checkbox" checked={checked} onChange={toggle} style={{ accentColor: "#0369a1" }} />
                    <span style={{ fontSize: 13, color: checked ? "#e2e8f0" : "#475569" }}>{e.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
          {/* Fotky */}
          <label style={S.label}>Fotky k úkolu</label>
          <button style={{ ...S.btn("#0E3B5E"), padding: "6px 14px", fontSize: 12, marginBottom: 8 }}
            onClick={() => setTaskPhotoPanel(!taskPhotoPanel)}>
            {taskPhotoPanel ? "▲ Skrýt" : `📷 Přidat fotky${taskPhotos.length > 0 ? ` (${taskPhotos.length})` : ""}`}
          </button>
          {taskPhotoPanel && (
            <div style={{ background: "#f8fafc", borderRadius: 8, padding: 12, marginBottom: 10 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                <label style={{ ...S.btn("#334155"), padding: "6px 14px", display: "inline-flex", gap: 6, cursor: "pointer", fontSize: 12 }}>
                  {taskUploading ? "⏳ Nahrávám..." : "📤 Nahrát fotku"}
                  <input type="file" accept="image/*" multiple style={{ display: "none" }} onChange={e => Array.from(e.target.files).forEach(f => uploadTaskPhoto(f))} />
                </label>
                <button style={{ ...S.btnGhost, padding: "6px 14px", fontSize: 12 }} onClick={() => setShowTaskPhotoPicker(true)}>📁 Ze zakázek</button>
              </div>
              {taskPhotos.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {taskPhotos.map((ph, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, background: "#fff", borderRadius: 8, padding: "6px 8px", border: "1px solid #e2e8f0" }}>
                      <StorageImg src={ph.url} alt="" style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 6, flexShrink: 0 }} />
                      <input style={{ ...S.input, marginBottom: 0, flex: 1, fontSize: 12 }} value={ph.name}
                        onChange={e => setTaskPhotos(prev => prev.map((p, j) => j === i ? { ...p, name: e.target.value } : p))}
                        placeholder="Název fotky..." />
                      <button style={{ ...S.btn("#ef4444"), padding: "3px 8px", fontSize: 11, flexShrink: 0 }}
                        onClick={() => setTaskPhotos(prev => prev.filter((_, j) => j !== i))}>✕</button>
                    </div>
                  ))}
                </div>
              )}
              {showTaskPhotoPicker && <ContractPhotoPicker onSelect={url => { setTaskPhotos(prev => [...prev, { url, name: "Ze zakázky" }]); setShowTaskPhotoPicker(false); }} onClose={() => setShowTaskPhotoPicker(false)} />}
            </div>
          )}
          <ModalActions onSave={save} onClose={closeModal} />
        </div></div>
      )}
    </>
  );
}

// ─── FAKTURACE ────────────────────────────────────────────────────────────────

function Invoices({ invoices, setInvoices, customers, contracts, costEntries, setCostEntries, modal, setModal, closeModal, currentUser }) {
  // Fronta přiřazování faktur (invoice_queue) — počet čekajících na záložce
  const [pocetFronta, setPocetFronta] = useState(0);
  useEffect(() => {
    supabase.from("invoice_queue").select("id", { count: "exact", head: true }).in("status", ["nova", "castecne_prirazena"])
      .then(({ count }) => setPocetFronta(count || 0));
  }, []);
  const [invTab, setInvTab] = useState("vydané");
  const [invSearch, setInvSearch] = useState("");
  const [invStatusFilter, setInvStatusFilter] = useState("Vše");
  const [pdfBusyId, setPdfBusyId] = useState(null);
  const [previewInv, setPreviewInv] = useState(null);
  const [exportBusy, setExportBusy] = useState(false);

  // Historie faktury (vystavení, odeslání, platby, upomínky) — zobrazuje se
  // nahoře ve formuláři úpravy faktury.
  const logInvoiceEvent = (invoiceId, type, extra = {}) =>
    supabase.from("invoice_events").insert({ invoice_id: invoiceId, type, ...extra });

  // Číslo faktury se generuje z čerstvě natažených čísel přímo z databáze
  // (ne z lokálního stavu appky, který může zaostávat, když ji má otevřenou
  // víc lidí najednou) a při kolizi (dva lidé vystaví fakturu skoro
  // současně, oba dostanou stejné volné číslo dřív, než se stihne uložit
  // to první) appka automaticky zkusí další — DB navíc hlídá UNIQUE
  // constraint na invoices.number, takže duplicitní číslo nikdy neprojde
  // (audit-zakazky-fakturace.md, bod 2).
  const saveFromFlow = async (f, attempt = 0) => {
    const { data: freshNumbers } = await supabase.from("invoices").select("number, cislo_ucetni");
    const invNum = nextInvNum(freshNumbers || invoices);
    const { data: row, error } = await supabase.from("invoices").insert({
      number: invNum, customer_id: Number(f.customerId), amount: f.amount,
      tax: f.tax, status: f.status,
      issued: f.issued, due: f.due, items: f.items,
      invoice_type: f.invoiceType, is_deposit: f.isDeposit, order_ref: f.orderRef,
      variable_symbol: (f.variableSymbol && f.variableSymbol.trim()) || (f.cisloUcetni?.trim() || invNum).replace(/\D/g, ""), contract_id: f.contractId,
      cislo_ucetni: f.cisloUcetni?.trim() || null,
      customer_ico: f.customerIco || null, customer_dic: f.customerDic || null,
      discount_percent: f.discountPercent || 0,
      constant_symbol: f.constantSymbol || null, specific_symbol: f.specificSymbol || null,
      dilci: !!f.dilci, pocitano_na_papire: !!f.pocitanoNaPapire, prenesena_dph: !!f.prenesenaDph,
    }).select().single();
    if (error) {
      // 23505 = unique_violation — dvě faktury se srazily na stejném čísle;
      // zkusíme to znovu s dalším volným číslem, uživatel si toho ani
      // nevšimne. Po pár neúspěšných pokusech už to hlásíme jako chybu.
      if (error.code === "23505" && attempt < 5) return saveFromFlow(f, attempt + 1);
      alert("Fakturu se nepodařilo uložit: " + error.message);
      return;
    }
    if (row) {
      setInvoices([...invoices, { ...row, customerId: row.customer_id }]);
      logInvoiceEvent(row.id, "vystavena");
      // fotka výpočtu z papíru nahraná před uložením → přiřadit k faktuře
      if (f.papirFotkyIds?.length) await supabase.from("contract_photos").update({ invoice_id: row.id }).in("id", f.papirFotkyIds);
      // Položky náklady zakázky, které se dostaly do téhle faktury (viz
      // Invoicing.jsx applyContract), teď označíme jako vyfakturované —
      // stejný příznak, jaký nastavuje "Označit jako fakturováno" v záložce
      // "K fakturaci" na zakázce, ať se nenabídnou znovu do příští faktury.
      if (f.billedEntryIds?.length) {
        supabase.from("contract_cost_entries")
          .update({ billed: true, billed_at: new Date().toISOString() })
          .in("id", f.billedEntryIds)
          .then(({ error: billErr }) => {
            if (billErr) console.error("Nepodařilo se označit položky zakázky jako vyfakturované:", billErr);
            setCostEntries(prev => prev.map(e => f.billedEntryIds.includes(e.id) ? { ...e, billed: true } : e));
          });
      }
    }
    closeModal();
  };

  // Úprava existující faktury — číslo dokladu se nemění, variabilní symbol
  // ano (uživatel ho může přepsat ve formuláři). Stejný vzor jako úprava
  // dodacích listů (jedna modálka pro přidání i editaci).
  const updateFromFlow = async (f) => {
    const { data: row, error } = await supabase.from("invoices").update({
      customer_id: Number(f.customerId), amount: f.amount, tax: f.tax, status: f.status,
      issued: f.issued, due: f.due, items: f.items,
      invoice_type: f.invoiceType, is_deposit: f.isDeposit, order_ref: f.orderRef,
      contract_id: f.contractId,
      variable_symbol: (f.variableSymbol && f.variableSymbol.trim()) || null,
      cislo_ucetni: f.cisloUcetni?.trim() || null,
      customer_ico: f.customerIco || null, customer_dic: f.customerDic || null,
      discount_percent: f.discountPercent || 0,
      constant_symbol: f.constantSymbol || null, specific_symbol: f.specificSymbol || null,
      dilci: !!f.dilci, pocitano_na_papire: !!f.pocitanoNaPapire, prenesena_dph: !!f.prenesenaDph,
      updated_at: new Date().toISOString(),
    }).eq("id", f.id).select().single();
    if (error) { alert("Fakturu se nepodařilo uložit: " + error.message); return; }
    if (f.papirFotkyIds?.length) await supabase.from("contract_photos").update({ invoice_id: f.id }).in("id", f.papirFotkyIds);
    if (row) setInvoices(invoices.map(i => i.id === row.id ? { ...row, customerId: row.customer_id } : i));
    closeModal();
  };

  const saveOrUpdateInvoice = (f) => (f.id ? updateFromFlow(f) : saveFromFlow(f));

  // Konstantní symbol se u nové faktury přednabídne z poslední vystavené
  // faktury, ať ho uživatel nemusí pořád přepisovat ručně.
  const lastConstantSymbol = [...invoices].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
    .find(i => i.constant_symbol)?.constant_symbol || "";

  const handlePdf = async (inv) => {
    setPdfBusyId(inv.id);
    try {
      const cust = customers.find(c => c.id === inv.customerId);
      await downloadInvoicePDF(inv, cust);
    } catch (e) {
      alert("Nepodařilo se vygenerovat PDF: " + (e?.message || e));
    } finally {
      setPdfBusyId(null);
    }
  };

  const handleExport = async (list) => {
    setExportBusy(true);
    try {
      await exportInvoicesToExcel(list, customers, invTab);
    } catch (e) {
      alert("Export se nepodařil: " + (e?.message || e));
    } finally {
      setExportBusy(false);
    }
  };

  const changeStatus = async (id, status) => {
    await supabase.from("invoices").update({ status }).eq("id", id);
    setInvoices(invoices.map(i => i.id === id ? { ...i, status } : i));
    if (status === "Zaplacena") logInvoiceEvent(id, "zaplacena");
    if (status === "Storno") logInvoiceEvent(id, "stornovana");
  };

  // Smazání faktury — potvrzuje se v okně appky přepsáním čísla faktury.
  // Faktura nemá v DB cizí klíče, navázané záznamy se uklidí tady: historie
  // faktury, odkaz u servisního ticketu a u nacenění realizace (REA).
  const [mazani, setMazani] = useState(null); // { inv, potvrzeni, pracuji, chyba }
  const smazatFakturu = async () => {
    const inv = mazani.inv;
    setMazani(m => ({ ...m, pracuji: true, chyba: null }));
    const { error } = await supabase.from("invoices").delete().eq("id", inv.id);
    if (error) { setMazani(m => ({ ...m, pracuji: false, chyba: "Fakturu se nepodařilo smazat: " + error.message })); return; }
    await supabase.from("invoice_events").delete().eq("invoice_id", inv.id);
    await supabase.from("service_tickets").update({ invoice_id: null, stav: "Vyřešený" }).eq("invoice_id", inv.id).eq("stav", "Vyfakturovaný");
    await supabase.from("service_tickets").update({ invoice_id: null }).eq("invoice_id", inv.id);
    const { data: rea } = await supabase.from("zakazky_prubeh").select("id, naceneni_rea, hotove_ukoly").filter("naceneni_rea->>invoice_id", "eq", String(inv.id));
    for (const z of rea || []) {
      const n = { ...z.naceneni_rea };
      delete n.invoice_id; delete n.invoice_number; delete n.vyfakturovano;
      const hotove = { ...(z.hotove_ukoly || {}) };
      delete hotove["vyuctovani.faktura"];
      await supabase.from("zakazky_prubeh").update({ naceneni_rea: n, hotove_ukoly: hotove, updated_at: new Date().toISOString() }).eq("id", z.id);
    }
    setInvoices(prev => prev.filter(i => i.id !== inv.id));
    setMazani(null);
  };

  const [paidDraft, setPaidDraft] = useState({});
  const [parovani, setParovani] = useState(false); // okno Spárovat platby z výpisu
  const [udajeFirmy, setUdajeFirmy] = useState(false); // okno Údaje firmy na faktuře
  const savePaidAmount = async (id, value) => {
    const paid_amount = Number(value) || 0;
    const prev = invoices.find(i => i.id === id);
    const delta = paid_amount - (Number(prev?.paid_amount) || 0);
    // Při první úhradě rovnou nabídneme dnešní datum jako datum úhrady —
    // uživatel ho pak může v poli "Datum úhrady" ručně opravit.
    const patch = { paid_amount };
    if (paid_amount > 0.01 && !prev?.paid_date) patch.paid_date = new Date().toISOString().slice(0, 10);
    await supabase.from("invoices").update(patch).eq("id", id);
    setInvoices(invoices.map(i => i.id === id ? { ...i, ...patch } : i));
    setPaidDraft(d => { const rest = { ...d }; delete rest[id]; return rest; });
    if (Math.abs(delta) > 0.01) logInvoiceEvent(id, "platba", { amount: delta });
  };

  const savePaidDate = async (id, value) => {
    const paid_date = value || null;
    await supabase.from("invoices").update({ paid_date }).eq("id", id);
    setInvoices(invoices.map(i => i.id === id ? { ...i, paid_date } : i));
  };

  const [remindBusy, setRemindBusy] = useState(null); // `${invoiceId}-${level}`

  // Kdy byla naposledy odeslána která upomínka — pro doporučení dalšího
  // kroku (viz getRecommendedReminder níže). Nahrává se jednou při otevření
  // Fakturace a po každém vygenerování nové upomínky.
  const [reminderLog, setReminderLog] = useState({}); // invoiceId -> {1: dateStr, 2: dateStr, 3: dateStr}
  const loadReminderLog = () => {
    supabase.from("invoice_events").select("invoice_id,type,created_at")
      .in("type", ["upominka_1", "upominka_2", "upominka_3"])
      .then(({ data }) => {
        const map = {};
        (data || []).forEach(ev => {
          const level = ev.type.split("_")[1];
          if (!map[ev.invoice_id]) map[ev.invoice_id] = {};
          const prev = map[ev.invoice_id][level];
          if (!prev || new Date(ev.created_at) > new Date(prev)) map[ev.invoice_id][level] = ev.created_at;
        });
        setReminderLog(map);
      });
  };
  useEffect(loadReminderLog, []);

  // Doporučí, kterou upomínku dál poslat: 1. jakmile je po splatnosti, 2. a
  // 3. až po REMINDER_WAIT_DAYS dnech od té předchozí bez reakce/platby.
  // Vrací null, pokud se nemá nic posílat (buď ještě čeká, nebo už byly
  // odeslány všechny tři).
  const REMINDER_WAIT_DAYS = 7;
  const getRecommendedReminder = (inv, info) => {
    if (!info.isOverdue) return null;
    const log = reminderLog[inv.id] || {};
    const daysSince = (d) => Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
    if (!log[1]) return 1;
    if (!log[2]) return daysSince(log[1]) >= REMINDER_WAIT_DAYS ? 2 : null;
    if (!log[3]) return daysSince(log[2]) >= REMINDER_WAIT_DAYS ? 3 : null;
    return null;
  };

  const handleReminder = async (inv, level) => {
    const key = `${inv.id}-${level}`;
    setRemindBusy(key);
    try {
      const cust = customers.find(c => c.id === inv.customerId);
      await downloadReminderPDF(inv, cust, level);
      await logInvoiceEvent(inv.id, `upominka_${level}`);
      loadReminderLog();
    } catch (e) {
      alert("Nepodařilo se vygenerovat upomínku: " + (e?.message || e));
    } finally {
      setRemindBusy(null);
    }
  };

  // Pohledávky (upomínky) dávají smysl jen u vydaných faktur — přijaté faktury
  // jsou naše závazky vůči dodavatelům, ne peníze, co nám dluží zákazník.
  const unpaidInvoices = invoices
    .filter(inv => (inv.invoice_type || "vydaná") === "vydaná")
    .map(inv => ({ inv, info: getInvoicePaymentInfo(inv) }))
    .filter(({ info }) => !info.isPaid && !info.isCancelled && (info.outstanding > 0.01))
    .sort((a, b) => b.info.daysOverdue - a.info.daysOverdue);
  const overdueTotal = unpaidInvoices.filter(({ info }) => info.isOverdue).reduce((s, { info }) => s + info.outstanding, 0);

  // Totéž pro přijaté faktury — co my dlužíme dodavatelům. Bez upomínek
  // (ty dávají smysl jen směrem k zákazníkovi), ale s možností rovnou
  // zapsat úhradu/datum úhrady přímo v přehledu nezaplacených.
  const unpaidReceivedInvoices = invoices
    .filter(inv => (inv.invoice_type || "vydaná") === "přijatá")
    .map(inv => ({ inv, info: getInvoicePaymentInfo(inv) }))
    .filter(({ info }) => !info.isPaid && !info.isCancelled && (info.outstanding > 0.01))
    .sort((a, b) => b.info.daysOverdue - a.info.daysOverdue);
  const overdueReceivedTotal = unpaidReceivedInvoices.filter(({ info }) => info.isOverdue).reduce((s, { info }) => s + info.outstanding, 0);
  const currentTypeInvoices = invoices.filter(i => (i.invoice_type || "vydaná") === (invTab === "vydané" ? "vydaná" : "přijatá"));

  // Hledání (číslo faktury / zákazník-dodavatel) + filtr podle stavu nad
  // hlavní tabulkou faktur. Souhrnné karty výše se filtrem neřídí, ať
  // zůstanou stabilním přehledem celé záložky.
  const visibleInvoices = currentTypeInvoices.filter(inv => {
    if (invStatusFilter !== "Vše" && inv.status !== invStatusFilter) return false;
    if (invSearch.trim()) {
      const q = invSearch.trim().toLowerCase();
      const cust = customers.find(c => c.id === inv.customerId);
      if (!`${inv.number} ${inv.cislo_ucetni || ""} ${cust?.name || ""}`.toLowerCase().includes(q)) return false;
    }
    return true;
  })
    // vydané: nejvyšší číslo faktury (i od účetní) nahoře, pak čas založení;
    // přijaté (čísla dodavatelů) dál podle data vystavení
    .sort((a, b) => invTab === "vydané"
      ? String(cisloFaktury(b)).localeCompare(String(cisloFaktury(a)), "cs", { numeric: true })
        || String(b.created_at || "").localeCompare(String(a.created_at || ""))
      : String(b.issued || "").localeCompare(String(a.issued || ""))
        || String(b.created_at || "").localeCompare(String(a.created_at || "")));

  return (
    <>
      <div style={S.header}>
        <div>
          <h1 style={S.h1}>Fakturace & účetnictví</h1>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            {["vydané", "přijaté", "fronta"].map(t => (
              <button key={t} onClick={() => setInvTab(t)}
                style={{ ...S.btn(invTab === t ? "#0369a1" : "#e2e8f0"), color: invTab === t ? "#fff" : "#475569", padding: "6px 18px", fontSize: 12, textTransform: "capitalize" }}>
                {t === "vydané" ? "📤 Vydané" : t === "přijaté" ? "📥 Přijaté" : <>🧾 Fronta k přiřazení{pocetFronta > 0 && <span style={{ marginLeft: 6, background: "#dc2626", color: "#fff", borderRadius: 999, padding: "0 7px", fontSize: 11 }}>{pocetFronta}</span>}</>}
              </button>
            ))}
          </div>
        </div>
        <button style={S.btn()} onClick={() => setModal({ type: "newInvoiceFlow" })}>+ Nová faktura</button>
      </div>

      {invTab === "fronta" && (
        <FrontaFaktur contracts={contracts} customers={customers} currentUser={currentUser} onZmenaPoctu={setPocetFronta} />
      )}
      {invTab !== "fronta" && <>

      {/* Souhrn — Zaplaceno/Čeká se vztahují k právě zobrazené záložce (vydané
          nebo přijaté), pohledávky/závazky po splatnosti jsou vidět vždy obě,
          ať uživatel nemusí přepínat záložky kvůli přehledu o dluzích. */}
      <div className="stat-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginBottom: 22 }}>
        {[
          { label: invTab === "vydané" ? "Zaplaceno zákazníky" : "Zaplaceno dodavatelům", value: fmtKc(currentTypeInvoices.filter(i => i.status === "Zaplacena").reduce((s, i) => s + i.amount, 0)), color: "#34d399" },
          { label: "Čeká na platbu", value: fmtKc(currentTypeInvoices.filter(i => i.status === "Čeká").reduce((s, i) => s + i.amount, 0)), color: "#f59e0b" },
          { label: "Pohledávky po splatnosti", value: fmtKc(overdueTotal), color: "#f87171" },
          { label: "Závazky po splatnosti", value: fmtKc(overdueReceivedTotal), color: "#fb923c" },
        ].map(s => (
          <div key={s.label} style={S.statCard(s.color)}><div style={S.statLabel}>{s.label}</div><div style={S.statValue(s.color)}>{s.value}</div></div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap", alignItems: "center" }}>
        <input value={invSearch} onChange={e => setInvSearch(e.target.value)}
          placeholder={invTab === "vydané" ? "Hledat podle čísla nebo zákazníka…" : "Hledat podle čísla nebo dodavatele…"}
          style={{ ...S.select, marginBottom: 0, flex: 1, minWidth: 220, padding: "8px 12px" }} />
        <select value={invStatusFilter} onChange={e => setInvStatusFilter(e.target.value)}
          style={{ ...S.select, marginBottom: 0, width: 160, padding: "8px 12px" }}>
          {["Vše", "Čeká", "Zaplacena", "Po splatnosti", "Storno"].map(s => <option key={s}>{s}</option>)}
        </select>
        {(invSearch || invStatusFilter !== "Vše") && (
          <button onClick={() => { setInvSearch(""); setInvStatusFilter("Vše"); }} style={{ ...S.btnGhost, padding: "8px 14px", fontSize: 12 }}>
            ✕ Zrušit filtr
          </button>
        )}
        <button disabled={exportBusy || visibleInvoices.length === 0} onClick={() => handleExport(visibleInvoices)}
          style={{ ...S.btnGhost, padding: "8px 14px", fontSize: 12 }}>
          {exportBusy ? "…" : "📊 Export do Excelu"}
        </button>
        {invTab === "vydané" && (
          <button disabled={exportBusy || visibleInvoices.length === 0}
            title="Elektronické faktury ISDOC pro účetní program (Pohoda, Money S3, ABRA…) — exportují se zobrazené faktury"
            onClick={async () => {
              const list = visibleInvoices.filter(i => i.status !== "Storno");
              if (!list.length) return;
              setExportBusy(true);
              try { await exportIsdoc(list, customers); } catch (e) { alert("Export ISDOC se nepodařil: " + (e?.message || e)); } finally { setExportBusy(false); }
            }}
            style={{ ...S.btnGhost, padding: "8px 14px", fontSize: 12 }}>
            {exportBusy ? "…" : "🧾 Export pro účetní (ISDOC)"}
          </button>
        )}
        {invTab === "vydané" && (
          <button onClick={() => setParovani(true)} style={{ ...S.btnGhost, padding: "8px 14px", fontSize: 12 }}
            title="Nahraj výpis z banky (GPC nebo CSV) a platby se spárují s fakturami podle VS">🏦 Spárovat platby z výpisu</button>
        )}
        <button onClick={() => setUdajeFirmy(true)} style={{ ...S.btnGhost, padding: "8px 14px", fontSize: 12 }}
          title="Název, sídlo, IČ/DIČ (kontrola podle ARES), kontakty a bankovní účet v hlavičce faktury">🏢 Údaje firmy</button>
        {udajeFirmy && <UdajeFirmy onClose={() => setUdajeFirmy(false)} />}
        {parovani && (
          <ParovaniPlateb invoices={invoices} onClose={() => setParovani(false)}
            onUlozeno={(zmeny) => setInvoices(prev => prev.map(i => { const z = zmeny.find(x => x.id === i.id); return z ? { ...i, ...z.patch } : i; }))} />
        )}
        <span style={{ fontSize: 12, color: "#64748b", marginLeft: "auto" }}>{visibleInvoices.length} z {currentTypeInvoices.length}</span>
      </div>

      <div style={S.card}>
        <table style={S.table}>
          <thead><tr><th style={S.th}><div>Číslo</div><div style={{ borderTop: "1px solid #e2e8f0", marginTop: 4, paddingTop: 4 }}>Zakázka</div></th>{["Částka", "DPH", "Splatnost", "Uhrazeno", "Datum úhrady", "Stav", "", ""].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
          <tbody>
            {visibleInvoices.length === 0 && (
              <tr><td colSpan={9} style={{ ...S.td, textAlign: "center", color: "#64748b", padding: "24px 0" }}>Žádné faktury neodpovídají filtru.</td></tr>
            )}
            {visibleInvoices.map(inv => {
              const cust = customers.find(c => c.id === inv.customerId);
              const linkedContract = inv.contract_id ? contracts.find(c => c.id === inv.contract_id) : null;
              const info = getInvoicePaymentInfo(inv);
              return (
                <tr key={inv.id}>
                  <td style={{ ...S.td, color: "#1e293b", fontWeight: 600 }}>{cisloFaktury(inv)}{inv.cislo_ucetni && <div style={{ fontSize: 11, color: "#94a3b8", fontWeight: 400 }} title="Interní číslo v appce">({inv.number})</div>}<div style={{ fontSize: 11, color: "#64748b", fontWeight: 400 }}>{cust?.name || "—"}</div>
                    <div style={{ borderTop: "1px solid #e2e8f0", marginTop: 4, paddingTop: 4, fontWeight: 400, color: "#475569" }}>{linkedContract ? (linkedContract.code || linkedContract.name) : <span style={{ color: "#cbd5e1" }}>—</span>}</div></td>
                  <td style={{ ...S.td, color: "#1e293b", fontWeight: 700 }}>{fmtKc(inv.amount)}</td>
                  <td style={S.td}>{fmtKc(inv.tax)}</td>
                  <td style={S.td}>
                    {fmtDateCz(inv.due)}
                    {info.isOverdue && <div style={{ color: "#ef4444", fontWeight: 700, fontSize: 11 }}>{info.daysOverdue} dní po splatnosti</div>}
                  </td>
                  <td style={S.td}>
                    <input type="number" style={{ ...S.select, marginBottom: 0, width: 90, padding: "5px 8px", fontSize: 12 }}
                      value={paidDraft[inv.id] ?? inv.paid_amount ?? 0}
                      onChange={e => setPaidDraft(d => ({ ...d, [inv.id]: e.target.value }))}
                      onBlur={e => savePaidAmount(inv.id, e.target.value)} />
                  </td>
                  <td style={S.td}>
                    <input type="date" style={{ ...S.select, marginBottom: 0, width: 130, padding: "5px 8px", fontSize: 12 }}
                      value={inv.paid_date || ""} onChange={e => savePaidDate(inv.id, e.target.value)} />
                  </td>
                  <td style={S.td}><span style={S.tag(INV_COLORS[inv.status])}>{inv.status}</span></td>
                  <td style={S.td}>
                    <select style={{ ...S.select, marginBottom: 0, width: 130, padding: "5px 8px", fontSize: 12 }}
                      value={inv.status} onChange={e => changeStatus(inv.id, e.target.value)}>
                      {["Čeká", "Zaplacena", "Po splatnosti", "Storno"].map(s => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td style={{ ...S.td, display: "flex", gap: 6 }}>
                    <button onClick={() => setModal({ type: "editInvoiceFlow", invoice: inv })}
                      style={{ ...S.btn("#475569"), padding: "5px 12px", fontSize: 12 }}>
                      ✏️ Upravit
                    </button>
                    <button onClick={() => setPreviewInv(inv)}
                      style={{ ...S.btn("#475569"), padding: "5px 12px", fontSize: 12 }}>
                      👁️ Náhled
                    </button>
                    <button disabled={pdfBusyId === inv.id} onClick={() => handlePdf(inv)}
                      style={{ ...S.btn("#475569"), padding: "5px 12px", fontSize: 12 }}>
                      {pdfBusyId === inv.id ? "…" : "📄 PDF"}
                    </button>
                    <button onClick={() => setMazani({ inv, potvrzeni: "", pracuji: false, chyba: null })} title="Smazat fakturu"
                      aria-label={`Smazat fakturu ${inv.number}`}
                      style={{ ...S.btn("#fff"), color: "#b91c1c", border: "1px solid #fecaca", padding: "5px 10px", fontSize: 12 }}>
                      🗑 Smazat
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {mazani && (() => {
        const inv = mazani.inv;
        const cust = customers.find(c => c.id === (inv.customerId ?? inv.customer_id));
        const rada = String(inv.number || "").slice(0, 4);
        const posledni = !invoices.some(i => i.id !== inv.id && String(i.number || "").slice(0, 4) === rada && String(i.number) > String(inv.number));
        const zaplaceno = Number(inv.paid_amount) > 0 || inv.status === "Zaplacena";
        const sedi = mazani.potvrzeni.trim() === String(inv.number);
        return (
          <div role="dialog" aria-modal="true" aria-labelledby="fa-smazat-titulek" style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", zIndex: 10000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
            <div style={{ background: "#fff", borderRadius: 14, padding: 20, width: "100%", maxWidth: 460, boxShadow: "0 20px 50px rgba(0,0,0,.3)", textAlign: "left" }}>
              <div id="fa-smazat-titulek" style={{ fontSize: 18, fontWeight: 800, color: "#991b1b", marginBottom: 8 }}>🗑 Smazat fakturu {inv.number}?</div>
              <div style={{ fontSize: 14, color: "#334155", marginBottom: 10 }}>
                {cust?.name || "—"} · {fmtKc(Math.round(((Number(inv.amount) || 0) + (Number(inv.tax) || 0)) * 100) / 100)} s DPH · vystavena {fmtDateCz(inv.issued)}
              </div>
              <div style={{ fontSize: 13, color: "#475569", background: "#f8fafc", borderRadius: 8, padding: "8px 10px", marginBottom: 10 }}>
                Faktura se smaže natrvalo i s historií (odeslání, platby, upomínky). Nejde to vrátit.
                {!posledni && <div style={{ color: "#b45309", fontWeight: 700, marginTop: 6 }}>⚠ Není to poslední faktura v řadě — v číslování vznikne mezera. Pokud už faktura odešla zákazníkovi, je správnější ji stornovat (stav Storno) nebo vystavit dobropis.</div>}
                {zaplaceno && <div style={{ color: "#b91c1c", fontWeight: 700, marginTop: 6 }}>⚠ Faktura má zapsanou platbu.</div>}
                <div style={{ marginTop: 6 }}>Položky zakázky označené jako vyfakturované zůstanou označené — případně je vrať v zakázce v záložce „K fakturaci“.</div>
              </div>
              <label htmlFor="fa-smazat-cislo" style={{ ...S.label, display: "block" }}>Pro potvrzení přepiš číslo faktury <b>{inv.number}</b></label>
              <input id="fa-smazat-cislo" style={S.input} autoFocus value={mazani.potvrzeni} autoComplete="off"
                onChange={e => setMazani(m => ({ ...m, potvrzeni: e.target.value }))}
                onKeyDown={e => { if (e.key === "Enter" && sedi && !mazani.pracuji) smazatFakturu(); if (e.key === "Escape") setMazani(null); }} />
              {mazani.chyba && <div role="alert" style={{ color: "#b91c1c", fontSize: 13, marginTop: 6 }}>{mazani.chyba}</div>}
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
                <button onClick={() => setMazani(null)} style={{ ...S.btn("#fff"), color: "#334155", border: "1px solid #cbd5e1" }}>Zrušit</button>
                <button disabled={!sedi || mazani.pracuji} onClick={smazatFakturu}
                  style={{ ...S.btn("#dc2626"), opacity: !sedi || mazani.pracuji ? 0.5 : 1, cursor: !sedi || mazani.pracuji ? "not-allowed" : "pointer" }}>
                  {mazani.pracuji ? "Mažu…" : "Smazat fakturu"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Pohledávky — nezaplacené a částečně zaplacené faktury s možností
          stažení upomínky (1.–3.), kterou si uživatel sám pošle mailem. */}
      {unpaidInvoices.length > 0 && (
        <div style={{ ...S.card, marginTop: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>💸 Nezaplacené a částečně zaplacené faktury</div>
          <table style={S.table}>
            <thead><tr>{["Číslo", "Zákazník", "Splatnost (faktura)", "Slíbený příchod (zákazník)", "Dní po splatnosti", "Dluží", ""].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
            <tbody>
              {unpaidInvoices.map(({ inv, info }) => {
                const cust = customers.find(c => c.id === inv.customerId);
                return (
                  <tr key={inv.id}>
                    <td style={{ ...S.td, color: "#1e293b", fontWeight: 600 }}>{cisloFaktury(inv)}{inv.cislo_ucetni && <div style={{ fontSize: 11, color: "#94a3b8", fontWeight: 400 }} title="Interní číslo v appce">({inv.number})</div>}</td>
                    <td style={S.td}>{cust?.name || "—"}</td>
                    <td style={S.td}>{fmtDateCz(inv.due)}</td>
                    <td style={S.td}>
                      {inv.promised_payment_date
                        ? (isPromiseBroken(inv.promised_payment_date)
                          ? <span style={{ color: "#dc2626", fontWeight: 700 }}>
                              ⚠️ {fmtDateCz(inv.promised_payment_date)}
                              <span style={{ display: "block", fontWeight: 400, fontSize: 11 }}>termín proběhl, nezaplaceno</span>
                            </span>
                          : <span style={{ color: "#0369a1", fontWeight: 600 }}>🤝 {fmtDateCz(inv.promised_payment_date)}</span>)
                        : <span style={{ color: "#cbd5e1" }}>—</span>}
                    </td>
                    <td style={{ ...S.td, color: info.isOverdue ? "#ef4444" : "#64748b", fontWeight: info.isOverdue ? 700 : 400 }}>
                      {info.isOverdue ? info.daysOverdue : "—"}
                    </td>
                    <td style={{ ...S.td, color: "#1e293b", fontWeight: 700 }}>
                      {fmtKc(info.outstanding)}{info.isPartial && <span style={{ color: "#64748b", fontWeight: 400, fontSize: 11 }}> (částečně uhrazeno)</span>}
                    </td>
                    <td style={{ ...S.td }}>
                      {(() => {
                        const rec = getRecommendedReminder(inv, info);
                        return (
                          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                            <div style={{ display: "flex", gap: 6 }}>
                              {[1, 2, 3].map(level => {
                                const sentAt = reminderLog[inv.id]?.[level];
                                const isRec = rec === level;
                                return (
                                  <button key={level} disabled={remindBusy === `${inv.id}-${level}`} onClick={() => handleReminder(inv, level)}
                                    title={sentAt ? `Odesláno ${fmtDateCz(sentAt)}` : undefined}
                                    style={{ ...S.btn(isRec ? "#f59e0b" : sentAt ? "#64748b" : "#475569"), padding: "5px 10px", fontSize: 11,
                                      boxShadow: isRec ? "0 0 0 2px #fde68a" : "none" }}>
                                    {remindBusy === `${inv.id}-${level}` ? "…" : `${level}. upomínka${sentAt ? " ✓" : ""}`}
                                  </button>
                                );
                              })}
                            </div>
                            {rec && <span style={{ fontSize: 10, color: "#b45309", fontWeight: 600 }}>→ doporučeno poslat {rec}. upomínku</span>}
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Závazky — nezaplacené a částečně zaplacené přijaté faktury (co my
          dlužíme dodavatelům). Bez upomínek, ale s rovnou editovatelnou
          úhradou a datem úhrady, ať se to nemusí hledat v hlavní tabulce. */}
      {unpaidReceivedInvoices.length > 0 && (
        <div style={{ ...S.card, marginTop: 20 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>📥 Nezaplacené a částečně zaplacené přijaté faktury</div>
          <table style={S.table}>
            <thead><tr>{["Číslo", "Dodavatel", "Splatnost", "Dní po splatnosti", "Uhrazeno", "Datum úhrady", "Dluží"].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
            <tbody>
              {unpaidReceivedInvoices.map(({ inv, info }) => {
                const cust = customers.find(c => c.id === inv.customerId);
                return (
                  <tr key={inv.id}>
                    <td style={{ ...S.td, color: "#1e293b", fontWeight: 600 }}>{cisloFaktury(inv)}{inv.cislo_ucetni && <div style={{ fontSize: 11, color: "#94a3b8", fontWeight: 400 }} title="Interní číslo v appce">({inv.number})</div>}</td>
                    <td style={S.td}>{cust?.name || "—"}</td>
                    <td style={S.td}>{fmtDateCz(inv.due)}</td>
                    <td style={{ ...S.td, color: info.isOverdue ? "#ef4444" : "#64748b", fontWeight: info.isOverdue ? 700 : 400 }}>
                      {info.isOverdue ? info.daysOverdue : "—"}
                    </td>
                    <td style={S.td}>
                      <input type="number" style={{ ...S.select, marginBottom: 0, width: 90, padding: "5px 8px", fontSize: 12 }}
                        value={paidDraft[inv.id] ?? inv.paid_amount ?? 0}
                        onChange={e => setPaidDraft(d => ({ ...d, [inv.id]: e.target.value }))}
                        onBlur={e => savePaidAmount(inv.id, e.target.value)} />
                    </td>
                    <td style={S.td}>
                      <input type="date" style={{ ...S.select, marginBottom: 0, width: 130, padding: "5px 8px", fontSize: 12 }}
                        value={inv.paid_date || ""} onChange={e => savePaidDate(inv.id, e.target.value)} />
                    </td>
                    <td style={{ ...S.td, color: "#1e293b", fontWeight: 700 }}>
                      {fmtKc(info.outstanding)}{info.isPartial && <span style={{ color: "#64748b", fontWeight: 400, fontSize: 11 }}> (částečně uhrazeno)</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      </>}

      {modal?.type === "newInvoiceFlow" && (
        <InvoiceCreateFlow customers={customers} contracts={contracts} costEntries={costEntries}
          defaultConstantSymbol={lastConstantSymbol}
          onSave={saveOrUpdateInvoice} onClose={closeModal} />
      )}

      {modal?.type === "editInvoiceFlow" && (
        <InvoiceCreateFlow customers={customers} contracts={contracts} costEntries={costEntries}
          editInvoice={modal.invoice}
          onInvoiceUpdated={(id, patch) => setInvoices(invoices.map(i => i.id === id ? { ...i, ...patch } : i))}
          onSave={saveOrUpdateInvoice} onClose={closeModal} />
      )}

      {previewInv && (
        <InvoicePreviewModal key={previewInv.id} invoice={previewInv} customer={customers.find(c => c.id === previewInv.customerId)}
          onClose={() => setPreviewInv(null)} />
      )}
    </>
  );
}

// ─── SKLAD ────────────────────────────────────────────────────────────────────

// Zápis skladového pohybu (vč. dopadu na stav zásob a případné nákladové
// položky na zakázku) — sdílená logika mezi okamžitým uložením v komponentě
// Warehouse a offline frontou (viz initOfflineSync níže). Produkt se vždy
// dohledává čerstvě přímo v Supabase, ne ze stavu komponenty, protože
// u zprávy z offline fronty se může spustit až s velkým zpožděním (např.
// druhý den), kdy by lokální stav produktů v prohlížeči už byl zastaralý.
// ─── Neuzavřené dřívější dny (příchod bez odchodu) ───────────────────────────
// Typicky zapomenutý odchod. Před novým příchodem se zaměstnanec zeptá na
// čas odchodu; v Docházce je upozornění s tlačítkem pro doplnění.
const otevreneDny = (attendance, empId, todayStr) => attendance
  .filter(a => String(a.employee_id ?? a.employeeId) === String(empId) && a.date && a.date < todayStr && a.checkin && !a.checkout && typeof a.id === "number")
  .sort((a, b) => b.date.localeCompare(a.date) || String(b.checkin).localeCompare(String(a.checkin)));
const denCz = (d) => new Date(d + "T00:00:00").toLocaleDateString("cs-CZ", { weekday: "short", day: "numeric", month: "numeric", year: "numeric" });
// zeptá se na čas odchodu a uloží ho; null = zrušeno
async function doplnitOdchod(rec) {
  for (;;) {
    const v = window.prompt(`Neuzavřený den ${denCz(rec.date)}: příchod ${String(rec.checkin).slice(0, 5)}, ale chybí odchod.\nZadej čas odchodu (např. 16:30):`, "");
    if (v === null) return null;
    const m = v.trim().replace(/[.,]/, ":").match(/^(\d{1,2}):?(\d{2})$/);
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) { alert("Zadej čas ve tvaru 16:30."); continue; }
    const t = `${m[1].padStart(2, "0")}:${m[2]}`;
    if (t <= String(rec.checkin).slice(0, 5)) { alert("Odchod musí být později než příchod (" + String(rec.checkin).slice(0, 5) + ")."); continue; }
    const { error } = await supabase.from("attendance").update({ checkout: t }).eq("id", rec.id);
    if (error) { alert("Odchod se nepodařilo uložit: " + error.message); return null; }
    return t;
  }
}
// před novým příchodem: projít neuzavřené dny (od nejnovějšího), zrušit = odložit
async function uzavritOtevreneDny(attendance, empId, todayStr, setAttendance) {
  for (const rec of otevreneDny(attendance, empId, todayStr)) {
    const t = await doplnitOdchod(rec);
    if (!t) break;
    setAttendance(prev => prev.map(a => (a.id === rec.id ? { ...a, checkout: t } : a)));
  }
}

async function performWarehouseMovement(row_data) {
  const { entry_date: _datum, ...radek } = row_data; // eslint-disable-line no-unused-vars
  const { data: row, error: insErr } = await supabase.from("warehouse_movements").insert(radek).select().single();
  if (insErr) throw insErr;

  let matchedProduct = false;
  let updatedProduct = null;
  if (["in", "out_contract", "out_vehicle", "out"].includes(row_data.movement_type)) {
    const { data: prod } = await supabase.from("products").select("*").ilike("name", row_data.product_name).maybeSingle();
    if (prod) {
      matchedProduct = true;
      const delta = row_data.movement_type === "in" ? Number(row_data.quantity) : -Number(row_data.quantity);
      const ns = Math.max(0, prod.stock + delta);
      const { error: updErr } = await supabase.from("products").update({ stock: ns }).eq("id", prod.id);
      if (updErr) throw updErr;
      updatedProduct = { id: prod.id, stock: ns };
      if (row_data.movement_type === "out_contract" && row_data.contract_id) {
        const prirazka = await nactiPrirazku();
        const { error: costErr } = await supabase.from("contract_cost_entries").insert({
          contract_id: row_data.contract_id,
          cost_type: "materiál",
          is_extra: false,
          date: row_data.entry_date || fmt(new Date()),
          description: `Materiál – ${row_data.product_name}`,
          quantity: Number(row_data.quantity),
          unit: row_data.unit,
          unit_price_cost: Number(prod?.price || 0),
          unit_price_client: prodejniCena(prod, prod?.price, prirazka),
        });
        // Tenhle zápis živí náklady/marži zakázky — pokud selže, výdej
        // materiálu by se jinak tvářil jako v pořádku, ale zakázka by
        // "ztratila" náklad na materiál. Proto se chyba nepolyká.
        if (costErr) throw costErr;
      }
    }
  } else {
    matchedProduct = true; // transfer/transfer_vh sklad stav nemění, nekontroluje se
  }
  return { row, matchedProduct, updatedProduct };
}

// Pohyb s místem skladu (Hlavní sklad / auta): naskladnění, výdej (i na
// zakázku) přes skladovy_pohyb, přesuny mezi místy přes presun_zasob.
// p = { typ, product_id, z, do, mnozstvi, contract_id, datum, poznamka }
async function performWarehouseMovementMisto(p) {
  const presun = ["out_vehicle", "transfer", "transfer_vh"].includes(p.typ);
  const { data: id, error } = presun
    ? await supabase.rpc("presun_zasob", { p_product_id: p.product_id, p_z: p.z, p_do: p.do, p_mnozstvi: p.mnozstvi, p_poznamka: p.poznamka || null })
    : await supabase.rpc("skladovy_pohyb", { p_product_id: p.product_id, p_typ: p.typ, p_misto: p.typ === "in" ? p.do : p.z, p_mnozstvi: p.mnozstvi,
      p_contract_id: p.contract_id || null, p_datum: p.datum || null, p_poznamka: p.poznamka || null });
  if (error) throw error;
  const { data: row } = await supabase.from("warehouse_movements").select("*").eq("id", id).maybeSingle();
  return { row };
}

function Warehouse({ products, setProducts, contracts, currentUser }) {
  const isAdmin = currentUser?.role === "admin";
  const [newP, setNewP] = useState({ name: "", sku: "", category: "", price: "", price_sell: "", prirazka_pct: "", stock: "", minStock: "", unit: "ks", emas_code: "", image_url: "" });
  const [editP, setEditP] = useState(null);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [movements, setMovements] = useState([]);
  const [loadingMov, setLoadingMov] = useState(true);
  const [whTab, setWhTab] = useState("stock");
  const [newMov, setNewMov] = useState({ product_name: "", quantity: "", unit: "ks", movement_type: "in", contract_id: "", vehicle: "", from_location: "Sklad", to_location: "", note: "", z: "", do: "" });
  const [mistaSkladu, setMistaSkladu] = useState([]);
  const hlavniMisto = mistaSkladu.find(m => m.hlavni);
  // výchozí místa podle typu pohybu (odkud / kam)
  const vychoziMista = (typ) => {
    const hl = String(hlavniMisto?.id || ""), auto = String(mistaSkladu.find(m => m.typ === "auto")?.id || "");
    if (typ === "in") return { z: "", do: hl };
    if (typ === "transfer") return { z: auto, do: hl };
    if (typ === "out_vehicle" || typ === "transfer_vh") return { z: hl, do: auto };
    return { z: hl, do: "" };
  };
  const [movSuggestions, setMovSuggestions] = useState([]);

  // Hledání + řazení ve Skladových zásobách — u širšího sortimentu (elektro
  // materiál, desítky až stovky položek) bylo bez hledání těžké najít
  // konkrétní produkt jinak než scrollováním celé tabulky.
  const [stockSearch, setStockSearch] = useState("");
  const [stockSort, setStockSort] = useState("name");
  const visibleProducts = products
    .filter(p => !stockSearch || `${p.name} ${p.sku || ""} ${p.category || ""}`.toLowerCase().includes(stockSearch.toLowerCase()))
    .slice()
    .sort((a, b) => {
      if (stockSort === "stock_asc") return (a.stock || 0) - (b.stock || 0);
      if (stockSort === "stock_desc") return (b.stock || 0) - (a.stock || 0);
      if (stockSort === "low_first") {
        const aLow = a.stock <= (a.minStock || a.min_stock || 0) ? 0 : 1;
        const bLow = b.stock <= (b.minStock || b.min_stock || 0) ? 0 : 1;
        return aLow - bLow || (a.name || "").localeCompare(b.name || "");
      }
      return (a.name || "").localeCompare(b.name || "");
    });

  useEffect(() => {
    supabase.from("warehouse_movements").select("*").order("created_at", { ascending: false }).limit(100)
      .then(({ data }) => { setMovements(data || []); setLoadingMov(false); });
    supabase.from("sklad_mista").select("*").eq("aktivni", true).order("hlavni", { ascending: false }).order("nazev")
      .then(({ data }) => {
        const m = data || [];
        setMistaSkladu(m);
        setNewMov(n => (n.z || n.do ? n : { ...n, do: String(m.find(x => x.hlavni)?.id || "") }));
      });
    // Produkty načíst znovu při každém otevření Skladu — mohly přibýt jinde
    // (fronta faktur, jiný uživatel) od doby, kdy se appka načetla.
    supabase.from("products").select("*").order("id")
      .then(({ data, error }) => { if (!error && data) setProducts(data.map(x => ({ ...x, minStock: x.min_stock }))); });
    // setProducts je setter z App — stačí jednou při otevření
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Čísla z formuláře: „1 250,50 Kč“ → 1250.5 (Number() dal u čárky/mezery NaN
  // a nákupní cena se pak uložila prázdná). Neplatné → null a formulář upozorní.
  const cisloZPole = (v) => {
    const t = String(v ?? "").replace(/kč/gi, "").replace(/[\s\u00a0]/g, "").replace(",", ".");
    if (t === "") return 0;
    const x = Number(t);
    return Number.isFinite(x) ? x : null;
  };
  const neplatnaCisla = (o, pole) => pole.filter(([, k]) => cisloZPole(o[k]) === null).map(([l]) => l);
  // Přirážka položky: prázdná = výchozí přirážka firmy (null); vyplněná → prodejní cena = nákup + přirážka
  const prirazkaZPole = (v) => (String(v ?? "").trim() === "" ? null : cisloZPole(v));
  const cenyZPrirazky = (o) => {
    const pct = prirazkaZPole(o.prirazka_pct);
    const nakup = cisloZPole(o.price);
    return { prirazka_pct: pct, price: nakup, price_sell: pct != null && nakup > 0 ? Math.round(nakup * (1 + pct / 100) * 100) / 100 : cisloZPole(o.price_sell) };
  };

  const save = async () => {
    if (!newP.name) return;
    const spatne = neplatnaCisla(newP, [["Cena nákupní", "price"], ["Cena prodejní", "price_sell"], ["Přirážka", "prirazka_pct"], ["Počet na skladě", "stock"], ["Minimální stav", "minStock"]]);
    if (spatne.length) { alert("Zkontroluj čísla: " + spatne.join(", ") + " (např. 1250 nebo 1250,50)."); return; }
    const emasImg = newP.image_url || (newP.emas_code ? `https://www.emas.cz/media/cache/product_image/img/product/${newP.emas_code}.jpg` : "");
    const { data: row, error } = await supabase.from("products").insert({
      name: newP.name, sku: newP.sku, category: newP.category,
      ...cenyZPrirazky(newP),
      stock: cisloZPole(newP.stock), min_stock: cisloZPole(newP.minStock),
      unit: newP.unit, emas_code: newP.emas_code, image_url: emasImg || "",
    }).select().single();
    if (error) { alert("Produkt se nepodařilo uložit: " + error.message); return; }
    if (row) setProducts([...products, { ...row, minStock: row.min_stock }]);
    setNewP({ name: "", sku: "", category: "", price: "", price_sell: "", prirazka_pct: "", stock: "", minStock: "", unit: "ks", emas_code: "", image_url: "" });
    setShowAddProduct(false);
  };

  const saveEdit = async () => {
    if (!editP) return;
    const emasImg = editP.image_url || (editP.emas_code ? `https://www.emas.cz/media/cache/product_image/img/product/${editP.emas_code}.jpg` : "");
    const spatne = neplatnaCisla(editP, [["Cena nákupní", "price"], ["Cena prodejní", "price_sell"], ["Přirážka", "prirazka_pct"], ["Skladem", "stock"]]);
    if (spatne.length) { alert("Zkontroluj čísla: " + spatne.join(", ") + " (např. 1250 nebo 1250,50)."); return; }
    const upd = {
      name: editP.name, sku: editP.sku, category: editP.category,
      ...cenyZPrirazky(editP),
      stock: cisloZPole(editP.stock), min_stock: cisloZPole(editP.min_stock ?? editP.minStock) ?? 0,
      unit: editP.unit, emas_code: editP.emas_code || "", image_url: emasImg || editP.image_url || "",
    };
    const { error } = await supabase.from("products").update(upd).eq("id", editP.id);
    if (error) { alert("Úpravu produktu se nepodařilo uložit: " + error.message); return; }
    setProducts(products.map(p => p.id === editP.id ? { ...p, ...upd, minStock: upd.min_stock } : p));
    setEditP(null);
  };

  const adjustStock = async (id, delta) => {
    const prod = products.find(p => p.id === id);
    if (!prod) return;
    const newStock = Math.max(0, prod.stock + delta);
    const { error } = await supabase.from("products").update({ stock: newStock }).eq("id", id);
    if (error) { alert("Stav skladu se nepodařilo upravit: " + error.message); return; }
    setProducts(products.map(p => p.id === id ? { ...p, stock: newStock } : p));
  };

  const MOVE_TYPES = [
    { value: "in",             label: "📥 Naskladnění", from: "Dodavatel", to: "Sklad" },
    { value: "out_contract",   label: "📦 Výdej na zakázku", from: "Sklad", to: "Zakázka" },
    { value: "transfer_vh",    label: "🚗 Naložit do auta (sklad → auto)", from: "Sklad", to: "Auto" },
    { value: "transfer",       label: "🔄 Vrátit z auta (auto → sklad)", from: "Auto", to: "Sklad" },
    { value: "out",            label: "📤 Výdej obecný", from: "Sklad", to: "" },
  ];

  const saveMovement = async () => {
    if (!newMov.product_name || !newMov.quantity) return;
    const movType = MOVE_TYPES.find(t => t.value === newMov.movement_type);
    // Položka ze skladu + místa → pohyb se zapíše na konkrétní místo (sklad / auto)
    const prod = products.find(p => p.name.toLowerCase() === newMov.product_name.trim().toLowerCase());
    if (prod && mistaSkladu.length) {
      const typ = newMov.movement_type, q = Number(String(newMov.quantity).replace(",", "."));
      const presun = ["out_vehicle", "transfer", "transfer_vh"].includes(typ);
      if (!q || q <= 0) { alert("Zadej množství větší než 0."); return; }
      if ((typ !== "in" && !newMov.z) || ((typ === "in" || presun) && !newMov.do)) { alert("Vyber místo (odkud / kam)."); return; }
      if (presun && newMov.z === newMov.do) { alert("Odkud a kam musí být různá místa."); return; }
      if (typ === "out_contract" && !newMov.contract_id) { alert("Vyber zakázku."); return; }
      const payload = { typ, product_id: prod.id, z: Number(newMov.z) || null, do: Number(newMov.do) || null, mnozstvi: q,
        contract_id: Number(newMov.contract_id) || null, datum: fmt(new Date()), poznamka: newMov.note || null };
      let res;
      try {
        res = await tryOrQueue("warehouse_movement_misto", `Skladový pohyb – ${prod.name} (${q} ${prod.unit || newMov.unit})`, payload, performWarehouseMovementMisto);
      } catch (e) {
        alert("Skladový pohyb se nepodařilo uložit: " + (e?.message || e || "neznámá chyba"));
        return;
      }
      if (res.queued) alert("Bez signálu — pohyb je uložený v telefonu a odešle se automaticky, jakmile appka bude zase online.");
      else {
        if (res.result?.row) setMovements(ms => [res.result.row, ...ms]);
        const { data } = await supabase.from("products").select("*").order("id");
        if (data) setProducts(data.map(x => ({ ...x, minStock: x.min_stock })));
      }
      setNewMov({ product_name: "", quantity: "", unit: "ks", movement_type: typ, contract_id: "", vehicle: "", from_location: "Sklad", to_location: "", note: "", z: newMov.z, do: newMov.do });
      return;
    }
    const row_data = {
      product_name: newMov.product_name,
      quantity: Number(newMov.quantity),
      unit: newMov.unit,
      movement_type: newMov.movement_type,
      from_location: newMov.from_location || movType?.from || "Sklad",
      to_location: newMov.to_location || movType?.to || "",
      contract_id: Number(newMov.contract_id) || null,
      vehicle: newMov.vehicle,
      note: newMov.note,
      created_by: currentUser?.name || "?",
      entry_date: fmt(new Date()), // datum pro případnou nákladovou položku – zachytí se hned při odeslání, ne až při pozdějším odeslání z offline fronty
    };
    // Lehká pojistka proti nechtěně dvakrát zapsanému stejnému materiálu
    // (dvojklik na Uložit, nebo že technik zapomene, že to už ráno zapsal) —
    // appka jen upozorní a nechá rozhodnutí na uživateli, nic sama neblokuje
    // ani automaticky nemaže.
    const todayStr = fmt(new Date());
    const possibleDup = movements.find(m =>
      (m.product_name || "").toLowerCase() === newMov.product_name.toLowerCase() &&
      Number(m.quantity) === Number(newMov.quantity) &&
      m.movement_type === newMov.movement_type &&
      m.created_at && m.created_at.slice(0, 10) === todayStr
    );
    if (possibleDup) {
      const t = new Date(possibleDup.created_at);
      const timeStr = `${pad(t.getHours())}:${pad(t.getMinutes())}`;
      if (!confirm(`Pozor: dnes v ${timeStr} už byl zapsaný stejný pohyb (${newMov.product_name}, ${newMov.quantity} ${newMov.unit}, ${movType?.label || newMov.movement_type}). Nejde o omylem duplicitní zápis? Klikni OK pro zapsání i tohoto pohybu, nebo Zrušit pro storno.`)) {
        return;
      }
    }
    // Technik často zapisuje výdej materiálu přímo na place bez signálu —
    // proto se pohyb (vč. dopadu na stav skladu a nákladovou položku
    // zakázky) posílá přes offline frontu: bez signálu se bezpečně uloží
    // do telefonu a odešle se automaticky, jakmile appka zase naskočí
    // online, místo aby se ztratil nebo appka spadla na chybě.
    let res;
    try {
      res = await tryOrQueue(
        "warehouse_movement",
        `Skladový pohyb – ${newMov.product_name} (${newMov.quantity} ${newMov.unit})`,
        row_data,
        performWarehouseMovement
      );
    } catch (e) {
      alert("Skladový pohyb se nepodařilo uložit: " + (e?.message || e || "neznámá chyba"));
      return;
    }
    if (res.queued) {
      alert("Bez signálu — pohyb je uložený v telefonu a odešle se automaticky, jakmile appka bude zase online.");
    } else if (res.result) {
      const { row, matchedProduct, updatedProduct } = res.result;
      if (row) setMovements([row, ...movements]);
      if (updatedProduct) setProducts(products.map(p => p.id === updatedProduct.id ? { ...p, stock: updatedProduct.stock } : p));
      // Pohyb se dřív při neshodě názvu produktu (překlep, jiné velikosti
      // písmen apod.) tiše zapsal jen do historie pohybů, ale stav skladu se
      // nezměnil — bez jakéhokoliv upozornění. Appka po uložení pohybu,
      // který má stav skladu ovlivnit, zkontroluje, jestli se produkt podle
      // názvu skutečně našel, a pokud ne, jasně na to upozorní.
      if (!matchedProduct) {
        alert(`Pozor: produkt „${newMov.product_name}" nebyl nalezen ve skladových zásobách (přesná shoda názvu). Pohyb se zapsal do historie, ale stav skladu se NEZMĚNIL — zkontroluj přesný název produktu nebo ho případně nejdřív zaveď v záložce „Skladové zásoby".`);
      }
    }
    setNewMov({ product_name: "", quantity: "", unit: "ks", movement_type: "in", contract_id: "", vehicle: "", from_location: "Sklad", to_location: "", note: "" });
  };

  // Pohyby z historie, jejichž produkt dnes v evidenci nesedí přesně na
  // žádný existující produkt — typicky staré neshody, které dřív appka
  // řešila tiše. Zobrazí se jako varovný přehled v záložce Pohyby.
  const unmatchedMovements = movements.filter(m =>
    ["in", "out_contract", "out_vehicle", "out"].includes(m.movement_type) &&
    !products.some(p => p.name.toLowerCase() === (m.product_name || "").toLowerCase())
  );

  const MOV_COLORS = { korekce: "#a35a00", in: "#34d399", out: "#f87171", out_contract: "#f87171", out_vehicle: "#f59e0b", transfer: "#0369a1", transfer_vh: "#a78bfa" };
  const MOV_LABELS = { out_vehicle: "🚗 Výdej na auto", korekce: "🧮 Staré zásoby (korekce)", ...Object.fromEntries(MOVE_TYPES.map(t => [t.value, t.label])) };

  return (
    <>
      <div style={S.header}><h1 style={S.h1}>Sklad & zboží</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={{ ...S.btn(whTab === "stock" ? "#0369a1" : "#64748b"), padding: "7px 16px" }} onClick={() => setWhTab("stock")}>📦 Skladové zásoby</button>
          <button style={{ ...S.btn(whTab === "movements" ? "#0369a1" : "#64748b"), padding: "7px 16px" }} onClick={() => setWhTab("movements")}>🔄 Pohyby</button>
          <button style={{ ...S.btn(whTab === "vehicles" ? "#0369a1" : "#64748b"), padding: "7px 16px" }} onClick={() => setWhTab("vehicles")}>🚚 Zásoby po místech</button>
          <button style={S.btn()} onClick={() => setShowAddProduct(true)}>+ Přidat produkt</button>
        </div>
      </div>

      {whTab === "stock" && (
        <>
          <div className="stat-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginBottom: 22 }}>
            {[
              { label: "Produktů celkem", value: products.length, color: "#0369a1" },
              { label: "Nízký stav", value: products.filter(p => p.stock <= p.minStock).length, color: "#f87171" },
              { label: "Hodnota skladu", value: fmtKc(products.reduce((s, p) => s + p.price * p.stock, 0)), color: "#34d399" },
            ].map(s => (
              <div key={s.label} style={S.statCard(s.color)}><div style={S.statLabel}>{s.label}</div><div style={S.statValue(s.color)}>{s.value}</div></div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
            <input style={{ ...S.input, marginBottom: 0, maxWidth: 260 }} placeholder="🔍 Hledat produkt, SKU, kategorii…" value={stockSearch} onChange={e => setStockSearch(e.target.value)} />
            <select style={{ ...S.select, marginBottom: 0, maxWidth: 200 }} value={stockSort} onChange={e => setStockSort(e.target.value)}>
              <option value="name">Řadit: podle názvu</option>
              <option value="low_first">Řadit: nízký stav první</option>
              <option value="stock_asc">Řadit: nejméně skladem</option>
              <option value="stock_desc">Řadit: nejvíc skladem</option>
            </select>
            {stockSearch && <button style={S.btnGhost} onClick={() => setStockSearch("")}>✕ Zrušit hledání</button>}
          </div>
          <div style={S.card}>
            <table style={S.table}>
              <thead><tr>{["", "Produkt", "SKU", "Kat.", "Nákupní", "Přirážka", "Prodejní", "Skladem", "Min.", ""].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
              <tbody>
                {visibleProducts.length === 0 && (
                  <tr><td colSpan={10} style={{ ...S.td, textAlign: "center", color: "#64748b" }}>Žádný produkt neodpovídá hledání.</td></tr>
                )}
                {visibleProducts.map(p => {
                  const low = p.stock <= (p.minStock || p.min_stock || 0);
                  const img = p.image_url || (p.emas_code ? `https://www.emas.cz/media/cache/product_image/img/product/${p.emas_code}.jpg` : null);
                  return (
                    <tr key={p.id}>
                      <td style={{ ...S.td, width: 44 }}>
                        <div style={{ width: 36, height: 36, background: "#f1f5f9", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, position: "relative", overflow: "hidden", border: "1px solid #e2e8f0", flexShrink: 0 }}>
                        📦
                        {img && <img src={img} alt="" onError={e => e.target.remove()} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", borderRadius: 6, background: "#fff" }} />}
                      </div>
                      </td>
                      <td style={{ ...S.td, fontWeight: 600, color: "#1A1A1A" }}>{p.name}</td>
                      <td style={{ ...S.td, fontSize: 12, color: "#475569" }}>{p.sku}</td>
                      <td style={{ ...S.td, fontSize: 12, color: "#475569" }}>{p.category}</td>
                      <td style={S.td}>{fmtKc(p.price)}</td>
                      <td style={{ ...S.td, fontSize: 12, color: p.prirazka_pct != null ? "#0369a1" : "#94a3b8", fontWeight: p.prirazka_pct != null ? 700 : 400 }}>{p.prirazka_pct != null ? `+${String(p.prirazka_pct).replace(".", ",")} %` : "výchozí"}</td>
                      <td style={{ ...S.td, color: "#F5821F", fontWeight: 600 }}>{p.price_sell ? fmtKc(p.price_sell) : "—"}</td>
                      <td style={S.td}><span style={{ ...S.tag(low ? "#ef4444" : "#16a34a"), fontWeight: 700 }}>{p.stock} {p.unit}</span></td>
                      <td style={{ ...S.td, fontSize: 12, color: "#64748b" }}>{p.minStock || p.min_stock || 0} {p.unit}</td>
                      <td style={S.td}>
                        <div style={{ display: "flex", gap: 4 }}>
                          <button style={{ ...S.btn("#16a34a"), padding: "4px 10px", fontSize: 13 }} onClick={() => adjustStock(p.id, 1)}>+</button>
                          <button style={{ ...S.btn("#ef4444"), padding: "4px 10px", fontSize: 13 }} onClick={() => adjustStock(p.id, -1)}>−</button>
                          {isAdmin && <button style={{ ...S.btnGhost, padding: "4px 10px", fontSize: 12 }} onClick={() => setEditP({ ...p, minStock: p.min_stock || p.minStock || 0 })}>✏️</button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {whTab === "movements" && (
        <>
          {/* Formulář pohybu */}
          <div style={{ ...S.card, marginBottom: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#475569", letterSpacing: 1, marginBottom: 14 }}>NOVÝ POHYB</div>
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 2fr", gap: 10, marginBottom: 10 }}>
              <div>
                <label style={S.label}>Typ pohybu</label>
                <select style={{ ...S.select, marginBottom: 0 }} value={newMov.movement_type}
                  onChange={e => {
                    const t = MOVE_TYPES.find(x => x.value === e.target.value);
                    setNewMov({ ...newMov, movement_type: e.target.value, from_location: t?.from || "Sklad", to_location: t?.to || "", ...vychoziMista(e.target.value) });
                  }}>
                  {MOVE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div>
                <label style={S.label}>Produkt</label>
                <div style={{ position: "relative" }}>
                  <input style={{ ...S.input, marginBottom: 0 }} placeholder="Název produktu..."
                    value={newMov.product_name}
                    onChange={e => {
                      const v = e.target.value;
                      setNewMov({ ...newMov, product_name: v });
                      setMovSuggestions(v.length > 0 ? products.filter(p => p.name.toLowerCase().includes(v.toLowerCase())).slice(0, 6) : []);
                    }} />
                  {movSuggestions.length > 0 && (
                    <div style={{ position: "absolute", zIndex: 99, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 8, width: "100%", top: "100%", boxShadow: "0 4px 16px #0000001a" }}>
                      {movSuggestions.map(p => {
                        const img = p.image_url || (p.emas_code ? `https://www.emas.cz/media/cache/product_image/img/product/${p.emas_code}.jpg` : null);
                        return (
                          <div key={p.id} style={{ padding: "8px 12px", cursor: "pointer", fontSize: 13, display: "flex", alignItems: "center", gap: 8, borderBottom: "1px solid #f1f5f9" }}
                            onClick={() => { setNewMov({ ...newMov, product_name: p.name, unit: p.unit }); setMovSuggestions([]); }}>
                            <span style={{ fontSize: 15, flexShrink: 0, position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28 }}>
                                      📦
                                      {img && <img src={img} alt="" onError={e => e.target.remove()} style={{ position: "absolute", inset: 0, width: 28, height: 28, objectFit: "contain", background: "#fff", borderRadius: 4 }} />}
                                    </span>
                            <span style={{ color: "#1A1A1A", fontWeight: 500 }}>{p.name}</span>
                            <span style={{ color: "#475569", fontSize: 11, marginLeft: "auto" }}>{p.stock} {p.unit}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
              <div>
                <label style={S.label}>Množství</label>
                <div style={{ display: "flex", gap: 4 }}>
                  <input style={{ ...S.input, marginBottom: 0, flex: 1 }} type="number" value={newMov.quantity} onChange={e => setNewMov({ ...newMov, quantity: e.target.value })} />
                  <select style={{ ...S.select, marginBottom: 0, width: 70 }} value={newMov.unit} onChange={e => setNewMov({ ...newMov, unit: e.target.value })}>
                    {["ks", "m", "m²", "kg", "l", "bal"].map(u => <option key={u}>{u}</option>)}
                  </select>
                </div>
              </div>
              <div>
                {(newMov.movement_type === "out_contract") && (
                  <>
                    <label style={S.label}>Zakázka</label>
                    <select style={{ ...S.select, marginBottom: 0 }} value={newMov.contract_id} onChange={e => setNewMov({ ...newMov, contract_id: e.target.value })}>
                      <option value="">— vyberte —</option>
                      {(contracts || []).filter(c => !c.archived).map(c => <option key={c.id} value={c.id}>{c.code ? `${c.code} · ` : ""}{c.name}</option>)}
                    </select>
                  </>
                )}
                {(newMov.movement_type !== "out_contract") && (
                  <>
                    <label style={S.label}>Poznámka</label>
                    <input style={{ ...S.input, marginBottom: 0 }} value={newMov.note} onChange={e => setNewMov({ ...newMov, note: e.target.value })} />
                  </>
                )}
              </div>
            </div>
            {mistaSkladu.length > 0 && (() => {
              const prod = products.find(p => p.name.toLowerCase() === newMov.product_name.trim().toLowerCase());
              const t = newMov.movement_type;
              const vyber = (klic, label, filtr) => (
                <div>
                  <label style={S.label}>{label}</label>
                  <select style={{ ...S.select, marginBottom: 0 }} value={newMov[klic]} onChange={e => setNewMov({ ...newMov, [klic]: e.target.value })}>
                    <option value="">— vyber —</option>
                    {mistaSkladu.filter(filtr).map(m => <option key={m.id} value={m.id}>{m.typ === "auto" ? "🚚" : "📦"} {m.nazev}</option>)}
                  </select>
                </div>
              );
              return (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10, marginBottom: 10 }}>
                  {t !== "in" && vyber("z", "Odkud", m => t === "transfer" ? m.typ === "auto" : t === "transfer_vh" || t === "out_vehicle" ? m.typ !== "auto" : true)}
                  {(t === "in" || ["out_vehicle", "transfer", "transfer_vh"].includes(t)) && vyber("do", "Kam", m => t === "transfer" ? m.typ !== "auto" : t === "in" ? true : m.typ === "auto")}
                  {!prod && newMov.product_name && <div style={{ alignSelf: "end", fontSize: 12, color: "#b45309" }}>Položka není ve skladu — pohyb se zapíše jen do historie (stav ani místa se nezmění).</div>}
                </div>
              );
            })()}
            <button style={{ ...S.btn(), padding: "9px 24px", fontWeight: 700 }} onClick={saveMovement}>✅ Zaznamenat pohyb</button>
          </div>

          {unmatchedMovements.length > 0 && (
            <div style={{ ...S.card, marginBottom: 16, background: "#fffbeb", border: "1px solid #fcd34d" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#92400e", marginBottom: 6 }}>⚠️ Pohyby s neshodou názvu produktu ({unmatchedMovements.length})</div>
              <div style={{ fontSize: 12, color: "#78350f", marginBottom: 8 }}>
                Tyto pohyby se zapsaly do historie, ale stav skladu u nich nebyl ovlivněn, protože se název produktu přesně neshodoval s žádnou položkou v seznamu zásob. Zkontroluj názvy a případně produkt zaveď nebo pohyb oprav.
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {[...new Set(unmatchedMovements.map(m => m.product_name))].map(name => (
                  <span key={name} style={S.tag("#f59e0b")}>{name}</span>
                ))}
              </div>
            </div>
          )}

          {/* Seznam pohybů */}
          <div style={S.card}>
            <table style={S.table}>
              <thead><tr>{["Čas", "Typ", "Produkt", "Množství", "Z → Do", "Zakázka / Auto", "Kdo"].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
              <tbody>
                {movements.map(m => {
                  const contr = (contracts || []).find(c => c.id === m.contract_id);
                  return (
                    <tr key={m.id}>
                      <td style={{ ...S.td, fontSize: 11, color: "#475569" }}>{new Date(m.created_at).toLocaleString("cs", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
                      <td style={S.td}><span style={S.tag(MOV_COLORS[m.movement_type] || "#475569")}>{MOV_LABELS[m.movement_type] || m.movement_type}</span></td>
                      <td style={{ ...S.td, color: "#1A1A1A", fontWeight: 600 }}>{m.product_name}</td>
                      <td style={{ ...S.td, fontWeight: 700, color: m.movement_type === "in" ? "#34d399" : "#f87171" }}>{m.movement_type === "in" ? "+" : "−"}{m.quantity} {m.unit}</td>
                      <td style={{ ...S.td, fontSize: 11 }}>{m.from_location} → {m.to_location}</td>
                      <td style={S.td}>{contr ? <span style={S.tag("#34d399")}>🔧 {contr.name}</span> : m.vehicle ? <span style={S.tag("#f59e0b")}>🚗 {m.vehicle}</span> : m.note || "—"}</td>
                      <td style={{ ...S.td, fontSize: 11, color: "#0369a1" }}>{m.created_by}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {movements.length === 0 && !loadingMov && <Empty />}
          </div>
        </>
      )}

      {whTab === "vehicles" && (
        <ZasobyMist products={products} onZmena={async () => {
          const { data } = await supabase.from("products").select("*").order("id");
          if (data) setProducts(data.map(x => ({ ...x, minStock: x.min_stock })));
        }} />
      )}

      {showAddProduct && (
        <div style={S.modal}><div style={S.modalBox}>
          <ModalHeader title="Nový produkt" onClose={() => setShowAddProduct(false)} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {[["Název", "name"], ["SKU kód", "sku"], ["Kategorie", "category"], ["Jednotka", "unit"], ["Cena nákupní (Kč)", "price"], ["Přirážka (%) — prázdné = výchozí", "prirazka_pct"], ["Cena prodejní (Kč) — z přirážky, když je vyplněná", "price_sell"], ["Počet na skladě", "stock"], ["Minimální stav", "minStock"]].map(([l, k]) => (
              <div key={k}><label style={S.label}>{l}</label><input style={S.input} value={newP[k]} onChange={e => setNewP({ ...newP, [k]: e.target.value })} /></div>
            ))}
          </div>
          <div style={{ marginTop: 8, padding: "10px 12px", background: "#eff6ff", borderRadius: 8, border: "1px solid #bfdbfe" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#0369a1", marginBottom: 6 }}>🖼 Obrázek produktu</div>
            <label style={S.label}>Kód produktu z emas.cz (číslo)</label>
            <input style={S.input} value={newP.emas_code} onChange={e => setNewP({ ...newP, emas_code: e.target.value })} placeholder="např. 12345" />
            <label style={S.label}>Nebo přímý URL obrázku</label>
            <input style={S.input} value={newP.image_url} onChange={e => setNewP({ ...newP, image_url: e.target.value })} placeholder="https://..." />
            {(newP.emas_code || newP.image_url) && (
              <img src={newP.emas_code ? `https://www.emas.cz/media/cache/product_image/img/product/${newP.emas_code}.jpg` : newP.image_url}
                alt="" onError={e => e.target.style.display="none"}
                style={{ width: 80, height: 80, objectFit: "contain", marginTop: 8, borderRadius: 8, border: "1px solid #e2e8f0" }} />
            )}
          </div>
          <ModalActions onSave={save} onClose={() => setShowAddProduct(false)} />
        </div></div>
      )}

      {/* Admin edit modal */}
      {editP && isAdmin && (
        <div style={S.modal}><div style={S.modalBox}>
          <ModalHeader title="Upravit produkt" onClose={() => setEditP(null)} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {[["Název", "name"], ["SKU kód", "sku"], ["Kategorie", "category"], ["Jednotka", "unit"], ["Cena nákupní (Kč)", "price"], ["Přirážka (%) — prázdné = výchozí", "prirazka_pct"], ["Cena prodejní (Kč) — z přirážky, když je vyplněná", "price_sell"], ["Skladem", "stock"], ["Minimální stav", "min_stock"]].map(([l, k]) => (
              <div key={k}><label style={S.label}>{l}</label><input style={S.input} value={editP[k] ?? ""} onChange={e => setEditP({ ...editP, [k]: e.target.value })} /></div>
            ))}
          </div>
          <div style={{ marginTop: 8, padding: "10px 12px", background: "#eff6ff", borderRadius: 8, border: "1px solid #bfdbfe" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#0369a1", marginBottom: 6 }}>🖼 Obrázek produktu</div>
            <label style={S.label}>Kód emas.cz</label>
            <input style={S.input} value={editP.emas_code || ""} onChange={e => setEditP({ ...editP, emas_code: e.target.value })} placeholder="12345" />
            <label style={S.label}>URL obrázku</label>
            <input style={S.input} value={editP.image_url || ""} onChange={e => setEditP({ ...editP, image_url: e.target.value })} placeholder="https://..." />
            {(editP.emas_code || editP.image_url) && (
              <img src={editP.emas_code ? `https://www.emas.cz/media/cache/product_image/img/product/${editP.emas_code}.jpg` : editP.image_url}
                alt="" onError={e => e.target.style.display="none"}
                style={{ width: 80, height: 80, objectFit: "contain", marginTop: 8, borderRadius: 8, border: "1px solid #e2e8f0" }} />
            )}
          </div>
          <ModalActions onSave={saveEdit} onClose={() => setEditP(null)} />
        </div></div>
      )}
    </>
  );
}

// ─── HR ──────────────────────────────────────────────────────────────────────
// Jméno zaměstnance se pořád ukládá jako jeden řetězec (sloupec name v DB —
// na tom stojí spousta jiných míst v appce), ale ve formulářích ho ukazujeme
// rozdělené na Jméno/Příjmení, ať je jasné, co kam patřit — split/join se
// dělá jen na pohled.
const firstOf = (full) => (full || "").trim().split(/\s+/)[0] || "";
const lastOf = (full) => { const parts = (full || "").trim().split(/\s+/).filter(Boolean); return parts.length > 1 ? parts.slice(1).join(" ") : ""; };
const joinName = (first, last) => [first, last].map(s => (s || "").trim()).filter(Boolean).join(" ");

function HR({ currentUser, employees, setEmployees, modal, setModal, closeModal, costEntries, attendance, tasks, setTasks }) {
  const [newE, setNewE] = useState({ name: "", position: "", department: "", email: "", phone: "", salary: "", status: "Aktivní", start: "" });
  const [detailEmp, setDetailEmp] = useState(null);
  const [editField, setEditField] = useState({});
  const [uploading, setUploading] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  // Hledání v seznamu zaměstnanců — u víc než pár lidí bylo těžké najít
  // konkrétního zaměstnance jinak než scrollováním karet.
  const [empSearch, setEmpSearch] = useState("");

  // Zaměstnanec se nikdy fyzicky nemaže — jen se archivuje, aby zůstaly
  // zachované jeho staré záznamy (docházka, náklady, kniha jízd, úkoly) v historii.
  const archiveEmployee = async (id) => {
    if (!confirm("Smazat zaměstnance? Jeho stará docházka, náklady i kniha jízd zůstanou zachované v historii, jen se skryje ze seznamu.")) return;
    await supabase.from("employees").update({ archived: true }).eq("id", id);
    setEmployees(employees.map(e => e.id === id ? { ...e, archived: true } : e));
    setDetailEmp(null);
  };

  const restoreEmployee = async (id) => {
    await supabase.from("employees").update({ archived: false }).eq("id", id);
    setEmployees(employees.map(e => e.id === id ? { ...e, archived: false } : e));
    setDetailEmp(null);
  };

  const save = async () => {
    if (!newE.name) return;
    const { data: row } = await supabase.from("employees").insert({
      name: newE.name, position: newE.position, department: newE.department,
      email: newE.email, phone: newE.phone || null, salary: Number(newE.salary),
      status: newE.status, start_date: newE.start,
    }).select(EMPLOYEE_COLUMNS).single();
    if (row) setEmployees([...employees, { ...row, salary: Number(newE.salary), start: row.start_date }]);
    setNewE({ name: "", position: "", department: "", email: "", phone: "", salary: "", status: "Aktivní", start: "" });
    closeModal();
  };

  // ── Přístup do aplikace (Auth účet + role) ──
  const [accessProfile, setAccessProfile] = useState(null); // { id, email, role, ... } nebo null = zatím nemá přístup
  const [accessForm, setAccessForm] = useState({ email: "", username: "", role: "employee" });
  const [accessBusy, setAccessBusy] = useState(false);
  const [accessErr, setAccessErr] = useState("");

  const loadAccess = async (emp) => {
    const { data } = await supabase.from("profiles").select("*").eq("employee_id", emp.id).maybeSingle();
    setAccessProfile(data || null);
    setAccessForm({ email: data?.email || emp.email || "", username: (emp.name || "").split(" ")[0].toLowerCase(), role: data?.role || "employee" });
    setAccessErr("");
  };

  const createAccess = async (emp) => {
    if (!accessForm.email || !accessForm.username) { setAccessErr("Vyplňte email i uživatelské jméno."); return; }
    setAccessBusy(true);
    setAccessErr("");
    // 1) Pošli pozvánku e-mailem — appka sama založí Auth účet přes zabezpečenou funkci
    const { data: inviteRes, error: inviteErr } = await supabase.functions.invoke("invite-employee", { body: { email: accessForm.email } });
    if (inviteErr || inviteRes?.error) {
      // Edge Function při chybě (non-2xx) vrací tělo jen přes inviteErr.context — supabase-js
      // ho samo nerozbalí, takže bez tohohle bychom viděli jen obecné "non-2xx" hlášení.
      let detail = inviteRes?.error || inviteErr?.message || "neznámá chyba";
      if (inviteErr?.context?.json) {
        try { const body = await inviteErr.context.json(); if (body?.error) detail = body.error; } catch { /* tělo se nepodařilo přečíst */ }
      }
      const msg = detail.toLowerCase();
      if (!msg.includes("already") && !msg.includes("registrov")) {
        setAccessErr("Odeslání pozvánky selhalo: " + detail);
        setAccessBusy(false);
        return;
      }
      // účet s tímto emailem už existuje — v pořádku, pokračuj propojením
    }
    // 2) Propoj založený účet se zaměstnancem a rolí v appce
    const { error } = await supabase.rpc("link_employee_profile", {
      p_employee_id: emp.id, p_email: accessForm.email, p_role: accessForm.role, p_name: emp.name,
    });
    if (error) {
      setAccessErr("Založení přístupu selhalo: " + error.message);
      setAccessBusy(false);
      return;
    }
    await supabase.from("login_directory").upsert({ username: accessForm.username, email: accessForm.email, name: emp.name });
    await loadAccess(emp);
    setAccessBusy(false);
  };

  const removeAccess = async (emp) => {
    if (!confirm("Zrušit přístup do aplikace? Účet v Supabase Authentication zůstane zachovaný, jen se odpojí role a přihlášení k appce.")) return;
    setAccessBusy(true);
    await supabase.rpc("unlink_employee_profile", { p_employee_id: emp.id });
    if (accessForm.username) await supabase.from("login_directory").delete().eq("username", accessForm.username);
    await loadAccess(emp);
    setAccessBusy(false);
  };

  const openDetail = (emp) => {
    setDetailEmp(emp);
    setEditField({
      name: emp.name, position: emp.position, department: emp.department,
      email: emp.email, phone: emp.phone || "", salary: emp.salary || "", status: emp.status,
      start: emp.start || emp.start_date || "",
      bio: emp.bio || "", specialization: emp.specialization || "",
      notes_warning: emp.notes_warning || "",
      dovednosti: emp.dovednosti || [],
      hourly_rate_cost: emp.hourly_rate_cost || "",
      hourly_rate_client: emp.hourly_rate_client || "",
      vacation_days: emp.vacation_days ?? 20,
      vacation_used: emp.vacation_used ?? 0,
    });
    loadAccess(emp);
  };

  const saveDetail = async () => {
    if (!detailEmp) return;
    const upd = {
      name: editField.name, position: editField.position, department: editField.department,
      email: editField.email, phone: (editField.phone || "").trim() || null, status: editField.status,
      start_date: editField.start, bio: editField.bio,
      specialization: editField.specialization, notes_warning: editField.notes_warning,
      dovednosti: editField.dovednosti || [],
      hourly_rate_cost: Number(editField.hourly_rate_cost) || 0,
      hourly_rate_client: Number(editField.hourly_rate_client) || 0,
      vacation_days: Number(editField.vacation_days) || 0,
      vacation_used: Number(editField.vacation_used) || 0,
    };
    // Plat se načítá zvlášť jen pro oprávněné — když ho appka nezná a nikdo ho
    // nevyplnil, neposílat ho (jinak by se přepsal na 0).
    if (String(editField.salary ?? "").trim() !== "") upd.salary = Number(editField.salary);
    const { error: updErr } = await supabase.from("employees").update(upd).eq("id", detailEmp.id);
    if (updErr) { alert("Profil se nepodařilo uložit: " + updErr.message); return; }
    // RPC záloha pro hourly_rate — obchází schema cache
    await supabase.rpc("set_employee_rates", { emp_id: detailEmp.id, rate_cost: upd.hourly_rate_cost, rate_client: upd.hourly_rate_client });
    // Dovolená se zaměstnanci zobrazuje i podle jeho vlastního přihlašovacího
    // profilu (currentUser.vacationDays, nastaveno při loginu) — ať se změna
    // z HR promítne i tam, dopisuje se stejná hodnota i do profiles (pokud
    // zaměstnanec už má založený přístup do appky).
    if (accessProfile) {
      await supabase.from("profiles").update({ vacation_days: upd.vacation_days, vacation_used: upd.vacation_used }).eq("employee_id", detailEmp.id);
    }
    setEmployees(employees.map(e => e.id === detailEmp.id ? { ...e, ...upd, start: editField.start } : e));
    setDetailEmp({ ...detailEmp, ...upd, start: editField.start });
  };

  const uploadPhoto = async (file) => {
    if (!file || !detailEmp) return;
    setUploading(true);
    const compressed = await compressImage(file, { maxDim: 800 });
    const ext = compressed.name.split(".").pop();
    const path = `${detailEmp.id}.${ext}`;
    const { error } = await supabase.storage.from("employee-photos").upload(path, compressed, { upsert: true });
    if (!error) {
      const { data: { publicUrl } } = supabase.storage.from("employee-photos").getPublicUrl(path);
      await supabase.from("employees").update({ photo_url: publicUrl }).eq("id", detailEmp.id);
      setEmployees(employees.map(e => e.id === detailEmp.id ? { ...e, photo_url: publicUrl } : e));
      setDetailEmp({ ...detailEmp, photo_url: publicUrl });
    }
    setUploading(false);
  };

  const totalPayroll = employees.filter(e => e.status === "Aktivní" && !e.archived).reduce((s, e) => s + (e.salary || 0), 0);

  // Barvy podle oddělení
  const deptColor = (dept) => {
    const map = { "IT": "#0369a1", "Obchod": "#f59e0b", "Výroba": "#34d399", "Management": "#a78bfa", "Finance": "#38bdf8", "HR": "#f87171" };
    return map[dept] || "#475569";
  };

  const [hrTab, setHrTab] = useState("info");

  if (detailEmp) {
    const emp = { ...detailEmp, ...employees.find(e => e.id === detailEmp.id) };
    const empCost = (costEntries || []).filter(c => c.employee_id === emp.id);
    const totalPaid   = empCost.reduce((s, c) => s + Number(c.amount_cost || 0), 0);
    const totalBilled = empCost.reduce((s, c) => s + Number(c.amount_client || 0), 0);
    const thisMonth = new Date().toISOString().slice(0, 7);
    const monthAtt = (attendance || []).filter(a => (a.employee_id === emp.id || a.employeeId === emp.id) && (a.date || "").startsWith(thisMonth));
    const monthHours = monthAtt.reduce((s, a) => s + (a.checkin && a.checkout ? Math.max(0, calcHours(a.checkin, a.checkout) - 1) : 0), 0);

    return (
      <div>
        {/* Back */}
        <div style={{ marginBottom: 16, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <button onClick={() => { setDetailEmp(null); setHrTab("info"); }} style={{ ...S.btn("#334155"), padding: "7px 16px", display: "flex", alignItems: "center", gap: 6 }}>
            ← Zpět na seznam
          </button>
          {["info","ukoly"].map(t => (
            <button key={t} onClick={() => setHrTab(t)}
              style={{ ...S.btn(hrTab === t ? "#6366f1" : "#0E3B5E"), padding: "7px 18px", fontSize: 13 }}>
              {t === "info" ? "👤 Profil" : "✅ Úkoly"}
            </button>
          ))}
          {emp.archived ? (
            <button onClick={() => restoreEmployee(emp.id)} style={{ ...S.btn("#34d399"), padding: "7px 16px", fontSize: 13, marginLeft: "auto" }}>↺ Obnovit zaměstnance</button>
          ) : (
            <button onClick={() => archiveEmployee(emp.id)} style={{ ...S.btn("#ef4444"), padding: "7px 16px", fontSize: 13, marginLeft: "auto" }}>🗑️ Smazat zaměstnance</button>
          )}
        </div>

        {hrTab === "ukoly" && (() => {
          const empTasks = (tasks || []).filter(t => t.assignee_id === emp.id || t.assigned_to === emp.id);
          const open  = empTasks.filter(t => !t.done);
          const done  = empTasks.filter(t =>  t.done);
          return (
            <div>
              <div style={{ fontSize: 12, color: "#475569", marginBottom: 14 }}>
                Otevřených: <strong style={{ color: "#f59e0b" }}>{open.length}</strong> · Hotových: <strong style={{ color: "#34d399" }}>{done.length}</strong>
              </div>
              {empTasks.length === 0
                ? <div style={{ ...S.card, color: "#475569", textAlign: "center", padding: 32 }}>Žádné úkoly pro tohoto zaměstnance</div>
                : [...open, ...done].map(t => (
                  <div key={t.id} style={{ ...S.card, marginBottom: 10, display: "flex", alignItems: "flex-start", gap: 14,
                    opacity: t.done ? 0.6 : 1, borderLeft: `3px solid ${t.done ? "#34d399" : t.priority === "Vysoká" ? "#f87171" : "#f59e0b"}` }}>
                    <input type="checkbox" checked={!!t.done} style={{ marginTop: 3, accentColor: "#6366f1", width: 16, height: 16, cursor: "pointer" }}
                      onChange={async () => {
                        await supabase.from("tasks").update({ done: !t.done }).eq("id", t.id);
                        setTasks(tasks.map(x => x.id === t.id ? { ...x, done: !x.done } : x));
                      }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, color: t.done ? "#475569" : "#fff", textDecoration: t.done ? "line-through" : "none", fontSize: 14 }}>{t.title}</div>
                      {t.description && <div style={{ fontSize: 12, color: "#475569", marginTop: 3 }}>{t.description}</div>}
                      <div style={{ display: "flex", gap: 10, marginTop: 6, flexWrap: "wrap" }}>
                        {t.due_date && <span style={{ ...S.tag("#f59e0b"), fontSize: 11 }}>📅 {t.due_date}</span>}
                        {t.priority  && <span style={{ ...S.tag(t.priority === "Vysoká" ? "#f87171" : "#a78bfa"), fontSize: 11 }}>{t.priority}</span>}
                        {t.done && <span style={{ ...S.tag("#34d399"), fontSize: 11 }}>✓ Hotovo</span>}
                      </div>
                    </div>
                  </div>
                ))
              }
            </div>
          );
        })()}

        {hrTab === "info" && <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 20 }} className="emp-detail-grid">

          {/* Levý panel - foto + základní info */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

            {/* Foto */}
            <div style={{ ...S.card, textAlign: "center", padding: 24 }}>
              <div style={{ position: "relative", display: "inline-block" }}>
                {emp.photo_url
                  ? <img src={emp.photo_url} alt={emp.name} style={{ width: 120, height: 120, borderRadius: "50%", objectFit: "cover", border: "3px solid #6366f1" }} />
                  : <div style={{ width: 120, height: 120, borderRadius: "50%", background: "#0369a1", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 48, color: "#fff", fontWeight: 800, margin: "0 auto" }}>{getInitial(emp.name)}</div>
                }
                <label style={{ position: "absolute", bottom: 0, right: 0, background: "#0369a1", borderRadius: "50%", width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: 16 }} title="Nahrát foto">
                  {uploading ? "⏳" : "📷"}
                  <input type="file" accept="image/*" style={{ display: "none" }} onChange={e => uploadPhoto(e.target.files[0])} />
                </label>
              </div>
              <div style={{ marginTop: 12, fontSize: 18, fontWeight: 700, color: "#1A1A1A" }}>{emp.name}</div>
              <div style={{ fontSize: 13, color: "#475569", marginTop: 2 }}>{emp.position}</div>
              <div style={{ marginTop: 8 }}>
                <span style={S.tag(emp.status === "Aktivní" ? "#34d399" : "#f59e0b")}>{emp.status}</span>
              </div>
            </div>

            {/* Přístup do aplikace */}
            <div style={S.card}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#475569", letterSpacing: 1, marginBottom: 12 }}>PŘÍSTUP DO APLIKACE</div>
              {accessErr && <div style={{ background: "#fee2e2", color: "#dc2626", borderRadius: 8, padding: "8px 10px", fontSize: 12, marginBottom: 10 }}>{accessErr}</div>}
              {accessProfile ? (
                <>
                  <div style={{ fontSize: 13, color: "#34d399", fontWeight: 700, marginBottom: 6 }}>✅ Má přístup</div>
                  <div style={{ fontSize: 12, color: "#64748b", marginBottom: 4 }}>{accessProfile.email}</div>
                  <div style={{ marginBottom: 10 }}><span style={S.tag(ROLES[accessProfile.role]?.color || "#0369a1")}>{ROLES[accessProfile.role]?.label || accessProfile.role}</span></div>
                  <button style={{ ...S.btn("#ef4444"), width: "100%", fontSize: 12, padding: "7px" }} disabled={accessBusy} onClick={() => removeAccess(emp)}>
                    {accessBusy ? "Ruším…" : "Zrušit přístup"}
                  </button>
                </>
              ) : (
                <>
                  <div style={{ fontSize: 12, color: "#475569", marginBottom: 10 }}>
                    Zaměstnanec zatím nemá přihlašovací účet. Appka mu na zadaný email pošle pozvánku, kterou si sám otevře a nastaví si vlastní heslo.
                  </div>
                  <label style={S.label}>Email zaměstnance</label>
                  <input style={S.input} value={accessForm.email} onChange={e => setAccessForm({ ...accessForm, email: e.target.value })} placeholder="jmeno@email.cz" />
                  <label style={S.label}>Uživatelské jméno</label>
                  <input style={S.input} value={accessForm.username} onChange={e => setAccessForm({ ...accessForm, username: e.target.value })} placeholder="jmeno" />
                  <label style={S.label}>Role</label>
                  <select style={S.select} value={accessForm.role} onChange={e => setAccessForm({ ...accessForm, role: e.target.value })}>
                    {Object.keys(ROLES).map(r => <option key={r} value={r}>{ROLES[r].label}</option>)}
                  </select>
                  <button style={{ ...S.btn("#34d399"), width: "100%", fontSize: 12, padding: "8px" }} disabled={accessBusy} onClick={() => createAccess(emp)}>
                    {accessBusy ? "Odesílám pozvánku…" : "Vytvořit přístup a poslat pozvánku"}
                  </button>
                </>
              )}
            </div>

            {/* Statistiky */}
            <div style={S.card}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#475569", letterSpacing: 1, marginBottom: 12 }}>PŘEHLED</div>
              {[
                { label: "Plat/měs.", value: fmtKc(emp.salary || 0), color: "#f59e0b" },
                { label: "Sazba náklady", value: `${Number(editField.hourly_rate_cost || emp.hourly_rate_cost || 0)} Kč/h`, color: "#f87171" },
                { label: "Sazba fakturace", value: `${Number(editField.hourly_rate_client || emp.hourly_rate_client || 0)} Kč/h`, color: "#34d399" },
                { label: "Vyplaceno ze zakázek", value: fmtKc(totalPaid), color: "#f87171" },
                { label: "Fakturováno ze zakázek", value: fmtKc(totalBilled), color: "#34d399" },
                { label: `Hodiny tento měsíc (${thisMonth})`, value: fmtHours(monthHours), color: "#0369a1" },
              ].map(s => (
                <div key={s.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #e2e8f0" }}>
                  <span style={{ color: "#475569", fontSize: 12 }}>{s.label}</span>
                  <span style={{ color: s.color, fontWeight: 700, fontSize: 14 }}>{s.value}</span>
                </div>
              ))}
            </div>

          </div>

          {/* Pravý panel - editable pole */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

            {/* Základní údaje */}
            <div style={S.card}>
              {(!emp.hourly_rate_cost || !emp.hourly_rate_client) && (
                <div style={{ background: "#f59e0b22", border: "1px solid #f59e0b44", borderRadius: 8, padding: "10px 14px", marginBottom: 14, fontSize: 12, color: "#f59e0b" }}>
                  ⚠️ Zaměstnanec nemá nastavenou hodinovou sazbu — náklady ze zakázek se nebudou počítat správně.
                  Doplňte <strong>Hodinová sazba náklady</strong> a <strong>Hodinová sazba klient</strong> v tabulce zaměstnanců v Supabase (sloupce hourly_rate_cost, hourly_rate_client).
                </div>
              )}
              <div style={{ fontSize: 11, fontWeight: 700, color: "#475569", letterSpacing: 1, marginBottom: 14 }}>ZÁKLADNÍ ÚDAJE</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={S.label}>Jméno</label>
                  <input style={S.input} value={firstOf(editField.name)} onChange={e => setEditField({ ...editField, name: joinName(e.target.value, lastOf(editField.name)) })} />
                </div>
                <div>
                  <label style={S.label}>Příjmení</label>
                  <input style={S.input} value={lastOf(editField.name)} onChange={e => setEditField({ ...editField, name: joinName(firstOf(editField.name), e.target.value) })} />
                </div>
                {[
                  ["Pozice", "position"], ["Oddělení", "department"],
                  ["Email", "email"], ["Telefon (do nabídek)", "phone"], ["Plat (Kč)", "salary"],
                  ["Sazba náklady (Kč/h)", "hourly_rate_cost"], ["Sazba fakturace (Kč/h)", "hourly_rate_client"],
                ].map(([label, key]) => (
                  <div key={key}>
                    <label style={S.label}>{label}</label>
                    <input style={S.input} value={editField[key] || ""} onChange={e => setEditField({ ...editField, [key]: e.target.value })} />
                  </div>
                ))}
                <div>
                  <label style={S.label}>Datum nástupu</label>
                  <input type="date" style={S.input} value={editField.start || ""} onChange={e => setEditField({ ...editField, start: e.target.value })} />
                </div>
                {currentUser?.role === "admin" && (
                  <div>
                    <label style={S.label}>Pauza v docházce</label>
                    <NastaveniPauzy key={detailEmp.id} emp={detailEmp} onUlozeno={(v, od) => {
                      const nove = employees.map(x => x.id === detailEmp.id ? { ...x, bez_pauzy: v, bez_pauzy_od: od } : x);
                      nastavBezPauzy(nove);
                      setEmployees(nove);
                      setDetailEmp({ ...detailEmp, bez_pauzy: v, bez_pauzy_od: od });
                    }} />
                  </div>
                )}
                <div>
                  <label style={S.label}>Stav</label>
                  <select style={S.select} value={editField.status || "Aktivní"} onChange={e => setEditField({ ...editField, status: e.target.value })}>
                    {["Aktivní", "Dovolená", "Nemocenská", "Ukončen"].map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
                {/* Dovolenou dřív šlo upravit jen přímo v databázi — pole se
                    v appce jen zobrazovalo. Audit appky, bod 11. */}
                <div>
                  <label style={S.label}>Dovolená celkem (dní/rok)</label>
                  <input type="number" min="0" style={S.input} value={editField.vacation_days ?? 20}
                    onChange={e => setEditField({ ...editField, vacation_days: e.target.value })} />
                </div>
                <div>
                  <label style={S.label}>Dovolená vyčerpáno (dní)</label>
                  <input type="number" min="0" style={S.input} value={editField.vacation_used ?? 0}
                    onChange={e => setEditField({ ...editField, vacation_used: e.target.value })} />
                </div>
              </div>
            </div>

            {/* Bio / popis */}
            <div style={S.card}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#475569", letterSpacing: 1, marginBottom: 14 }}>POPIS / BIO</div>
              <textarea
                style={{ ...S.input, minHeight: 80, resize: "vertical" }}
                placeholder="Krátký popis zaměstnance..."
                value={editField.bio || ""}
                onChange={e => setEditField({ ...editField, bio: e.target.value })}
              />
            </div>

            {/* Dovednosti — kdo co umí (podle nich kalendář nabízí lidi) */}
            <div style={S.card}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#0369a1", letterSpacing: 1, marginBottom: 6 }}>🛠️ CO UMÍ</div>
              <div style={{ fontSize: 12, color: "#64748b", marginBottom: 12 }}>Podle toho kalendář při přiřazení práce (střecha, elektro, uzemnění…) nabídne nahoře ty, kdo to umí.</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {DOVEDNOSTI.map(d => {
                  const ma = (editField.dovednosti || []).includes(d.id);
                  return (
                    <button key={d.id} type="button" aria-pressed={ma}
                      onClick={() => setEditField({ ...editField, dovednosti: ma ? editField.dovednosti.filter(x => x !== d.id) : [...(editField.dovednosti || []), d.id] })}
                      style={{ border: "1px solid " + (ma ? "#0369a1" : "#cbd5e1"), background: ma ? "#e0f2fe" : "#fff", color: ma ? "#075985" : "#475569", borderRadius: 999, padding: "6px 12px", fontSize: 13, fontWeight: ma ? 700 : 500, cursor: "pointer", fontFamily: "inherit" }}>
                      {ma ? "✓ " : ""}{d.ikona} {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Zkušenosti / specializace */}
            <div style={S.card}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#34d399", letterSpacing: 1, marginBottom: 14 }}>✅ ZKUŠENOSTI / SPECIALIZACE</div>
              <textarea
                style={{ ...S.input, minHeight: 100, resize: "vertical", borderColor: "#34d39940" }}
                placeholder="Co umí, na co se specializuje, zkušenosti..."
                value={editField.specialization || ""}
                onChange={e => setEditField({ ...editField, specialization: e.target.value })}
              />
            </div>

            {/* Na co si dát pozor */}
            <div style={S.card}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#f87171", letterSpacing: 1, marginBottom: 14 }}>⚠️ NA CO SI DÁT POZOR</div>
              <textarea
                style={{ ...S.input, minHeight: 100, resize: "vertical", borderColor: "#f8717140" }}
                placeholder="Slabiny, rizika, specifika při spolupráci..."
                value={editField.notes_warning || ""}
                onChange={e => setEditField({ ...editField, notes_warning: e.target.value })}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button style={{ ...S.btn(), padding: "10px 28px", fontSize: 15, fontWeight: 700 }} onClick={saveDetail}>💾 Uložit změny</button>
            </div>
          </div>
        </div>}
      </div>
    );
  }

  const visibleEmployees = employees
    .filter(e => !!e.archived === showArchived)
    .filter(e => !empSearch || `${e.name} ${e.position || ""} ${e.department || ""}`.toLowerCase().includes(empSearch.toLowerCase()));

  return (
    <>
      <div style={S.header}>
        <h1 style={S.h1}>Zaměstnanci & HR</h1>
        <div style={{ display: "flex", gap: 10 }}>
          <button style={showArchived ? S.btn("#334155") : S.btnGhost} onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? "← Zpět na aktivní" : `🗑️ Smazaní (${employees.filter(e => e.archived).length})`}
          </button>
          {!showArchived && <button style={S.btn()} onClick={() => setModal({ type: "addEmployee" })}>+ Přidat zaměstnance</button>}
        </div>
      </div>
      <div className="stat-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginBottom: 22 }}>
        {[
          { label: "Celkem zaměstnanců", value: employees.filter(e => !e.archived).length, color: "#a78bfa" },
          { label: "Aktivních", value: employees.filter(e => e.status === "Aktivní" && !e.archived).length, color: "#34d399" },
          { label: "Mzdové náklady/měs.", value: fmtKc(totalPayroll), color: "#f59e0b" },
        ].map(s => (
          <div key={s.label} style={S.statCard(s.color)}><div style={S.statLabel}>{s.label}</div><div style={S.statValue(s.color)}>{s.value}</div></div>
        ))}
      </div>
      <input style={{ ...S.input, maxWidth: 280, marginBottom: 16 }} placeholder="🔍 Hledat jméno, pozici, oddělení…" value={empSearch} onChange={e => setEmpSearch(e.target.value)} />
      <div className="emp-card-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 16 }}>
        {visibleEmployees.length === 0 && (
          <div style={{ color: "#334155", fontSize: 13, gridColumn: "1 / -1", textAlign: "center", padding: 24 }}>
            {empSearch ? "Žádný zaměstnanec neodpovídá hledání." : showArchived ? "Žádní smazaní zaměstnanci." : "Žádní zaměstnanci."}
          </div>
        )}
        {visibleEmployees.map((e, i) => {
          const empPaid   = (costEntries || []).filter(c => c.employee_id === e.id).reduce((s, c) => s + Number(c.amount_cost || 0), 0);
          const empBilled = (costEntries || []).filter(c => c.employee_id === e.id).reduce((s, c) => s + Number(c.amount_client || 0), 0);
          return (
            <div key={e.id} style={{ ...S.card, cursor: "pointer", transition: "transform .15s", padding: 20, opacity: e.archived ? 0.6 : 1 }}
              onClick={() => openDetail(e)}
              onMouseEnter={ev => ev.currentTarget.style.transform = "translateY(-3px)"}
              onMouseLeave={ev => ev.currentTarget.style.transform = "none"}>
              {/* Avatar + foto */}
              <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14 }}>
                {e.photo_url
                  ? <img src={e.photo_url} alt="" style={{ width: 52, height: 52, borderRadius: "50%", objectFit: "cover", border: "3px solid #6366f1", flexShrink: 0 }} />
                  : <div style={{ ...S.avatar(avatarColors[i % 6]), width: 52, height: 52, fontSize: 22, flexShrink: 0 }}>{getInitial(e.name)}</div>
                }
                <div style={{ flex: 1 }}>
                  <div style={{ color: "#1A1A1A", fontWeight: 700, fontSize: 15 }}>{e.name}</div>
                  <div style={{ color: "#475569", fontSize: 12, marginTop: 2 }}>{e.position}</div>
                  <div style={{ marginTop: 5 }}>
                    <span style={S.tag(e.status === "Aktivní" ? "#34d399" : "#f59e0b")}>{e.status}</span>
                    {e.department && <span style={{ ...S.tag(deptColor(e.department)), marginLeft: 4 }}>{e.department}</span>}
                  </div>
                </div>
                {e.archived ? (
                  <button onClick={ev => { ev.stopPropagation(); restoreEmployee(e.id); }} style={{ ...S.btn("#34d399"), padding: "4px 9px", fontSize: 11, flexShrink: 0 }}>↺</button>
                ) : (
                  <button onClick={ev => { ev.stopPropagation(); archiveEmployee(e.id); }} style={{ ...S.btn("#ef4444"), padding: "4px 9px", fontSize: 11, flexShrink: 0 }}>🗑️</button>
                )}
              </div>
              {/* Dovednosti */}
              {(e.dovednosti || []).length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 10 }}>
                  {e.dovednosti.map(id => <span key={id} title={dovednost(id).label} style={{ fontSize: 11, background: "#e0f2fe", color: "#075985", borderRadius: 999, padding: "2px 8px", fontWeight: 600 }}>{dovednost(id).ikona} {dovednost(id).label}</span>)}
                </div>
              )}
              {/* Specializace */}
              {e.specialization && (
                <div style={{ fontSize: 11, color: "#475569", marginBottom: 10, background: "#f8fafc", borderRadius: 6, padding: "5px 8px" }}>
                  ✅ {e.specialization.slice(0, 60)}{e.specialization.length > 60 ? "…" : ""}
                </div>
              )}
              {/* Upozornění */}
              {e.notes_warning && (
                <div style={{ fontSize: 11, color: "#f87171", marginBottom: 10, background: "#1a0000", borderRadius: 6, padding: "5px 8px" }}>
                  ⚠️ {e.notes_warning.slice(0, 50)}{e.notes_warning.length > 50 ? "…" : ""}
                </div>
              )}
              {/* Finance */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: "auto" }}>
                <div style={{ background: "#f8fafc", borderRadius: 8, padding: "8px 10px" }}>
                  <div style={{ fontSize: 10, color: "#475569" }}>Plat/měs.</div>
                  <div style={{ color: "#f59e0b", fontWeight: 700, fontSize: 13 }}>{fmtKc(e.salary || 0)}</div>
                </div>
                <div style={{ background: "#f8fafc", borderRadius: 8, padding: "8px 10px" }}>
                  <div style={{ fontSize: 10, color: "#475569" }}>Vyplaceno</div>
                  <div style={{ color: "#f87171", fontWeight: 700, fontSize: 13 }}>{fmtKc(empPaid)}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {modal?.type === "addEmployee" && (
        <div style={S.modal}><div style={S.modalBox}>
          <ModalHeader title="Nový zaměstnanec" onClose={closeModal} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div><label style={S.label}>Jméno</label><input style={S.input} value={firstOf(newE.name)} onChange={e => setNewE({ ...newE, name: joinName(e.target.value, lastOf(newE.name)) })} /></div>
            <div><label style={S.label}>Příjmení</label><input style={S.input} value={lastOf(newE.name)} onChange={e => setNewE({ ...newE, name: joinName(firstOf(newE.name), e.target.value) })} /></div>
          </div>
          {[["Pozice", "position"], ["Oddělení", "department"], ["Email", "email"], ["Telefon", "phone"], ["Plat (Kč)", "salary"]].map(([l, k]) => (
            <div key={k}><label style={S.label}>{l}</label><input style={S.input} value={newE[k]} onChange={e => setNewE({ ...newE, [k]: e.target.value })} /></div>
          ))}
          <div><label style={S.label}>Datum nástupu</label><input type="date" style={S.input} value={newE.start || ""} onChange={e => setNewE({ ...newE, start: e.target.value })} /></div>
          <label style={S.label}>Stav</label>
          <select style={S.select} value={newE.status} onChange={e => setNewE({ ...newE, status: e.target.value })}>
            {["Aktivní", "Dovolená", "Nemocenská", "Ukončen"].map(s => <option key={s}>{s}</option>)}
          </select>
          <ModalActions onSave={save} onClose={closeModal} />
        </div></div>
      )}
    </>
  );
}

// ─── PROJEKTY ─────────────────────────────────────────────────────────────────

function Projects({ projects, setProjects, customers, employees, contracts, templates, setTemplates, modal, setModal, closeModal, setTab }) {
  const [newP, setNewP] = useState({ name: "", customerId: "", status: "Plánováno", progress: 0, budget: "", spent: 0, deadline: "", assignees: [], steps: [] });
  const [expandedId, setExpandedId] = useState(null);
  const [newStep, setNewStep] = useState({});
  const [editingNote, setEditingNote] = useState({});
  const [showTemplates, setShowTemplates] = useState(false);
  const [newTemplate, setNewTemplate] = useState({ name: "", icon: "📋", steps: [""] });
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [projectTab, setProjectTab] = useState({}); // { [projectId]: "kroky" | "material" }
  const [deliveryItems, setDeliveryItems] = useState({}); // { [projectId]: [...items] } — jen pro projekty BEZ napojené zakázky (starší/samostatné)
  const [newDeliveryItem, setNewDeliveryItem] = useState({}); // { [projectId]: {name, quantity, unit} }
  const [editingItem, setEditingItem] = useState({}); // { [itemId]: quantity }
  const [contractDN, setContractDN] = useState({}); // { [contractId]: [...delivery_notes] } — soupis práce ze Zakázek, jen náhled
  const [contractDNItems, setContractDNItems] = useState({}); // { [contractId]: [...delivery_note_items napříč všemi listy dané zakázky] }

  const loadDeliveryItems = async (projectId) => {
    const { data } = await supabase.from("delivery_items").select("*").eq("project_id", projectId).order("created_at");
    setDeliveryItems(prev => ({ ...prev, [projectId]: data || [] }));
  };

  // Projekty vzniklé ze zakázky mají bohatší Soupis práce přímo v Zakázkách
  // (dodavatel, marže, položky) — tady se jen zobrazí, úprava zůstává tam,
  // aby v appce neexistovaly dvě nezávislé evidence materiálu pro totéž.
  const loadContractDeliveryNotes = async (contractId) => {
    const { data: notes } = await supabase.from("delivery_notes").select("*").eq("contract_id", contractId).order("created_at");
    setContractDN(prev => ({ ...prev, [contractId]: notes || [] }));
    const noteIds = (notes || []).map(n => n.id);
    if (noteIds.length === 0) { setContractDNItems(prev => ({ ...prev, [contractId]: [] })); return; }
    const { data: items } = await supabase.from("delivery_note_items").select("*").in("delivery_note_id", noteIds);
    setContractDNItems(prev => ({ ...prev, [contractId]: items || [] }));
  };

  const addDeliveryItem = async (projectId) => {
    const item = newDeliveryItem[projectId];
    if (!item?.name?.trim()) return;
    const { data: row } = await supabase.from("delivery_items").insert({
      project_id: projectId,
      name: item.name.trim(),
      quantity: Number(item.quantity) || 1,
      unit: item.unit || "ks",
      note: item.note || "",
    }).select().single();
    if (row) {
      setDeliveryItems(prev => ({ ...prev, [projectId]: [...(prev[projectId] || []), row] }));
      setNewDeliveryItem(prev => ({ ...prev, [projectId]: { name: "", quantity: 1, unit: "ks", note: "" } }));
    }
  };

  const updateDeliveryQty = async (projectId, itemId, quantity) => {
    await supabase.from("delivery_items").update({ quantity: Number(quantity) }).eq("id", itemId);
    setDeliveryItems(prev => ({
      ...prev,
      [projectId]: (prev[projectId] || []).map(i => i.id === itemId ? { ...i, quantity: Number(quantity) } : i)
    }));
    setEditingItem({});
  };

  const deleteDeliveryItem = async (projectId, itemId) => {
    await supabase.from("delivery_items").delete().eq("id", itemId);
    setDeliveryItems(prev => ({
      ...prev,
      [projectId]: (prev[projectId] || []).filter(i => i.id !== itemId)
    }));
  };

  // Recalculate progress from steps
  const calcProgress = (steps) => {
    if (!steps || steps.length === 0) return 0;
    return Math.round((steps.filter(s => s.done).length / steps.length) * 100);
  };

  const toggleStep = async (projectId, stepId) => {
    const proj = projects.find(p => p.id === projectId);
    const step = proj?.steps.find(s => s.id === stepId);
    if (!step) return;
    const newDone = !step.done;
    await supabase.from("project_steps").update({ done: newDone }).eq("id", stepId);
    setProjects(projects.map(p => {
      if (p.id !== projectId) return p;
      const steps = p.steps.map(s => s.id === stepId ? { ...s, done: newDone } : s);
      const progress = calcProgress(steps);
      const status = progress === 100 ? "Dokončeno" : progress > 0 ? "Probíhá" : p.status;
      supabase.from("projects").update({ progress, status }).eq("id", projectId);
      return { ...p, steps, progress, status };
    }));
  };

  const addStep = async (projectId) => {
    const title = newStep[projectId]?.trim();
    if (!title) return;
    const proj = projects.find(p => p.id === projectId);
    const stepOrder = (proj?.steps?.length || 0) + 1;
    const { data: row } = await supabase.from("project_steps").insert({
      project_id: projectId, title, done: false, note: "", step_order: stepOrder,
    }).select().single();
    if (row) {
      setProjects(projects.map(p => {
        if (p.id !== projectId) return p;
        const steps = [...(p.steps || []), { ...row, order: row.step_order }];
        return { ...p, steps, progress: calcProgress(steps) };
      }));
    }
    setNewStep({ ...newStep, [projectId]: "" });
  };

  const deleteStep = async (projectId, stepId) => {
    await supabase.from("project_steps").delete().eq("id", stepId);
    setProjects(projects.map(p => {
      if (p.id !== projectId) return p;
      const steps = p.steps.filter(s => s.id !== stepId);
      return { ...p, steps, progress: calcProgress(steps) };
    }));
  };

  const saveNote = async (projectId, stepId, note) => {
    await supabase.from("project_steps").update({ note }).eq("id", stepId);
    setProjects(projects.map(p => {
      if (p.id !== projectId) return p;
      return { ...p, steps: p.steps.map(s => s.id === stepId ? { ...s, note } : s) };
    }));
    setEditingNote({});
  };

  const applyTemplate = async (projectId, template) => {
    // Remove existing steps and insert new ones from template
    await supabase.from("project_steps").delete().eq("project_id", projectId);
    const stepData = template.steps.map((title, i) => ({
      project_id: projectId, title, done: false, note: "", step_order: i + 1,
    }));
    const { data: stepsRows } = await supabase.from("project_steps").insert(stepData).select();
    const steps = (stepsRows || []).map(s => ({ ...s, order: s.step_order }));
    await supabase.from("projects").update({ progress: 0 }).eq("id", projectId);
    setProjects(projects.map(p => {
      if (p.id !== projectId) return p;
      return { ...p, steps, progress: 0 };
    }));
    setSelectedTemplate(null);
  };

  const saveNewTemplate = () => {
    if (!newTemplate.name) return;
    const steps = newTemplate.steps.filter(s => s.trim());
    setTemplates([...templates, { ...newTemplate, id: Date.now(), steps }]);
    setNewTemplate({ name: "", icon: "📋", steps: [""] });
    setModal(null);
  };

  const save = async () => {
    if (!newP.name) return;
    const { data: proj } = await supabase.from("projects").insert({
      name: newP.name, customer_id: Number(newP.customerId), status: newP.status,
      progress: 0, budget: Number(newP.budget), spent: 0,
      deadline: newP.deadline, assignees: [],
    }).select().single();
    if (!proj) return;
    let steps = [];
    if (selectedTemplate) {
      const stepData = selectedTemplate.steps.map((title, i) => ({
        project_id: proj.id, title, done: false, note: "", step_order: i + 1,
      }));
      const { data: stepsRows } = await supabase.from("project_steps").insert(stepData).select();
      steps = (stepsRows || []).map(s => ({ ...s, order: s.step_order }));
    }
    const progress = calcProgress(steps);
    if (steps.length > 0) await supabase.from("projects").update({ progress }).eq("id", proj.id);
    setProjects([...projects, { ...proj, customerId: proj.customer_id, steps, progress }]);
    setNewP({ name: "", customerId: "", status: "Plánováno", progress: 0, budget: "", spent: 0, deadline: "", assignees: [], steps: [] });
    setSelectedTemplate(null);
    closeModal();
  };

  const updateProgress = async (id, progress) => {
    await supabase.from("projects").update({ progress: Number(progress) }).eq("id", id);
    setProjects(projects.map(p => p.id === id ? { ...p, progress: Number(progress) } : p));
  };
  const projectBudget = projects.reduce((s, p) => s + p.budget, 0);
  const projectSpent = projects.reduce((s, p) => s + p.spent, 0);

  return (
    <>
      <div style={S.header}>
        <h1 style={S.h1}>Výroba & projekty</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={S.btnGhost} onClick={() => setShowTemplates(!showTemplates)}>📋 Šablony ({templates.length})</button>
          <button style={S.btn()} onClick={() => setModal({ type: "addProject" })}>+ Nový projekt</button>
        </div>
      </div>

      {/* Šablony panel */}
      {showTemplates && (
        <div style={{ ...S.card, marginBottom: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 14 }}>📋 Šablony projektů</div>
            <button style={{ ...S.btn("#34d399"), padding: "6px 14px", fontSize: 12 }} onClick={() => setModal({ type: "addTemplate" })}>+ Nová šablona</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px,1fr))", gap: 12 }}>
            {templates.map(t => (
              <div key={t.id} style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 14 }}>
                <div style={{ fontSize: 22, marginBottom: 6 }}>{t.icon}</div>
                <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 13, marginBottom: 8 }}>{t.name}</div>
                <div style={{ marginBottom: 10 }}>
                  {t.steps.map((s, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 0", borderBottom: "1px solid #e2e8f0" }}>
                      <div style={{ width: 16, height: 16, borderRadius: "50%", border: "1px solid #e2e8f0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#475569", flexShrink: 0 }}>{i + 1}</div>
                      <span style={{ fontSize: 11, color: "#475569" }}>{s}</span>
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: 11, color: "#334155" }}>{t.steps.length} kroků</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="stat-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginBottom: 22 }}>
        {[
          { label: "Celkem projektů", value: projects.length, color: "#0369a1" },
          { label: "Probíhá", value: projects.filter(p => p.status === "Probíhá").length, color: "#0369a1" },
          { label: "Celkový rozpočet", value: fmtKc(projectBudget), color: "#34d399" },
        ].map(s => (
          <div key={s.label} style={S.statCard(s.color)}><div style={S.statLabel}>{s.label}</div><div style={S.statValue(s.color)}>{s.value}</div></div>
        ))}
      </div>

      {/* Projekty */}
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {projects.map(p => {
          const cust = customers.find(c => c.id === p.customerId);
          const assignedEmps = employees.filter(e => p.assignees?.includes(e.id));
          const budgetPct = p.budget > 0 ? Math.round((p.spent / p.budget) * 100) : 0;
          const steps = p.steps || [];
          const doneSteps = steps.filter(s => s.done).length;
          const realProgress = calcProgress(steps);
          const isExpanded = expandedId === p.id;

          return (
            <div key={p.id} style={{ ...S.card, border: isExpanded ? "1px solid #6366f155" : "1px solid #e2e8f0" }}>
              {/* Hlavička projektu */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 15 }}>{p.name}</div>
                  <div style={{ color: "#475569", fontSize: 12, marginTop: 2 }}>{cust?.name || "—"} · Deadline: {fmtDateCz(p.deadline)}</div>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={S.badge(PROJ_COLORS[p.status])}>{p.status}</span>
                  <button onClick={() => {
                    const newExpanded = isExpanded ? null : p.id;
                    setExpandedId(newExpanded);
                    if (newExpanded) {
                      if (p.contract_id && !contractDN[p.contract_id]) loadContractDeliveryNotes(p.contract_id);
                      else if (!p.contract_id && !deliveryItems[newExpanded]) loadDeliveryItems(newExpanded);
                    }
                  }}
                    style={{ background: "#e2e8f0", border: "1px solid #e2e8f0", borderRadius: 8, padding: "5px 12px", color: "#475569", cursor: "pointer", fontSize: 12 }}>
                    {isExpanded ? "▲ Sbalit" : "▼ Detail"}
                  </button>
                </div>
              </div>

              {/* Progress bary */}
              <div style={{ marginBottom: 10 }}>
                {steps.length > 0 && (
                  <div style={{ marginBottom: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#475569", marginBottom: 3 }}>
                      <span>Reálný postup dle kroků: {doneSteps}/{steps.length} kroků</span>
                      <span style={{ color: "#0369a1", fontWeight: 700 }}>{realProgress}%</span>
                    </div>
                    {/* Kroky vizuální progress */}
                    <div style={{ display: "flex", gap: 2 }}>
                      {steps.map(s => (
                        <div key={s.id} style={{ flex: 1, height: 6, borderRadius: 3, background: s.done ? "#0369a1" : "#e2e8f0", transition: "background 0.3s" }} title={s.title} />
                      ))}
                    </div>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#475569", marginBottom: 3 }}>
                  <span>Rozpočet: {fmtKc(p.spent)} / {fmtKc(p.budget)}</span>
                  <span style={{ color: budgetPct > 90 ? "#f87171" : "#64748b" }}>{budgetPct}%</span>
                </div>
                <div style={S.progress(budgetPct)}>
                  <div style={S.progressBar(Math.min(budgetPct, 100), budgetPct > 90 ? "#f87171" : PROJ_COLORS[p.status])} />
                </div>
              </div>

              {/* Assignees + manuální slider (jen pokud nejsou kroky) */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", gap: 5 }}>
                  {assignedEmps.map((e, i) => (
                    <div key={e.id} title={e.name} style={{ ...S.avatar(avatarColors[i % 6]), width: 28, height: 28, fontSize: 11 }}>{getInitial(e.name)}</div>
                  ))}
                </div>
                {steps.length === 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 11, color: "#475569" }}>Postup:</span>
                    <input type="range" min={0} max={100} value={p.progress}
                      onChange={e => updateProgress(p.id, e.target.value)}
                      style={{ accentColor: PROJ_COLORS[p.status], width: 100 }} />
                    <span style={{ fontSize: 11, color: "#0369a1", fontWeight: 700 }}>{p.progress}%</span>
                  </div>
                )}
              </div>

              {/* Expandovaný panel kroků */}
              {isExpanded && (
                <div style={{ marginTop: 18, borderTop: "1px solid #e2e8f0", paddingTop: 18 }}>
                  {/* Záložky */}
                  <div style={{ display: "flex", gap: 0, marginBottom: 16, borderBottom: "1px solid #e2e8f0" }}>
                    {["kroky", "material"].map(tab => (
                      <button key={tab} onClick={() => setProjectTab(prev => ({ ...prev, [p.id]: tab }))}
                        style={{ padding: "7px 18px", background: "none", border: "none", borderBottom: (projectTab[p.id] || "kroky") === tab ? "2px solid #0369a1" : "2px solid transparent", color: (projectTab[p.id] || "kroky") === tab ? "#0369a1" : "#475569", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
                        {tab === "kroky" ? "📋 Kroky" : "📦 Materiál / Dodací list"}
                      </button>
                    ))}
                  </div>

                  {/* ZÁLOŽKA KROKY */}
                  {(projectTab[p.id] || "kroky") === "kroky" && (
                    <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 13 }}>Kroky projektu</div>
                    {/* Přiřadit šablonu */}
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      {selectedTemplate?.forProject === p.id ? (
                        <div style={{ display: "flex", gap: 6 }}>
                          <select style={{ ...S.select, marginBottom: 0, width: 180, padding: "5px 10px", fontSize: 12 }}
                            onChange={e => {
                              const t = templates.find(t => t.id === Number(e.target.value));
                              if (t) applyTemplate(p.id, t);
                            }} defaultValue="">
                            <option value="" disabled>Vyber šablonu...</option>
                            {templates.map(t => <option key={t.id} value={t.id}>{t.icon} {t.name}</option>)}
                          </select>
                          <button style={{ ...S.btnGhost, padding: "4px 10px", fontSize: 11 }} onClick={() => setSelectedTemplate(null)}>Zrušit</button>
                        </div>
                      ) : (
                        <button style={{ ...S.btnGhost, padding: "5px 12px", fontSize: 11 }}
                          onClick={() => setSelectedTemplate({ forProject: p.id })}>
                          📋 Použít šablonu
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Seznam kroků */}
                  {steps.length === 0 ? (
                    <div style={{ color: "#334155", fontSize: 13, padding: "12px 0", textAlign: "center" }}>
                      Žádné kroky. Přidejte kroky nebo použijte šablonu.
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
                      {steps.sort((a, b) => a.order - b.order).map((step, idx) => {
                        const isEditingNote = editingNote[step.id] !== undefined;
                        return (
                          <div key={step.id} style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: "1px solid #e2e8f0", alignItems: "flex-start" }}>
                            {/* Číslo a checkbox — dotyková plocha 44×44px kvůli pohodlnému ovládání na mobilu */}
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, marginTop: -9, marginBottom: -9, marginLeft: -11, flexShrink: 0, cursor: "pointer", touchAction: "manipulation" }}
                              onClick={() => toggleStep(p.id, step.id)}>
                              <div style={{ width: 24, height: 24, borderRadius: "50%", background: step.done ? "#0369a1" : "#e2e8f0", border: step.done ? "none" : "1px solid #e2e8f0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: step.done ? "#fff" : "#334155", flexShrink: 0, fontWeight: 700 }}>
                                {step.done ? "✓" : idx + 1}
                              </div>
                            </div>

                            <div style={{ flex: 1 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <span style={{ fontSize: 13, color: step.done ? "#475569" : "#e2e8f0", textDecoration: step.done ? "line-through" : "none", fontWeight: step.done ? 400 : 500 }}>
                                  {step.title}
                                </span>
                                {step.done && <span style={S.tag("#34d399")}>Hotovo</span>}
                              </div>

                              {/* Poznámka */}
                              {isEditingNote ? (
                                <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                                  <input style={{ ...S.input, marginBottom: 0, flex: 1, fontSize: 12, padding: "6px 10px" }}
                                    value={editingNote[step.id]}
                                    onChange={e => setEditingNote({ ...editingNote, [step.id]: e.target.value })}
                                    placeholder="Poznámka ke kroku..."
                                    onKeyDown={e => e.key === "Enter" && saveNote(p.id, step.id, editingNote[step.id])}
                                  />
                                  <button style={{ ...S.btn(), padding: "5px 12px", fontSize: 12 }} onClick={() => saveNote(p.id, step.id, editingNote[step.id])}>Uložit</button>
                                  <button style={{ ...S.btnGhost, padding: "5px 10px", fontSize: 12 }} onClick={() => setEditingNote({})}>✕</button>
                                </div>
                              ) : step.note ? (
                                <div style={{ fontSize: 11, color: "#475569", marginTop: 4, cursor: "pointer" }}
                                  onClick={() => setEditingNote({ [step.id]: step.note })}>
                                  📝 {step.note}
                                </div>
                              ) : (
                                <div style={{ fontSize: 11, color: "#1A1A1A", marginTop: 3, cursor: "pointer" }}
                                  onClick={() => setEditingNote({ [step.id]: "" })}>
                                  + Přidat poznámku
                                </div>
                              )}
                            </div>

                            <button onClick={() => deleteStep(p.id, step.id)}
                              style={{ background: "none", border: "none", color: "#334155", cursor: "pointer", fontSize: 15, paddingTop: 2 }}
                              title="Smazat krok">×</button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Přidat nový krok */}
                  <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                    <input style={{ ...S.input, marginBottom: 0, flex: 1, fontSize: 13, padding: "9px 12px" }}
                      value={newStep[p.id] || ""}
                      onChange={e => setNewStep({ ...newStep, [p.id]: e.target.value })}
                      placeholder="Přidat nový krok..."
                      onKeyDown={e => e.key === "Enter" && addStep(p.id)}
                    />
                    <button style={{ ...S.btn("#0369a1"), padding: "9px 16px", fontSize: 13 }} onClick={() => addStep(p.id)}>+ Přidat</button>
                  </div>
                    </div>
                  )}

                  {/* ZÁLOŽKA MATERIÁL — projekt napojený na zakázku: jen náhled Soupisu práce ze Zakázek (tam je i editace) */}
                  {(projectTab[p.id] || "kroky") === "material" && p.contract_id && (() => {
                    const notes = contractDN[p.contract_id] || [];
                    const items = contractDNItems[p.contract_id] || [];
                    return (
                      <div>
                        <div style={{ background: "#0369a118", border: "1px solid #0369a144", borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: "#93c5fd", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                          <span>📦 Soupis práce z navázané zakázky — náhled, úprava se dělá v Zakázkách.</span>
                          {setTab && <button onClick={() => setTab("contracts")} style={{ ...S.btnGhost, padding: "4px 10px", fontSize: 11, flexShrink: 0 }}>→ Otevřít v Zakázkách</button>}
                        </div>
                        {notes.length === 0 && <Empty />}
                        {notes.map(dn => {
                          const dnItems = items.filter(i => i.delivery_note_id === dn.id);
                          return (
                            <div key={dn.id} style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 14, marginBottom: 10 }}>
                              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                                <span style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 13 }}>{dn.supplier || "Dodavatel neuveden"}</span>
                                {dn.code && <span style={{ fontSize: 11, color: "#475569" }}>{dn.code}</span>}
                              </div>
                              {dnItems.length === 0 ? (
                                <div style={{ fontSize: 12, color: "#64748b" }}>Žádné položky.</div>
                              ) : (
                                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                                  <tbody>
                                    {dnItems.map(item => (
                                      <tr key={item.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                                        <td style={{ padding: "6px 4px", color: "#1A1A1A", fontSize: 12 }}>{item.description}</td>
                                        <td style={{ padding: "6px 4px", color: "#64748b", fontSize: 12, textAlign: "right" }}>{item.quantity} {item.unit}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                              {dn.notes && <div style={{ fontSize: 11, color: "#475569", marginTop: 8 }}>📝 {dn.notes}</div>}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* ZÁLOŽKA MATERIÁL — projekt bez napojené zakázky: starší vlastní dodací list */}
                  {(projectTab[p.id] || "kroky") === "material" && !p.contract_id && (
                    <div>
                      <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 13, marginBottom: 14 }}>📦 Dodací list — položky materiálu</div>

                      {/* Tabulka položek */}
                      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 16 }}>
                        <thead>
                          <tr>
                            {["Název položky", "Množství", "Jednotka", "Poznámka", ""].map(h => (
                              <th key={h} style={{ textAlign: "left", padding: "7px 10px", fontSize: 11, fontWeight: 700, color: "#475569", textTransform: "uppercase", borderBottom: "1px solid #e2e8f0" }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {(deliveryItems[p.id] || []).map(item => (
                            <tr key={item.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                              <td style={{ padding: "9px 10px", color: "#e2e8f0", fontSize: 13 }}>{item.name}</td>
                              <td style={{ padding: "9px 10px" }}>
                                {editingItem[item.id] !== undefined ? (
                                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                                    <input type="number" min={0} step={0.1}
                                      style={{ ...S.input, marginBottom: 0, width: 70, padding: "5px 8px", fontSize: 13 }}
                                      value={editingItem[item.id]}
                                      onChange={e => setEditingItem({ ...editingItem, [item.id]: e.target.value })}
                                      onKeyDown={e => e.key === "Enter" && updateDeliveryQty(p.id, item.id, editingItem[item.id])}
                                      autoFocus
                                    />
                                    <button onClick={() => updateDeliveryQty(p.id, item.id, editingItem[item.id])}
                                      style={{ ...S.btn("#0369a1"), padding: "4px 10px", fontSize: 12 }}>✓</button>
                                    <button onClick={() => setEditingItem({})}
                                      style={{ ...S.btnGhost, padding: "4px 8px", fontSize: 12 }}>✕</button>
                                  </div>
                                ) : (
                                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <span style={{ fontWeight: 700, color: "#0369a1", fontSize: 14 }}>{item.quantity}</span>
                                    <button onClick={() => setEditingItem({ [item.id]: item.quantity })}
                                      style={{ background: "none", border: "none", color: "#475569", cursor: "pointer", fontSize: 13, padding: "2px 6px" }}
                                      title="Upravit množství">✏️</button>
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: "9px 10px", color: "#64748b", fontSize: 13 }}>{item.unit}</td>
                              <td style={{ padding: "9px 10px", color: "#475569", fontSize: 12 }}>{item.note || "—"}</td>
                              <td style={{ padding: "9px 10px" }}>
                                <button onClick={() => deleteDeliveryItem(p.id, item.id)}
                                  style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", fontSize: 15 }}
                                  title="Smazat jen tuto položku">×</button>
                              </td>
                            </tr>
                          ))}
                          {(deliveryItems[p.id] || []).length === 0 && (
                            <tr><td colSpan={5} style={{ padding: "16px 10px", color: "#64748b", fontSize: 13, textAlign: "center" }}>Žádné položky. Přidejte první položku níže.</td></tr>
                          )}
                        </tbody>
                      </table>

                      {/* Přidat novou položku */}
                      <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: 14 }}>
                        <div style={{ fontWeight: 600, color: "#64748b", fontSize: 12, marginBottom: 10 }}>+ Přidat položku do dodacího listu</div>
                        <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                          <div style={{ flex: 3, minWidth: 200 }}>
                            <div style={{ fontSize: 11, color: "#475569", marginBottom: 4 }}>Název</div>
                            <input style={{ ...S.input, marginBottom: 0 }}
                              placeholder="např. Solární panely AIKO 500 Wp"
                              value={newDeliveryItem[p.id]?.name || ""}
                              onChange={e => setNewDeliveryItem(prev => ({ ...prev, [p.id]: { ...prev[p.id], name: e.target.value } }))}
                              onKeyDown={e => e.key === "Enter" && addDeliveryItem(p.id)}
                            />
                          </div>
                          <div style={{ flex: 1, minWidth: 80 }}>
                            <div style={{ fontSize: 11, color: "#475569", marginBottom: 4 }}>Množství</div>
                            <input type="number" min={0} step={0.1}
                              style={{ ...S.input, marginBottom: 0 }}
                              value={newDeliveryItem[p.id]?.quantity ?? 1}
                              onChange={e => setNewDeliveryItem(prev => ({ ...prev, [p.id]: { ...prev[p.id], quantity: e.target.value } }))}
                            />
                          </div>
                          <div style={{ flex: 1, minWidth: 80 }}>
                            <div style={{ fontSize: 11, color: "#475569", marginBottom: 4 }}>Jednotka</div>
                            <select style={{ ...S.select, marginBottom: 0 }}
                              value={newDeliveryItem[p.id]?.unit || "ks"}
                              onChange={e => setNewDeliveryItem(prev => ({ ...prev, [p.id]: { ...prev[p.id], unit: e.target.value } }))}>
                              {["ks", "m", "m²", "m³", "kg", "t", "l", "hod", "soubor"].map(u => <option key={u}>{u}</option>)}
                            </select>
                          </div>
                          <div style={{ flex: 2, minWidth: 140 }}>
                            <div style={{ fontSize: 11, color: "#475569", marginBottom: 4 }}>Poznámka</div>
                            <input style={{ ...S.input, marginBottom: 0 }}
                              placeholder="volitelná poznámka"
                              value={newDeliveryItem[p.id]?.note || ""}
                              onChange={e => setNewDeliveryItem(prev => ({ ...prev, [p.id]: { ...prev[p.id], note: e.target.value } }))}
                            />
                          </div>
                          <button style={{ ...S.btn("#0369a1"), padding: "9px 16px", fontSize: 13, flexShrink: 0 }}
                            onClick={() => addDeliveryItem(p.id)}>+ Přidat</button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal: nový projekt */}
      {modal?.type === "addProject" && (
        <div style={S.modal}><div style={S.modalBox}>
          <ModalHeader title="Nový projekt" onClose={closeModal} />
          <label style={S.label}>Název</label><input style={S.input} value={newP.name} onChange={e => setNewP({ ...newP, name: e.target.value })} />
          <label style={S.label}>Zákazník</label>
          <select style={S.select} value={newP.customerId} onChange={e => setNewP({ ...newP, customerId: e.target.value })}>
            <option value="">— vyberte —</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label style={S.label}>Stav</label>
          <select style={S.select} value={newP.status} onChange={e => setNewP({ ...newP, status: e.target.value })}>
            {["Plánováno", "Probíhá", "Pozastaveno", "Dokončeno"].map(s => <option key={s}>{s}</option>)}
          </select>
          <label style={S.label}>Rozpočet (Kč)</label><input style={S.input} type="number" value={newP.budget} onChange={e => setNewP({ ...newP, budget: e.target.value })} />
          <label style={S.label}>Deadline</label><input style={S.input} type="date" value={newP.deadline} onChange={e => setNewP({ ...newP, deadline: e.target.value })} />
          <label style={S.label}>Šablona kroků (volitelné)</label>
          <select style={S.select} value={selectedTemplate?.id || ""} onChange={e => {
            const t = templates.find(t => t.id === Number(e.target.value));
            setSelectedTemplate(t || null);
          }}>
            <option value="">— bez šablony —</option>
            {templates.map(t => <option key={t.id} value={t.id}>{t.icon} {t.name} ({t.steps.length} kroků)</option>)}
          </select>
          {selectedTemplate && (
            <div style={{ background: "#f8fafc", borderRadius: 8, padding: 10, marginBottom: 10, border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 11, color: "#475569", marginBottom: 6 }}>Kroky které budou přidány:</div>
              {selectedTemplate.steps.map((s, i) => (
                <div key={i} style={{ fontSize: 12, color: "#475569", padding: "2px 0" }}>
                  <span style={{ color: "#334155" }}>{i + 1}. </span>{s}
                </div>
              ))}
            </div>
          )}
          <ModalActions onSave={save} onClose={closeModal} />
        </div></div>
      )}

      {/* Modal: nová šablona */}
      {modal?.type === "addTemplate" && (
        <div style={S.modal}><div style={{ ...S.modalBox, maxHeight: "85vh", overflowY: "auto" }}>
          <ModalHeader title="Nová šablona" onClose={closeModal} />
          <label style={S.label}>Název šablony</label>
          <input style={S.input} value={newTemplate.name} onChange={e => setNewTemplate({ ...newTemplate, name: e.target.value })} placeholder="např. E-commerce projekt" />
          <label style={S.label}>Ikona</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
            {["💻", "🌐", "🏗️", "📣", "⚙️", "🎨", "📦", "🔬", "🎯", "📋", "🚀", "💡"].map(ico => (
              <button key={ico} onClick={() => setNewTemplate({ ...newTemplate, icon: ico })}
                style={{ fontSize: 20, padding: "6px 10px", borderRadius: 8, background: newTemplate.icon === ico ? "#0369a133" : "#f8fafc", border: newTemplate.icon === ico ? "1px solid #6366f1" : "1px solid #e2e8f0", cursor: "pointer" }}>
                {ico}
              </button>
            ))}
          </div>
          <label style={S.label}>Kroky šablony</label>
          {newTemplate.steps.map((step, i) => (
            <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
              <div style={{ width: 22, height: 36, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: "#334155", flexShrink: 0 }}>{i + 1}.</div>
              <input style={{ ...S.input, marginBottom: 0, flex: 1 }}
                value={step}
                onChange={e => {
                  const steps = [...newTemplate.steps];
                  steps[i] = e.target.value;
                  setNewTemplate({ ...newTemplate, steps });
                }}
                placeholder={`Krok ${i + 1}...`}
              />
              {newTemplate.steps.length > 1 && (
                <button onClick={() => setNewTemplate({ ...newTemplate, steps: newTemplate.steps.filter((_, j) => j !== i) })}
                  style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", fontSize: 18, padding: "0 4px" }}>×</button>
              )}
            </div>
          ))}
          <button style={{ ...S.btnGhost, width: "100%", marginBottom: 12, fontSize: 12 }}
            onClick={() => setNewTemplate({ ...newTemplate, steps: [...newTemplate.steps, ""] })}>
            + Přidat krok
          </button>
          <ModalActions onSave={saveNewTemplate} onClose={closeModal} />
        </div></div>
      )}
    </>
  );
}

// ─── NÁKLADY ─────────────────────────────────────────────────────────────────

function Costs({ costs, setCosts, contracts, modal, setModal, closeModal }) {
  const [newC, setNewC] = useState({ date: "", category: "Mzdy", description: "", amount: "", recurring: false, contractId: "" });
  const [filterCat, setFilterCat] = useState("Vše");
  // Přepínač roku dřív nabízel jen napevno "2026" a nešlo ho přepnout —
  // od 1. ledna dalšího roku by graf i čtvrtletní součty potichu zůstaly
  // prázdné, protože by v datech žádný "2026" záznam nebyl (stejná chyba
  // jako dřív v Reportech, tady doplněná stejnou opravou). Roky v přepínači
  // se berou z reálných dat + vždy doplněné o aktuální rok.
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const availableYears = [...new Set([String(new Date().getFullYear()), ...costs.map(c => c.date?.slice(0, 4)).filter(Boolean)])]
    .sort((a, b) => b.localeCompare(a));

  const save = async () => {
    if (!newC.description || !newC.amount) return;
    const { data: row } = await supabase.from("costs").insert({
      date: newC.date, category: newC.category, description: newC.description,
      amount: Number(newC.amount), recurring: newC.recurring,
      contract_id: newC.contractId ? Number(newC.contractId) : null,
    }).select().single();
    if (row) setCosts([...costs, row]);
    setNewC({ date: "", category: "Mzdy", description: "", amount: "", recurring: false, contractId: "" });
    closeModal();
  };

  const deleteCost = async (id) => {
    await supabase.from("costs").delete().eq("id", id);
    setCosts(costs.filter(c => c.id !== id));
  };

  const filtered = filterCat === "Vše" ? costs : costs.filter(c => c.category === filterCat);
  const totalAll = costs.reduce((s, c) => s + c.amount, 0);

  // Per-month totals for bar chart
  const monthlyData = MONTHS.map((m, i) => {
    const monthStr = `${selectedYear}-${String(i + 1).padStart(2, "0")}`;
    return {
      month: m,
      total: costs.filter(c => c.date.startsWith(monthStr)).reduce((s, c) => s + c.amount, 0),
      byCategory: COST_CATEGORIES.reduce((acc, cat) => {
        acc[cat] = costs.filter(c => c.date.startsWith(monthStr) && c.category === cat).reduce((s, c) => s + c.amount, 0);
        return acc;
      }, {}),
    };
  });

  const maxMonthly = Math.max(...monthlyData.map(m => m.total), 1);

  // Category breakdown
  const catTotals = COST_CATEGORIES.map(cat => ({
    cat,
    total: costs.filter(c => c.category === cat).reduce((s, c) => s + c.amount, 0),
    count: costs.filter(c => c.category === cat).length,
  })).filter(c => c.total > 0).sort((a, b) => b.total - a.total);

  const totalForPct = catTotals.reduce((s, c) => s + c.total, 0) || 1;

  // Q totals
  const quarters = [
    { label: "Q1", months: [0, 1, 2] },
    { label: "Q2", months: [3, 4, 5] },
    { label: "Q3", months: [6, 7, 8] },
    { label: "Q4", months: [9, 10, 11] },
  ].map(q => ({
    label: q.label,
    total: q.months.reduce((s, mi) => s + monthlyData[mi].total, 0),
  }));

  return (
    <>
      <div style={S.header}>
        <h1 style={S.h1}>Sledování nákladů {selectedYear}</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {availableYears.map(y => (
            <button key={y} style={{ ...S.btn(selectedYear === y ? "#0369a1" : "#e2e8f0"), border: "1px solid #e2e8f0" }} onClick={() => setSelectedYear(y)}>{y}</button>
          ))}
          <button style={S.btn()} onClick={() => setModal({ type: "addCost" })}>+ Přidat náklad</button>
        </div>
      </div>

      {/* Top stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginBottom: 24 }}>
        {[
          { label: "Náklady celkem (všechny roky)", value: fmtKc(totalAll), color: "#f87171" },
          ...quarters.map(q => ({ label: q.label, value: fmtKc(q.total), color: "#0369a1" })),
        ].map(s => (
          <div key={s.label} style={S.statCard(s.color)}>
            <div style={S.statLabel}>{s.label}</div>
            <div style={S.statValue(s.color)}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Bar chart */}
      <div style={{ ...S.card, marginBottom: 22 }}>
        <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 18, fontSize: 14 }}>Měsíční přehled nákladů {selectedYear}</div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 180 }}>
          {monthlyData.map((m, i) => {
            const barH = maxMonthly > 0 ? Math.round((m.total / maxMonthly) * 150) : 0;
            return (
              <div key={m.month} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                <div style={{ fontSize: 10, color: "#475569", fontWeight: 600 }}>{m.total > 0 ? `${Math.round(m.total / 1000)}k` : ""}</div>
                <div style={{ position: "relative", width: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
                  {/* Stacked bar by category */}
                  <div style={{ width: "100%", display: "flex", flexDirection: "column-reverse", borderRadius: 4, overflow: "hidden", height: barH || 3, minHeight: m.total > 0 ? 8 : 3, background: m.total > 0 ? "transparent" : "#e2e8f0" }}>
                    {COST_CATEGORIES.map(cat => {
                      const catH = maxMonthly > 0 ? (m.byCategory[cat] / maxMonthly) * 150 : 0;
                      if (catH < 1) return null;
                      return <div key={cat} style={{ width: "100%", height: catH, background: CAT_COLORS[cat], opacity: 0.85 }} title={`${cat}: ${fmtKc(m.byCategory[cat])}`} />;
                    })}
                  </div>
                </div>
                <div style={{ fontSize: 10, color: i === 3 ? "#0369a1" : "#475569", fontWeight: i === 3 ? 700 : 400 }}>{m.month}</div>
              </div>
            );
          })}
        </div>
        {/* Legend */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", marginTop: 16 }}>
          {COST_CATEGORIES.map(cat => (
            <div key={cat} style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <div style={{ width: 10, height: 10, borderRadius: 2, background: CAT_COLORS[cat] }} />
              <span style={{ fontSize: 11, color: "#475569" }}>{cat}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={S.grid2}>
        {/* Category breakdown */}
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 16, fontSize: 14 }}>Rozložení dle kategorie</div>
          {catTotals.map(c => (
            <div key={c.cat} style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <div style={{ width: 10, height: 10, borderRadius: 2, background: CAT_COLORS[c.cat] }} />
                  <span style={{ fontSize: 13, color: "#1A1A1A" }}>{c.cat}</span>
                  <span style={{ fontSize: 11, color: "#334155" }}>({c.count}×)</span>
                </div>
                <span style={{ fontSize: 13, fontWeight: 700, color: "#1A1A1A" }}>{fmtKc(c.total)}</span>
              </div>
              <div style={{ height: 5, borderRadius: 3, background: "#e2e8f0", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${(c.total / totalForPct) * 100}%`, background: CAT_COLORS[c.cat], borderRadius: 3 }} />
              </div>
              <div style={{ fontSize: 10, color: "#334155", marginTop: 2 }}>{Math.round((c.total / totalForPct) * 100)}% z celku</div>
            </div>
          ))}
        </div>

        {/* Recurring vs jednorázové */}
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 16, fontSize: 14 }}>Pravidelné vs. jednorázové</div>
          {[
            { label: "Pravidelné náklady", items: costs.filter(c => c.recurring), color: "#0369a1" },
            { label: "Jednorázové náklady", items: costs.filter(c => !c.recurring), color: "#f59e0b" },
          ].map(g => {
            const total = g.items.reduce((s, c) => s + c.amount, 0);
            return (
              <div key={g.label} style={{ marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontSize: 13, color: "#1A1A1A" }}>{g.label}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: g.color }}>{fmtKc(total)}</span>
                </div>
                {g.items.slice(0, 3).map(item => (
                  <div key={item.id} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: 12, color: "#475569" }}>{item.description}</span>
                    <span style={{ fontSize: 12, color: "#475569" }}>{fmtKc(item.amount)}</span>
                  </div>
                ))}
                {g.items.length > 3 && <div style={{ fontSize: 11, color: "#334155", marginTop: 4 }}>+ {g.items.length - 3} dalších</div>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Table */}
      <div style={{ ...S.card, marginTop: 22 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 14 }}>Všechny náklady</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {["Vše", ...COST_CATEGORIES].map(cat => (
              <button key={cat} onClick={() => setFilterCat(cat)}
                style={{ ...S.btn(filterCat === cat ? CAT_COLORS[cat] || "#0369a1" : "#e2e8f0"), padding: "5px 12px", fontSize: 11, border: filterCat === cat ? "none" : "1px solid #e2e8f0" }}>
                {cat}
              </button>
            ))}
          </div>
        </div>
        <table style={S.table}>
          <thead><tr>{["Datum", "Kategorie", "Popis", "Zakázka", "Částka", "Typ", ""].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
          <tbody>
            {filtered.sort((a, b) => b.date.localeCompare(a.date)).map(c => {
              const contr = (contracts || []).find(k => k.id === c.contract_id);
              return (
                <tr key={c.id}>
                  <td style={S.td}>{fmtDateCz(c.date)}</td>
                  <td style={S.td}><span style={S.tag(CAT_COLORS[c.category] || "#0369a1")}>{c.category}</span></td>
                  <td style={{ ...S.td, color: "#1A1A1A" }}>{c.description}</td>
                  <td style={S.td}>{contr ? <span style={S.tag("#34d399")}>🔧 {contr.name}</span> : "—"}</td>
                  <td style={{ ...S.td, color: "#1A1A1A", fontWeight: 700 }}>{fmtKc(c.amount)}</td>
                  <td style={S.td}><span style={S.tag(c.recurring ? "#0369a1" : "#f59e0b")}>{c.recurring ? "Pravidelný" : "Jednorázový"}</span></td>
                  <td style={S.td}>
                    <button onClick={() => deleteCost(c.id)}
                      style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", fontSize: 16 }}>×</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modal?.type === "addCost" && (
        <div style={S.modal}><div style={S.modalBox}>
          <ModalHeader title="Nový náklad" onClose={closeModal} />
          <label style={S.label}>Datum</label>
          <input style={S.input} type="date" value={newC.date} onChange={e => setNewC({ ...newC, date: e.target.value })} />
          <label style={S.label}>Kategorie</label>
          <select style={S.select} value={newC.category} onChange={e => setNewC({ ...newC, category: e.target.value })}>
            {COST_CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
          <label style={S.label}>Popis</label>
          <input style={S.input} value={newC.description} onChange={e => setNewC({ ...newC, description: e.target.value })} />
          <label style={S.label}>Částka (Kč)</label>
          <input style={S.input} type="number" value={newC.amount} onChange={e => setNewC({ ...newC, amount: e.target.value })} />
          <label style={S.label}>Zakázka (volitelné)</label>
          <select style={S.select} value={newC.contractId} onChange={e => setNewC({ ...newC, contractId: e.target.value })}>
            <option value="">— nepřiřazeno —</option>{(contracts || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label style={{ ...S.label, display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input type="checkbox" checked={newC.recurring} onChange={e => setNewC({ ...newC, recurring: e.target.checked })} style={{ accentColor: "#0369a1" }} />
            Pravidelný náklad
          </label>
          <ModalActions onSave={save} onClose={closeModal} />
        </div></div>
      )}
    </>
  );
}

// ─── REPORTY ──────────────────────────────────────────────────────────────────

function Reports({ customers, deals, invoices, costs, employees, projects, contracts, costEntries, dnMaterialCost, dnMaterialClient }) {
  const [period, setPeriod] = useState(String(new Date().getFullYear()));
  const [cashflowEntries, setCashflowEntries] = useState([]);
  // Vlastní rozsah období — dřív šlo vybírat jen celé roky. Když je zapnutý,
  // filtruje se podle skutečného data od-do místo prefixu roku; měsíční graf
  // (vázaný na jeden kalendářní rok) se v tomhle režimu skryje a nahradí ho
  // souhrn za zvolené období.
  const [customRange, setCustomRange] = useState(false);
  const [customFrom, setCustomFrom] = useState(() => `${new Date().getFullYear()}-01-01`);
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));
  const inSelectedPeriod = (dateStr) => {
    if (!dateStr) return false;
    if (customRange) return dateStr >= customFrom && dateStr <= customTo;
    return dateStr.startsWith(period);
  };
  const [exportBusy, setExportBusy] = useState(false);

  // Náklady se dnes vedou na třech nezávislých místech (Náklady, náklady
  // zakázky v Zakázkách, Finanční tok) — fáze 1 propojení: souhrn napříč
  // všemi třemi zdroji podle zakázky, jen pro čtení, žádné sloučení dat.
  useEffect(() => {
    supabase.from("cashflow_entries").select("id, amount, direction, contract_id")
      .eq("direction", "vydaj").not("contract_id", "is", null)
      .then(({ data }) => setCashflowEntries(data || []));
  }, []);

  // Přepínač roku dřív nic nedělal — nabízel jen "2026" a všechny výpočty
  // pod ním počítaly se všemi daty bez ohledu na to, co je vybrané (audit
  // appky, bod 10). Roky v přepínači se teď berou z reálných dat (kdy byly
  // vystaveny faktury / zapsány náklady), vždy doplněné o aktuální rok, a
  // příjmy/náklady/graf se skutečně filtrují podle vybraného roku.
  const availableYears = [...new Set([
    String(new Date().getFullYear()),
    ...invoices.map(i => i.issued?.slice(0, 4)).filter(Boolean),
    ...costs.map(c => c.date?.slice(0, 4)).filter(Boolean),
    ...(costEntries || []).map(e => e.date?.slice(0, 4)).filter(Boolean),
  ])].sort((a, b) => b.localeCompare(a));

  const totalRevenue = invoices.filter(i => i.status === "Zaplacena" && inSelectedPeriod(i.issued)).reduce((s, i) => s + i.amount, 0);
  // Stejná logika jako na Dashboardu — firemní náklady + náklady zakázek +
  // přijaté faktury od dodavatelů, Finanční tok záměrně vynechán kvůli
  // riziku dvojího počítání (viz komentář u totalCosts v Dashboard()).
  // Filtrováno podle vybraného období (rok, nebo vlastní rozsah od-do);
  // dnMaterialCost/dnMaterialClient (marže dodacích listů) jsou zatím jen
  // celofiremní součet za celou dobu — dodací listy nemají zapsané datum,
  // takže je nejde rozpočítat po období.
  const genCosts = costs.filter(c => inSelectedPeriod(c.date)).reduce((s, c) => s + c.amount, 0);
  const jobCosts = (costEntries || []).filter(e => inSelectedPeriod(e.date)).reduce((s, e) => s + (Number(e.amount_cost) || 0), 0) + (dnMaterialCost || 0);
  const receivedInvoicesCost = invoices.filter(i => i.invoice_type === "přijatá" && i.status !== "Storno" && inSelectedPeriod(i.issued))
    .reduce((s, i) => s + (Number(i.amount) || 0) + (Number(i.tax) || 0), 0);
  const totalCosts = genCosts + jobCosts + receivedInvoicesCost;
  // Zisk zahrnuje i marži z dodacích listů (viz stejná oprava v Dashboard()
  // a v contractProfit() v Contracts.jsx) — jinak se náklad materiálu z
  // dodacích listů počítal, ale odpovídající výnos ne.
  const profit = totalRevenue + (dnMaterialClient || 0) - totalCosts;
  const margin = totalRevenue > 0 ? Math.round((profit / totalRevenue) * 100) : 0;

  const wonDeals = deals.filter(d => d.stage === "Vyhráno");
  const conversionRate = deals.length > 0 ? Math.round((wonDeals.length / deals.length) * 100) : 0;
  const avgDealValue = wonDeals.length > 0 ? Math.round(wonDeals.reduce((s, d) => s + d.value, 0) / wonDeals.length) : 0;

  // Monthly revenue vs costs — podle vybraného roku v přepínači (dřív bylo
  // "2026" napevno v kódu bez ohledu na to, co bylo vybrané).
  const monthlyChart = MONTHS.map((m, i) => {
    const monthStr = `${period}-${String(i + 1).padStart(2, "0")}`;
    const rev = invoices.filter(inv => inv.status === "Zaplacena" && inv.issued?.startsWith(monthStr)).reduce((s, inv) => s + inv.amount, 0);
    const cost = costs.filter(c => c.date.startsWith(monthStr)).reduce((s, c) => s + c.amount, 0)
      + (costEntries || []).filter(e => (e.date || "").startsWith(monthStr)).reduce((s, e) => s + (Number(e.amount_cost) || 0), 0)
      + invoices.filter(inv => inv.invoice_type === "přijatá" && inv.status !== "Storno" && inv.issued?.startsWith(monthStr)).reduce((s, inv) => s + (Number(inv.amount) || 0) + (Number(inv.tax) || 0), 0);
    return { month: m, revenue: rev, costs: cost, profit: rev - cost };
  });

  const maxVal = Math.max(...monthlyChart.map(m => Math.max(m.revenue, m.costs)), 1);

  // Top zákazníci dle faktur — za vybrané období
  const topCustomers = customers.map(c => ({
    ...c,
    revenue: invoices.filter(i => i.customerId === c.id && i.status === "Zaplacena" && inSelectedPeriod(i.issued)).reduce((s, i) => s + i.amount, 0),
    invoiceCount: invoices.filter(i => i.customerId === c.id && inSelectedPeriod(i.issued)).length,
  })).filter(c => c.revenue > 0 || c.invoiceCount > 0).sort((a, b) => b.revenue - a.revenue);

  // Pipeline hodnota dle fáze
  const pipelineByStage = STAGES.map(stage => ({
    stage,
    value: deals.filter(d => d.stage === stage).reduce((s, d) => s + d.value, 0),
    count: deals.filter(d => d.stage === stage).length,
  })).filter(s => s.count > 0);

  const totalPipeline = pipelineByStage.reduce((s, p) => s + p.value, 0) || 1;

  // Projekty – rozpočet vs. utraceno
  const projectBudget = projects.reduce((s, p) => s + p.budget, 0);
  const projectSpent = projects.reduce((s, p) => s + p.spent, 0);

  // Náklady podle zakázky napříč třemi evidencemi (Náklady / náklady zakázky / Finanční tok)
  const costOf = (e) => e.amount_cost != null ? Number(e.amount_cost) : Number(e.quantity || 1) * Number(e.unit_price_cost || 0);
  const contractsWithCosts = (contracts || [])
    .map(c => {
      const gen = costs.filter(x => x.contract_id === c.id).reduce((s, x) => s + Number(x.amount || 0), 0);
      const entry = (costEntries || []).filter(x => x.contract_id === c.id).reduce((s, x) => s + costOf(x), 0);
      const cash = cashflowEntries.filter(x => x.contract_id === c.id).reduce((s, x) => s + Number(x.amount || 0), 0);
      return { contract: c, gen, entry, cash, total: gen + entry + cash };
    })
    .filter(r => r.total > 0)
    .sort((a, b) => b.total - a.total);

  return (
    <>
      <div style={S.header}>
        <h1 style={S.h1}>📈 Analytika & reporty</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {!customRange && availableYears.map(y => (
            <button key={y} style={{ ...S.btn(period === y ? "#0369a1" : "#e2e8f0"), border: "1px solid #e2e8f0" }} onClick={() => setPeriod(y)}>{y}</button>
          ))}
          <button onClick={() => setCustomRange(r => !r)} style={{ ...S.btn(customRange ? "#0369a1" : "#e2e8f0"), border: "1px solid #e2e8f0" }}>
            📅 Vlastní rozsah
          </button>
          {customRange && (
            <>
              <input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} style={{ ...S.select, marginBottom: 0, width: 150, padding: "8px 10px" }} />
              <span style={{ color: "#64748b" }}>–</span>
              <input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} style={{ ...S.select, marginBottom: 0, width: 150, padding: "8px 10px" }} />
            </>
          )}
          <button disabled={exportBusy} onClick={async () => {
            setExportBusy(true);
            try {
              const XLSX = await import("xlsx");
              const periodLabel = customRange ? `${customFrom} – ${customTo}` : period;
              const summaryRows = [
                { "Ukazatel": "Období", "Hodnota": periodLabel },
                { "Ukazatel": "Celkový zisk", "Hodnota": profit },
                { "Ukazatel": "Marže (%)", "Hodnota": margin },
                { "Ukazatel": "Příjmy", "Hodnota": totalRevenue },
                { "Ukazatel": "Náklady celkem", "Hodnota": totalCosts },
                { "Ukazatel": "  z toho firemní náklady", "Hodnota": genCosts },
                { "Ukazatel": "  z toho náklady zakázek (vč. dodacích listů)", "Hodnota": jobCosts },
                { "Ukazatel": "  z toho přijaté faktury", "Hodnota": receivedInvoicesCost },
                { "Ukazatel": "Konverzní poměr obchodních případů (%)", "Hodnota": conversionRate },
              ];
              const custRows = topCustomers.map(c => ({ "Zákazník": c.name, "Příjmy": c.revenue, "Počet faktur": c.invoiceCount }));
              const wb = XLSX.utils.book_new();
              const ws1 = XLSX.utils.json_to_sheet(summaryRows);
              ws1["!cols"] = [{ wch: 42 }, { wch: 16 }];
              XLSX.utils.book_append_sheet(wb, ws1, "Souhrn");
              const ws2 = XLSX.utils.json_to_sheet(custRows);
              ws2["!cols"] = [{ wch: 26 }, { wch: 14 }, { wch: 14 }];
              XLSX.utils.book_append_sheet(wb, ws2, "Top zákazníci");
              XLSX.writeFile(wb, `Report-${periodLabel.replace(/\s/g, "")}.xlsx`);
            } catch (e) {
              alert("Export se nepodařil: " + (e?.message || e));
            } finally {
              setExportBusy(false);
            }
          }} style={{ ...S.btnGhost, padding: "8px 14px", fontSize: 12 }}>
            {exportBusy ? "…" : "📊 Export do Excelu"}
          </button>
        </div>
      </div>

      {/* KPI řada */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginBottom: 24 }}>
        {[
          { label: "Celkový zisk", value: fmtKc(profit), sub: `Marže ${margin}%`, color: profit >= 0 ? "#34d399" : "#f87171" },
          { label: "Příjmy", value: fmtKc(totalRevenue), sub: `${invoices.filter(i => i.status === "Zaplacena" && inSelectedPeriod(i.issued)).length} faktur`, color: "#0369a1" },
          { label: "Náklady", value: fmtKc(totalCosts), sub: `firemní ${fmtKc(genCosts)} + zakázky ${fmtKc(jobCosts)} (vč. dodacích listů) + přijaté faktury ${fmtKc(receivedInvoicesCost)}`, color: "#f87171" },
          { label: "Konverzní poměr", value: `${conversionRate}%`, sub: `Ø deal ${fmtKc(avgDealValue)}`, color: "#f59e0b" },
        ].map(k => (
          <div key={k.label} style={S.statCard(k.color)}>
            <div style={S.statLabel}>{k.label}</div>
            <div style={S.statValue(k.color)}>{k.value}</div>
            <div style={{ fontSize: 11, color: "#475569", marginTop: 4 }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Graf příjmy vs náklady — vázaný na jeden kalendářní rok, u vlastního rozsahu nedává smysl */}
      {customRange ? (
        <div style={{ ...S.card, marginBottom: 20, textAlign: "center", color: "#475569", fontSize: 13, padding: "24px 16px" }}>
          📅 Měsíční graf je dostupný jen pro celý rok. KPI výše ale odpovídají zvolenému rozsahu {customFrom} – {customTo}.
        </div>
      ) : (
      <div style={{ ...S.card, marginBottom: 20 }}>
        <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 4, fontSize: 14 }}>Příjmy vs. Náklady — měsíčně</div>
        <div style={{ fontSize: 11, color: "#475569", marginBottom: 16 }}>Zelená = příjmy · Červená = náklady · Tečky = zisk/ztráta</div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 200 }}>
          {monthlyChart.map((m, i) => {
            const revH = Math.round((m.revenue / maxVal) * 160);
            const costH = Math.round((m.costs / maxVal) * 160);
            const isProfit = m.profit >= 0;
            return (
              <div key={m.month} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <div style={{ fontSize: 9, color: isProfit ? "#34d399" : "#f87171", fontWeight: 700 }}>
                  {m.revenue > 0 || m.costs > 0 ? (isProfit ? "▲" : "▼") : ""}
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 160 }}>
                  <div style={{ width: 10, height: revH || 2, background: "#34d399", borderRadius: "2px 2px 0 0", opacity: 0.85 }} title={`Příjmy: ${fmtKc(m.revenue)}`} />
                  <div style={{ width: 10, height: costH || 2, background: "#f87171", borderRadius: "2px 2px 0 0", opacity: 0.85 }} title={`Náklady: ${fmtKc(m.costs)}`} />
                </div>
                <div style={{ fontSize: 9, color: i === 3 ? "#0369a1" : "#334155" }}>{m.month}</div>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 20, marginTop: 12 }}>
          {[["#34d399", "Příjmy"], ["#f87171", "Náklady"]].map(([c, l]) => (
            <div key={l} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div style={{ width: 12, height: 12, background: c, borderRadius: 2 }} />
              <span style={{ fontSize: 11, color: "#475569" }}>{l}</span>
            </div>
          ))}
        </div>
      </div>
      )}

      <div style={S.grid2}>
        {/* Top zákazníci */}
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 16, fontSize: 14 }}>🏆 Top zákazníci dle příjmů</div>
          {topCustomers.map((c, i) => (
            <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <div style={{ width: 22, height: 22, borderRadius: "50%", background: i === 0 ? "#f59e0b" : i === 1 ? "#64748b" : "#cd7c2f", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 800, color: "#f8fafc", flexShrink: 0 }}>{i + 1}</div>
              <div style={S.avatar(avatarColors[i % 6])}>{getInitial(c.name)}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, color: "#1A1A1A", fontWeight: 600 }}>{c.name}</div>
                <div style={{ fontSize: 11, color: "#475569" }}>{c.company} · {c.invoiceCount} faktur</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: "#34d399" }}>{fmtKc(c.revenue)}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Pipeline dle fáze */}
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 16, fontSize: 14 }}>💼 Pipeline hodnota dle fáze</div>
          {pipelineByStage.map(p => (
            <div key={p.stage} style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <span style={S.tag(STAGE_COLORS[p.stage])}>{p.stage}</span>
                  <span style={{ fontSize: 11, color: "#334155" }}>{p.count} deal{p.count > 1 ? "y" : ""}</span>
                </div>
                <span style={{ fontSize: 13, fontWeight: 700, color: "#1A1A1A" }}>{fmtKc(p.value)}</span>
              </div>
              <div style={{ height: 5, borderRadius: 3, background: "#e2e8f0", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${(p.value / totalPipeline) * 100}%`, background: STAGE_COLORS[p.stage], borderRadius: 3 }} />
              </div>
            </div>
          ))}
          <div style={{ ...S.divider, margin: "14px 0" }} />
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ fontSize: 13, color: "#475569" }}>Celková pipeline hodnota</span>
            <span style={{ fontSize: 14, fontWeight: 800, color: "#0369a1" }}>{fmtKc(totalPipeline)}</span>
          </div>
        </div>

        {/* Projekty – rozpočty */}
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 16, fontSize: 14 }}>🏗️ Projekty — rozpočet vs. čerpání</div>
          {projects.map(p => {
            const pct = p.budget > 0 ? Math.round((p.spent / p.budget) * 100) : 0;
            const over = pct > 100;
            return (
              <div key={p.id} style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ fontSize: 13, color: "#1A1A1A" }}>{p.name}</span>
                  <span style={{ fontSize: 12, color: over ? "#f87171" : "#34d399", fontWeight: 700 }}>{pct}%</span>
                </div>
                <div style={{ height: 6, borderRadius: 3, background: "#e2e8f0", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${Math.min(pct, 100)}%`, background: over ? "#f87171" : PROJ_COLORS[p.status], borderRadius: 3 }} />
                </div>
                <div style={{ fontSize: 11, color: "#334155", marginTop: 2 }}>{fmtKc(p.spent)} / {fmtKc(p.budget)}</div>
              </div>
            );
          })}
          <div style={{ ...S.divider, margin: "12px 0" }} />
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ fontSize: 12, color: "#475569" }}>Celkem utraceno / rozpočet</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#1A1A1A" }}>{fmtKc(projectSpent)} / {fmtKc(projectBudget)}</span>
          </div>
        </div>

        {/* Náklady podle zakázky — napříč Náklady / náklady zakázky / Finanční tok */}
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 4, fontSize: 14 }}>🔧 Náklady podle zakázky (napříč evidencemi)</div>
          <div style={{ fontSize: 11, color: "#475569", marginBottom: 10 }}>Součet z modulu Náklady, nákladů zakázky a Finančního toku — jen zakázky, kde je alespoň jedna položka přiřazená.</div>
          <div style={{ fontSize: 11, color: "#f59e0b", background: "#f59e0b1a", border: "1px solid #f59e0b44", borderRadius: 8, padding: "8px 10px", marginBottom: 16 }}>
            ⚠️ Číslo jen sečte tři nezávislé evidence, nekontroluje mezi nimi duplicity — pokud se stejný výdaj zapsal ručně na dvou místech (např. materiál ze skladu se sám propíše do „Náklady zakázky a stejná faktura se zvlášť naskenuje do Finančního toku), započítá se dvakrát. Když částka u zakázky vypadá podezřele vysoko, zkontroluj rozpad níž (Náklady / Náklady zakázky / Finanční tok).
          </div>
          {contractsWithCosts.length === 0 && <div style={{ fontSize: 12, color: "#334155" }}>Zatím žádné náklady přiřazené k zakázce. Přiřaď zakázku při zápisu v Nákladech nebo Finančním toku.</div>}
          {contractsWithCosts.map(r => (
            <div key={r.contract.id} style={{ marginBottom: 12, paddingBottom: 12, borderBottom: "1px solid #e2e8f0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ fontSize: 13, color: "#e2e8f0", fontWeight: 600 }}>{r.contract.name}</span>
                <span style={{ fontSize: 13, fontWeight: 800, color: "#1A1A1A" }}>{fmtKc(r.total)}</span>
              </div>
              <div style={{ display: "flex", gap: 10, fontSize: 11, color: "#475569" }}>
                {r.gen > 0 && <span>Náklady: {fmtKc(r.gen)}</span>}
                {r.entry > 0 && <span>Náklady zakázky: {fmtKc(r.entry)}</span>}
                {r.cash > 0 && <span>Finanční tok: {fmtKc(r.cash)}</span>}
              </div>
            </div>
          ))}
        </div>

        {/* HR přehled */}
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 16, fontSize: 14 }}>👤 HR — mzdové náklady dle oddělení</div>
          {(() => {
            const depts = [...new Set(employees.map(e => e.department))];
            const deptData = depts.map(d => ({
              dept: d,
              count: employees.filter(e => e.department === d).length,
              salary: employees.filter(e => e.department === d && e.status === "Aktivní").reduce((s, e) => s + e.salary, 0),
            })).sort((a, b) => b.salary - a.salary);
            const maxSalary = Math.max(...deptData.map(d => d.salary), 1);
            return deptData.map((d, i) => (
              <div key={d.dept} style={{ marginBottom: 13 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: avatarColors[i % 6] }} />
                    <span style={{ fontSize: 13, color: "#1A1A1A" }}>{d.dept}</span>
                    <span style={{ fontSize: 11, color: "#334155" }}>{d.count} os.</span>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "#1A1A1A" }}>{fmtKc(d.salary)}</span>
                </div>
                <div style={{ height: 5, borderRadius: 3, background: "#e2e8f0", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${(d.salary / maxSalary) * 100}%`, background: avatarColors[i % 6], borderRadius: 3 }} />
                </div>
              </div>
            ));
          })()}
        </div>
      </div>

      {/* Ziskovost jednotlivých zakázek — rozpočet proti skutečnosti */}
      <div style={{ marginTop: 20 }}><ZiskovostZakazek /></div>
    </>
  );
}

// ─── AI ASISTENT ──────────────────────────────────────────────────────────────

// AI asistent dřív vypadal jako hotová funkce (chat, návrhy otázek), ale
// volal Anthropic API napřímo z prohlížeče bez API klíče a bez serverové
// vrstvy, která by ho doplnila — každý dotaz tak vždy skončil chybou, aniž
// by to bylo z UI poznat. Než bude mít appka backend, který klíč bezpečně
// doplní, modul se místo nefunkčního chatu jasně označuje jako mimo provoz
// (audit appky, bod 1).
function AIAssistant() {
  return (
    <>
      <div style={S.header}>
        <div>
          <h1 style={S.h1}>🤖 AI Asistent</h1>
          <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>Dočasně mimo provoz</div>
        </div>
      </div>

      <div style={{ ...S.card, textAlign: "center", padding: "48px 32px" }}>
        <div style={{ fontSize: 40, marginBottom: 14 }}>🚧</div>
        <div style={{ fontSize: 16, fontWeight: 700, color: "#1A1A1A", marginBottom: 8 }}>AI asistent je momentálně mimo provoz</div>
        <div style={{ fontSize: 13, color: "#475569", maxWidth: 460, margin: "0 auto", lineHeight: 1.6 }}>
          Tenhle modul zatím chybí bezpečné napojení na AI (potřebuje serverovou část, která doplní přístupový klíč — appka ho z bezpečnostních důvodů nemůže mít přímo v prohlížeči). Dokud to nebude hotové, sem se raději nezadávejte — nic by se neodeslalo.
        </div>
      </div>
    </>
  );
}

// ─── KALENDÁŘ ────────────────────────────────────────────────────────────────

const WORK_TYPES = {
  "Zakázka":     { color: "#0369a1", bg: "#dbeafe" },
  "Servis":      { color: "#F5821F", bg: "#ffedd5" },
  "Hrubé práce": { color: "#dc2626", bg: "#fee2e2" },
  "Nedodělek":   { color: "#d97706", bg: "#fef3c7" },
  "Reklamace":   { color: "#7c3aed", bg: "#ede9fe" },
};

// ─── Rychlé zadání — chytré (pravidlové, bez AI) rozpoznání zkratkovitého
// textu do pořádné kalendářní události. Zvládá: dnes/zítra/pozítří, název
// dne v týdnu, datum "15.9." nebo "15.9.2026", typ práce podle klíčových
// slov, telefonní číslo, časový rozsah ("9-13") a spárování zákazníka podle
// existující evidence (jméno/firma). Cokoli nerozpozná, dá do popisu, ať se
// žádná informace neztratí.
const CZ_WEEKDAYS_FULL = ["neděle", "pondělí", "úterý", "středa", "čtvrtek", "pátek", "sobota"];
const WORK_TYPE_KEYWORDS = [
  ["reklamace", "Reklamace"], ["reklamaci", "Reklamace"], ["reklamaci", "Reklamace"],
  ["servis", "Servis"], ["servisní", "Servis"], ["servisku", "Servis"],
  ["hrubé práce", "Hrubé práce"], ["hrubé", "Hrubé práce"], ["hrubka", "Hrubé práce"], ["hrubku", "Hrubé práce"],
  ["nedodělek", "Nedodělek"], ["nedodelek", "Nedodělek"],
  ["zakázka", "Zakázka"], ["zakázku", "Zakázka"],
];

function stripDiacritics(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function parseShorthandDate(rawLowerNoDia, todayDate) {
  const today = new Date(todayDate); today.setHours(0, 0, 0, 0);
  if (/\bdnes\b/.test(rawLowerNoDia)) return fmt(today);
  if (/\bpozitri\b/.test(rawLowerNoDia)) { const d = new Date(today); d.setDate(d.getDate() + 2); return fmt(d); }
  if (/\bzitra\b/.test(rawLowerNoDia)) { const d = new Date(today); d.setDate(d.getDate() + 1); return fmt(d); }
  for (let i = 0; i < 7; i++) {
    const wd = stripDiacritics(CZ_WEEKDAYS_FULL[i]).toLowerCase();
    if (new RegExp("\\b" + wd + "\\b").test(rawLowerNoDia)) {
      const d = new Date(today);
      let diff = (i - d.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      d.setDate(d.getDate() + diff);
      return fmt(d);
    }
  }
  const m = rawLowerNoDia.match(/\b(\d{1,2})\.\s*(\d{1,2})\.(?:\s*(\d{4}))?/);
  if (m) {
    const day = Number(m[1]), month = Number(m[2]), year = m[3] ? Number(m[3]) : today.getFullYear();
    const d = new Date(year, month - 1, day);
    if (!m[3] && d < today) d.setFullYear(d.getFullYear() + 1);
    return fmt(d);
  }
  return fmt(today);
}

function parseShorthandWorkType(rawLowerNoDia) {
  for (const [kw, val] of WORK_TYPE_KEYWORDS) {
    if (rawLowerNoDia.includes(stripDiacritics(kw))) return val;
  }
  return "Zakázka";
}

function findShorthandCustomer(rawText, customers) {
  // Porovnává jednotlivá slova jména/firmy (ne celé pole najednou) — v textu
  // typicky bude jen "Novák", ne celé "Jan Novák". Krátká obecná slova (méně
  // než 4 znaky, např. "FVE", "a.s.") se do skóre nepočítají, ať nezpůsobí
  // náhodné shody napříč více zákazníky.
  const norm = stripDiacritics(rawText.toLowerCase());
  let best = null, bestScore = 0;
  for (const c of customers || []) {
    let score = 0;
    for (const field of [c.name, c.company]) {
      if (!field) continue;
      const words = stripDiacritics(field.toLowerCase()).split(/\s+/).filter(w => w.length >= 4);
      for (const w of words) {
        const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp("\\b" + esc + "\\b").test(norm)) score += w.length;
      }
    }
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return best;
}

function parseShorthandEvent(rawText, { customers, todayDate }) {
  const noDia = stripDiacritics(rawText.toLowerCase());
  const date = parseShorthandDate(noDia, todayDate);
  const work_type = parseShorthandWorkType(noDia);
  const phoneMatch = rawText.match(/(?:\+420\s?)?\b\d{3}\s?\d{3}\s?\d{3}\b/);
  const phone = phoneMatch ? phoneMatch[0] : "";
  const timeMatch = rawText.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*-\s*(\d{1,2})(?:[:.](\d{2}))?\b/);
  const timeRange = timeMatch ? timeMatch[0] : "";
  const customer = findShorthandCustomer(rawText, customers);

  const titleBits = [work_type];
  if (customer) titleBits.push(customer.name || customer.company);
  else {
    const firstBit = rawText.split(/[,\n]/)[0].trim();
    if (firstBit && firstBit.length <= 60) titleBits.push(firstBit);
  }

  return {
    date,
    work_type,
    title: titleBits.join(" – "),
    customer_name: customer?.name || "",
    customer_company: customer?.company || "",
    address: customer?.address || "",
    contact_name: customer?.name || "",
    contact_phone: phone || customer?.phone || "",
    work_description: rawText + (timeRange ? `\nČas: ${timeRange}` : ""),
    contract_id: "",
    customer,
    unmatchedNameGuess: !customer ? rawText.split(/[,\n]/)[0].trim() : "",
    unmatchedPhoneGuess: phone,
  };
}

// ─── Rychlá poptávka — pro rychlý zápis telefonátu. Na rozdíl od kalendářní
// zkratky tady může jít o úplně NOVÉHO zákazníka (kdo volá poprvé), takže
// když appka nikoho nenajde v evidenci, založí nový kontakt rovnou z toho,
// co poznala (jméno, telefon) — ať se neztratí kontakt, i když ho ještě
// nemáme v databázi.
function parseShorthandDeal(rawText, { customers }) {
  const phoneMatch = rawText.match(/(?:\+420\s?)?\b\d{3}\s?\d{3}\s?\d{3}\b/);
  const phone = phoneMatch ? phoneMatch[0] : "";

  // Odhadovaná hodnota — počítá se, jen když je u čísla jasné klíčové slovo
  // (Kč/tis), ať si to appka nesplete s telefonem nebo jiným číslem v textu.
  // Zkusí nejdřív "150 tis Kč" / "150000 Kč" (aby se z popisu odstranilo
  // celé i s "Kč"), a jen když to nesedí, samotné "150 tis" bez Kč.
  let valueMatch = rawText.match(/\d[\d\s]{1,9}\s*(?:tis(?:íc)?\.?\s*)?kč\.?/i);
  let isThousands = valueMatch ? /tis/i.test(valueMatch[0]) : false;
  if (!valueMatch) {
    valueMatch = rawText.match(/\d[\d\s]{1,9}\s*tis(?:íc)?\.?/i);
    isThousands = !!valueMatch;
  }
  let value = 0;
  if (valueMatch) {
    const numPart = valueMatch[0].match(/\d[\d\s]*/)[0];
    let num = Number(numPart.replace(/\s/g, ""));
    if (isThousands) num *= 1000;
    value = num;
  }

  const customer = findShorthandCustomer(rawText, customers);

  let description = rawText;
  if (phoneMatch) description = description.replace(phoneMatch[0], "");
  if (valueMatch) description = description.replace(valueMatch[0], "");
  description = description.replace(/,\s*,/g, ",").replace(/\s{2,}/g, " ").replace(/^[,\s]+|[,\s]+$/g, "").trim();

  let newCustomerName = "";
  if (!customer) {
    const firstChunk = rawText.split(",")[0].replace(phone, "").trim();
    newCustomerName = firstChunk || "Nový kontakt";
    // jméno nového zákazníka se v popisu neopakuje
    if (description.startsWith(firstChunk)) description = description.slice(firstChunk.length).replace(/^[,\s]+/, "").trim();
  }

  return { phone, value, customer, newCustomerName, description: description || rawText };
}

function findShorthandEmployee(rawText, employees) {
  const norm = stripDiacritics(rawText.toLowerCase());
  let best = null, bestScore = 0;
  for (const e of employees || []) {
    if (!e.name) continue;
    const words = stripDiacritics(e.name.toLowerCase()).split(/\s+/).filter(w => w.length >= 3);
    let score = 0;
    for (const w of words) {
      const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp("\\b" + esc + "\\b").test(norm)) score += w.length;
    }
    if (score > bestScore) { best = e; bestScore = score; }
  }
  return best;
}

// ─── Rychlé zadání úkolu — jako u Kalendáře/Rychlé poptávky, ale bez
// automatického "dnes": termín se doplní, jen když text obsahuje rozpoznatelný
// datumový výraz (dnes/zítra/pozítří/den v týdnu/DD.MM.) — jinak zůstane
// prázdný, protože spousta úkolů nemá pevný termín.
function parseShorthandTask(rawText, { employees, todayDate }) {
  const noDia = stripDiacritics(rawText.toLowerCase());
  let priority = "Střední";
  if (/!!!/.test(rawText) || /\b(urgentni|dulezite|vysoka priorita|asap|hned)\b/.test(noDia)) priority = "Vysoká";
  else if (/\b(nizka priorita|az bude cas|neni spech)\b/.test(noDia)) priority = "Nízká";

  const hasDateHint = /\bdnes\b|\bzitra\b|\bpozitri\b|\b\d{1,2}\.\s*\d{1,2}\.?/.test(noDia)
    || CZ_WEEKDAYS_FULL.some(w => new RegExp("\\b" + stripDiacritics(w).toLowerCase() + "\\b").test(noDia));
  const due = hasDateHint ? parseShorthandDate(noDia, todayDate) : "";

  const assignee = findShorthandEmployee(rawText, employees);

  return { title: rawText.trim(), due, priority, assignedTo: assignee?.name || "" };
}

function CalendarModule({ currentUser, employees, contracts: contractsProp, customers, setCustomers, tasks, invoices, calendarEvents, setCalendarEvents, setTab }) {
  // Seznam zakázek z App se načítá jen při spuštění — zakázka založená mezitím jinde
  // (Průběh, nabídka, jiný uživatel) by ve výběru chyběla. Při otevření formuláře
  // se proto zakázky načtou znovu.
  const [cerstveZakazky, setCerstveZakazky] = useState(null);
  const contracts = cerstveZakazky || contractsProp;
  // Průběh zakázek: nová zakázka (poptávka, příprava…) ještě nemusí mít zakázku
  // v Ekonomice — i tak jde naplánovat do kalendáře (akce se uloží s prubeh_id
  // a databáze ji ke zakázce připojí, jakmile vznikne).
  const [prubehyKal, setPrubehyKal] = useState([]);
  const obnovZakazky = useCallback(async () => {
    const [{ data }, { data: pr }] = await Promise.all([
      supabase.from("contracts").select("id, name, status, customer_id, code, type, address").order("name"),
      supabase.from("zakazky_prubeh").select("id, nazev, typ, faze, stav, contract_id, customer_id, misto_adresa, misto_telefon").neq("stav", "prohrana").neq("stav", "uzavrena"),
    ]);
    if (data) setCerstveZakazky(data);
    if (pr) setPrubehyKal(pr);
    const { data: cs } = await supabase.from("customers").select("*").order("id");
    if (cs && setCustomers) setCustomers((prev) => (cs.length > (prev || []).length ? cs.map((c) => ({ ...c, customerId: c.customer_id })) : prev));
  }, [setCustomers]);
  const isAdmin = currentUser?.role === "admin" || currentUser?.role === "manager";
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [filterEmp, setFilterEmp] = useState(isAdmin ? "all" : String(currentUser?.id));
  const [eventSearch, setEventSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [kopieZ, setKopieZ] = useState(null); // akce, ze které se dělá kopie
  useEffect(() => { if (showAdd) Promise.resolve().then(obnovZakazky); else Promise.resolve().then(() => setKopieZ(null)); }, [showAdd, obnovZakazky]);
  const [editEventId, setEditEventId] = useState(null); // null = přidání nové události, id = úprava existující
  const [detailEvent, setDetailEvent] = useState(null);
  // Podklady k zakázce otevřené akce (předávací list, specifikace z nabídky)
  const [detailPodklady, setDetailPodklady] = useState(null); // { eventId, zak, quote }
  useEffect(() => {
    if (!detailEvent || (!detailEvent.prubeh_id && !detailEvent.contract_id)) return undefined;
    let zruseno = false;
    (async () => {
      const dotaz = supabase.from("zakazky_prubeh").select("*");
      const { data: zaky } = detailEvent.prubeh_id ? await dotaz.eq("id", detailEvent.prubeh_id) : await dotaz.eq("contract_id", detailEvent.contract_id);
      const zak = (zaky || [])[0];
      if (!zak || zruseno) return;
      const { data: quote } = zak.quote_id ? await supabase.from("quotes").select("id, cislo, name, type, data").eq("id", zak.quote_id).maybeSingle() : { data: null };
      if (!zruseno) setDetailPodklady({ eventId: detailEvent.id, zak, quote });
    })();
    return () => { zruseno = true; };
  }, [detailEvent]);
  const [form, setForm] = useState({
    date: fmt(today), date_to: "", vikendy: false, dalsi_zamestnanci: [], work_type: "Zakázka", title: "",
    customer_name: "", customer_company: "", address: "",
    contact_name: "", contact_phone: "", work_description: "",
    contract_id: "", employee_id: currentUser?.id || "", na_starosti: "", cas_od: null, cas_do: null,
  });

  // Osobní Outlook připojení — každý zaměstnanec svoje, jednosměrně (appka → Outlook).
  const [outlookConn, setOutlookConn] = useState(null);
  const [outlookBusy, setOutlookBusy] = useState(false);
  useEffect(() => { outlookCal.getConnection().then(setOutlookConn); }, []);

  // Tiché automatické dotažení: jakmile mám Outlook připojený, při otevření
  // Kalendáře se samy (bez klikání a bez hlášky) pošlou moje vlastní události,
  // které tam ještě nejsou — typicky např. denní Kontrolní hlášení firmy
  // založené naplánovanou úlohou na pozadí.
  useEffect(() => {
    if (!outlookConn || !currentUser?.id) return;
    const cutoff = fmt(new Date(Date.now() - 7 * 86400000));
    const pending = calendarEvents.filter(e => String(e.employee_id) === String(currentUser.id) && e.date >= cutoff && !e.outlook_event_id);
    if (pending.length === 0) return;
    (async () => {
      for (const ev of pending) {
        try {
          const outlookId = await outlookCal.pushCalendarEvent(ev);
          await supabase.from("calendar_events").update({ outlook_event_id: outlookId }).eq("id", ev.id);
          setCalendarEvents(prev => prev.map(e => e.id === ev.id ? { ...e, outlook_event_id: outlookId } : e));
        } catch (e) { console.error("Tichá synchronizace do Outlooku selhala:", e); }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlookConn, calendarEvents.length]);

  const connectOutlook = () => outlookCal.login();
  const disconnectOutlook = async () => {
    if (!confirm("Odpojit Outlook kalendář? Už vytvořené události v Outlooku zůstanou, jen se přestanou dál synchronizovat.")) return;
    await outlookCal.disconnect();
    setOutlookConn(null);
  };

  // Ručně dotáhne moje vlastní akce (za posledních 7 dní + do budoucna) do
  // Outlooku — potřeba hlavně pro akce, které mi založil někdo jiný (manažer),
  // protože ty se automaticky pošlou až teď, ne v okamžiku vzniku (na to by
  // byl potřeba přístup k mému tokenu odjinud, což si appka schválně nedovolí).
  const syncMyEventsToOutlook = async () => {
    if (!outlookConn || !currentUser?.id) return;
    setOutlookBusy(true);
    const cutoff = fmt(new Date(Date.now() - 7 * 86400000));
    const mine = calendarEvents.filter(e => String(e.employee_id) === String(currentUser.id) && e.date >= cutoff);
    try {
      for (const ev of mine) {
        const outlookId = await outlookCal.pushCalendarEvent(ev);
        if (outlookId !== ev.outlook_event_id) {
          await supabase.from("calendar_events").update({ outlook_event_id: outlookId }).eq("id", ev.id);
          setCalendarEvents(prev => prev.map(e => e.id === ev.id ? { ...e, outlook_event_id: outlookId } : e));
        }
      }
      alert(`Hotovo — synchronizováno ${mine.length} událostí do Outlooku.`);
    } catch (e) {
      alert("Synchronizace s Outlookem selhala: " + e.message);
    } finally {
      setOutlookBusy(false);
    }
  };

  // Odebíraný kalendář (ICS odkaz) — funguje bez OAuth/hesla pro jakoukoli
  // appku, co umí "Přidat odebíraný kalendář" (iPhone, Outlook, Google).
  // Token je uložený v RLS chráněné tabulce ics_feed_tokens (jen vlastník ho
  // smí číst/založit), takže odkaz nikdo cizí neuhodne ani nevytáhne z appky.
  const [icsLink, setIcsLink] = useState(null);
  const [showIcsLink, setShowIcsLink] = useState(false);
  const revealIcsLink = async () => {
    const authId = currentUser?.authId;
    if (!authId) return;
    let { data } = await supabase.from("ics_feed_tokens").select("token").eq("profile_id", authId).maybeSingle();
    if (!data) {
      const { data: inserted, error } = await supabase.from("ics_feed_tokens").insert({ profile_id: authId }).select("token").single();
      if (error) { alert("Nepodařilo se vytvořit odkaz: " + error.message); return; }
      data = inserted;
    }
    setIcsLink(`${window.location.origin}/api/calendar-feed?token=${data.token}`);
    setShowIcsLink(true);
  };

  // Rychlé zadání — napíšu zkratkovitě, appka to rozpozná a před uložením
  // ukáže náhled (datum, typ, zákazník, kontakt), ať jde chybu v rozpoznání
  // ještě opravit nebo zadání zrušit, místo aby se rovnou uložilo naslepo.
  // Uloží se vždy pod mě, díky auto-syncu výše se to samo dotáhne i do
  // mého Outlooku/iPhone kalendáře.
  const [quickText, setQuickText] = useState("");
  const [quickToast, setQuickToast] = useState("");
  const [quickPreview, setQuickPreview] = useState(null);
  // { customer, linkedEventId } — po Rychlém zadání appka nabídne doplnění
  // údajů zákazníka (nový, nebo starší s mezerami v profilu).
  const [completingCustomer, setCompletingCustomer] = useState(null);

  const quickPreviewParse = () => {
    const text = quickText.trim();
    if (!text || !currentUser?.id) return;
    setQuickPreview(parseShorthandEvent(text, { customers, todayDate: new Date() }));
  };

  const quickAddSave = async () => {
    const parsed = quickPreview;
    if (!parsed || !currentUser?.id) return;
    const emp = employees.find(e => e.id === Number(currentUser.id));
    const { customer, unmatchedNameGuess, unmatchedPhoneGuess, ...eventFields } = parsed;
    const payload = {
      ...eventFields,
      employee_id: Number(currentUser.id),
      employee_name: emp ? emp.name : currentUser.name,
      contract_id: null,
    };
    const { data, error } = await supabase.from("calendar_events").insert(payload).select().single();
    if (error) { alert("Nepodařilo se uložit: " + error.message); return; }
    setCalendarEvents(prev => [...prev, data]);
    setQuickText("");
    setQuickPreview(null);
    setQuickToast(`✅ Uloženo: ${parsed.date} · ${parsed.work_type}${parsed.customer_name ? " · " + parsed.customer_name : ""}`);
    setTimeout(() => setQuickToast(""), 5000);

    let candidate = customer;
    if (!candidate && unmatchedNameGuess) {
      candidate = { name: unmatchedNameGuess, phone: unmatchedPhoneGuess, company: "", email: "", address: "" };
    }
    if (customerNeedsCompletion(candidate)) {
      setCompletingCustomer({ customer: candidate, linkedEventId: data.id });
    }
  };

  const handleCustomerCompleted = async (savedCustomer) => {
    setCustomers(prev => prev.some(c => c.id === savedCustomer.id)
      ? prev.map(c => c.id === savedCustomer.id ? savedCustomer : c)
      : [...prev, savedCustomer]);
    const linkedEventId = completingCustomer?.linkedEventId;
    if (linkedEventId) {
      const patch = {
        customer_name: savedCustomer.name || "", customer_company: savedCustomer.company || "",
        address: savedCustomer.address || "", contact_name: savedCustomer.name || "", contact_phone: savedCustomer.phone || "",
      };
      await supabase.from("calendar_events").update(patch).eq("id", linkedEventId);
      setCalendarEvents(prev => prev.map(e => e.id === linkedEventId ? { ...e, ...patch } : e));
    }
    setCompletingCustomer(null);
  };

  const fmt2 = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;

  const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
  const firstDayOfMonth = (y, m) => { const d = new Date(y, m, 1).getDay(); return (d + 6) % 7; };

  // Týdenní zobrazení: řádky = zaměstnanci, sloupce = Po–Ne (plánovací tabule)
  const pondeli = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const [zobrazeni, setZobrazeni] = useState(() => { try { return localStorage.getItem("proudos_kalendar_zobrazeni") || "mesic"; } catch { return "mesic"; } });
  const [tydenOd, setTydenOd] = useState(() => pondeli(today));
  const zmenZobrazeni = (z) => {
    setZobrazeni(z);
    try { localStorage.setItem("proudos_kalendar_zobrazeni", z); } catch { /* bez úložiště */ }
    if (z === "tyden") setTydenOd(viewYear === today.getFullYear() && viewMonth === today.getMonth() ? pondeli(today) : new Date(viewYear, viewMonth, 1 - ((new Date(viewYear, viewMonth, 1).getDay() + 6) % 7)));
    else { setViewYear(tydenOd.getFullYear()); setViewMonth(tydenOd.getMonth()); }
  };
  const posunTyden = (o) => setTydenOd(d => { const x = new Date(d); x.setDate(x.getDate() + 7 * o); setViewYear(x.getFullYear()); setViewMonth(x.getMonth()); return x; });

  const prevMonth = () => { if (zobrazeni === "tyden") return posunTyden(-1); if (viewMonth === 0) { setViewYear(y => y-1); setViewMonth(11); } else setViewMonth(m => m-1); };
  const nextMonth = () => { if (zobrazeni === "tyden") return posunTyden(1); if (viewMonth === 11) { setViewYear(y => y+1); setViewMonth(0); } else setViewMonth(m => m+1); };

  const visibleEvents = calendarEvents.filter(e => {
    if (filterEmp === "all") return true;
    return String(e.employee_id) === filterEmp;
  });

  const eventsOnDay = (dateStr) => visibleEvents.filter(e => e.date === dateStr).sort(poradiAkce);

  // Úkoly s termínem daný den (nedokončené) a vydané faktury po splatnosti se
  // stejným datem splatnosti — zobrazí se v mřížce vedle kalendářních událostí,
  // ať uživatel vidí všechny termíny na jednom místě bez nutnosti přepínat modul.
  const tasksOnDay = (dateStr) => (tasks || []).filter(t => t.due === dateStr && !t.done);
  const overdueInvoicesOnDay = (dateStr) => (invoices || []).filter(inv => {
    if (inv.invoice_type !== "vydaná" || inv.due !== dateStr) return false;
    return getInvoicePaymentInfo(inv).isOverdue;
  });

  // Dny rozsahu od–do; u vícedenního rozsahu se víkendy přeskočí, pokud
  // není zaškrtnuto „včetně víkendů“. Jednodenní akce platí i o víkendu.
  const dnyRozsahu = (od, doDne, vikendy) => {
    if (!od) return [];
    const [y, m, d] = od.split("-").map(Number);
    const konec = doDne && doDne > od ? doDne : od;
    if (konec === od) return [od];
    const dny = [];
    for (let dt = new Date(y, m - 1, d); fmt2(dt) <= konec && dny.length < 370; dt.setDate(dt.getDate() + 1)) {
      const den = dt.getDay();
      if (vikendy || (den !== 0 && den !== 6)) dny.push(fmt2(dt));
    }
    return dny;
  };
  const prazdnyForm = () => ({ date: fmt(today), date_to: "", vikendy: false, dalsi_zamestnanci: [], work_type: "Zakázka", title: "", customer_name: "", customer_company: "", address: "", contact_name: "", contact_phone: "", work_description: "", contract_id: "", prubeh_id: null, employee_id: currentUser?.id || "", na_starosti: "", cas_od: null, cas_do: null });

  const poslatDoOutlooku = async (ev) => {
    if (!outlookConn || String(ev.employee_id) !== String(currentUser.id)) return;
    try {
      // max. 10 s — zaseknutý Outlook (obnova přihlášení) nesmí blokovat kalendář
      const outlookId = await Promise.race([
        outlookCal.pushCalendarEvent(ev),
        new Promise((_, rej) => setTimeout(() => rej(new Error("Outlook neodpověděl do 10 s")), 10000)),
      ]);
      if (outlookId !== ev.outlook_event_id) {
        await supabase.from("calendar_events").update({ outlook_event_id: outlookId }).eq("id", ev.id);
        setCalendarEvents(prev => prev.map(e => e.id === ev.id ? { ...e, outlook_event_id: outlookId } : e));
      }
    } catch (e) { console.error("Outlook push selhal:", e); }
  };

  // Uloží akci; s rozsahem od–do a dalšími zaměstnanci založí kopii pro
  // každý den a každého člověka (jeden řádek = jeden den jednoho člověka).
  // Vlastní akce se rovnou pošlou do Outlooku, cizí si dotáhne majitel.
  const saveEvent = async () => {
    const { date_to, vikendy, dalsi_zamestnanci, ...zaklad } = form;
    if (form.work_type === "Zakázka" && !form.contract_id && !form.prubeh_id) { alert("U typu „Zakázka“ vyber zakázku — jinak se akce nepropojí s Průběhem, docházkou ani jízdami. Pro obecnou akci zvol jiný typ práce."); return; }
    if (form.cas_od !== null && !form.cas_od) { alert("Vyplň čas od (nebo zvol „Celý den“)."); return; }
    if (form.cas_od && form.cas_do && form.cas_do <= form.cas_od) { alert("Čas do musí být později než čas od."); return; }
    const dny = dnyRozsahu(form.date, date_to, vikendy);
    if (dny.length === 0) { alert("V zadaném rozsahu není žádný pracovní den — zaškrtni „včetně víkendů“ nebo uprav datum."); return; }
    if (kopieZ && isAdmin && !form.employee_id && !(dalsi_zamestnanci || []).length) { alert("Vyber, komu se má akce zkopírovat."); return; }
    const hlavni = Number(isAdmin ? (kopieZ ? form.employee_id : (form.employee_id || currentUser.id)) : currentUser.id);
    const lide = [hlavni, ...(isAdmin ? (dalsi_zamestnanci || []).map(Number) : [])].filter((id, i, a) => id && a.indexOf(id) === i);
    const pocet = dny.length * lide.length;
    const tvar = (n, j, d, m) => n === 1 ? j : n < 5 ? d : m;
    if (pocet > 1 && !window.confirm("Založí se " + pocet + " " + tvar(pocet, "akce", "akce", "akcí") + " (" + dny.length + " " + tvar(dny.length, "den", "dny", "dní") + " × " + lide.length + " " + tvar(lide.length, "člověk", "lidé", "lidí") + "). Pokračovat?")) return;
    const radek = (empId, date) => {
      const emp = employees.find(e => e.id === empId);
      return { ...zaklad, date, employee_id: empId, employee_name: emp ? emp.name : currentUser.name, contract_id: form.contract_id ? Number(form.contract_id) : null, na_starosti: form.na_starosti || null, cas_od: form.cas_od || null, cas_do: form.cas_od ? (form.cas_do || null) : null };
    };
    const nove = [];
    const doOutlooku = [];
    for (const empId of lide) for (const den of dny) nove.push(radek(empId, den));
    if (editEventId) {
      const existing = calendarEvents.find(e => e.id === editEventId);
      const payload = nove.shift();
      const { error } = await supabase.from("calendar_events").update(payload).eq("id", editEventId);
      if (error) { alert("Úpravu se nepodařilo uložit: " + error.message); return; }
      const updated = { ...existing, ...payload };
      setCalendarEvents(prev => prev.map(e => e.id === editEventId ? updated : e));
      // Outlook PATCH namísto nové akce — pushCalendarEvent podle
      // outlook_event_id sám pozná, že se má existující akce jen upravit.
      doOutlooku.push(updated);
    }
    if (nove.length > 0) {
      const { data, error } = await supabase.from("calendar_events").insert(nove).select();
      if (error) { alert("Akce se nepodařilo uložit: " + error.message); return; }
      setCalendarEvents(prev => [...prev, ...(data || [])]);
      doOutlooku.push(...(data || []));
    }
    setShowAdd(false);
    setEditEventId(null);
    setForm(prazdnyForm());
    // do Outlooku až po uložení všeho (dřív zaseknutý Outlook zastavil uložení kopií pro další lidi)
    for (const ev of doOutlooku) await poslatDoOutlooku(ev);
  };

  // Předvyplní formulář daty existující události a otevře stejný modal jako
  // "Přidat událost" — dřív šlo z detailu jen Smazat, takže i drobná oprava
  // (překlep v adrese, špatný čas) znamenala smazat a založit celou akci
  // znovu (a ztratit propojení s Outlookem).
  const formZAkce = (ev) => ({
      date: ev.date || fmt(today), date_to: "", vikendy: false, dalsi_zamestnanci: [], work_type: ev.work_type || "Zakázka", title: ev.title || "",
      customer_name: ev.customer_name || "", customer_company: ev.customer_company || "", address: ev.address || "",
      contact_name: ev.contact_name || "", contact_phone: ev.contact_phone || "", work_description: ev.work_description || "",
      contract_id: ev.contract_id ? String(ev.contract_id) : "", employee_id: ev.employee_id || currentUser?.id || "",
      na_starosti: ev.na_starosti || "", prubeh_id: ev.prubeh_id || null,
      cas_od: ev.cas_od ? String(ev.cas_od).slice(0, 5) : null, cas_do: ev.cas_do ? String(ev.cas_do).slice(0, 5) : null,
  });
  const startEditEvent = (ev) => {
    setForm(formZAkce(ev));
    setEditEventId(ev.id);
    setDetailEvent(null);
    setShowAdd(true);
  };

  // Kopie akce — stejný formulář jako nová akce, předvyplněný; jde vybrat
  // další zaměstnance a rozsah dní.
  const startCopyEvent = (ev) => {
    // u kopie se zaměstnanec vybírá znovu (dřív zůstal původní → duplicitní akce stejnému člověku)
    setForm({ ...formZAkce(ev), employee_id: isAdmin ? "" : (ev.employee_id || currentUser?.id || "") });
    setKopieZ(ev);
    setEditEventId(null);
    setDetailEvent(null);
    setShowAdd(true);
  };

  const deleteEvent = async (id) => {
    const ev = calendarEvents.find(e => e.id === id);
    await supabase.from("calendar_events").delete().eq("id", id);
    if (ev?.outlook_event_id && outlookConn && String(ev.employee_id) === String(currentUser.id)) {
      outlookCal.deleteCalendarEvent(ev.outlook_event_id).catch(() => {});
    }
    setCalendarEvents(prev => prev.filter(e => e.id !== id));
    setDetailEvent(null);
  };

  const numDays = daysInMonth(viewYear, viewMonth);
  const startOffset = firstDayOfMonth(viewYear, viewMonth);
  const totalCells = Math.ceil((startOffset + numDays) / 7) * 7;

  // Týden jako plánovací tabule: kdo je kde který den, prázdné políčko = volno
  // (klik do něj založí akci pro toho člověka a ten den).
  const vykresliTyden = () => {
    const dny = Array.from({ length: 7 }, (_, i) => { const d = new Date(tydenOd); d.setDate(d.getDate() + i); return d; });
    const dnyStr = dny.map(fmt2);
    const todayStr = fmt2(today);
    const vTydnu = visibleEvents.filter(e => e.date >= dnyStr[0] && e.date <= dnyStr[6]);
    const aktivni = employees.filter(e => !e.archived && (!e.status || e.status !== "Neaktivní"));
    let lide = filterEmp === "all" ? aktivni : employees.filter(e => String(e.id) === filterEmp);
    const sAkci = new Set(vTydnu.map(e => String(e.employee_id)));
    for (const e of employees) if (sAkci.has(String(e.id)) && !lide.some(l => l.id === e.id)) lide = [...lide, e];
    const bezCloveka = vTydnu.filter(e => !employees.some(x => String(x.id) === String(e.employee_id)));
    const ostatni = dnyStr.map(d => [...tasksOnDay(d).map(t => ({ typ: "t", t })), ...overdueInvoicesOnDay(d).map(inv => ({ typ: "i", inv }))]);
    const novaAkce = (datum, empId) => {
      if (!isAdmin && String(empId) !== String(currentUser.id)) return;
      setEditEventId(null);
      setForm({ ...prazdnyForm(), date: datum, employee_id: empId || currentUser?.id || "" });
      setShowAdd(true);
    };
    const sloupce = "150px repeat(7, minmax(110px, 1fr))";
    const bunka = { borderRight: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9", padding: 5, minHeight: 64 };
    const karta = (ev) => {
      const wt = WORK_TYPES[ev.work_type] || WORK_TYPES["Zakázka"];
      const ns = naStarosti(ev.na_starosti);
      return (
        <div key={ev.id} onClick={(e) => { e.stopPropagation(); setDetailEvent(ev); }}
          title={[ev.work_type, ev.title, ev.customer_name, ev.address].filter(Boolean).join(" · ")}
          style={{ background: wt.bg, color: wt.color, borderLeft: `3px solid ${wt.color}`, borderRadius: 5, padding: "3px 6px", fontSize: 11, marginBottom: 3, cursor: "pointer", lineHeight: 1.3 }}>
          <div style={{ fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ns ? `${ns.ikona} ` : ""}{ev.customer_name || ev.title || ev.work_type}</div>
          {(ev.customer_name && ev.title) && <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", opacity: 0.85 }}>{ev.title}</div>}
          {ev.address && <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: "#64748b", fontSize: 10 }}>📍 {ev.address}</div>}
        </div>
      );
    };
    const radek = (klic, popisek, podnadpis, akceDne, empId) => (
      <div key={klic} style={{ display: "grid", gridTemplateColumns: sloupce }}>
        <div style={{ ...bunka, background: "#f8fafc", fontSize: 13, fontWeight: 600, color: "#1A1A1A", position: "sticky", left: 0, zIndex: 1 }}>
          {popisek}
          {podnadpis && <div style={{ fontSize: 11, fontWeight: 400, color: "#64748b" }}>{podnadpis}</div>}
        </div>
        {dnyStr.map((d, i) => {
          const vikend = i >= 5;
          const akce = akceDne(d);
          return (
            <div key={d} onClick={() => empId !== undefined && novaAkce(d, empId)}
              style={{ ...bunka, background: d === todayStr ? "#eff6ff" : vikend ? "#fafbfc" : "#fff", cursor: empId !== undefined && (isAdmin || String(empId) === String(currentUser.id)) ? "copy" : "default" }}>
              {akce}
            </div>
          );
        })}
      </div>
    );
    const pocetDni = (emp) => new Set(vTydnu.filter(e => String(e.employee_id) === String(emp.id)).map(e => e.date)).size;
    return (
      <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #e2e8f0", overflowX: "auto" }}>
        <div style={{ minWidth: 920 }}>
          <div style={{ display: "grid", gridTemplateColumns: sloupce, background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
            <div style={{ padding: "8px 10px", fontSize: 12, fontWeight: 700, color: "#475569", position: "sticky", left: 0, background: "#f8fafc" }}>Kdo</div>
            {dny.map((d, i) => {
              const dnes = dnyStr[i] === todayStr;
              return (
                <div key={i} style={{ padding: "6px 0", textAlign: "center", fontSize: 12, fontWeight: 700, color: dnes ? "#0369a1" : "#475569" }}>
                  <div style={{ textTransform: "uppercase", letterSpacing: "0.04em" }}>{CZ_DAYS[i]}</div>
                  <div style={{ fontSize: 15, color: dnes ? "#fff" : "#1A1A1A", background: dnes ? "#0369a1" : "transparent", borderRadius: 12, display: "inline-block", padding: "0 8px", marginTop: 2 }}>{d.getDate()}. {d.getMonth() + 1}.</div>
                </div>
              );
            })}
          </div>
          {ostatni.some(o => o.length) && radek("ostatni", "Úkoly a faktury", null, (d) => ostatni[dnyStr.indexOf(d)].map(o => o.typ === "t" ? (
            <div key={"t" + o.t.id} onClick={(e) => { e.stopPropagation(); setTab && setTab("tasks"); }} title={o.t.title}
              style={{ background: "#f59e0b18", color: "#b45309", borderLeft: "3px solid #f59e0b", borderRadius: 4, padding: "2px 5px", fontSize: 11, fontWeight: 600, marginBottom: 2, cursor: "pointer", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>✓ {o.t.title}</div>
          ) : (
            <div key={"i" + o.inv.id} onClick={(e) => { e.stopPropagation(); setTab && setTab("invoices"); }}
              style={{ background: "#ef444418", color: "#b91c1c", borderLeft: "3px solid #ef4444", borderRadius: 4, padding: "2px 5px", fontSize: 11, fontWeight: 600, marginBottom: 2, cursor: "pointer", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>⚠️ {cisloFaktury(o.inv)}</div>
          )))}
          {lide.map(emp => {
            const n = pocetDni(emp);
            return radek(emp.id, emp.name, n ? `${n} ${n === 1 ? "den" : n < 5 ? "dny" : "dní"} naplánováno` : "volno celý týden",
              (d) => vTydnu.filter(e => e.date === d && String(e.employee_id) === String(emp.id)).map(karta), emp.id);
          })}
          {bezCloveka.length > 0 && radek("bez", "Bez přiřazení", null, (d) => bezCloveka.filter(e => e.date === d).map(karta))}
          {lide.length === 0 && bezCloveka.length === 0 && <div style={{ padding: 20 }}><Empty /></div>}
        </div>
      </div>
    );
  };

  return (
    <div style={{ padding: 24 }}>
      {/* Rychlé zadání — pro rychlé psaní z mobilu, zkratkovitě; před uložením ukáže náhled rozpoznaného záznamu */}
      <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 12, marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            value={quickText}
            onChange={e => { setQuickText(e.target.value); setQuickPreview(null); }}
            onKeyDown={e => e.key === "Enter" && quickPreviewParse()}
            placeholder="⚡ Rychlé zadání: např. „zítra Novák servis, 604123456, 9-13“"
            style={{ ...S.input, marginBottom: 0, flex: 1, minWidth: 220 }}
          />
          <button onClick={quickPreviewParse} style={S.btn()}>Zkontrolovat</button>
        </div>
        {quickPreview && (
          <div style={{ marginTop: 10, background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: "10px 14px" }}>
            <div style={{ fontSize: 11, color: "#64748b", marginBottom: 6, letterSpacing: 0.5, fontWeight: 700 }}>NÁHLED — ZKONTROLUJ A ULOŽ</div>
            <div style={{ fontSize: 13, color: "#1A1A1A", display: "flex", flexDirection: "column", gap: 3 }}>
              <div><b>{fmtDateCz(quickPreview.date)}</b> · {quickPreview.work_type}</div>
              <div>{quickPreview.title}</div>
              {(quickPreview.customer_name || quickPreview.customer_company) && (
                <div style={{ color: "#475569" }}>👤 {quickPreview.customer_name}{quickPreview.customer_company ? ` (${quickPreview.customer_company})` : ""}{!quickPreview.customer && <span style={{ color: "#f59e0b" }}> — nový kontakt</span>}</div>
              )}
              {quickPreview.contact_phone && <div style={{ color: "#475569" }}>📞 {quickPreview.contact_phone}</div>}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button onClick={quickAddSave} style={{ ...S.btn("#16a34a"), padding: "6px 14px", fontSize: 12 }}>✅ Uložit</button>
              <button onClick={() => setQuickPreview(null)} style={{ ...S.btnGhost, padding: "6px 14px", fontSize: 12 }}>✕ Zrušit / upravit text</button>
            </div>
          </div>
        )}
        {quickToast && <div style={{ marginTop: 8, fontSize: 12, color: "#15803d", fontWeight: 600 }}>{quickToast}</div>}
      </div>

      {completingCustomer && (
        <CustomerCompleteModal customer={completingCustomer.customer} onClose={() => setCompletingCustomer(null)} onSaved={handleCustomerCompleted} />
      )}

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#1A1A1A" }}>📅 Kalendář</h2>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <input value={eventSearch} onChange={e => setEventSearch(e.target.value)}
            placeholder="🔍 Hledat podle zákazníka…"
            style={{ ...S.input, marginBottom: 0, width: 200 }} />
          {isAdmin && (
            <select value={filterEmp} onChange={e => setFilterEmp(e.target.value)}
              style={{ ...S.input, marginBottom: 0, width: "auto", minWidth: 160 }}>
              <option value="all">Všichni zaměstnanci</option>
              {employees.map(e => <option key={e.id} value={String(e.id)}>{e.name}</option>)}
            </select>
          )}
          <div style={{ display: "inline-flex", border: "1px solid #e2e8f0", borderRadius: 8, overflow: "hidden" }}>
            {[["tyden", "Týden"], ["mesic", "Měsíc"]].map(([k, l]) => (
              <button key={k} onClick={() => zobrazeni !== k && zmenZobrazeni(k)}
                style={{ border: "none", padding: "6px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", background: zobrazeni === k ? "#0369a1" : "#fff", color: zobrazeni === k ? "#fff" : "#475569" }}>{l}</button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <button onClick={prevMonth} style={{ ...S.btnGhost, padding: "6px 12px" }}>‹</button>
            <span style={{ fontWeight: 700, fontSize: 16, color: "#1A1A1A", minWidth: 160, textAlign: "center" }}>
              {zobrazeni === "tyden" ? (() => {
                const konec = new Date(tydenOd); konec.setDate(konec.getDate() + 6);
                return `${tydenOd.getDate()}. ${tydenOd.getMonth() !== konec.getMonth() ? (tydenOd.getMonth() + 1) + ". " : ""}– ${konec.getDate()}. ${konec.getMonth() + 1}. ${konec.getFullYear()}`;
              })() : `${CZ_MONTHS[viewMonth]} ${viewYear}`}
            </span>
            <button onClick={nextMonth} style={{ ...S.btnGhost, padding: "6px 12px" }}>›</button>
            {(zobrazeni === "tyden" ? fmt2(tydenOd) !== fmt2(pondeli(today)) : (viewYear !== today.getFullYear() || viewMonth !== today.getMonth())) && (
              <button onClick={() => { setViewYear(today.getFullYear()); setViewMonth(today.getMonth()); setTydenOd(pondeli(today)); }} style={{ ...S.btnGhost, padding: "6px 12px", fontSize: 12 }}>Dnes</button>
            )}
          </div>
          <button onClick={() => { setEditEventId(null); setForm(prazdnyForm()); setShowAdd(true); }} style={S.btn()}>+ Přidat událost</button>
        </div>
      </div>

      {/* Hledání podle zákazníka — napříč všemi měsíci, ne jen aktuálně zobrazeným */}
      {eventSearch.trim() && (() => {
        const q = eventSearch.trim().toLowerCase();
        const matches = visibleEvents.filter(e =>
          (e.customer_name || "").toLowerCase().includes(q) ||
          (e.customer_company || "").toLowerCase().includes(q) ||
          (e.title || "").toLowerCase().includes(q)
        ).sort((a, b) => (a.date || "").localeCompare(b.date || "")).slice(0, 30);
        return (
          <div style={{ ...S.card, marginBottom: 16 }}>
            <div style={{ fontSize: 12, color: "#64748b", marginBottom: 8 }}>{matches.length} nalezeno</div>
            {matches.length === 0 ? <Empty /> : matches.map(e => (
              <div key={e.id} onClick={() => {
                const d = new Date(e.date);
                setViewYear(d.getFullYear()); setViewMonth(d.getMonth()); setTydenOd(pondeli(d));
                setDetailEvent(e); setEventSearch("");
              }} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #e2e8f0", cursor: "pointer" }}>
                <span style={{ fontSize: 13, color: "#1A1A1A" }}>{e.title}{e.customer_name ? " — " + e.customer_name : ""}</span>
                <span style={{ fontSize: 12, color: "#64748b" }}>{fmtDateCz(e.date)}</span>
              </div>
            ))}
          </div>
        );
      })()}

      {/* Osobní Outlook připojení */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        {outlookConn ? (
          <>
            <span style={{ background: "#dcfce7", color: "#15803d", border: "1px solid #86efac", borderRadius: 20, padding: "4px 12px", fontSize: 12, fontWeight: 600 }}>
              ✓ Outlook připojen: {outlookConn.connected_email}
            </span>
            <button onClick={syncMyEventsToOutlook} disabled={outlookBusy} style={{ ...S.btnGhost, fontSize: 12, padding: "5px 10px" }}>
              {outlookBusy ? "Synchronizuji…" : "🔄 Synchronizovat"}
            </button>
            <button onClick={disconnectOutlook} style={{ ...S.btnGhost, fontSize: 12, padding: "5px 10px", color: "#b91c1c" }}>Odpojit</button>
          </>
        ) : (
          <button onClick={connectOutlook} style={{ ...S.btnGhost, fontSize: 12, padding: "5px 10px" }}>🔗 Připojit svůj Outlook kalendář</button>
        )}
        <button onClick={revealIcsLink} style={{ ...S.btnGhost, fontSize: 12, padding: "5px 10px" }}>📱 Odebíraný kalendář (iPhone/jiné)</button>
      </div>

      {showIcsLink && icsLink && (
        <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 16, marginBottom: 16 }}>
          <div style={{ fontWeight: 700, marginBottom: 8, color: "#1A1A1A" }}>📱 Odebíraný kalendář</div>
          <div style={{ fontSize: 13, color: "#475569", marginBottom: 10 }}>
            Na iPhonu: Nastavení → Kalendář → Účty → Přidat účet → Jiný → Přidat odebíraný kalendář, a vlož tenhle odkaz. Aktualizuje se sám, obvykle do pár hodin. Funguje i v Outlooku nebo Google Kalendáři (Přidat kalendář → Z URL).
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <input readOnly value={icsLink} onFocus={e => e.target.select()} style={{ ...S.input, marginBottom: 0, flex: 1, minWidth: 240, fontSize: 12 }} />
            <button onClick={() => { navigator.clipboard.writeText(icsLink); alert("Odkaz zkopírován."); }} style={{ ...S.btnGhost, fontSize: 12, padding: "6px 12px" }}>Kopírovat</button>
            <a href={icsLink.replace(/^https?:\/\//, "webcal://")} style={{ ...S.btn(), fontSize: 12, padding: "6px 12px", textDecoration: "none", display: "inline-block" }}>Přidat na iPhonu</a>
          </div>
        </div>
      )}

      {/* Legenda */}
      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        {Object.entries(WORK_TYPES).map(([k, v]) => (
          <span key={k} style={{ background: v.bg, color: v.color, border: `1px solid ${v.color}44`, borderRadius: 20, padding: "3px 10px", fontSize: 12, fontWeight: 600 }}>{k}</span>
        ))}
        <span style={{ background: "#f59e0b18", color: "#b45309", border: "1px solid #f59e0b44", borderRadius: 20, padding: "3px 10px", fontSize: 12, fontWeight: 600 }}>✓ Úkoly</span>
        <span style={{ background: "#ef444418", color: "#b91c1c", border: "1px solid #ef444444", borderRadius: 20, padding: "3px 10px", fontSize: 12, fontWeight: 600 }}>⚠️ Faktury po splatnosti</span>
      </div>

      {zobrazeni === "tyden" && vykresliTyden()}

      {/* Grid */}
      {zobrazeni === "mesic" && <div style={{ background: "#fff", borderRadius: 14, border: "1px solid #e2e8f0", overflow: "hidden" }}>
        {/* Header */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
          {CZ_DAYS.map(d => (
            <div key={d} style={{ padding: "10px 0", textAlign: "center", fontSize: 12, fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>{d}</div>
          ))}
        </div>
        {/* Days */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)" }}>
          {Array.from({ length: totalCells }, (_, i) => {
            const dayNum = i - startOffset + 1;
            if (dayNum < 1 || dayNum > numDays) return <div key={i} style={{ minHeight: 90, borderRight: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9", background: "#fafbfc" }} />;
            const dateStr = `${viewYear}-${pad(viewMonth+1)}-${pad(dayNum)}`;
            const todayStr = fmt2(today);
            const isToday = dateStr === todayStr;
            const dayEvents = eventsOnDay(dateStr);
            const dayTasks = tasksOnDay(dateStr);
            const dayOverdueInvoices = overdueInvoicesOnDay(dateStr);
            const extraCount = Math.max(0, dayEvents.length - 3) + Math.max(0, dayTasks.length - 3) + Math.max(0, dayOverdueInvoices.length - 3);
            return (
              <div key={i} style={{ minHeight: 90, borderRight: "1px solid #f1f5f9", borderBottom: "1px solid #f1f5f9", padding: 6, position: "relative", background: isToday ? "#eff6ff" : "#fff" }}>
                <div style={{ fontSize: 13, fontWeight: isToday ? 800 : 500,
                  background: isToday ? "#0369a1" : "transparent", color: isToday ? "#fff" : "#374151",
                  borderRadius: "50%", width: 24, height: 24, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 4 }}>
                  {dayNum}
                </div>
                {dayEvents.slice(0, 3).map(ev => {
                  const wt = WORK_TYPES[ev.work_type] || WORK_TYPES["Zakázka"];
                  return (
                    <div key={ev.id} onClick={() => setDetailEvent(ev)} title={[ev.employee_name, naStarosti(ev.na_starosti)?.label, ev.work_type, ev.customer_name].filter(Boolean).join(" · ")}
                      style={{ background: wt.bg, color: wt.color, borderLeft: `3px solid ${wt.color}`, borderRadius: 4, padding: "2px 5px", fontSize: 11, fontWeight: 600, marginBottom: 2, cursor: "pointer", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {casAkce(ev) ? <span style={{ fontWeight: 800 }}>{casAkce(ev)} </span> : null}{naStarosti(ev.na_starosti) ? `${naStarosti(ev.na_starosti).ikona} ` : ""}{filterEmp === "all" && ev.employee_name ? `${String(ev.employee_name).split(" ")[0]}: ` : ""}{ev.work_type}{ev.customer_name ? ` – ${ev.customer_name}` : ""}
                    </div>
                  );
                })}
                {dayTasks.slice(0, 3).map(t => (
                  <div key={"t" + t.id} onClick={() => setTab && setTab("tasks")} title={t.title}
                    style={{ background: "#f59e0b18", color: "#b45309", borderLeft: "3px solid #f59e0b", borderRadius: 4, padding: "2px 5px", fontSize: 11, fontWeight: 600, marginBottom: 2, cursor: "pointer", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    ✓ {t.title}
                  </div>
                ))}
                {dayOverdueInvoices.slice(0, 3).map(inv => (
                  <div key={"i" + inv.id} onClick={() => setTab && setTab("invoices")} title={`Faktura ${cisloFaktury(inv)} po splatnosti`}
                    style={{ background: "#ef444418", color: "#b91c1c", borderLeft: "3px solid #ef4444", borderRadius: 4, padding: "2px 5px", fontSize: 11, fontWeight: 600, marginBottom: 2, cursor: "pointer", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    ⚠️ {cisloFaktury(inv)}
                  </div>
                ))}
                {extraCount > 0 && <div style={{ fontSize: 10, color: "#64748b" }}>+{extraCount} další</div>}
              </div>
            );
          })}
        </div>
      </div>}

      {/* ADD MODAL */}
      {showAdd && (
        <div style={{ position: "fixed", inset: 0, background: "#00000066", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={() => { setShowAdd(false); setEditEventId(null); }}>
          <div style={{ background: "#fff", borderRadius: 16, padding: 28, width: 520, maxWidth: "92vw", boxSizing: "border-box", maxHeight: "90vh", overflowY: "auto" }} onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: "0 0 20px", fontSize: 18, fontWeight: 700 }}>{editEventId ? "Upravit událost" : "Přidat událost do kalendáře"}</h3>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
              <div>
                <label style={S.label}>Datum od</label>
                <input type="date" style={S.input} value={form.date} onChange={e => setForm(f => ({...f, date: e.target.value, date_to: f.date_to && f.date_to < e.target.value ? "" : f.date_to}))} />
              </div>
              <div>
                <label style={S.label}>Datum do (nepovinné)</label>
                <input type="date" style={S.input} value={form.date_to || ""} min={form.date} onChange={e => setForm(f => ({...f, date_to: e.target.value}))} />
              </div>
              {form.date_to && form.date_to > form.date && (
                <div style={{ gridColumn: "1 / -1", marginTop: -6, fontSize: 12, color: "#475569", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <label style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={!!form.vikendy} onChange={e => setForm(f => ({...f, vikendy: e.target.checked}))} /> včetně víkendů</label>
                  <span>→ {dnyRozsahu(form.date, form.date_to, form.vikendy).length} dní v kalendáři{editEventId ? " (tato akce zůstane na prvním dni, na další dny se založí kopie)" : ""}</span>
                </div>
              )}
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={S.label}>Čas</label>
                <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
                  <label style={{ display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
                    <input type="radio" name="akce-cas" checked={form.cas_od === null} onChange={() => setForm(f => ({ ...f, cas_od: null, cas_do: null }))} /> Celý den
                  </label>
                  <label style={{ display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
                    <input type="radio" name="akce-cas" checked={form.cas_od !== null} onChange={() => setForm(f => ({ ...f, cas_od: f.cas_od ?? "08:00", cas_do: f.cas_do ?? "12:00" }))} /> Od – do
                  </label>
                  {form.cas_od !== null && (
                    <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input type="time" aria-label="Čas od" style={{ ...S.input, width: 110 }} value={form.cas_od || ""} onChange={e => setForm(f => ({ ...f, cas_od: e.target.value }))} />
                      –
                      <input type="time" aria-label="Čas do" style={{ ...S.input, width: 110 }} value={form.cas_do || ""} min={form.cas_od || undefined} onChange={e => setForm(f => ({ ...f, cas_do: e.target.value }))} />
                    </span>
                  )}
                </div>
                {form.cas_od !== null && (() => {
                  const ostatni = calendarEvents.filter(e => e.date === form.date && String(e.employee_id) === String(form.employee_id || currentUser?.id) && e.id !== editEventId).sort(poradiAkce);
                  if (!ostatni.length) return null;
                  const kolize = ostatni.filter(e => e.cas_od && form.cas_od && String(e.cas_od).slice(0, 5) < (form.cas_do || "24:00") && (e.cas_do ? String(e.cas_do).slice(0, 5) : "24:00") > form.cas_od);
                  return (
                    <div style={{ fontSize: 12, color: kolize.length ? "#b45309" : "#475569", marginTop: 6 }}>
                      {kolize.length ? "⚠ Překrývá se s: " : "Ten den už má: "}
                      {(kolize.length ? kolize : ostatni).map(e => (casAkce(e) || "celý den") + " " + (e.title || e.customer_name || e.work_type)).join(" · ")}
                    </div>
                  );
                })()}
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={S.label}>Typ práce</label>
                <select style={S.input} value={form.work_type} onChange={e => setForm(f => ({...f, work_type: e.target.value}))}>
                  {Object.keys(WORK_TYPES).map(k => <option key={k}>{k}</option>)}
                </select>
              </div>
            </div>

            {/* Co má zaměstnanec na starosti — podle toho se nabídnou lidé, kteří to umí */}
            <div style={{ marginBottom: 12 }}>
              <label style={S.label}>Na starosti</label>
              <select style={S.input} value={form.na_starosti} onChange={e => setForm(f => ({...f, na_starosti: e.target.value}))}>
                <option value="">— nezadáno —</option>
                {NA_STAROSTI.map(x => <option key={x.id} value={x.id}>{x.ikona} {x.label}</option>)}
              </select>
            </div>

            {isAdmin && (() => {
              const aktivni = employees.filter(e => !e.archived && (!e.status || e.status !== "Neaktivní"));
              const serazeni = seraditPodleDovednosti(aktivni, form.na_starosti);
              const vybrany = employees.find(e => String(e.id) === String(form.employee_id));
              const umiVybrany = umi(vybrany, form.na_starosti);
              const potreba = naStarosti(form.na_starosti)?.dovednost;
              return (
                <div style={{ marginBottom: 12 }}>
                  {kopieZ && <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0f766e", marginBottom: 6 }}>📋 Kopie akce ({kopieZ.employee_name || "?"}, {fmtDateCz(kopieZ.date)}) — vyber, komu ji zkopírovat.</div>}
                  <label style={S.label}>Zaměstnanec</label>
                  <select style={S.input} value={form.employee_id} onChange={e => setForm(f => ({...f, employee_id: e.target.value}))}>
                    {kopieZ && <option value="">— vyber zaměstnance —</option>}
                    {serazeni.map(e => <option key={e.id} value={e.id}>{umi(e, form.na_starosti) === true ? "✓ " : ""}{e.name}{(e.dovednosti || []).length ? ` (${e.dovednosti.map(id => dovednost(id).ikona).join("")})` : ""}</option>)}
                  </select>
                  <label style={S.label}>Zkopírovat i pro další zaměstnance</label>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                    {serazeni.filter(e => String(e.id) !== String(form.employee_id)).map(e => {
                      const vybran = (form.dalsi_zamestnanci || []).map(String).includes(String(e.id));
                      return (
                        <button type="button" key={e.id} aria-pressed={vybran}
                          onClick={() => setForm(f => ({ ...f, dalsi_zamestnanci: vybran ? f.dalsi_zamestnanci.filter(x => String(x) !== String(e.id)) : [...(f.dalsi_zamestnanci || []), e.id] }))}
                          style={{ padding: "5px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", border: vybran ? "1px solid #2563eb" : "1px solid #cbd5e1", background: vybran ? "#eff6ff" : "#fff", color: vybran ? "#1d4ed8" : "#334155" }}>
                          {vybran ? "✓ " : "+ "}{e.name}
                        </button>
                      );
                    })}
                  </div>
                  {umiVybrany === false && (
                    <div style={{ fontSize: 12, color: "#b45309", marginTop: -6, marginBottom: 6 }}>
                      ⚠️ {vybrany?.name} nemá v profilu dovednost „{dovednost(potreba).label}“.{serazeni.some(e => umi(e, form.na_starosti)) ? " Lidé s ✓ ji mají." : " Nikdo ji zatím v profilu nemá — doplň ji v Zaměstnancích."}
                    </div>
                  )}
                </div>
              );
            })()}

            <label style={S.label}>Název / popis (stručně)</label>
            <input style={S.input} value={form.title} onChange={e => setForm(f => ({...f, title: e.target.value}))} placeholder="Montáž elektroinstalace..." />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label style={S.label}>Jméno zákazníka</label>
                <input style={S.input} value={form.customer_name} onChange={e => setForm(f => ({...f, customer_name: e.target.value}))} placeholder="Jan Novák" />
              </div>
              <div>
                <label style={S.label}>Firma zákazníka</label>
                <input style={S.input} value={form.customer_company} onChange={e => setForm(f => ({...f, customer_company: e.target.value}))} placeholder="Firma s.r.o." />
              </div>
            </div>

            <label style={S.label}>Adresa</label>
            <input style={S.input} value={form.address} onChange={e => setForm(f => ({...f, address: e.target.value}))} placeholder="Ulice 123, Praha" />

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label style={S.label}>Kontaktní osoba</label>
                <input style={S.input} value={form.contact_name} onChange={e => setForm(f => ({...f, contact_name: e.target.value}))} placeholder="Jméno kontaktu" />
              </div>
              <div>
                <label style={S.label}>Telefon</label>
                <input style={S.input} value={form.contact_phone} onChange={e => setForm(f => ({...f, contact_phone: e.target.value}))} placeholder="+420 000 000 000" />
              </div>
            </div>

            <label style={S.label}>Zakázka{form.work_type === "Zakázka" ? <span style={{ color: "#b91c1c" }}> * povinné</span> : ""}</label>
            <SearchSelect
              placeholder="— napiš název, zákazníka nebo kód —"
              options={[
                ...contracts.filter(c => zakazkaVeVyberu(c, form.contract_id)).map(c => {
                  const zak = (customers || []).find(x => x.id === c.customer_id);
                  return { id: c.id, label: c.name, popis: [c.code, zak?.company || zak?.name, c.status].filter(Boolean).join(" · "), hledat: [zak?.name, c.address].filter(Boolean).join(" ") };
                }),
                // zakázky jen v Průběhu (bez zakázky v Ekonomice)
                ...prubehyKal.filter(p => !p.contract_id).map(p => {
                  const zak = (customers || []).find(x => x.id === p.customer_id);
                  return { id: "p:" + p.id, label: p.nazev, popis: ["Průběh", p.typ, zak?.company || zak?.name, p.faze].filter(Boolean).join(" · "), hledat: [zak?.name, p.misto_adresa].filter(Boolean).join(" ") };
                }),
              ]}
              value={form.contract_id || (form.prubeh_id ? "p:" + form.prubeh_id : "")}
              onChange={cid => {
              if (String(cid).startsWith("p:")) {
                const p = prubehyKal.find(x => "p:" + x.id === cid);
                const cust = p?.customer_id ? (customers || []).find(cu => cu.id === p.customer_id) : null;
                setForm(f => ({
                  ...f, contract_id: "", prubeh_id: p ? p.id : null,
                  title: p ? p.nazev : f.title,
                  address: p?.misto_adresa || f.address,
                  customer_name: cust ? cust.name : f.customer_name,
                  customer_company: cust ? (cust.company || "") : f.customer_company,
                  contact_name: cust ? cust.name : f.contact_name,
                  contact_phone: p?.misto_telefon || (cust ? (cust.phone || "") : f.contact_phone),
                }));
                return;
              }
              const contract = contracts.find(c => String(c.id) === cid);
              const cust = contract?.customer_id ? (customers || []).find(cu => cu.id === contract.customer_id) : null;
              setForm(f => ({
                ...f,
                contract_id: cid,
                prubeh_id: cid ? (prubehyKal.find(p => String(p.contract_id) === String(cid))?.id || null) : null,
                title: contract ? (contract.code ? `${contract.code} – ${contract.name}` : contract.name) : f.title,
                address: contract?.address || f.address,
                customer_name: cust ? cust.name : f.customer_name,
                customer_company: cust ? (cust.company || "") : f.customer_company,
                contact_name: cust ? cust.name : f.contact_name,
                contact_phone: cust ? (cust.phone || "") : f.contact_phone,
              }));
            }} />

            <label style={S.label}>Popis práce</label>
            <textarea style={{ ...S.input, minHeight: 80, resize: "vertical" }} value={form.work_description} onChange={e => setForm(f => ({...f, work_description: e.target.value}))} placeholder="Co bude probíhat..." />

            <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
              <button onClick={saveEvent} style={{ ...S.btn(), flex: 1 }}>Uložit</button>
              <button onClick={() => { setShowAdd(false); setEditEventId(null); }} style={{ ...S.btnGhost, flex: 1 }}>Zrušit</button>
            </div>
          </div>
        </div>
      )}

      {/* DETAIL MODAL */}
      {detailEvent && (() => {
        const wt = WORK_TYPES[detailEvent.work_type] || WORK_TYPES["Zakázka"];
        const mapsUrl = detailEvent.address ? `https://mapy.cz/zakladni?q=${encodeURIComponent(detailEvent.address)}` : null;
        const canDelete = isAdmin || detailEvent.employee_id === currentUser?.id;
        const canEdit = isAdmin || detailEvent.employee_id === currentUser?.id;
        return (
          <div style={{ position: "fixed", inset: 0, background: "#00000066", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={() => setDetailEvent(null)}>
            <div style={{ background: "#fff", borderRadius: 16, padding: 28, width: 560, maxWidth: "94vw", boxSizing: "border-box", maxHeight: "90vh", overflowY: "auto" }} onClick={e => e.stopPropagation()}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
                <span style={{ background: wt.bg, color: wt.color, border: `1px solid ${wt.color}44`, borderRadius: 20, padding: "4px 14px", fontSize: 13, fontWeight: 700 }}>{detailEvent.work_type}</span>
                <span style={{ fontSize: 14, color: "#475569" }}>{fmtDateCz(detailEvent.date)} · {casAkce(detailEvent) || "celý den"}</span>
              </div>

              {detailEvent.title && <div style={{ fontSize: 17, fontWeight: 700, color: "#1A1A1A", marginBottom: 16 }}>{detailEvent.title}</div>}

              {(naStarosti(detailEvent.na_starosti) || detailEvent.employee_name) && (
                <div style={{ marginBottom: 12, padding: "12px 14px", background: "#eff6ff", borderRadius: 10, border: "1px solid #bfdbfe", display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  {naStarosti(detailEvent.na_starosti) && (
                    <div>
                      <div style={{ fontSize: 11, color: "#1e3a8a", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Na starosti</div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: "#1e3a8a" }}>{naStarosti(detailEvent.na_starosti).ikona} {naStarosti(detailEvent.na_starosti).label}</div>
                    </div>
                  )}
                  {detailEvent.employee_name && (
                    <div>
                      <div style={{ fontSize: 11, color: "#1e3a8a", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Kdo</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: "#1A1A1A" }}>👷 {detailEvent.employee_name}</div>
                    </div>
                  )}
                </div>
              )}

              {(detailEvent.customer_name || detailEvent.customer_company) && (
                <div style={{ marginBottom: 12, padding: "12px 14px", background: "#f8fafc", borderRadius: 10, border: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: 11, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>Zákazník</div>
                  {detailEvent.customer_name && <div style={{ fontSize: 15, fontWeight: 600, color: "#1A1A1A" }}>{detailEvent.customer_name}</div>}
                  {detailEvent.customer_company && <div style={{ fontSize: 13, color: "#475569" }}>{detailEvent.customer_company}</div>}
                </div>
              )}

              {detailEvent.address && (
                <div style={{ marginBottom: 12, padding: "12px 14px", background: "#f8fafc", borderRadius: 10, border: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: 11, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Adresa</div>
                  <div style={{ fontSize: 14, color: "#1A1A1A", marginBottom: 8 }}>📍 {detailEvent.address}</div>
                  {mapsUrl && <a href={mapsUrl} target="_blank" rel="noreferrer" style={{ display: "inline-block", background: "#dbeafe", color: "#0369a1", borderRadius: 8, padding: "5px 12px", fontSize: 12, fontWeight: 600, textDecoration: "none" }}>🗺 Otevřít v Mapy.cz →</a>}
                </div>
              )}

              {(detailEvent.contact_name || detailEvent.contact_phone) && (
                <div style={{ marginBottom: 12, padding: "12px 14px", background: "#f8fafc", borderRadius: 10, border: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: 11, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>Kontakt</div>
                  {detailEvent.contact_name && <div style={{ fontSize: 14, fontWeight: 600, color: "#1A1A1A" }}>👤 {detailEvent.contact_name}</div>}
                  {detailEvent.contact_phone && <a href={`tel:${detailEvent.contact_phone}`} style={{ fontSize: 14, color: "#0369a1", textDecoration: "none" }}>📞 {detailEvent.contact_phone}</a>}
                </div>
              )}

              {detailEvent.work_description && (
                <div style={{ marginBottom: 16, padding: "12px 14px", background: "#f8fafc", borderRadius: 10, border: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: 11, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>Popis práce</div>
                  <div style={{ fontSize: 14, color: "#334155", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{detailEvent.work_description}</div>
                </div>
              )}


              {detailPodklady?.eventId === detailEvent.id && (() => {
                const zak = detailPodklady.zak;
                const tym = calendarEvents.filter(e => e.prubeh_id === zak.id || (zak.contract_id && e.contract_id === zak.contract_id))
                  .map(e => ({ id: e.id, na_starosti: e.na_starosti, employee_name: e.employee_name, date: e.date }));
                return (
                  <div style={{ marginBottom: 16, borderTop: "1px solid #e2e8f0", paddingTop: 14 }}>
                    <div style={{ fontSize: 15, fontWeight: 800, color: "#1A1A1A", marginBottom: 10 }}>📋 Podklady k zakázce — {zak.nazev}</div>
                    <PodkladyNahled zak={zak} quote={detailPodklady.quote} zakaznik={(customers || []).find(c => c.id === zak.customer_id)} tym={tym} naStarostiId={detailEvent.na_starosti} />
                  </div>
                );
              })()}

              <div style={{ display: "flex", gap: 10 }}>
                {canEdit && <button onClick={() => startEditEvent(detailEvent)} style={{ ...S.btn(), flex: 1 }}>✏️ Upravit</button>}
                <button onClick={() => startCopyEvent(detailEvent)} style={{ ...S.btn("#0f766e"), flex: 1 }}>📋 Kopírovat</button>
                {canDelete && <button onClick={() => deleteEvent(detailEvent.id)} style={{ ...S.btn("#ef4444"), flex: 1 }}>🗑 Smazat</button>}
                <button onClick={() => setDetailEvent(null)} style={{ ...S.btnGhost, flex: 1 }}>Zavřít</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ─── LOGIN ────────────────────────────────────────────────────────────────────

// ─── HELPERS PRO ČAS ─────────────────────────────────────────────────────────

// Akce v kalendáři: celý den (bez času) nebo od–do; v rámci dne se řadí
// celodenní první, pak podle času začátku (nová akce se tak sama zařadí).
const casAkce = (ev) => (ev?.cas_od ? String(ev.cas_od).slice(0, 5) + (ev.cas_do ? "–" + String(ev.cas_do).slice(0, 5) : "") : "");
const poradiAkce = (a, b) => String(a.cas_od || "").localeCompare(String(b.cas_od || "")) || String(a.cas_do || "").localeCompare(String(b.cas_do || "")) || (a.id || 0) - (b.id || 0);
const calcHours = (checkin, checkout) => {
  if (!checkin || !checkout) return 0;
  const [h1, m1] = checkin.split(":").map(Number);
  const [h2, m2] = checkout.split(":").map(Number);
  return Math.max(0, (h2 * 60 + m2 - (h1 * 60 + m1)) / 60);
};
// Jeden záznam = celý den: pauza 1 h jen když den trvá déle než 6 h (u víc bloků
// dne se pauza rozpočítá poměrně — efektivniHodinyZaznamu v denniZapis.js).
const calcEffectiveHours = (checkin, checkout) => { const h = calcHours(checkin, checkout); return h > PAUZA_NAD_H ? h - 1 : h; };

const fmtHours = (h) => {
  const hours = Math.floor(h);
  const mins = Math.round((h - hours) * 60);
  return `${hours}h ${pad(mins)}m`;
};

const getWeekDates = () => {
  const now = new Date();
  const day = now.getDay() || 7;
  const mon = new Date(now); mon.setDate(now.getDate() - day + 1);
  return Array.from({ length: 5 }, (_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return fmt(d); });
};

// ─── DOCHÁZKA ─────────────────────────────────────────────────────────────────

function Attendance({ currentUser, attendance, setAttendance, employees, contracts, products, setTab, customers = [] }) {
  const isHR = ["admin", "hr", "manager"].includes(currentUser.role);
  const [viewEmpId, setViewEmpId] = useState(currentUser.employeeId);
  // Tvrdý zámek — zaměstnanec vidí vždy jen sebe
  const effectiveEmpId = isHR ? viewEmpId : (currentUser.employeeId || viewEmpId);
  const [viewMonth, setViewMonth] = useState(fmt(new Date()).slice(0, 7)); // YYYY-MM
  const [manualDate, setManualDate] = useState(fmt(new Date()));
  const [manualIn, setManualIn] = useState("");
  const [manualOut, setManualOut] = useState("");
  const [projects, setProjects] = useState([]);
  const [attVehicles, setAttVehicles] = useState([]);
  // check-in modal
  const [showCheckinModal, setShowCheckinModal] = useState(false);
  const [ciContractId, setCiContractId] = useState("");
  const [ciVehicleId, setCiVehicleId] = useState("");
  const [ciKmStart, setCiKmStart] = useState("");
  const [ciTripContractId, setCiTripContractId] = useState("");
  const [ciActivity, setCiActivity] = useState("");
  const [attLocalContracts, setAttLocalContracts] = useState([]);
  const [editRecord, setEditRecord] = useState(null); // for editing project/activity on existing record
  const todayStr = fmt(new Date());
  const [attPhotoUploading, setAttPhotoUploading] = useState(false);
  const [attUploadedPhotos, setAttUploadedPhotos] = useState([]);

  // ── Uzamčení docházky po měsíčním podpisu + žádosti o zápis/úpravu ──
  const [lockedMonths, setLockedMonths] = useState(new Set());
  const [myRequests, setMyRequests] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [requestModal, setRequestModal] = useState(null);
  const [kopieRec, setKopieRec] = useState(null); // záznam docházky, který se kopíruje dalším zaměstnancům
  const [monthSignModal, setMonthSignModal] = useState(null);

  useEffect(() => {
    if (!currentUser.employeeId) return;
    supabase.from("signed_documents").select("data,employee_signature")
      .eq("doc_type", "dochazka_mesic").eq("employee_id", currentUser.employeeId)
      .not("employee_signature", "is", null)
      .then(({ data }) => {
        setLockedMonths(new Set((data || []).map(d => `${d.data?.year}-${String(d.data?.month).padStart(2, "0")}`)));
      });
  }, [currentUser.employeeId]);

  const reloadRequests = () => {
    if (currentUser.role === "admin") {
      supabase.from("attendance_change_requests").select("*").eq("status", "čeká na schválení").order("created_at", { ascending: false })
        .then(({ data }) => setPendingRequests(data || []));
    }
    if (currentUser.employeeId) {
      supabase.from("attendance_change_requests").select("*").eq("employee_id", currentUser.employeeId).order("created_at", { ascending: false })
        .then(({ data }) => setMyRequests(data || []));
    }
  };
  useEffect(() => { reloadRequests(); }, [currentUser.role, currentUser.employeeId]);

  // Je daný den v už podepsaném (uzamčeném) měsíci? Admin zámek vždy obchází.
  const isMonthLocked = (dateStr) => lockedMonths.has((dateStr || "").slice(0, 7));
  const guardWrite = (dateStr, proposed) => {
    if (currentUser.role === "admin") return true;
    // schválený den smí měnit jen vedení — zaměstnanec pošle žádost o změnu
    const cil = proposed.target_attendance_id ? attendance.find(a => a.id === proposed.target_attendance_id) : null;
    const schvalenyCizi = cil?.schvaleno && !jeVedeni;
    if (!isMonthLocked(dateStr) && !schvalenyCizi) return true;
    setRequestModal({
      date: dateStr, checkin: proposed.checkin || "", checkout: proposed.checkout || "",
      contract_id: proposed.contract_id || "", activity: proposed.activity || "",
      target_attendance_id: proposed.target_attendance_id || null, reason: "",
    });
    return false;
  };

  const submitChangeRequest = async () => {
    if (!requestModal.reason.trim()) { alert("Napiš prosím krátký důvod žádosti."); return; }
    await supabase.from("attendance_change_requests").insert({
      employee_id: effectiveEmpId,
      target_attendance_id: requestModal.target_attendance_id,
      date: requestModal.date,
      checkin: requestModal.checkin || null,
      checkout: requestModal.checkout || null,
      contract_id: requestModal.contract_id || null,
      activity: requestModal.activity || null,
      reason: requestModal.reason.trim(),
    });
    setRequestModal(null);
    reloadRequests();
    alert("Žádost byla odeslána ke schválení administrátorovi.");
  };

  const approveRequest = async (req) => {
    if (req.target_attendance_id) {
      await supabase.from("attendance").update({ checkin: req.checkin, checkout: req.checkout, contract_id: req.contract_id, activity: req.activity }).eq("id", req.target_attendance_id);
      setAttendance(attendance.map(a => a.id === req.target_attendance_id ? { ...a, checkin: req.checkin, checkout: req.checkout, contract_id: req.contract_id, activity: req.activity } : a));
    } else {
      const { data: row } = await supabase.from("attendance").insert({
        employee_id: req.employee_id, date: req.date, checkin: req.checkin, checkout: req.checkout, contract_id: req.contract_id, activity: req.activity,
      }).select().single();
      if (row) setAttendance([...attendance, { ...row, employeeId: row.employee_id }]);
    }
    await supabase.from("attendance_change_requests").update({ status: "schváleno", reviewed_by: currentUser.name, reviewed_at: new Date().toISOString() }).eq("id", req.id);
    // změna schváleného dne → přepočítat náklady práce
    const puvodni = req.target_attendance_id ? attendance.find(a => a.id === req.target_attendance_id) : null;
    if (puvodni?.schvaleno && req.checkout) {
      const { error } = await supabase.rpc("schvalit_den", { p_employee_id: req.employee_id, p_date: req.date });
      if (error) alert("Náklady dne se nepodařilo přepočítat: " + error.message);
    }
    reloadRequests();
  };

  const rejectRequest = async (req) => {
    await supabase.from("attendance_change_requests").update({ status: "zamítnuto", reviewed_by: currentUser.name, reviewed_at: new Date().toISOString() }).eq("id", req.id);
    reloadRequests();
  };

  useEffect(() => {
    if (window.location.search.includes("code=")) {
      handleOAuthCallback().then(ok => { if (ok) console.log("OneDrive připojeno"); });
    }
    supabase.from("projects").select("id, name").order("name").then(({ data }) => { if (data) setProjects(data); });
    supabase.from("vehicles").select("*").order("name").then(({ data }) => setAttVehicles(data || []));
    supabase.from("contracts").select("id, name, code, status, customer_id").order("name").then(({ data }) => setAttLocalContracts(data || []));
    supabase.from("attendance_block_templates").select("*").order("name").then(({ data }) => setBlockTemplates(data || []));
    supabase.from("harmonogram").select("*").order("date", { ascending: false }).then(({ data }) => setHarmonogramRecs(data || []));
  }, []);

  const contractOpts = (contracts && contracts.length > 0) ? contracts : attLocalContracts;
  // Zakázky od Nové po Dokončenou (fakturované jen když už jsou u záznamu vybrané).
  const jeOtevrena = (c) => zakazkaVeVyberu(c);
  const activeContractOpts = contractOpts.filter(jeOtevrena);
  const zakazkaOpt = (c) => {
    const zak = customers.find(x => x.id === c.customer_id);
    const jmeno = zak?.company || zak?.name;
    return { id: c.id, label: c.name, popis: [c.code, jmeno, c.status].filter(Boolean).join(" · "), hledat: [c.code, zak?.name, zak?.company].filter(Boolean).join(" ") };
  };
  const historieContractOpts = [...contractOpts].sort((a, b) => Number(jeOtevrena(b)) - Number(jeOtevrena(a))).map(zakazkaOpt);

  // Připomenutí odsouhlasit docházku za předchozí měsíc — jen pro vlastního
  // zaměstnance, admin zámek/podpis netýká.
  const prevMonthDateObj = new Date(); prevMonthDateObj.setDate(1); prevMonthDateObj.setMonth(prevMonthDateObj.getMonth() - 1);
  const prevYear = prevMonthDateObj.getFullYear();
  const prevMonthNum = prevMonthDateObj.getMonth() + 1;
  const prevMonthKey = `${prevYear}-${String(prevMonthNum).padStart(2, "0")}`;
  const prevMonthLabel = prevMonthDateObj.toLocaleString("cs-CZ", { month: "long", year: "numeric" });
  const hasPrevMonthRecords = currentUser.employeeId && attendance.some(a => a.employeeId === currentUser.employeeId && a.date && a.date.startsWith(prevMonthKey));
  const showConfirmBanner = currentUser.role !== "admin" && hasPrevMonthRecords && !lockedMonths.has(prevMonthKey);

  const monthNamesCz = ["", "Leden", "Únor", "Březen", "Duben", "Květen", "Červen", "Červenec", "Srpen", "Září", "Říjen", "Listopad", "Prosinec"];

  const openMonthSign = async (year, month) => {
    const ym = `${year}-${String(month).padStart(2, "0")}`;
    const recs = attendance.filter(a => a.employeeId === currentUser.employeeId && a.date && a.date.startsWith(ym)).sort((a, b) => a.date.localeCompare(b.date));
    const totalH = recs.reduce((s, r) => s + hodinyZaznamu(r), 0);
    const monthLabelStr = monthNamesCz[month] + " " + year;
    const empObj = employees.find(e => e.id === currentUser.employeeId);
    const { data: existingDoc } = await supabase.from("signed_documents").select("*")
      .eq("doc_type", "dochazka_mesic").eq("employee_id", currentUser.employeeId)
      .eq("data->>year", String(year)).eq("data->>month", String(month))
      .maybeSingle();
    let doc = existingDoc;
    if (!doc) {
      const rowsData = recs.map(r => {
        const h = hodinyZaznamu(r);
        const contract = contractOpts.find(c => c.id === r.contract_id);
        return { date: fmtDateCz(r.date), checkin: r.checkin, checkout: r.checkout, hoursLabel: fmtHours(h), contractName: contract ? contract.name : "", activity: r.activity || "" };
      });
      const { data: inserted } = await supabase.from("signed_documents").insert({
        doc_type: "dochazka_mesic",
        title: "Docházka – " + (empObj ? empObj.name : "") + " – " + monthLabelStr,
        employee_id: currentUser.employeeId,
        data: { year, month, empName: empObj ? empObj.name : "", monthLabel: monthLabelStr, rows: rowsData, totalHLabel: fmtHours(totalH) },
        status: "čeká na podpis zaměstnance",
        created_by: currentUser.name,
      }).select().single();
      doc = inserted;
    }
    if (doc) setMonthSignModal({ doc });
  };

  const onMonthSigned = async (dataUrl) => {
    const { doc } = monthSignModal;
    const now = new Date().toISOString();
    const { data: updated } = await supabase.from("signed_documents").update({
      employee_signature: dataUrl, employee_signed_at: now, employee_signed_name: currentUser.name,
      status: "čeká na podpis zaměstnavatele",
    }).eq("id", doc.id).select().single();
    if (updated) {
      setLockedMonths(prev => new Set([...prev, `${updated.data.year}-${String(updated.data.month).padStart(2, "0")}`]));
    }
    setMonthSignModal(null);
  };

  const empRecords = attendance.filter(a => a.employeeId === effectiveEmpId && (viewMonth === "all" || (a.date && a.date.startsWith(viewMonth)))).sort((a, b) => b.date.localeCompare(a.date));
  const viewMonthHours = empRecords.reduce((s, a) => s + calcHours(a.checkin, a.checkout), 0);
  // Den = bloky (řádky docházky). todayRecord = běžící blok (jinak poslední), dnesniDen = souhrn pro zobrazení.
  const dnesniBloky = blokyDne(attendance, effectiveEmpId, todayStr);
  const todayRecord = aktualniBlok(dnesniBloky);
  const dnesniDen = souhrnDne(dnesniBloky);
  const jeVedeni = ["admin", "manager", "hr"].includes(currentUser.role) || (currentUser.navOverride || ROLES[currentUser.role]?.nav || []).includes("hr");
  const hodinyZaznamu = (rec) => efektivniHodinyZaznamu(rec, attendance);
  // Místa skladu (hlavní sklad + auta) pro zápis materiálu
  const [mista, setMista] = useState([]);
  useEffect(() => {
    supabase.from("sklad_mista").select("*").eq("aktivni", true).order("hlavni", { ascending: false }).order("nazev")
      .then(({ data }) => setMista(data || []));
  }, []);
  // Zápis práce: vybraný den (dnes nebo dřívější neschválený) rozdělený milníky na části
  const [zapisDen, setZapisDen] = useState(todayStr);
  const zapisBloky = blokyDne(attendance, effectiveEmpId, zapisDen);
  const neschvaleneDny = [...new Set(attendance
    .filter(a => String(a.employee_id ?? a.employeeId) === String(effectiveEmpId) && !a.schvaleno && a.date && a.date !== todayStr)
    .map(a => a.date))].sort().reverse().slice(0, 10);
  const bezId = () => new Error("Záznam se ještě neodeslal (bez signálu) — zkus to, až bude připojení.");
  // milník = rozdělení části dne v daném čase na dvě
  const rozdelitBlok = async (blok, cas) => {
    if (typeof blok.id !== "number") throw bezId();
    const { error } = await supabase.from("attendance").update({ checkout: cas }).eq("id", blok.id);
    if (error) throw error;
    const { data: row, error: e2 } = await supabase.from("attendance").insert({
      employee_id: blok.employee_id ?? blok.employeeId, date: blok.date, checkin: cas, checkout: blok.checkout || null, contract_id: null,
    }).select().single();
    if (e2) { await supabase.from("attendance").update({ checkout: blok.checkout || null }).eq("id", blok.id); throw e2; }
    setAttendance(prev => [...prev.map(a => (a.id === blok.id ? { ...a, checkout: cas } : a)), { ...row, employeeId: row.employee_id }]);
  };
  const posunMilnik = async (pred, po, cas) => {
    if (typeof pred.id !== "number" || typeof po.id !== "number") throw bezId();
    const { error } = await supabase.from("attendance").update({ checkout: cas }).eq("id", pred.id);
    if (error) throw error;
    const { error: e2 } = await supabase.from("attendance").update({ checkin: cas }).eq("id", po.id);
    if (e2) throw e2;
    setAttendance(prev => prev.map(a => (a.id === pred.id ? { ...a, checkout: cas } : a.id === po.id ? { ...a, checkin: cas } : a)));
  };
  // sdílení stejných milníků s kolegy (materiál se nesdílí)
  const sdiletDen = async (komu, prepsat) => {
    const { data, error } = await supabase.rpc("sdilet_den", { p_zdroj: effectiveEmpId, p_date: zapisDen, p_komu: komu, p_prepsat: !!prepsat });
    if (error) throw error;
    // vedení vidí docházku všech — načíst sdílené dny kolegů znovu
    if (jeVedeni && data?.sdileno?.length) {
      const { data: rows } = await supabase.from("attendance").select("*").in("employee_id", komu).eq("date", zapisDen);
      setAttendance(prev => [...prev.filter(a => !(komu.includes(a.employee_id ?? a.employeeId) && a.date === zapisDen)), ...(rows || []).map(a => ({ ...a, employeeId: a.employee_id }))]);
    }
    return data;
  };
  // smazání milníku = spojení dvou částí (materiál a popis přejdou do první)
  const sloucitBloky = async (pred, po) => {
    if (typeof pred.id !== "number" || typeof po.id !== "number") throw bezId();
    const { error: eM } = await supabase.from("attendance_materials").update({ attendance_id: pred.id }).eq("attendance_id", po.id);
    if (eM) throw eM;
    const patch = { checkout: po.checkout || null, popis_prace: [pred.popis_prace, po.popis_prace].filter(Boolean).join("\n") || null, contract_id: pred.contract_id ?? po.contract_id ?? null };
    const { error } = await supabase.from("attendance").update(patch).eq("id", pred.id);
    if (error) throw error;
    const { error: e2 } = await supabase.from("attendance").delete().eq("id", po.id);
    if (e2) throw e2;
    setAttendance(prev => prev.filter(a => a.id !== po.id).map(a => (a.id === pred.id ? { ...a, ...patch } : a)));
  };
  const upravitBlokDne = async (id, patch) => {
    if (typeof id !== "number") throw new Error("Blok se ještě neodeslal (bez signálu) — zkus to za chvíli.");
    const { error } = await supabase.from("attendance").update(patch).eq("id", id);
    if (error) throw error;
    setAttendance(prev => prev.map(a => (a.id === id ? { ...a, ...patch } : a)));
  };

  // Výchozí "poslední zakázka" — když ještě dnes nemám žádný záznam, appka
  // předvyplní zakázku podle mého posledního minulého záznamu, ať nemusím
  // pokaždé znovu vybírat totéž, když jsem několik dní za sebou na jedné
  // zakázce. Jen předvyplnění (dá se kdykoliv přepsat), nic se tím neukládá.
  useEffect(() => {
    if (todayRecord || ciContractId) return;
    const lastWithContract = attendance
      .filter(a => a.employeeId === effectiveEmpId && a.contract_id && a.date < todayStr)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (lastWithContract) setCiContractId(String(lastWithContract.contract_id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveEmpId, todayRecord]);

  // Tichá synchronizace — bez alertu, spouští se automaticky
  // Manuální sync s alertem (tlačítko ⚡)
  // Přepočet nákladů práce schválených dnů v zobrazeném měsíci (znovu přes schválení)
  const syncCostEntries = async () => {
    const dny = [...new Set(attendance.filter(a => a.schvaleno && a.checkout && (viewMonth === "all" || (a.date || "").startsWith(viewMonth)))
      .map(a => `${a.employee_id ?? a.employeeId}|${a.date}`))];
    let ok = 0, chyba = "";
    for (const k of dny) {
      const [emp, datum] = k.split("|");
      const { error } = await supabase.rpc("schvalit_den", { p_employee_id: Number(emp), p_date: datum });
      if (error) chyba = error.message; else ok++;
    }
    alert(`Přepočítáno ${ok} schválených dnů${chyba ? ` (chyba u některých: ${chyba})` : ""}.`);
  };

  // Náklady práce se dřív zapisovaly automaticky při každém načtení docházky.
  // Teď je zapisuje až schválení dne (funkce schvalit_den), viz Ke schválení.

  const loadRecordMaterials = async (attendanceId) => {
    if (recordMaterials[attendanceId]) return;
    const { data } = await supabase.from("attendance_materials").select("*").eq("attendance_id", attendanceId).order("created_at");
    setRecordMaterials(prev => ({ ...prev, [attendanceId]: data || [] }));
  };

  const addMaterial = async (attendanceId, contractId) => {
    if (!matItem.trim() || !matQty) return;
    const row_data = {
      attendance_id: attendanceId,
      employee_id: viewEmpId,
      contract_id: contractId || null,
      item_name: matItem.trim(),
      quantity: Number(matQty),
      unit: matUnit,
    };
    const { data: row } = await supabase.from("attendance_materials").insert(row_data).select().single();
    if (row) {
      setRecordMaterials(prev => ({ ...prev, [attendanceId]: [...(prev[attendanceId] || []), row] }));
    }
    setMatItem(""); setMatQty(""); setMatSuggestions([]);
  };


  const zapisBezi = useRef(false);
  const [zapisuji, setZapisuji] = useState(false);
  const checkinNow = async () => {
    if (zapisBezi.current) return; // dvojí klepnutí
    zapisBezi.current = true; setZapisuji(true);
    try { await checkinNowZapis(); } finally { zapisBezi.current = false; setZapisuji(false); }
  };
  const checkinNowZapis = async () => {
    const now = new Date();
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    if (todayRecord && !todayRecord.checkout) {
      // Odchod — optimisticky rovnou v appce, zápis do DB proběhne rovnou
      // nebo (bez signálu) se uloží do fronty a odešle se sám později, ať se
      // odchod v terénu neztratí (viz offlineQueue.js).
      const updated = { ...todayRecord, checkout: time };
      setAttendance(attendance.map(a => a.id === todayRecord.id ? updated : a));
      const res = await tryOrQueue("attendance_checkout", "Odchod " + todayStr, { id: todayRecord.id, checkout: time },
        async (p) => { const { error } = await supabase.from("attendance").update({ checkout: p.checkout }).eq("id", p.id); if (error) throw error; });
      if (res.queued) alert("Bez signálu — odchod je uložený v telefonu a odešle se sám, jakmile se připojení obnoví.");
      // Náklad práce se zapíše až při schválení dne (Ke schválení).
    } else {
      // Příchod — volat přímo bez modalu
      await doCheckin();
    }
  };

  const doCheckin = async () => {
    await uzavritOtevreneDny(attendance, effectiveEmpId, todayStr, setAttendance);
    const now = new Date();
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const contractIdVal = ciContractId ? Number(ciContractId) : null;
    const entry = { employee_id: effectiveEmpId, date: todayStr, checkin: time, checkout: null, contract_id: contractIdVal, activity: ciActivity || null };
    let vehicleLog = null;
    // Zapis zahajeni jizdy pokud bylo zadano vozidlo + km
    if (ciVehicleId && ciKmStart) {
      const vehicle = attVehicles.find(v => String(v.id) === String(ciVehicleId));
      const vehicleStr = vehicle ? `${vehicle.name}${vehicle.spz ? " (" + vehicle.spz + ")" : ""}` : "";
      const tripContractId = ciTripContractId ? Number(ciTripContractId) : null;
      const tripContractName = contractOpts.find(c => c.id === tripContractId)?.name || null;
      vehicleLog = {
        employee_id: effectiveEmpId,
        employee_name: employees.find(e => e.id === viewEmpId)?.name || currentUser?.name || "",
        date: todayStr,
        vehicle: vehicleStr,
        km_start: Number(ciKmStart),
        km_end: Number(ciKmStart),
        contract_id: tripContractId,
        contract_name: tripContractName,
        note: "Zahájení — km konec doplňte v Knize jízd",
      };
    }
    const res = await tryOrQueue("attendance_checkin", "Příchod " + todayStr, { entry, vehicleLog }, async (p) => {
      const { data: row, error } = await supabase.from("attendance").insert(p.entry).select().single();
      if (error) throw error;
      if (p.vehicleLog) { const { error: vErr } = await supabase.from("vehicle_log").insert(p.vehicleLog); if (vErr) throw vErr; }
      return row;
    });
    if (res.ok && res.result) {
      setAttendance(prev => [...prev, { ...res.result, employeeId: res.result.employee_id }]);
    } else if (res.queued) {
      // Bez signálu — appka to nezná od skutečně uloženého záznamu (žádné
      // id z DB), ale ať to zaměstnanec vidí okamžitě, přidá se lokální
      // "čeká na odeslání" řádek; po odeslání fronty appka data znovu načte.
      setAttendance([...attendance, { ...entry, id: "pending-checkin-" + todayStr, employeeId: entry.employee_id, _pending: true }]);
      alert("Bez signálu — příchod je uložený v telefonu a odešle se sám, jakmile se připojení obnoví.");
    }
    setShowCheckinModal(false);
  };

  // Fotka k dnešní práci — uloží se na zakázku, kterou má zaměstnanec v
  // dnešním záznamu vybranou (stejná logika jako upload fotek u zakázky).
  const uploadAttendancePhoto = async (file) => {
    const contractIdVal = todayRecord?.contract_id || (ciContractId ? Number(ciContractId) : null);
    if (!contractIdVal) { alert("Nejdřív vyber zakázku, ke které fotku přiřadit."); return; }
    setAttPhotoUploading(true);
    const contract = contractOpts.find(c => c.id === contractIdVal);
    const folderName = (contract?.name || String(contractIdVal)).replace(/[/\\?%*:|"<>]/g, "_");
    // Fotka se před uploadem zmenší (imageUtils.js) — v terénu se šetří
    // mobilní data a místo v úložišti, kvalita pro dokumentaci zůstane dost.
    const compressed = await compressImage(file);
    const payload = {
      file: compressed, contractId: contractIdVal, folder: `FirmaCRM/Zakázky/${folderName}/Fotky`,
      date: todayStr, description: "Docházka " + todayStr, uploadedBy: currentUser?.employeeId || null,
    };
    try {
      const res = await tryOrQueue("contract_photo", "Fotka z docházky " + todayStr, payload, async (p) => {
        let url, storagePath, itemId = null;
        if (isConnected()) {
          const r = await uploadFileObject(p.folder, p.file);
          url = r.webUrl; itemId = r.itemId; storagePath = "onedrive:" + p.file.name;
        } else {
          const ext = p.file.name.split(".").pop();
          const path = `${p.contractId}/${crypto.randomUUID()}.${ext}`;
          const { error } = await supabase.storage.from("zakazky-fotky").upload(path, p.file);
          if (error) throw error;
          url = supabase.storage.from("zakazky-fotky").getPublicUrl(path).data.publicUrl;
          storagePath = path;
        }
        const { data: row, error: insErr } = await supabase.from("contract_photos").insert({
          contract_id: p.contractId, date: p.date, storage_path: storagePath, url, item_id: itemId,
          description: p.description, uploaded_by: p.uploadedBy,
        }).select().single();
        if (insErr) throw insErr;
        return row;
      });
      if (res.ok && res.result) setAttUploadedPhotos(prev => [...prev, res.result]);
      else if (res.queued) alert("Bez signálu — fotka se uložila v telefonu a nahraje se sama, jakmile se připojení obnoví.");
    } catch (e) {
      alert("Chyba uploadu: " + e.message);
    }
    setAttPhotoUploading(false);
  };
  const onAttPhotoInput = (e) => {
    Array.from(e.target.files || []).forEach(f => uploadAttendancePhoto(f));
    e.target.value = "";
  };

  const saveRecordDetail = async (id, projectId, contractId, activity) => {
    await supabase.from("attendance").update({ project_id: projectId || null, contract_id: contractId || null, activity: activity || null }).eq("id", id);
    setAttendance(attendance.map(a => a.id === id ? { ...a, project_id: projectId, contract_id: contractId, activity } : a));
    setEditRecord(null);
  };

  const [manualContractId, setManualContractId] = useState("");
  const [attMaterials, setAttMaterials] = useState([]);
  const [matItem, setMatItem] = useState("");
  const [matQty, setMatQty] = useState("");
  const [matUnit, setMatUnit] = useState("ks");
  const [matSuggestions, setMatSuggestions] = useState([]);
  const [expandedMatRecord, setExpandedMatRecord] = useState(null);
  const [recordMaterials, setRecordMaterials] = useState({});
  const [attTab, setAttTab] = useState("zaznam");
  const [kalDay, setKalDay] = useState(null);
  const [soupisEmpId, setSoupisEmpId] = useState("vše");
  const [reportModal, setReportModal] = useState(false);
  const [reportYear, setReportYear] = useState(new Date().getFullYear());
  const [reportMonth, setReportMonth] = useState(new Date().getMonth() + 1);
  const [reportEmpId, setReportEmpId] = useState(null);
  const [expandedActivity, setExpandedActivity] = useState(null);
  const [timelineDate, setTimelineDate] = useState(fmt(new Date()));
  const [tlIn, setTlIn] = useState("");
  const [tlOut, setTlOut] = useState("");
  const [tlActivity, setTlActivity] = useState("");
  const [tlContractId, setTlContractId] = useState("");
  const [blockTemplates, setBlockTemplates] = useState([]);
  const [tlSuggestions, setTlSuggestions] = useState([]);
  const [newTplName, setNewTplName] = useState("");
  const [newTplDesc, setNewTplDesc] = useState("");
  const [harmonogramRecs, setHarmonogramRecs] = useState([]);
  const addManual = async () => {
    if (!manualDate || !manualIn) return;
    if (manualDate < todayStr && !manualOut) { alert("U dřívějšího dne vyplň i čas odchodu."); return; }
    if (manualOut && manualOut <= manualIn) { alert("Odchod musí být později než příchod."); return; }
    const existing = attendance.find(a => a.employeeId === effectiveEmpId && a.date === manualDate);
    const contractIdVal = manualContractId ? Number(manualContractId) : null;
    if (!guardWrite(manualDate, { checkin: manualIn, checkout: manualOut, contract_id: contractIdVal, target_attendance_id: existing?.id || null })) return;
    if (existing) {
      await supabase.from("attendance").update({ checkin: manualIn, checkout: manualOut || null, contract_id: contractIdVal }).eq("id", existing.id);
      const updated = { ...existing, checkin: manualIn, checkout: manualOut || null, contract_id: contractIdVal };
      setAttendance(attendance.map(a => a.id === existing.id ? updated : a));
    } else {
      const { data: row } = await supabase.from("attendance")
        .insert({ employee_id: effectiveEmpId, date: manualDate, checkin: manualIn, checkout: manualOut || null, contract_id: contractIdVal })
        .select().single();
      if (row) {
        const newRow = { ...row, employeeId: row.employee_id };
        setAttendance([...attendance, newRow]);
      }
    }
    setManualIn(""); setManualOut(""); setManualContractId("");
    // náklad práce na zakázku vznikne až při schválení dne (Ke schválení)
  };

  const deleteRecord = async (id) => {
    await supabase.from("attendance").delete().eq("id", id);
    setAttendance(attendance.filter(a => a.id !== id));
  };

  const weekDates = getWeekDates();
  const weekHours = weekDates.reduce((s, d) => { const r = attendance.find(a => a.employeeId === effectiveEmpId && a.date === d); return s + (r ? calcHours(r.checkin, r.checkout) : 0); }, 0);
  const monthStr = todayStr.slice(0, 7);
  const monthHours = attendance.filter(a => a.employeeId === effectiveEmpId && a.date.startsWith(monthStr)).reduce((s, a) => s + calcHours(a.checkin, a.checkout), 0);
  const yearStr = todayStr.slice(0, 4);
  const yearHours = attendance.filter(a => a.employeeId === effectiveEmpId && a.date.startsWith(yearStr)).reduce((s, a) => s + calcHours(a.checkin, a.checkout), 0);
  const todayHours = hodinyDne(dnesniBloky).hrube;
  const todayEffective = hodinyDne(dnesniBloky).efektivni;
  const viewEmp = employees.find(e => e.id === effectiveEmpId);
  const vacDays = viewEmp?.vacation_days ?? currentUser?.vacationDays ?? 0;
  const vacUsed = viewEmp?.vacation_used ?? currentUser?.vacationUsed ?? 0;

  // helper: label měsíce
  const monthLabel = viewMonth !== "all"
    ? new Date(viewMonth + "-01").toLocaleString("cs-CZ", { month: "long", year: "numeric" })
    : "Vše";

  // Timeline záznamy pro vybraný den
  // Harmonogram — filtruje přímo z attendance (ne z empRecords omezených měsícem)
  const timelineRecs = attendance.filter(r =>
    (r.employeeId === effectiveEmpId || r.employee_id === effectiveEmpId) && r.date === timelineDate
  ).sort((a,b) => (a.checkin||"").localeCompare(b.checkin||""));

  // Generování výkazu práce — otevře tisknutelné okno
  const generateReport = () => {
    const empForReport = isHR && reportEmpId ? reportEmpId : effectiveEmpId;
    const recs = attendance.filter(a => {
      const empMatch = a.employeeId === empForReport || a.employee_id === empForReport;
      const dateMatch = a.date && a.date.startsWith(reportYear + "-" + String(reportMonth).padStart(2,"0"));
      return empMatch && dateMatch;
    }).sort((a,b) => a.date.localeCompare(b.date));
    const empObj = employees.find(e => e.id === empForReport);
    const totalH = recs.reduce((s,r) => s + hodinyZaznamu(r), 0);
    // Kontrola: zdvojené záznamy (stejný den, příchod i odchod) a pracovní dny bez záznamu
    const klicZaznamu = (r) => r.date + "|" + r.checkin + "|" + r.checkout;
    const pocty = recs.reduce((m, r) => m.set(klicZaznamu(r), (m.get(klicZaznamu(r)) || 0) + 1), new Map());
    const sv = svatky(reportYear);
    const prefix = reportYear + "-" + String(reportMonth).padStart(2, "0");
    const dnyMesice = new Date(reportYear, reportMonth, 0).getDate();
    const dnyZaznamu = new Set(recs.map(r => r.date));
    const chybejici = [];
    for (let d = 1; d <= dnyMesice; d++) {
      const iso = prefix + "-" + String(d).padStart(2, "0");
      const dt = new Date(reportYear, reportMonth - 1, d);
      if (iso > todayStr || dt.getDay() === 0 || dt.getDay() === 6 || sv.has(iso) || dnyZaznamu.has(iso)) continue;
      chybejici.push(iso);
    }
    const radkyVykazu = [...recs.map(r => ({ r })), ...chybejici.map(date => ({ chybi: date }))]
      .sort((a, b) => (a.r ? a.r.date : a.chybi).localeCompare(b.r ? b.r.date : b.chybi));
    const rows = radkyVykazu.map(({ r, chybi }) => {
      if (chybi) return "<tr class='chybi'><td>" + fmtDateCz(chybi) + "</td><td colspan='5'>⚠ Chybí záznam docházky (pracovní den)</td></tr>";
      const h = hodinyZaznamu(r);
      const contract = contractOpts.find(c => c.id === r.contract_id);
      const dup = pocty.get(klicZaznamu(r)) > 1;
      return "<tr" + (dup ? " class='dup'" : "") + "><td>" + fmtDateCz(r.date) + (dup ? " ⚠ duplicita" : "") + "</td><td>" + (r.checkin||"—") + "</td><td>" + (r.checkout||"—") + "</td><td><strong>" + fmtHours(h) + "</strong></td><td>" + (contract ? contract.name : "—") + "</td><td>" + (r.activity||"—") + "</td></tr>";
    }).join("");
    const duplicit = [...pocty.values()].reduce((s, n) => s + (n > 1 ? n - 1 : 0), 0);
    const kontrolaHtml = (duplicit || chybejici.length)
      ? "<div class='vyplata vyplata-warn'>⚠️ Zkontrolujte před podpisem:" + (duplicit ? " " + duplicit + "× zdvojený záznam (počítá se dvakrát)" : "") + (duplicit && chybejici.length ? ";" : "") + (chybejici.length ? " " + chybejici.length + " pracovní " + (chybejici.length === 1 ? "den" : "dny") + " bez záznamu" : "") + ".</div>"
      : "";
    const totalRow = "<tr class='total'><td colspan='3'>Celkem</td><td><strong>" + fmtHours(totalH) + "</strong></td><td colspan='2'>" + recs.length + " záznamů</td></tr>";
    const monthNames = ["","Leden","Únor","Březen","Duben","Květen","Červen","Červenec","Srpen","Září","Říjen","Listopad","Prosinec"];
    const sazba = Number(empObj?.hourly_rate_cost) || 0;
    const castka = totalH * sazba;
    const castkaHtml = sazba
      ? "<div class='vyplata'>Celková částka k výplatě: <strong>" + castka.toLocaleString("cs-CZ") + " Kč</strong><span class='vyplata-detail'> (" + fmtHours(totalH) + " × " + sazba.toLocaleString("cs-CZ") + " Kč/h)</span></div>"
      : "<div class='vyplata vyplata-warn'>⚠️ Zaměstnanci není nastavena hodinová sazba — částku k výplatě nelze spočítat.</div>";
    const podpisyHtml = "<div class='podpisy'><div class='podpis'><div class='cara'></div><div class='popisek'>Podpis zaměstnance</div></div><div class='podpis'><div class='cara'></div><div class='popisek'>Podpis zaměstnavatele</div></div></div>";
    const html = "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Výkaz práce</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#111}h1{font-size:20px;margin-bottom:4px}h2{font-size:14px;color:#555;font-weight:normal;margin-bottom:24px}table{width:100%;border-collapse:collapse;margin-top:16px}th{background:#0E3B5E;color:#fff;padding:8px 12px;text-align:left;font-size:13px}td{padding:7px 12px;border-bottom:1px solid #e2e8f0;font-size:13px}tr:nth-child(even) td{background:#f8fafc}.total{font-weight:bold}.vyplata{margin-top:18px;padding:14px 16px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;font-size:15px}.vyplata strong{font-size:18px}.vyplata-detail{color:#475569;font-size:12px;margin-left:6px}.vyplata-warn{background:#fffbeb;border-color:#fde68a;font-size:13px}tr.chybi td{background:#fef2f2!important;color:#b91c1c;font-weight:600}tr.dup td{background:#fffbeb!important;color:#92400e}.podpisy{display:flex;justify-content:space-between;margin-top:64px}.podpis{width:42%}.cara{border-top:1px solid #111;margin-bottom:6px}.popisek{font-size:12px;color:#555;text-align:center}@media print{body{padding:16px}}</style></head><body><h1>Výkaz práce</h1><h2>" + (empObj ? empObj.name : "") + " · " + monthNames[reportMonth] + " " + reportYear + "</h2><table><thead><tr><th>Datum</th><th>Příchod</th><th>Odchod</th><th>Odpracováno</th><th>Zakázka</th><th>Popis</th></tr></thead><tbody>" + rows + totalRow + "</tbody></table>" + kontrolaHtml + castkaHtml + podpisyHtml + "<script>window.onload=function(){window.print();}<\/script></body></html>";
    const win = window.open("", "_blank");
    win.document.write(html);
    win.document.close();
    setReportModal(false);
  };

  // Vytvoří výkaz jako digitálně podepisovatelný dokument (modul Podpisy) —
  // uloží snapshot dat, zaměstnanec ho tam hned podepíše, zaměstnavatel dopodepíše později.
  const signReportDigitally = async () => {
    const empForReport = isHR && reportEmpId ? reportEmpId : effectiveEmpId;
    const recs = attendance.filter(a => {
      const empMatch = a.employeeId === empForReport || a.employee_id === empForReport;
      const dateMatch = a.date && a.date.startsWith(reportYear + "-" + String(reportMonth).padStart(2,"0"));
      return empMatch && dateMatch;
    }).sort((a,b) => a.date.localeCompare(b.date));
    const empObj = employees.find(e => e.id === empForReport);
    // stejná kontrola jako v tisku výkazu: zdvojené záznamy a pracovní dny bez záznamu
    const kl = new Map();
    for (const r of recs) { const k = r.date + "|" + r.checkin + "|" + r.checkout; kl.set(k, (kl.get(k) || 0) + 1); }
    const dupl = [...kl.values()].reduce((s, n) => s + (n > 1 ? n - 1 : 0), 0);
    const sv = svatky(reportYear), dnyZ = new Set(recs.map(r => r.date)), prefix = reportYear + "-" + String(reportMonth).padStart(2, "0");
    let chybi = 0;
    for (let d = 1; d <= new Date(reportYear, reportMonth, 0).getDate(); d++) {
      const iso = prefix + "-" + String(d).padStart(2, "0"), wd = new Date(reportYear, reportMonth - 1, d).getDay();
      if (iso <= todayStr && wd !== 0 && wd !== 6 && !sv.has(iso) && !dnyZ.has(iso)) chybi++;
    }
    if ((dupl || chybi) && !window.confirm("Výkaz má chyby: " + [dupl ? dupl + "× zdvojený záznam (počítá se dvakrát)" : "", chybi ? chybi + " pracovní dny bez záznamu" : ""].filter(Boolean).join(", ") + ".\n\nPřesto poslat k podpisu?")) return;
    const totalH = recs.reduce((s,r) => s + hodinyZaznamu(r), 0);
    const monthNames = ["","Leden","Únor","Březen","Duben","Květen","Červen","Červenec","Srpen","Září","Říjen","Listopad","Prosinec"];
    const sazba = Number(empObj?.hourly_rate_cost) || 0;
    const rowsData = recs.map(r => {
      const h = hodinyZaznamu(r);
      const contract = contractOpts.find(c => c.id === r.contract_id);
      return { date: fmtDateCz(r.date), checkin: r.checkin, checkout: r.checkout, hoursLabel: fmtHours(h), contractName: contract ? contract.name : "", activity: r.activity || "" };
    });
    const monthLabel = monthNames[reportMonth] + " " + reportYear;
    const { error } = await supabase.from("signed_documents").insert({
      doc_type: "vykaz_prace",
      title: "Výkaz práce – " + (empObj ? empObj.name : "") + " – " + monthLabel,
      employee_id: empForReport,
      data: { empName: empObj ? empObj.name : "", monthLabel, rows: rowsData, totalHLabel: fmtHours(totalH), sazba, castka: totalH * sazba },
      status: "čeká na podpis zaměstnance",
      created_by: currentUser.name,
    });
    if (error) { alert("Chyba při vytváření dokumentu: " + error.message); return; }
    setReportModal(false);
    if (setTab) setTab("podpisy");
  };

  return (
    <>
      {/* TAB NAVIGATION — full width */}
      <div style={{ borderBottom: "none", marginBottom: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", minWidth: 0 }}>
          {/* Záložky se na mobilu posouvají do strany uvnitř řádku — dřív roztáhly celou stránku */}
          <div style={{ display: "flex", gap: 4, paddingLeft: 2, overflowX: "auto", maxWidth: "100%", minWidth: 0, WebkitOverflowScrolling: "touch" }}>
            {[
              { id: "zaznam", label: "📅 Záznamy & Docházka" },
              { id: "harmonogram", label: "🗓 Harmonogram" },
              { id: "prehled", label: "📊 Přehled" + (viewMonth !== "all" ? " – " + monthLabel : "") },
              { id: "kalendar", label: "📆 Kalendář" },
              { id: "soupis", label: "📋 Soupis práce" },
              ...((currentUser.role === "admin" || jeSarlota(currentUser)) ? [{ id: "sablony", label: "📋 Šablony bloků" }] : []),
              ...(currentUser.role === "admin" ? [{ id: "zadosti", label: "📩 Žádosti" + (pendingRequests.length ? ` (${pendingRequests.length})` : "") }] : []),
              ...(jeVedeni ? [{ id: "mzdy", label: "💶 Podklady pro mzdy" }] : []),
              ...(jeVedeni ? [{ id: "schvaleni", label: "✅ Ke schválení" + (() => { const p = new Set(attendance.filter(a => !a.schvaleno).map(a => `${a.employee_id ?? a.employeeId}|${a.date}`)).size; return p ? ` (${p})` : ""; })() }] : []),
            ].map(t => (
              <button key={t.id} onClick={() => setAttTab(t.id)} style={{
                padding: "10px 22px",
                background: attTab === t.id ? "#0d2137" : "rgba(100,116,139,0.25)",
                border: attTab === t.id ? "1.5px solid #0369a1" : "1.5px solid #475569",
                borderBottom: attTab === t.id ? "1.5px solid #0d2137" : "1.5px solid #475569",
                borderRadius: "10px 10px 0 0",
                color: attTab === t.id ? "#93c5fd" : "#1A1A1A",
                fontWeight: attTab === t.id ? 700 : 500,
                cursor: "pointer", fontSize: 14, marginBottom: -1, whiteSpace: "nowrap", flexShrink: 0,
              }}>{t.label}</button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0" }}>
            {isHR && (
              <select style={{ ...S.select, marginBottom: 0, width: 180 }} value={viewEmpId} onChange={e => setViewEmpId(Number(e.target.value))}>
                {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            )}
            <select style={{ ...S.select, marginBottom: 0, width: 150 }} value={viewMonth} onChange={e => setViewMonth(e.target.value)}>
              <option value="all">Vše</option>
              {Array.from({ length: 12 }, (_, i) => {
                const d = new Date(); d.setMonth(d.getMonth() - i);
                const val = d.toISOString().slice(0, 7);
                const label = d.toLocaleString("cs-CZ", { month: "long", year: "numeric" });
                return <option key={val} value={val}>{label}</option>;
              })}
            </select>
          </div>
        </div>
      </div>

      {/* TAB CONTENT PANEL */}
      <div style={{
        border: "1.5px solid #0369a1",
        borderTop: "none",
        borderRadius: "0 10px 10px 10px",
        padding: "20px 16px",
        marginBottom: 16,
      }}>

      {showConfirmBanner && (
        <div style={{ ...S.card, background: "#fffbeb", border: "1px solid #fde68a", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
          <div style={{ fontSize: 13, color: "#92400e" }}>📢 Potvrď prosím docházku za <strong>{prevMonthLabel}</strong> — po podpisu se měsíc uzamkne a nepůjde do něj dál zapisovat (jen žádostí ke schválení).</div>
          <button style={S.btn("#f59e0b")} onClick={() => openMonthSign(prevYear, prevMonthNum)}>✍️ Podepsat docházku</button>
        </div>
      )}

      {/* LIST 1: ZÁZNAMY & DOCHÁZKA */}
      {attTab === "zaznam" && (
        <>
          {viewEmp && (
            <div style={{ ...S.card, margin: "16px 0", display: "flex", alignItems: "center", gap: 16 }}>
              <div style={{ ...S.avatar("#0369a1"), width: 48, height: 48, fontSize: 18 }}>{getInitial(viewEmp.name)}</div>
              <div>
                <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 15 }}>{viewEmp.name}</div>
                <div style={{ color: "#475569", fontSize: 12 }}>{viewEmp.position} · {viewEmp.department}</div>
              </div>
              {vacDays > 0 && (
                <div style={{ marginLeft: "auto", textAlign: "right" }}>
                  <div style={{ fontSize: 12, color: "#475569" }}>Dovolená</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: "#34d399" }}>{vacDays - vacUsed} dní</div>
                  <div style={{ fontSize: 11, color: "#334155" }}>zbývá z {vacDays} dní</div>
                </div>
              )}
            </div>
          )}

          {/* Dnešní záznam */}
          <div style={{ ...S.card, marginBottom: 20 }}>
            <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 16, fontSize: 14 }}>📅 Dnešní záznam — {todayStr}</div>
            <div style={{ display: "flex", gap: 24, marginBottom: 16 }}>
              <div>
                <div style={S.statLabel}>Příchod</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: dnesniDen?.checkin ? "#34d399" : "#334155" }}>{dnesniDen?.checkin?.slice(0,5) || "—"}</div>
              </div>
              <div>
                <div style={S.statLabel}>Odchod</div>
                <div style={{ fontSize: 26, fontWeight: 800, color: dnesniDen?.checkout ? "#f59e0b" : "#334155" }}>{dnesniDen?.checkout?.slice(0,5) || (dnesniDen?.checkin ? "probíhá..." : "—")}</div>
              </div>
              {dnesniDen?.checkin && dnesniDen?.checkout && (
                <div>
                  <div style={S.statLabel}>Odpracováno</div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: "#0369a1" }}>{fmtHours(todayEffective)}</div>
                  <div style={{ fontSize: 10, color: "#475569" }}>{hodinyDne(dnesniBloky).pauza ? "po odečtu 1 h pauzy (den nad 6 h)" : "bez pauzy (den do 6 h)"}</div>
                </div>
              )}
            </div>
            {!dnesniBloky.length && (<>
            <label style={S.label}>Zakázka</label>
            <SearchSelect
              options={activeContractOpts.map(zakazkaOpt)}
              value={todayRecord?.contract_id || ciContractId}
              placeholder="— bez zakázky — (piš pro hledání)"
              onChange={async val => {
                const cid = val ? Number(val) : null;
                setCiContractId(val);
                if (todayRecord) {
                  await supabase.from("attendance").update({ contract_id: cid }).eq("id", todayRecord.id);
                  setAttendance(attendance.map(a => a.id === todayRecord.id ? { ...a, contract_id: cid } : a));
                }
              }} />
            <label style={S.label}>Popis práce</label>
            <textarea style={{ ...S.input, minHeight: 64, resize: "vertical" }}
              placeholder="Co jsi dělal/a..."
              value={todayRecord?.activity || ciActivity}
              onChange={async e => {
                setCiActivity(e.target.value);
                if (todayRecord) {
                  await supabase.from("attendance").update({ activity: e.target.value }).eq("id", todayRecord.id);
                  setAttendance(attendance.map(a => a.id === todayRecord.id ? { ...a, activity: e.target.value } : a));
                }
              }} />
            </>)}
            <label style={S.label}>📷 Fotky ze zakázky</label>
            <input type="file" accept="image/*" multiple capture="environment"
              onChange={onAttPhotoInput} disabled={attPhotoUploading || !(todayRecord?.contract_id || ciContractId)}
              style={{ ...S.input, padding: 8 }} />
            {!(todayRecord?.contract_id || ciContractId) && <div style={{ fontSize: 11, color: "#475569", marginTop: 2 }}>Nejdřív vyber zakázku výše.</div>}
            {attPhotoUploading && <div style={{ fontSize: 12, color: "#0369a1", marginTop: 4 }}>Nahrávám…</div>}
            {attUploadedPhotos.length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8, marginBottom: 4 }}>
                {attUploadedPhotos.map(p => (
                  <StorageImg key={p.id} src={p.url} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 6, border: "1px solid #e2e8f0" }} />
                ))}
              </div>
            )}
            {!todayRecord && (<>
              <label style={S.label}>Vozidlo (volitelné)</label>
              <select style={S.select} value={ciVehicleId} onChange={e => setCiVehicleId(e.target.value)}>
                <option value="">— nevyužívám vozidlo —</option>
                {attVehicles.map(v => <option key={v.id} value={v.id}>{v.name}{v.spz ? " (" + v.spz + ")" : ""}</option>)}
              </select>
              {ciVehicleId && (<>
                <label style={S.label}>Počáteční stav km</label>
                <input type="number" style={S.input} placeholder="např. 12450" value={ciKmStart} onChange={e => setCiKmStart(e.target.value)} />
                <label style={S.label}>Zakázka jízdy (volitelné)</label>
                <SearchSelect
                  options={activeContractOpts.map(zakazkaOpt)}
                  value={ciTripContractId}
                  placeholder="— bez zakázky — (piš pro hledání)"
                  onChange={val => setCiTripContractId(val)} />
              </>)}
            </>)}
            {otevreneDny(attendance, effectiveEmpId, todayStr).map(rec => (
              <div key={rec.id} role="alert" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "10px 12px", marginTop: 8 }}>
                <span style={{ flex: 1, minWidth: 180, fontSize: 14, color: "#991b1b" }}>⚠ Neuzavřený den <b>{denCz(rec.date)}</b> — příchod {String(rec.checkin).slice(0, 5)}, chybí odchod.</span>
                <button type="button" style={{ ...S.btn("#b91c1c"), padding: "8px 14px", minHeight: 40 }}
                  onClick={async () => { const t = await doplnitOdchod(rec); if (t) setAttendance(prev => prev.map(a => (a.id === rec.id ? { ...a, checkout: t } : a))); }}>Doplnit odchod</button>
              </div>
            ))}
            <button style={{ ...S.btn(todayRecord?.checkin && !todayRecord?.checkout ? "#f59e0b" : "#0369a1"), width: "100%", padding: "14px", fontWeight: 800, marginTop: 8, fontSize: 16, minHeight: 52 }}
              onClick={checkinNow} disabled={zapisuji} aria-busy={zapisuji}>
              {todayRecord?.checkin && !todayRecord?.checkout ? "⏱ Zapsat odchod (příchod " + (dnesniDen?.checkin || "").slice(0, 5) + ")"
                : todayRecord?.checkout ? "▶ Nový příchod (odchod byl " + todayRecord.checkout.slice(0, 5) + ")" : "▶ Zapsat příchod"}
            </button>
            {neschvaleneDny.length > 0 && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 14 }}>
                <span style={{ fontSize: 13, color: "#475569", fontWeight: 700 }}>Doplnit den:</span>
                {[todayStr, ...neschvaleneDny].map(d => (
                  <button key={d} type="button" onClick={() => setZapisDen(d)} aria-pressed={zapisDen === d}
                    style={{ border: "1px solid " + (zapisDen === d ? "#0369a1" : "#cbd5e1"), background: zapisDen === d ? "#0369a1" : "#fff", color: zapisDen === d ? "#fff" : "#334155", borderRadius: 999, padding: "8px 14px", fontSize: 14, fontWeight: 700, cursor: "pointer", minHeight: 40 }}>
                    {d === todayStr ? "Dnes" : new Date(d + "T00:00:00").toLocaleDateString("cs-CZ", { weekday: "short", day: "numeric", month: "numeric" })}
                  </button>
                ))}
              </div>
            )}
            <DenniZapis bloky={zapisBloky} zakazky={activeContractOpts.map(c => ({ id: c.id, label: zakazkaOpt(c).label + (zakazkaOpt(c).popis ? " · " + zakazkaOpt(c).popis : "") }))}
              produkty={products || []} mista={mista} zamestnanecId={effectiveEmpId} datum={zapisDen} dnes={todayStr}
              onRozdelit={rozdelitBlok} onPosunMilnik={posunMilnik} onSloucit={sloucitBloky} onZmenaBloku={upravitBlokDne}
              kolegove={(employees || []).filter(e => !e.archived && String(e.id) !== String(effectiveEmpId)).map(e => ({ id: e.id, name: e.name }))}
              onSdilet={sdiletDen} />
          </div>

          {/* Ruční zadání */}
          <div style={{ ...S.card, marginBottom: 20 }}>
            <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 12, fontSize: 13 }}>✏️ Ruční záznam</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10, alignItems: "end" }}>
              <div><label style={S.label}>Datum</label><input type="date" style={S.input} value={manualDate} onChange={e => setManualDate(e.target.value)} /></div>
              <div><label style={S.label}>Příchod</label><input type="time" style={S.input} value={manualIn} onChange={e => setManualIn(e.target.value)} /></div>
              <div><label style={S.label}>Odchod</label><input type="time" style={S.input} value={manualOut} onChange={e => setManualOut(e.target.value)} /></div>
              <div>
                <label style={S.label}>Zakázka</label>
                <SearchSelect
                  style={{ marginBottom: 0 }}
                  options={activeContractOpts.map(zakazkaOpt)}
                  value={manualContractId}
                  placeholder="— bez zakázky — (piš pro hledání)"
                  onChange={val => setManualContractId(val)} />
              </div>
              <button style={{ ...S.btn(), marginBottom: 0 }} onClick={addManual}>Uložit</button>
            </div>
          </div>

          {/* Moje žádosti o zápis/úpravu po uzamčení měsíce */}
          {!isHR && myRequests.length > 0 && (
            <div style={{ ...S.card, marginBottom: 20 }}>
              <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 12, fontSize: 13 }}>📩 Moje žádosti o úpravu</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {myRequests.map(req => {
                  const reqColor = req.status === "schváleno" ? "#34d399" : req.status === "zamítnuto" ? "#ef4444" : "#f59e0b";
                  return (
                    <div key={req.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, padding: "6px 0", borderBottom: "1px solid #e2e8f0" }}>
                      <span>{fmtDateCz(req.date)} · {req.checkin || "—"}–{req.checkout || "—"}</span>
                      <span style={{ color: reqColor, fontWeight: 700 }}>{req.status}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* ŽÁDOSTI O ZÁPIS/ÚPRAVU PO UZAMČENÍ MĚSÍCE — jen admin */}
      {attTab === "mzdy" && jeVedeni && (
        <div style={{ ...S.card, marginTop: 0 }}>
          <MzdovePodklady employees={employees} />
        </div>
      )}

      {attTab === "schvaleni" && jeVedeni && (
        <div style={{ ...S.card, marginTop: 0 }}>
          <SchvalovaniDochazky attendance={attendance} setAttendance={setAttendance} employees={employees}
            zakazky={contractOpts.map(c => ({ id: c.id, label: zakazkaOpt(c).label + (zakazkaOpt(c).popis ? " · " + zakazkaOpt(c).popis : ""), adresa: c.address || "" }))}
            products={products || []} mista={mista} />
        </div>
      )}

      {attTab === "zadosti" && (
        <div>
          {pendingRequests.length === 0 ? (
            <div style={{ color: "#334155", fontSize: 13 }}>Žádné čekající žádosti.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {pendingRequests.map(req => {
                const emp = employees.find(e => e.id === req.employee_id);
                const contract = contractOpts.find(c => c.id === req.contract_id);
                return (
                  <div key={req.id} style={{ ...S.card, marginBottom: 0 }}>
                    <div style={{ fontWeight: 700, color: "#1A1A1A" }}>{emp?.name || "?"} · {fmtDateCz(req.date)}</div>
                    <div style={{ fontSize: 12, color: "#475569", margin: "4px 0" }}>
                      {req.checkin || "—"}–{req.checkout || "—"} · {contract ? contract.name : "bez zakázky"} · {req.target_attendance_id ? "úprava existujícího záznamu" : "nový záznam"}
                    </div>
                    {req.activity && <div style={{ fontSize: 12, color: "#475569", marginBottom: 4 }}>Popis: {req.activity}</div>}
                    <div style={{ fontSize: 12, color: "#475569", marginBottom: 8 }}>Důvod: {req.reason}</div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button style={{ ...S.btn("#34d399"), padding: "6px 14px", fontSize: 12 }} onClick={() => approveRequest(req)}>✓ Schválit</button>
                      <button style={{ ...S.btn("#ef4444"), padding: "6px 14px", fontSize: 12 }} onClick={() => rejectRequest(req)}>✕ Zamítnout</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* LIST 2: HARMONOGRAM */}
      {attTab === "harmonogram" && (() => {
        const hlRecs = harmonogramRecs.filter(r =>
          r.employee_id === effectiveEmpId && r.date === timelineDate
        ).sort((a,b) => (a.checkin||"").localeCompare(b.checkin||""));
        return (
          <div>
            {/* Hlavička — výběr dne + zaměstnance (HR) */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
              <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 15 }}>🗓 Harmonogram dne</div>
              <input type="date" style={{ ...S.input, marginBottom: 0, width: 160 }} value={timelineDate} onChange={e => setTimelineDate(e.target.value)} />
              {isHR && (
                <select style={{ ...S.select, marginBottom: 0, width: 180 }} value={viewEmpId} onChange={e => setViewEmpId(Number(e.target.value))}>
                  {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              )}
            </div>

            {/* Přidat blok */}
            {(
              <div style={{ ...S.card, marginBottom: 20 }}>
                <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 13, marginBottom: 12 }}>➕ Přidat blok</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 2fr 2fr auto", gap: 8, alignItems: "end" }}>
                  <div><label style={{ ...S.label, fontSize: 11 }}>Od</label><input type="time" style={{ ...S.input, marginBottom: 0, fontSize: 12 }} value={tlIn} onChange={e => setTlIn(e.target.value)} /></div>
                  <div><label style={{ ...S.label, fontSize: 11 }}>Do</label><input type="time" style={{ ...S.input, marginBottom: 0, fontSize: 12 }} value={tlOut} onChange={e => setTlOut(e.target.value)} /></div>
                  <div>
                    <label style={{ ...S.label, fontSize: 11 }}>Zakázka</label>
                    <SearchSelect
                      style={{ marginBottom: 0 }}
                      options={activeContractOpts.map(zakazkaOpt)}
                      value={tlContractId}
                      placeholder="— bez zakázky —"
                      onChange={val => setTlContractId(val)} />
                  </div>
                  <div style={{ position: "relative" }}>
                    <label style={{ ...S.label, fontSize: 11 }}>Popis činnosti</label>
                    <input type="text" style={{ ...S.input, marginBottom: 0, fontSize: 12 }} placeholder="Název nebo popis..."
                      value={tlActivity}
                      onChange={e => {
                        const v = e.target.value; setTlActivity(v);
                        setTlSuggestions(v.length > 1 ? blockTemplates.filter(b => b.name.toLowerCase().includes(v.toLowerCase())).slice(0,6) : []);
                      }}
                      onBlur={() => setTimeout(() => setTlSuggestions([]), 150)} />
                    {tlSuggestions.length > 0 && (
                      <div style={{ position: "absolute", zIndex: 200, background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, width: "100%", top: "100%", boxShadow: "0 4px 16px #00000022", maxHeight: 220, overflowY: "auto" }}>
                        {tlSuggestions.map(b => (
                          <div key={b.id} style={{ padding: "8px 12px", cursor: "pointer", borderBottom: "1px solid #f1f5f9" }}
                            onMouseDown={() => { setTlActivity(b.description || b.name); setTlSuggestions([]); }}>
                            <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 13 }}>{b.name}</div>
                            {b.description && <div style={{ fontSize: 11, color: "#475569", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.description}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <button style={{ ...S.btn(), marginBottom: 0, padding: "8px 14px", fontSize: 12 }}
                    onClick={async () => {
                      if (!tlIn) return;
                      const cid = tlContractId ? Number(tlContractId) : null;
                      const { data: row, error } = await supabase.from("harmonogram")
                        .insert({ employee_id: effectiveEmpId, date: timelineDate, checkin: tlIn, checkout: tlOut||null, activity: tlActivity||null, contract_id: cid, created_by: currentUser.name })
                        .select().single();
                      if (error) { alert("Chyba při ukládání: " + error.message); return; }
                      if (row) setHarmonogramRecs([...harmonogramRecs, row]);
                      setTlIn(""); setTlOut(""); setTlActivity(""); setTlContractId("");
                    }}>+ Přidat</button>
                </div>
              </div>
            )}

            {/* Časová osa */}
            {hlRecs.length === 0 ? (
              <div style={{ ...S.card, color: "#334155", fontSize: 13, textAlign: "center", padding: "32px 0" }}>
                Žádné bloky pro {timelineDate}
                {(currentUser.role === "admin" || jeSarlota(currentUser)) ? " — přidejte první blok výše" : ""}
              </div>
            ) : (
              <div style={{ ...S.card }}>
                <div style={{ position: "relative", paddingLeft: 72 }}>
                  {(() => {
                    const allTimes = hlRecs.flatMap(r => [r.checkin, r.checkout].filter(Boolean).map(t => { const [h,m]=t.split(":").map(Number); return h*60+m; }));
                    const minT = Math.max(0, (allTimes.length ? Math.min(...allTimes) : 6*60) - 30);
                    const maxT = Math.min(23*60, (allTimes.length ? Math.max(...allTimes) : 18*60) + 30);
                    const totalMin = maxT - minT || 60;
                    const px = Math.max(300, hlRecs.length * 80);
                    const toY = (t) => { const [h,m]=t.split(":").map(Number); return ((h*60+m - minT) / totalMin) * px; };
                    const hours = [];
                    for (let h = Math.floor(minT/60); h <= Math.ceil(maxT/60); h++) {
                      if (h >= 0 && h <= 23) hours.push({ h, y: ((h*60 - minT) / totalMin) * px });
                    }
                    const colors = ["#6366f1","#34d399","#f59e0b","#f87171","#38bdf8"];
                    return (
                      <div style={{ position: "relative", height: px + 40 }}>
                        {hours.map(({ h, y }) => (
                          <div key={h} style={{ position: "absolute", left: -72, right: 0, top: y + 12, display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontSize: 11, color: "#475569", minWidth: 38, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{pad(h)}:00</span>
                            <div style={{ flex: 1, borderTop: "1px dashed #e2e8f0" }} />
                          </div>
                        ))}
                        {hlRecs.map((rec, ri) => {
                          if (!rec.checkin) return null;
                          const checkoutT = rec.checkout || rec.checkin;
                          const y1 = toY(rec.checkin);
                          const y2 = toY(checkoutT);
                          const h = hodinyZaznamu(rec);
                          const contract = contractOpts.find(c => c.id === rec.contract_id);
                          const col = colors[ri % colors.length];
                          const blockH = Math.max(44, y2 - y1);
                          return (
                            <div key={rec.id} style={{ position: "absolute", left: 0, right: 0, top: y1 + 12 }}>
                              <div onClick={() => setExpandedActivity(expandedActivity === rec.id ? null : rec.id)}
                                style={{ background: col + "22", border: "2px solid " + col, borderRadius: 8, padding: "6px 10px",
                                  cursor: "pointer", minHeight: blockH, display: "flex", flexDirection: "column", justifyContent: "center" }}>
                                <div style={{ fontSize: 12, color: col, fontWeight: 700 }}>
                                  {rec.checkin.slice(0,5)} – {rec.checkout ? rec.checkout.slice(0,5) : "—"} {h > 0 ? "(" + fmtHours(h) + ")" : ""}
                                </div>
                                <div style={{ fontSize: 13, color: "#1A1A1A", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                  {rec.activity || "— bez popisu —"}
                                </div>
                                {contract && <div style={{ fontSize: 11, color: "#475569", marginTop: 2 }}>📋 {contract.name}</div>}
                              </div>
                              {expandedActivity === rec.id && (
                                <div style={{ ...S.card, marginTop: 6, borderLeft: "3px solid " + col, padding: "12px 16px" }}>
                                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                                    <div>
                                      <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 6 }}>Detail bloku</div>
                                      <div style={{ fontSize: 13, color: "#475569" }}>🕐 {rec.checkin.slice(0,5)} – {rec.checkout ? rec.checkout.slice(0,5) : "—"} {h > 0 ? " · " + fmtHours(h) : ""}</div>
                                      {contract && <div style={{ fontSize: 13, color: "#0369a1", marginTop: 4 }}>📋 Zakázka: {contract.name}</div>}
                                      <div style={{ marginTop: 8, fontSize: 13, color: "#475569", whiteSpace: "pre-wrap" }}>{rec.activity || "Žádný popis"}</div>
                                    </div>
                                    {(currentUser.role === "admin" || jeSarlota(currentUser)) && (
                                      <button style={{ ...S.btn("#ef4444"), padding: "4px 10px", fontSize: 12 }} onClick={async () => {
                                        await supabase.from("harmonogram").delete().eq("id", rec.id);
                                        setHarmonogramRecs(harmonogramRecs.filter(r => r.id !== rec.id));
                                        setExpandedActivity(null);
                                      }}>✕ Smazat</button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* LIST 3: PŘEHLED */}
      {attTab === "prehled" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, margin: "16px 0 20px" }}>
            {[
              { label: "Dnes (bez pauzy)", value: todayEffective > 0 ? fmtHours(todayEffective) : todayRecord?.checkin ? "Probíhá..." : "—", color: "#0369a1" },
              { label: "Tento týden", value: fmtHours(weekHours), color: "#0369a1" },
              { label: viewMonth === "all" ? "Celkem" : monthLabel, value: fmtHours(viewMonth === "all" ? yearHours : viewMonthHours), color: "#34d399" },
              { label: "Tento rok", value: fmtHours(yearHours), color: "#f59e0b" },
            ].map(s => (
              <div key={s.label} style={S.statCard(s.color)}>
                <div style={S.statLabel}>{s.label}</div>
                <div style={{ ...S.statValue(s.color), fontSize: 20 }}>{s.value}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
            <button style={{ ...S.btn("#6366f1"), padding: "10px 22px", fontWeight: 700 }}
              onClick={() => { setReportEmpId(effectiveEmpId); setReportModal(true); }}>
              📄 Generovat výkaz práce
            </button>
          </div>

          <div style={S.card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 14 }}>Historie docházky</div>
              {isHR && <button onClick={syncCostEntries} style={{ ...S.btnGhost, fontSize: 12, padding: "5px 12px" }}>⚡ Sync do nákladů</button>}
            </div>
            <div style={{ overflowX: "auto" }}>
            <table style={S.table}>
              <thead><tr>{["Datum","Příchod","Odchod","Odpracováno","Zakázka","Popis",""].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
              <tbody>
                {empRecords.map(rec => {
                  const h = hodinyZaznamu(rec);
                  const contract = contractOpts.find(c => c.id === rec.contract_id);
                  const mats = recordMaterials[rec.id];
                  return (
                    <React.Fragment key={rec.id}>
                      <tr>
                        <td style={S.td}>{fmtDateCz(rec.date)}</td>
                        <td style={{ ...S.td, color: "#34d399" }}>{rec.checkin || "—"}</td>
                        <td style={{ ...S.td, color: "#f59e0b" }}>{rec.checkout || <span style={{ color: "#334155" }}>probíhá</span>}</td>
                        <td style={{ ...S.td, fontWeight: 700, color: "#1A1A1A" }}>{h > 0 ? fmtHours(h) : "—"}</td>
                        <td style={S.td}>
                          <SearchSelect
                            style={{ marginBottom: 0, minWidth: 160 }}
                            options={historieContractOpts.filter(o => zakazkaVeVyberu(contractOpts.find(c => c.id === o.id), rec.contract_id))}
                            value={rec.contract_id || ""}
                            placeholder="—"
                            onChange={async val => {
                              const cid = val ? Number(val) : null;
                              if (!guardWrite(rec.date, { checkin: rec.checkin, checkout: rec.checkout, contract_id: cid, activity: rec.activity, target_attendance_id: rec.id })) return;
                              await supabase.from("attendance").update({ contract_id: cid }).eq("id", rec.id);
                              const updated = { ...rec, contract_id: cid };
                              setAttendance(attendance.map(a => a.id === rec.id ? updated : a));
                              // schválený den: náklady práce přepočítat (jinak se zapíšou až při schválení)
                              if (rec.schvaleno && rec.checkout) {
                                const { error } = await supabase.rpc("schvalit_den", { p_employee_id: rec.employee_id ?? rec.employeeId, p_date: rec.date });
                                if (error) alert("Náklady dne se nepodařilo přepočítat: " + error.message);
                              }
                            }} />
                        </td>
                        <td style={{ ...S.td, maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={rec.popis_prace || rec.activity || ""}>
                          {rec.schvaleno ? <span title={`Schváleno${rec.schvalil ? " — " + rec.schvalil : ""}`} style={{ color: "#15803d", fontWeight: 800, marginRight: 4 }}>✓</span> : <span title="Čeká na schválení" style={{ color: "#b45309", marginRight: 4 }}>⏳</span>}
                          {rec.popis_prace || rec.activity || "—"}
                        </td>
                        <td style={S.td}>
                          <div style={{ display: "flex", gap: 4 }}>
                            <button style={{ ...S.btnGhost, padding: "3px 8px", fontSize: 11 }}
                              onClick={async () => {
                                setEditRecord(editRecord === rec.id ? null : rec.id);
                                if (!mats) {
                                  const { data } = await supabase.from("attendance_materials").select("*").eq("attendance_id", rec.id).order("created_at");
                                  setRecordMaterials(prev => ({ ...prev, [rec.id]: data || [] }));
                                }
                              }}>✏️ detail</button>
                            {isHR && <button style={{ ...S.btnGhost, padding: "3px 8px", fontSize: 11 }} title="Zkopírovat tuto docházku dalším zaměstnancům (kdo zapomněl zapsat)" onClick={() => setKopieRec(rec)}>📋 kopírovat</button>}
                            {isHR && <button style={{ ...S.btn("#ef4444"), padding: "3px 8px", fontSize: 11 }} onClick={() => deleteRecord(rec.id)}>✕</button>}
                          </div>
                        </td>
                      </tr>
                      {editRecord === rec.id && (
                        <tr>
                          <td colSpan={7} style={{ ...S.td, background: "#f8fafc" }}>
                            <div style={{ padding: "10px 0" }}>
                              <label style={S.label}>Popis práce</label>
                              <textarea style={{ ...S.input, minHeight: 60, resize: "vertical" }}
                                defaultValue={rec.activity || ""}
                                onBlur={async e => {
                                  if (!guardWrite(rec.date, { checkin: rec.checkin, checkout: rec.checkout, contract_id: rec.contract_id, activity: e.target.value, target_attendance_id: rec.id })) return;
                                  await supabase.from("attendance").update({ activity: e.target.value }).eq("id", rec.id);
                                  setAttendance(attendance.map(a => a.id === rec.id ? { ...a, activity: e.target.value } : a));
                                }} />
                              <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", marginTop: 8, marginBottom: 6 }}>Materiál</div>
                              {mats && mats.length > 0 && (
                                <table style={{ width: "100%", fontSize: 12, marginBottom: 10 }}>
                                  <thead><tr>{["Položka","Množství","Jednotka"].map(h => <th key={h} style={{ ...S.th, fontSize: 11 }}>{h}</th>)}</tr></thead>
                                  <tbody>
                                    {mats.map(m => (
                                      <tr key={m.id}><td style={S.td}>{m.item_name}</td><td style={S.td}>{m.quantity}</td><td style={S.td}>{m.unit}</td></tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                              {(!mats || mats.length === 0) && <div style={{ color: "#64748b", fontSize: 12, marginBottom: 8 }}>Žádný materiál.</div>}
                              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
                                <div style={{ position: "relative", flex: 2 }}>
                                  <input style={{ ...S.input, marginBottom: 0, fontSize: 12 }} placeholder="Název materiálu..."
                                    value={matItem}
                                    onChange={e => {
                                      const v = e.target.value; setMatItem(v);
                                      setMatSuggestions(v.length > 1 ? (products || []).filter(p => p.name.toLowerCase().includes(v.toLowerCase())).slice(0, 5) : []);
                                    }} />
                                  {matSuggestions.length > 0 && (
                                    <div style={{ position: "absolute", zIndex: 99, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 8, width: "100%", top: "100%", boxShadow: "0 4px 12px #0000001a" }}>
                                      {matSuggestions.map(p => {
                                        const img = p.image_url || (p.emas_code ? "https://www.emas.cz/media/cache/product_image/img/product/" + p.emas_code + ".jpg" : null);
                                        return (
                                          <div key={p.id} style={{ padding: "7px 10px", cursor: "pointer", fontSize: 12, display: "flex", alignItems: "center", gap: 7, borderBottom: "1px solid #f1f5f9" }}
                                            onClick={() => { setMatItem(p.name); setMatUnit(p.unit); setMatSuggestions([]); }}>
                                            {img ? <img src={img} alt="" onError={e => e.target.style.display="none"} style={{ width: 24, height: 24, objectFit: "contain", borderRadius: 4 }} /> : <span>📦</span>}
                                            <span style={{ color: "#1A1A1A" }}>{p.name}</span>
                                            <span style={{ color: "#64748b", marginLeft: "auto", fontSize: 11 }}>{p.stock} {p.unit}</span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                                <input style={{ ...S.input, marginBottom: 0, width: 70, fontSize: 12 }} type="number" placeholder="Qty" value={matQty} onChange={e => setMatQty(e.target.value)} />
                                <select style={{ ...S.select, marginBottom: 0, width: 70, fontSize: 12 }} value={matUnit} onChange={e => setMatUnit(e.target.value)}>
                                  {["ks","h","m","m²","m³","l","kg","t","den","pauš."].map(u => <option key={u} value={u}>{u}</option>)}
                                </select>
                                <button style={{ ...S.btn(), padding: "7px 14px", fontSize: 12, flexShrink: 0 }}
                                  onClick={() => addMaterial(rec.id, rec.contract_id)}>+ Přidat</button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        </>
      )}

      {/* LIST 4: ŠABLONY BLOKŮ */}
      {attTab === "sablony" && (currentUser.role === "admin" || jeSarlota(currentUser)) && (
        <div style={{ marginTop: 16 }}>
          {/* Přidat šablonu */}
          <div style={{ ...S.card, marginBottom: 20 }}>
            <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 14, fontSize: 14 }}>➕ Nová šablona bloku</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr auto", gap: 10, alignItems: "end" }}>
              <div>
                <label style={S.label}>Název bloku</label>
                <input style={S.input} placeholder="např. Montáž elektro" value={newTplName} onChange={e => setNewTplName(e.target.value)} />
              </div>
              <div>
                <label style={S.label}>Popis (vyplní se při výběru)</label>
                <input style={S.input} placeholder="Podrobný popis činnosti..." value={newTplDesc} onChange={e => setNewTplDesc(e.target.value)} />
              </div>
              <button style={{ ...S.btn(), marginBottom: 0 }} onClick={async () => {
                if (!newTplName.trim()) return;
                const { data: row } = await supabase.from("attendance_block_templates")
                  .insert({ name: newTplName.trim(), description: newTplDesc.trim() || null, created_by: currentUser.name })
                  .select().single();
                if (row) setBlockTemplates([...blockTemplates, row].sort((a,b) => a.name.localeCompare(b.name)));
                setNewTplName(""); setNewTplDesc("");
              }}>Uložit</button>
            </div>
          </div>

          {/* Seznam šablon */}
          <div style={S.card}>
            <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 14, fontSize: 14 }}>📋 Předdefinované bloky ({blockTemplates.length})</div>
            {blockTemplates.length === 0 ? (
              <div style={{ color: "#334155", fontSize: 13, textAlign: "center", padding: "20px 0" }}>Žádné šablony — přidejte první výše</div>
            ) : (
              <table style={S.table}>
                <thead><tr>{["Název","Popis","Vytvořil/a",""].map(h => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
                <tbody>
                  {blockTemplates.map(b => (
                    <tr key={b.id}>
                      <td style={{ ...S.td, fontWeight: 700, color: "#1A1A1A" }}>{b.name}</td>
                      <td style={{ ...S.td, color: "#64748b", maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.description || "—"}</td>
                      <td style={{ ...S.td, color: "#475569", fontSize: 12 }}>{b.created_by || "—"}</td>
                      <td style={S.td}>
                        <button style={{ ...S.btn("#ef4444"), padding: "3px 10px", fontSize: 12 }} onClick={async () => {
                          await supabase.from("attendance_block_templates").delete().eq("id", b.id);
                          setBlockTemplates(blockTemplates.filter(x => x.id !== b.id));
                        }}>✕</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}


      {/* LIST 5: KALENDÁŘ */}
      {attTab === "kalendar" && (() => {
        const calMonth = viewMonth !== "all" ? viewMonth : fmt(new Date()).slice(0,7);
        const [calYear, calMonthNum] = calMonth.split("-").map(Number);
        const firstDay = new Date(calYear, calMonthNum - 1, 1);
        const daysInMonth = new Date(calYear, calMonthNum, 0).getDate();
        // 0=Ne,1=Po… shift to Mon-first
        const startDow = (firstDay.getDay() + 6) % 7;
        const kalIsHR = isHR || jeSarlota(currentUser);
        const monthAttendance = attendance.filter(a =>
          a.date && a.date.startsWith(calMonth) &&
          (kalIsHR || (a.employeeId === effectiveEmpId || a.employee_id === effectiveEmpId))
        );
        const empColors = ["#6366f1","#10b981","#f59e0b","#ef4444","#3b82f6","#8b5cf6","#ec4899","#14b8a6"];
        const empColorMap = {};
        employees.forEach((e, i) => { empColorMap[e.id] = empColors[i % empColors.length]; });
        const dayLabel = new Date(calYear, calMonthNum - 1, 1).toLocaleString("cs-CZ", { month: "long", year: "numeric" });
        return (
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#1A1A1A", marginBottom: 16 }}>
              📆 {dayLabel.charAt(0).toUpperCase() + dayLabel.slice(1)}
            </div>
            {/* Legend */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
              {employees.map(e => (
                <span key={e.id} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "#64748b" }}>
                  <span style={{ width: 12, height: 12, borderRadius: "50%", background: empColorMap[e.id], display: "inline-block" }} />
                  {e.name}
                </span>
              ))}
            </div>
            {/* Calendar grid header */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginBottom: 4 }}>
              {["Po","Út","St","Čt","Pá","So","Ne"].map(d => (
                <div key={d} style={{ textAlign: "center", fontSize: 11, fontWeight: 700, color: "#475569", padding: "4px 0" }}>{d}</div>
              ))}
            </div>
            {/* Calendar cells */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
              {Array.from({ length: startDow }).map((_, i) => <div key={"e"+i} />)}
              {Array.from({ length: daysInMonth }, (_, i) => {
                const day = i + 1;
                const dateStr = calMonth + "-" + String(day).padStart(2,"0");
                const dayRecs = monthAttendance.filter(a => a.date === dateStr);
                const isToday = dateStr === fmt(new Date());
                const isSelected = kalDay === dateStr;
                const dow = (new Date(dateStr).getDay() + 6) % 7; // Mon=0
                return (
                  <div key={day}
                    onClick={() => setKalDay(isSelected ? null : dateStr)}
                    style={{
                      background: isSelected ? "#dbeafe" : isToday ? "#eff6ff" : "#f8fafc",
                      border: isSelected ? "1.5px solid #3b82f6" : isToday ? "1.5px solid #0369a155" : "1px solid #e2e8f0",
                      borderRadius: 8,
                      padding: "6px 4px",
                      cursor: dayRecs.length > 0 ? "pointer" : "default",
                      minHeight: 56,
                    }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: dow >= 5 ? "#475569" : "#64748b", textAlign: "right", marginBottom: 4 }}>{day}</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 2, justifyContent: "center" }}>
                      {dayRecs.map(r => {
                        const emp = employees.find(e => e.id === (r.employee_id || r.employeeId));
                        if (!emp) return null;
                        return (
                          <span key={r.id} title={emp.name} style={{
                            width: 18, height: 18, borderRadius: "50%",
                            background: empColorMap[emp.id] || "#475569",
                            display: "flex", alignItems: "center", justifyContent: "center",
                            fontSize: 8, fontWeight: 700, color: "#fff",
                          }}>{emp.name.charAt(0)}</span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            {/* Day detail */}
            {kalDay && (() => {
              const dayRecs = monthAttendance.filter(a => a.date === kalDay);
              return (
                <div style={{ marginTop: 16, background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 12, padding: "16px 20px" }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#0369a1", marginBottom: 12 }}>
                    {new Date(kalDay).toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "long" })}
                    {" · "}
                    <span style={{ color: "#475569", fontWeight: 400 }}>{dayRecs.length} záznamů</span>
                  </div>
                  {dayRecs.length === 0 ? (
                    <div style={{ color: "#475569", fontSize: 13 }}>Žádné záznamy pro tento den.</div>
                  ) : (
                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead>
                        <tr>{["Zaměstnanec","Příchod","Odchod","Hodiny","Zakázka","Činnost"].map(h => (
                          <th key={h} style={{ textAlign: "left", padding: "4px 10px", fontSize: 11, color: "#475569", fontWeight: 600, borderBottom: "1px solid #e2e8f0" }}>{h}</th>
                        ))}</tr>
                      </thead>
                      <tbody>
                        {dayRecs.map(r => {
                          const emp = employees.find(e => e.id === (r.employee_id || r.employeeId));
                          const h = calcHours(r.checkin, r.checkout);
                          const contract = contractOpts.find(c => c.id === r.contract_id);
                          return (
                            <tr key={r.id}>
                              <td style={{ padding: "6px 10px", fontSize: 13, color: "#1A1A1A", fontWeight: 600 }}>
                                <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", background: empColorMap[emp?.id] || "#475569", marginRight: 6 }} />
                                {emp?.name || "—"}
                              </td>
                              <td style={{ padding: "6px 10px", fontSize: 13, color: "#34d399" }}>{r.checkin || "—"}</td>
                              <td style={{ padding: "6px 10px", fontSize: 13, color: "#f59e0b" }}>{r.checkout || <span style={{ color: "#475569" }}>probíhá</span>}</td>
                              <td style={{ padding: "6px 10px", fontSize: 13, color: "#1A1A1A", fontWeight: 700 }}>{h > 0 ? fmtHours(h) : "—"}</td>
                              <td style={{ padding: "6px 10px", fontSize: 12, color: "#64748b" }}>{contract?.name || "—"}</td>
                              <td style={{ padding: "6px 10px", fontSize: 12, color: "#64748b", maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.activity || "—"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })()}
          </div>
        );
      })()}

      {/* LIST 6: SOUPIS PRÁCE */}
      {attTab === "soupis" && (() => {
        const calMonth = viewMonth !== "all" ? viewMonth : fmt(new Date()).slice(0,7);
        const filtered = attendance.filter(a => {
          const monthMatch = viewMonth === "all" || (a.date && a.date.startsWith(calMonth));
          const empMatch = soupisEmpId === "vše" || String(a.employeeId || a.employee_id) === String(soupisEmpId);
          return monthMatch && empMatch;
        }).sort((a, b) => b.date?.localeCompare(a.date) || 0);
        const totalH = filtered.reduce((s, r) => s + calcHours(r.checkin, r.checkout), 0);
        const monthNames = ["","Leden","Únor","Březen","Duben","Květen","Červen","Červenec","Srpen","Září","Říjen","Listopad","Prosinec"];
        const generateSoupisPDF = () => {
          const empObj = soupisEmpId !== "vše" ? employees.find(e => String(e.id) === String(soupisEmpId)) : null;
          const [y, m] = calMonth.split("-").map(Number);
          const rows = filtered.map(r => {
            const emp = employees.find(e => e.id === (r.employeeId || r.employee_id));
            const h = calcHours(r.checkin, r.checkout);
            const contract = contractOpts.find(c => c.id === r.contract_id);
            return "<tr><td>" + fmtDateCz(r.date) + "</td><td>" + (emp?.name || "—") + "</td><td>" + (r.checkin||"—") + "</td><td>" + (r.checkout||"—") + "</td><td><strong>" + fmtHours(h) + "</strong></td><td>" + (contract?.name||"—") + "</td><td>" + (r.activity||"—") + "</td></tr>";
          }).join("");
          const totalRow = "<tr class='total'><td colspan='4'>Celkem</td><td><strong>" + fmtHours(totalH) + "</strong></td><td colspan='2'>" + filtered.length + " záznamů</td></tr>";
          const title = empObj ? empObj.name : "Všichni zaměstnanci";
          const period = viewMonth !== "all" ? monthNames[m] + " " + y : "Celé období";
          const html = "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Soupis práce</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#111}h1{font-size:20px;margin-bottom:4px}h2{font-size:14px;color:#555;font-weight:normal;margin-bottom:24px}table{width:100%;border-collapse:collapse;margin-top:16px}th{background:#0E3B5E;color:#fff;padding:8px 12px;text-align:left;font-size:12px}td{padding:7px 12px;border-bottom:1px solid #e2e8f0;font-size:12px}tr:nth-child(even) td{background:#f8fafc}tr.total td{font-weight:bold;background:#e0f2fe;border-top:2px solid #0284c7}@media print{body{padding:16px}}</style></head><body><h1>Soupis práce</h1><h2>" + title + " · " + period + "</h2><table><thead><tr><th>Datum</th><th>Zaměstnanec</th><th>Příchod</th><th>Odchod</th><th>Odprac.</th><th>Zakázka</th><th>Činnost</th></tr></thead><tbody>" + rows + totalRow + "</tbody></table><script>window.onload=function(){window.print();}<\/script></body></html>";
          const win = window.open("", "_blank");
          win.document.write(html);
          win.document.close();
        };
        return (
          <div>
            {/* Filters + PDF button */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 16 }}>
              {isHR && (
                <select style={{ ...S.select, marginBottom: 0, width: 180 }} value={soupisEmpId} onChange={e => setSoupisEmpId(e.target.value)}>
                  <option value="vše">Všichni zaměstnanci</option>
                  {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              )}
              <div style={{ flex: 1 }} />
              <div style={{ fontSize: 13, color: "#475569" }}>
                Celkem: <strong style={{ color: "#1A1A1A" }}>{fmtHours(totalH)}</strong> · {filtered.length} záznamů
              </div>
              <button style={{ ...S.btn("#6366f1"), padding: "8px 18px", fontWeight: 700 }} onClick={generateSoupisPDF}>
                📄 Generovat PDF
              </button>
            </div>
            {filtered.length === 0 ? (
              <div style={{ color: "#475569", fontSize: 13 }}>Žádné záznamy pro zadané filtry.</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>{["Datum","Zaměstnanec","Příchod","Odchod","Hodiny","Zakázka","Činnost"].map(h => (
                      <th key={h} style={{ textAlign: "left", padding: "7px 12px", fontSize: 11, color: "#475569", fontWeight: 700, borderBottom: "1.5px solid #e2e8f0", whiteSpace: "nowrap" }}>{h}</th>
                    ))}</tr>
                  </thead>
                  <tbody>
                    {filtered.map(r => {
                      const emp = employees.find(e => e.id === (r.employeeId || r.employee_id));
                      const h = calcHours(r.checkin, r.checkout);
                      const contract = contractOpts.find(c => c.id === r.contract_id);
                      return (
                        <tr key={r.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                          <td style={{ padding: "6px 12px", fontSize: 13, color: "#64748b", whiteSpace: "nowrap" }}>{fmtDateCz(r.date)}</td>
                          <td style={{ padding: "6px 12px", fontSize: 13, color: "#1A1A1A", fontWeight: 600 }}>{emp?.name || "—"}</td>
                          <td style={{ padding: "6px 12px", fontSize: 13, color: "#34d399" }}>{r.checkin || "—"}</td>
                          <td style={{ padding: "6px 12px", fontSize: 13, color: "#f59e0b" }}>{r.checkout || <span style={{ color: "#475569" }}>probíhá</span>}</td>
                          <td style={{ padding: "6px 12px", fontSize: 13, color: "#1A1A1A", fontWeight: 700 }}>{h > 0 ? fmtHours(h) : "—"}</td>
                          <td style={{ padding: "6px 12px", fontSize: 12, color: "#64748b" }}>{contract?.name || "—"}</td>
                          <td style={{ padding: "6px 12px", fontSize: 12, color: "#64748b", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.activity || "—"}</td>
                        </tr>
                      );
                    })}
                    <tr style={{ borderTop: "2px solid #cbd5e1" }}>
                      <td colSpan={4} style={{ padding: "8px 12px", fontSize: 13, color: "#475569", fontWeight: 600 }}>Celkem</td>
                      <td style={{ padding: "8px 12px", fontSize: 13, color: "#6366f1", fontWeight: 700 }}>{fmtHours(totalH)}</td>
                      <td colSpan={2} style={{ padding: "8px 12px", fontSize: 12, color: "#475569" }}>{filtered.length} záznamů</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      </div>{/* END TAB CONTENT PANEL */}

      {/* MODAL: VÝKAZ PRÁCE */}
      {reportModal && (
        <div style={{ position: "fixed", inset: 0, background: "#0009", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div style={{ background: "#0E3B5E", borderRadius: 16, padding: "28px 32px", minWidth: 360, maxWidth: 460, width: "100%" }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: "#fff", marginBottom: 20 }}>📄 Generovat výkaz práce</div>
            {isHR && (
              <div style={{ marginBottom: 14 }}>
                <label style={{ ...S.label, color: "#64748b" }}>Zaměstnanec</label>
                <select style={S.select} value={reportEmpId || effectiveEmpId} onChange={e => setReportEmpId(Number(e.target.value))}>
                  {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
              <div>
                <label style={{ ...S.label, color: "#64748b" }}>Rok</label>
                <select style={S.select} value={reportYear} onChange={e => setReportYear(Number(e.target.value))}>
                  {[2024,2025,2026,2027].map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
              <div>
                <label style={{ ...S.label, color: "#64748b" }}>Měsíc</label>
                <select style={S.select} value={reportMonth} onChange={e => setReportMonth(Number(e.target.value))}>
                  {["Leden","Únor","Březen","Duben","Květen","Červen","Červenec","Srpen","Září","Říjen","Listopad","Prosinec"].map((m,i) => (
                    <option key={i+1} value={i+1}>{m}</option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button style={{ ...S.btn("#334155"), padding: "9px 20px" }} onClick={() => setReportModal(false)}>Zrušit</button>
              <button style={{ ...S.btn("#6366f1"), padding: "9px 20px", fontWeight: 700 }} onClick={generateReport}>📥 Generovat & Tisknout</button>
              <button style={{ ...S.btn("#34d399"), padding: "9px 20px", fontWeight: 700 }} onClick={signReportDigitally}>✍️ Podepsat digitálně</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PODPIS DOCHÁZKY ZA MĚSÍC */}
      {monthSignModal && (
        <div style={{ position: "fixed", inset: 0, background: "#0009", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div style={{ background: "#0E3B5E", borderRadius: 16, padding: "28px 32px", minWidth: 360, maxWidth: 460, width: "100%" }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: "#fff", marginBottom: 4 }}>✍️ {monthSignModal.doc.title}</div>
            <div style={{ fontSize: 12, color: "#93c5fd", marginBottom: 16 }}>Podpisem odsouhlasíš docházku za tento měsíc — poté už do něj nepůjde přímo zapisovat, jen žádostí ke schválení.</div>
            <SignFlow currentUser={currentUser} onSigned={onMonthSigned} />
            <button onClick={() => setMonthSignModal(null)} style={{ ...S.btn("#334155"), marginTop: 16, padding: "8px 18px" }}>Zrušit</button>
          </div>
        </div>
      )}

      {/* MODAL: ŽÁDOST O ZÁPIS/ÚPRAVU PO UZAMČENÍ MĚSÍCE */}
      {kopieRec && (
        <KopieDochazky
          zdroj={kopieRec} employees={employees} contracts={contractOpts} attendance={attendance}
          spocitejHodiny={calcEffectiveHours} fmtHodiny={fmtHours}
          mesicZamceny={(d) => currentUser.role !== "admin" && isMonthLocked(d)}
          onHotovo={(nove, upravene) => setAttendance(prev => [...prev.map(a => upravene.find(u => u.id === a.id) || a), ...nove])}
          onClose={() => setKopieRec(null)}
        />
      )}
      {requestModal && (
        <div style={{ position: "fixed", inset: 0, background: "#0009", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div style={{ background: "#0E3B5E", borderRadius: 16, padding: "28px 32px", minWidth: 360, maxWidth: 460, width: "100%" }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: "#fff", marginBottom: 4 }}>📩 Žádost o zápis/úpravu záznamu</div>
            <div style={{ fontSize: 12, color: "#93c5fd", marginBottom: 16 }}>Měsíc {fmtDateCz(requestModal.date)} je už odsouhlasený a uzamčený. Návrh záznamu pošli ke schválení administrátorovi.</div>
            <label style={{ ...S.label, color: "#64748b" }}>Datum</label>
            <input style={{ ...S.input, opacity: 0.7 }} value={requestModal.date} disabled />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div><label style={{ ...S.label, color: "#64748b" }}>Příchod</label><input type="time" style={S.input} value={requestModal.checkin} onChange={e => setRequestModal({ ...requestModal, checkin: e.target.value })} /></div>
              <div><label style={{ ...S.label, color: "#64748b" }}>Odchod</label><input type="time" style={S.input} value={requestModal.checkout} onChange={e => setRequestModal({ ...requestModal, checkout: e.target.value })} /></div>
            </div>
            <label style={{ ...S.label, color: "#64748b" }}>Zakázka</label>
            <select style={S.select} value={requestModal.contract_id || ""} onChange={e => setRequestModal({ ...requestModal, contract_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">—</option>
              {(contracts || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <label style={{ ...S.label, color: "#64748b" }}>Popis práce</label>
            <textarea style={{ ...S.input, minHeight: 50 }} value={requestModal.activity || ""} onChange={e => setRequestModal({ ...requestModal, activity: e.target.value })} />
            <label style={{ ...S.label, color: "#64748b" }}>Důvod žádosti</label>
            <textarea style={{ ...S.input, minHeight: 60 }} value={requestModal.reason} onChange={e => setRequestModal({ ...requestModal, reason: e.target.value })} placeholder="Proč se záznam přidává/upravuje dodatečně..." />
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 12 }}>
              <button style={{ ...S.btn("#334155"), padding: "9px 20px" }} onClick={() => setRequestModal(null)}>Zrušit</button>
              <button style={{ ...S.btn("#6366f1"), padding: "9px 20px", fontWeight: 700 }} onClick={submitChangeRequest}>Odeslat žádost</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ─── SECTION TITLE ─────────────────────────────────────────────────────────────

function SectionTitle({ children, style }) {
  return (
    <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6, ...style }}>
      {children}
    </div>
  );
}

// ─── EMPTY ────────────────────────────────────────────────────────────────────

function Empty() {
  return (
    <div style={{ textAlign: "center", padding: "60px 20px", color: "#64748b" }}>
      <div style={{ fontSize: 40, marginBottom: 10 }}>📭</div>
      <div style={{ fontSize: 14 }}>Žádné záznamy</div>
    </div>
  );
}

// ─── PROFIL ───────────────────────────────────────────────────────────────────

function Profile({ currentUser, attendance, employees, tasks }) {
  const myName = currentUser?.name || "";
  const emp = employees.find(e => e.name === myName) || {};
  const nowM = new Date().toISOString().slice(0, 7);
  const myAtt = attendance.filter(a => (a.employee_id === currentUser.employeeId || a.employee_name === myName));
  const thisMonth = myAtt.filter(a => a.date && a.date.startsWith(nowM));
  const totalH = thisMonth.reduce((s, r) => s + efektivniHodinyZaznamu(r, myAtt), 0);

  // Profil byl dřív skoro prázdný — chyběla dovolená, ujeté km i otevřené
  // úkoly, i když appka tyhle údaje jinde už umí (HR, Kniha jízd, Úkoly).
  const vacTotal = emp.vacation_days ?? 20;
  const vacUsed = emp.vacation_used ?? 0;
  const vacLeft = Math.max(0, vacTotal - vacUsed);

  const [kmThisMonth, setKmThisMonth] = useState(0);
  useEffect(() => {
    if (!currentUser?.employeeId) return;
    supabase.from("vehicle_log").select("km_total").eq("employee_id", currentUser.employeeId).gte("date", nowM + "-01").lte("date", monthEnd(nowM))
      .then(({ data }) => setKmThisMonth((data || []).reduce((s, r) => s + (Number(r.km_total) || 0), 0)));
  }, [currentUser?.employeeId, nowM]);

  const myOpenTasks = (tasks || []).filter(t => !t.done && (t.assigned_to === myName || t.created_by === myName));

  return (
    <div>
      <div style={S.header}><h1 style={S.h1}>Můj profil</h1></div>
      <div style={{ ...S.grid2, marginBottom: 20 }}>
        <div style={S.card}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 18 }}>
            <div style={{ width: 60, height: 60, borderRadius: "50%", background: "#0369a1", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, color: "#fff", fontWeight: 800 }}>{getInitial(myName)}</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 18, color: "#1A1A1A" }}>{myName}</div>
              <div style={{ color: "#475569", fontSize: 13 }}>{currentUser.role}</div>
            </div>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {emp.position && <div style={{ fontSize: 13, color: "#475569" }}><strong>Pozice:</strong> {emp.position}</div>}
            {emp.email && <div style={{ fontSize: 13, color: "#475569" }}><strong>Email:</strong> {emp.email}</div>}
            {emp.phone && <div style={{ fontSize: 13, color: "#475569" }}><strong>Telefon:</strong> {emp.phone}</div>}
          </div>
        </div>
        <div style={S.card}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 14 }}>Statistiky tento měsíc</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div style={S.statCard("#0369a1")}><div style={S.statLabel}>Odpracováno</div><div style={S.statValue("#0369a1")}>{fmtHours(totalH)}</div></div>
            <div style={S.statCard("#34d399")}><div style={S.statLabel}>Docházka</div><div style={S.statValue("#34d399")}>{thisMonth.length} dní</div></div>
            <div style={S.statCard("#F5821F")}><div style={S.statLabel}>Ujeto km</div><div style={S.statValue("#F5821F")}>{kmThisMonth.toLocaleString("cs-CZ")} km</div></div>
            <div style={S.statCard("#a78bfa")}><div style={S.statLabel}>Dovolená zbývá</div><div style={S.statValue("#a78bfa")}>{vacLeft} / {vacTotal} dní</div></div>
          </div>
        </div>
      </div>

      <PushKarta style={{ marginBottom: 20 }} />

      <div style={S.card}>
        <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 14 }}>✅ Moje otevřené úkoly ({myOpenTasks.length})</div>
        {myOpenTasks.length === 0 ? <Empty /> : sortTasksByDue(myOpenTasks).map(t => (
          <div key={t.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #e2e8f0" }}>
            <span style={{ fontSize: 13, color: "#1A1A1A" }}>{t.title}</span>
            <span style={{ fontSize: 12, fontWeight: isTaskOverdue(t) ? 700 : 400, color: isTaskOverdue(t) ? "#ef4444" : "#64748b" }}>
              {isTaskOverdue(t) ? "⚠️ " : ""}{t.due ? fmtDateCz(t.due) : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── KNIHA JÍZD ──────────────────────────────────────────────────────────────

// ─── OPRÁVNĚNÍ — kdo vidí jaké záložky a kdo smí zapisovat km ────────────────
function PermissionsPanel({ currentUser }) {
  const [profiles, setProfiles] = useState([]);
  const [perms, setPerms] = useState({}); // profile_id -> { can_edit_km, nav_override }
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);

  const load = async () => {
    setLoading(true);
    const [{ data: pr }, { data: pe }] = await Promise.all([
      supabase.from("profiles").select("*").order("name"),
      supabase.from("user_permissions").select("*"),
    ]);
    setProfiles(pr || []);
    const map = {};
    (pe || []).forEach(p => { map[p.profile_id] = p; });
    setPerms(map);
    setLoading(false);
  };
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, []);

  // Pojistka proti self-lockoutu: admin appku spravuje sám (Roman nemá
  // přímý přístup do Supabase), takže kdyby si tady omylem odebral roli
  // admin a byl jediný, appka by neměla žádný způsob, jak si tu roli vrátit
  // zpět — musel by zásah přímo v databázi. Totéž pro skrytí vlastní
  // záložky Oprávnění.
  const changeRole = async (profileId, role) => {
    const target = profiles.find(p => p.id === profileId);
    const isSelf = currentUser?.authId && String(profileId) === String(currentUser.authId);
    if (isSelf && target?.role === "admin" && role !== "admin") {
      const otherAdmins = profiles.filter(p => p.id !== profileId && p.role === "admin").length;
      if (otherAdmins === 0) {
        alert("Nejde si sám sobě odebrat roli admin, pokud jsi jediný admin ve firmě — appka by tím ztratila správce a nešlo by to odsud vrátit zpět. Nejdřív nastav roli admin i někomu dalšímu.");
        return;
      }
    }
    setSavingId(profileId);
    await supabase.from("profiles").update({ role }).eq("id", profileId);
    setProfiles(ps => ps.map(p => p.id === profileId ? { ...p, role } : p));
    setSavingId(null);
  };

  const upsertPerm = async (profileId, patch) => {
    setSavingId(profileId);
    const current = perms[profileId] || { profile_id: profileId, can_edit_km: false, nav_override: null };
    const next = { ...current, ...patch };
    await supabase.from("user_permissions").upsert(next);
    setPerms(m => ({ ...m, [profileId]: next }));
    setSavingId(null);
  };

  const toggleKm = (profile) => upsertPerm(profile.id, { can_edit_km: !(perms[profile.id]?.can_edit_km) });

  const toggleNav = (profile, navId) => {
    const roleDefault = ROLES[profile.role]?.nav || [];
    const current = perms[profile.id]?.nav_override || roleDefault;
    const isSelf = currentUser?.authId && String(profile.id) === String(currentUser.authId);
    const willRemove = current.includes(navId);
    if (isSelf && navId === "permissions" && willRemove) {
      alert("Nejde si sám sobě skrýt záložku Oprávnění — přišel bys o jediný způsob, jak si ji odsud zase vrátit zpět. Pokud potřebuješ omezit přístup, ať to nastaví jiný admin.");
      return;
    }
    const next = willRemove ? current.filter(n => n !== navId) : [...current, navId];
    upsertPerm(profile.id, { nav_override: next });
  };

  const resetNav = (profile) => upsertPerm(profile.id, { nav_override: null });

  if (loading) return <div style={{ textAlign: "center", padding: 40, color: "#64748b" }}>Načítám…</div>;

  return (
    <div>
      <div style={S.header}>
        <h1 style={S.h1}>🔐 Oprávnění</h1>
      </div>
      <p style={{ color: "#475569", fontSize: 13, marginBottom: 20 }}>
        Nastav roli, kdo smí zapisovat kilometry v knize jízd, a které záložky menu daný člověk vidí (přepíše výchozí nastavení role).
      </p>
      {profiles.map(p => {
        const perm = perms[p.id];
        const roleDefault = ROLES[p.role]?.nav || [];
        const navSelected = perm?.nav_override || roleDefault;
        const jeVychozi = !perm?.nav_override;
        return (
          <div key={p.id} style={{ ...S.card, marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14, flexWrap: "wrap" }}>
              <div style={{ fontWeight: 700, color: "#1A1A1A", fontSize: 15, minWidth: 160 }}>{p.name}</div>
              <div>
                <label style={{ ...S.label, marginBottom: 2 }}>Role</label>
                <select style={{ ...S.select, marginBottom: 0, width: 160 }} value={p.role} onChange={e => changeRole(p.id, e.target.value)}>
                  {Object.keys(ROLES).map(r => <option key={r} value={r}>{ROLES[r].label}</option>)}
                </select>
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "#1A1A1A", cursor: "pointer", marginTop: 18 }}>
                <input type="checkbox" checked={!!perm?.can_edit_km} onChange={() => toggleKm(p)} />
                🚗 Zapisovat kilometry v knize jízd
              </label>
              {savingId === p.id && <span style={{ fontSize: 11, color: "#64748b" }}>Ukládám…</span>}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", marginBottom: 8 }}>
              Viditelné záložky {jeVychozi ? "(výchozí podle role)" : "(vlastní nastavení)"}
              {!jeVychozi && <button onClick={() => resetNav(p)} style={{ ...S.btnGhost, marginLeft: 10, padding: "2px 8px", fontSize: 11 }}>↺ vrátit výchozí</button>}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {NAV.map(n => (
                <label key={n.id} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: navSelected.includes(n.id) ? "#1A1A1A" : "#64748b", background: navSelected.includes(n.id) ? "#eff6ff" : "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 6, padding: "4px 8px", cursor: "pointer" }}>
                  <input type="checkbox" checked={navSelected.includes(n.id)} onChange={() => toggleNav(p, n.id)} />
                  <i className={`ti ${n.icon}`} aria-hidden="true"></i> {n.label}
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function KnihaJizd({ currentUser, employees, contracts }) {
  const isHR = ["admin", "hr", "manager"].includes(currentUser?.role);
  // vedení vidí i jízdy z GPS Dozoru (ostatním je RLS stejně nevrátí)
  const vidiGps = isHR || (currentUser?.navOverride || []).includes("hr");
  const [kjTab, setKjTab] = useState(vidiGps ? "gps" : "rucni");
  const canEditKm = currentUser?.role === "admin" || !!currentUser?.canEditKm;
  const [logs, setLogs] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [filterEmp, setFilterEmp] = useState(isHR ? "" : String(currentUser?.employeeId || ""));
  const [filterMonth, setFilterMonth] = useState(new Date().toISOString().slice(0, 7));
  // Celoroční souhrn — dřív šlo vidět km jen po měsících, na celý rok se
  // muselo proklikat 12×. Přepínač filtruje/agreguje podle celého roku
  // místo jednoho měsíce, beze změny statistik ("Celkem km" atd. níž).
  const [yearMode, setYearMode] = useState(false);

  // form state
  const [fDate, setFDate] = useState(fmt(new Date()));
  const [fVehicleId, setFVehicleId] = useState("");
  const [fKmStart, setFKmStart] = useState("");
  const [fKmEnd, setFKmEnd] = useState("");
  const [fUjeteKm, setFUjeteKm] = useState("");

  // Vzájemné dopočítávání — kterékoli dvě ze tří polí (start / konec / ujeto)
  // dopočítají to třetí, aby se nemuselo počítat ručně.
  const onKmStartChange = (v) => {
    setFKmStart(v);
    if (v !== "" && fKmEnd !== "") setFUjeteKm(String(Math.max(0, Number(fKmEnd) - Number(v))));
  };
  const onKmEndChange = (v) => {
    setFKmEnd(v);
    if (fKmStart !== "") setFUjeteKm(String(Math.max(0, Number(v) - Number(fKmStart))));
    else if (fUjeteKm !== "") setFKmStart(String(Math.max(0, Number(v) - Number(fUjeteKm))));
  };
  const onUjeteKmChange = (v) => {
    setFUjeteKm(v);
    if (fKmEnd !== "") setFKmStart(String(Math.max(0, Number(fKmEnd) - Number(v))));
  };
  const [fContractId, setFContractId] = useState("");
  const [fNote, setFNote] = useState("");
  const [fEmpId, setFEmpId] = useState(String(currentUser?.employeeId || ""));
  const [saving, setSaving] = useState(false);

  // nové vozidlo
  const [newVName, setNewVName] = useState("");
  const [newVSpz, setNewVSpz] = useState("");
  const [savingV, setSavingV] = useState(false);

  const [localContracts, setLocalContracts] = useState([]);
  const contractList = (contracts && contracts.length > 0) ? contracts : localContracts;
  const [editKmLog, setEditKmLog] = useState(null); // {id, km_end}

  useEffect(() => {
    supabase.from("vehicles").select("*").order("name").then(({ data }) => setVehicles(data || []));
    supabase.from("contracts").select("id, name").order("name").then(({ data }) => setLocalContracts(data || []));
    loadLogs();
  }, [filterEmp, filterMonth, yearMode]);

  // Výchozí "poslední vozidlo" — appka předvyplní formulář vozidlem z
  // posledního záznamu daného zaměstnance (napříč všemi měsíci, ne jen
  // aktuálně filtrovaným), ať ho nemusí pokaždé znovu hledat v seznamu.
  useEffect(() => {
    const empId = Number(fEmpId) || currentUser?.employeeId;
    if (!empId || fVehicleId || vehicles.length === 0) return;
    supabase.from("vehicle_log").select("vehicle").eq("employee_id", empId).order("date", { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => {
        if (!data?.vehicle) return;
        const match = vehicles.find(v => data.vehicle.startsWith(v.name));
        if (match) setFVehicleId(String(match.id));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicles.length, fEmpId]);

  const addVehicle = async () => {
    if (!newVName.trim()) return;
    setSavingV(true);
    const { data: row } = await supabase.from("vehicles").insert({ name: newVName.trim(), spz: newVSpz.trim() || null }).select().single();
    if (row) { setVehicles(v => [...v, row]); setFVehicleId(String(row.id)); }
    setNewVName(""); setNewVSpz("");
    setShowAddVehicle(false);
    setSavingV(false);
  };

  const selectedVehicle = vehicles.find(v => String(v.id) === String(fVehicleId));
  const fVehicle = selectedVehicle ? `${selectedVehicle.name}${selectedVehicle.spz ? " (" + selectedVehicle.spz + ")" : ""}` : "";

  const RATE_PER_KM = 6.5; // Kč/km (paušál)

  const dopravaDescription = (log) => `Doprava – ${log.vehicle}${log.employee_name ? " (" + log.employee_name + ")" : ""}`;

  const addDopravaCost = async (log, kmTotal) => {
    if (!log.contract_id) return;
    await supabase.from("contract_cost_entries").insert({
      contract_id: log.contract_id,
      cost_type: "doprava",
      is_extra: false,
      date: log.date,
      description: dopravaDescription(log),
      quantity: kmTotal,
      unit: "km",
      unit_price_cost: RATE_PER_KM,
      unit_price_client: RATE_PER_KM,
      employee_id: log.employee_id,
    });
  };

  // editKmLog: { id, km_start, km_end } — doplnění kilometrů (jen kdo má canEditKm)
  const saveKm = async () => {
    if (!editKmLog) return;
    const kmStart = Number(editKmLog.km_start);
    const kmEnd = Number(editKmLog.km_end);
    const log = logs.find(l => l.id === editKmLog.id);
    if (!log || kmEnd <= kmStart) { alert("Konečný stav km musí být větší než počáteční."); return; }
    const kmTotal = kmEnd - kmStart;
    const melKmDrive = log.km_start != null && log.km_end != null;
    setLogs(logs.map(l => l.id === editKmLog.id ? { ...l, km_start: kmStart, km_end: kmEnd, km_total: kmTotal } : l));
    const res = await tryOrQueue("vehicle_log_km", "Doplnění km " + editKmLog.id,
      { id: editKmLog.id, patch: { km_start: kmStart, km_end: kmEnd, km_total: kmTotal } },
      async (p) => { const { error } = await supabase.from("vehicle_log").update(p.patch).eq("id", p.id); if (error) throw error; });
    if (res.queued) alert("Bez signálu — km jsou uložené v telefonu a odešlou se sami, jakmile se připojení obnoví.");
    if (!melKmDrive) await addDopravaCost(log, kmTotal); // náklad na dopravu se založí až teď, při prvním doplnění km
    setEditKmLog(null);
  };

  // ── Úprava celého záznamu (řidič, zakázka, km, poznámka) ───────────────────
  // editLog: { id, empId, contractId, kmStart, kmEnd, kmTotal, note } — hodnoty jako řetězce z formuláře
  const [editLog, setEditLog] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const editLogRow = editLog ? logs.find(l => l.id === editLog.id) : null;

  const openEditLog = (l) => setEditLog({
    id: l.id,
    empId: l.employee_id != null ? String(l.employee_id) : "",
    contractId: l.contract_id != null ? String(l.contract_id) : "",
    kmStart: l.km_start != null ? String(l.km_start) : "",
    kmEnd: l.km_end != null ? String(l.km_end) : "",
    kmTotal: l.km_total != null ? String(l.km_total) : "",
    note: l.note || "",
  });

  // Start / konec / ujeto se navzájem dopočítávají (stejně jako ve formuláři "Nová jízda").
  const editKmChange = (field, v) => setEditLog(e => {
    const n = { ...e, [field]: v };
    if (field === "kmTotal") {
      if (v !== "" && n.kmEnd !== "") n.kmStart = String(Math.max(0, Number(n.kmEnd) - Number(v)));
    } else if (n.kmStart !== "" && n.kmEnd !== "") {
      n.kmTotal = String(Math.max(0, Number(n.kmEnd) - Number(n.kmStart)));
    }
    return n;
  });

  // Náklad na dopravu u zakázky (contract_cost_entries) nemá vazbu na záznam knihy jízd,
  // proto ho hledáme podle zakázky + data + popisu + počtu km. Při změně zakázky/km/řidiče
  // ho přepíšeme, při odebrání zakázky smažeme; ručně upravený náklad (jiné km) necháme být.
  const findDopravaEntry = async (log) => {
    if (!log.contract_id || !log.km_total) return null;
    const { data } = await supabase.from("contract_cost_entries").select("id")
      .eq("contract_id", log.contract_id).eq("cost_type", "doprava").eq("is_extra", false)
      .eq("date", log.date).eq("description", dopravaDescription(log)).eq("quantity", log.km_total)
      .limit(1);
    return data && data[0] ? data[0] : null;
  };

  const syncDopravaCost = async (oldLog, newLog) => {
    const oldEntry = await findDopravaEntry(oldLog);
    const wanted = newLog.contract_id && Number(newLog.km_total) > 0;
    if (!wanted) {
      if (oldEntry) {
        const { error } = await supabase.from("contract_cost_entries").delete().eq("id", oldEntry.id);
        if (error) throw error;
      }
      return;
    }
    const fields = {
      contract_id: newLog.contract_id,
      date: newLog.date,
      description: dopravaDescription(newLog),
      quantity: newLog.km_total,
      employee_id: newLog.employee_id,
    };
    if (oldEntry) {
      const { error } = await supabase.from("contract_cost_entries").update(fields).eq("id", oldEntry.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("contract_cost_entries").insert({
        ...fields, cost_type: "doprava", is_extra: false, unit: "km",
        unit_price_cost: RATE_PER_KM, unit_price_client: RATE_PER_KM,
      });
      if (error) throw error;
    }
  };

  const saveEditLog = async () => {
    if (!editLog || !editLogRow) return;
    const old = editLogRow;
    let kmStart = old.km_start, kmEnd = old.km_end, kmTotal = old.km_total;
    if (canEditKm && (editLog.kmStart !== "" || editLog.kmEnd !== "")) {
      if (editLog.kmStart === "" || editLog.kmEnd === "") { alert("Vyplňte počáteční i konečný stav km."); return; }
      kmStart = Number(editLog.kmStart);
      kmEnd = Number(editLog.kmEnd);
      if (!(kmEnd > kmStart)) { alert("Konečný stav km musí být větší než počáteční."); return; }
      kmTotal = kmEnd - kmStart;
    }
    const empId = isHR ? (editLog.empId ? Number(editLog.empId) : null) : old.employee_id;
    const empName = isHR ? (empId ? (employees.find(x => x.id === empId)?.name || old.employee_name) : null) : old.employee_name;
    const contractId = editLog.contractId ? Number(editLog.contractId) : null;
    const contractName = contractId
      ? (contractList.find(c => c.id === contractId)?.name || (contractId === old.contract_id ? old.contract_name : null))
      : null;
    const patch = {
      employee_id: empId, employee_name: empName,
      contract_id: contractId, contract_name: contractName,
      km_start: kmStart, km_end: kmEnd, km_total: kmTotal,
      note: editLog.note.trim() || null,
    };
    setSavingEdit(true);
    const { data: saved, error } = await supabase.from("vehicle_log").update(patch).eq("id", old.id).select().single();
    if (error || !saved) {
      setSavingEdit(false);
      alert("Uložení se nepodařilo: " + (error?.message || "neznámá chyba"));
      return;
    }
    setLogs(prev => prev.map(l => l.id === saved.id ? saved : l));
    try {
      await syncDopravaCost(old, saved);
    } catch (e) {
      alert("Záznam je uložený, ale náklad na dopravu u zakázky se nepodařilo upravit: " + (e?.message || e));
    }
    setSavingEdit(false);
    setEditLog(null);
  };

  const loadLogs = async () => {
    setLoading(true);
    let q = supabase.from("vehicle_log").select("*").order("date", { ascending: false });
    if (filterEmp) q = q.eq("employee_id", Number(filterEmp));
    if (yearMode) {
      const year = (filterMonth || fmt(new Date())).slice(0, 4);
      q = q.gte("date", year + "-01-01").lte("date", year + "-12-31");
    } else if (filterMonth) {
      q = q.gte("date", filterMonth + "-01").lte("date", monthEnd(filterMonth));
    }
    const { data } = await q;
    setLogs(data || []);
    setLoading(false);
  };

  const saveLog = async () => {
    if (!fDate || !fVehicleId) { alert("Vyberte datum a vozidlo."); return; }
    let kmTotal = null;
    if (canEditKm) {
      if (!fKmStart || !fKmEnd) { alert("Zadejte počáteční i konečný stav km."); return; }
      kmTotal = Number(fKmEnd) - Number(fKmStart);
      if (kmTotal <= 0) { alert("Konečný stav km musí být větší než počáteční."); return; }
    }
    setSaving(true);
    const empId = Number(fEmpId) || currentUser?.employeeId;
    const empName = employees.find(e => e.id === empId)?.name || currentUser?.name || "";
    const contractName = contractList.find(c => c.id === Number(fContractId))?.name || null;
    const row = {
      employee_id: empId,
      employee_name: empName,
      date: fDate,
      vehicle: fVehicle,
      km_start: canEditKm ? Number(fKmStart) : null,
      km_end: canEditKm ? Number(fKmEnd) : null,
      km_total: kmTotal,
      contract_id: fContractId ? Number(fContractId) : null,
      contract_name: contractName,
      note: fNote || null,
    };
    const res = await tryOrQueue("vehicle_log_new", "Nová jízda " + fDate, { row }, async (p) => {
      const { data: inserted, error } = await supabase.from("vehicle_log").insert(p.row).select().single();
      if (error) throw error;
      return inserted;
    });
    if (res.ok && res.result) {
      setLogs(prev => [res.result, ...prev]);
      if (canEditKm && fContractId) await addDopravaCost(res.result, kmTotal);
    } else if (res.queued) {
      alert("Bez signálu — záznam je uložený v telefonu a odešle se sám, jakmile se připojení obnoví.");
    }
    setFDate(fmt(new Date())); setFVehicleId(""); setFKmStart(""); setFKmEnd(""); setFUjeteKm("");
    setFContractId(""); setFNote("");
    setShowForm(false);
    setSaving(false);
  };

  const deleteLog = async (id) => {
    if (!window.confirm("Smazat záznam?")) return;
    await supabase.from("vehicle_log").delete().eq("id", id);
    setLogs(prev => prev.filter(l => l.id !== id));
  };

  const totalKm = logs.reduce((s, l) => s + (l.km_total || 0), 0);
  const totalCost = totalKm * 6.5;

  const zalozky = vidiGps && (
    <div style={{ display: "flex", gap: 6, marginBottom: 16, flexWrap: "wrap" }}>
      {[["gps", "📍 Jízdy z GPS"], ["rucni", "📒 Ruční záznamy"]].map(([id, t]) => (
        <button key={id} type="button" aria-pressed={kjTab === id} onClick={() => setKjTab(id)}
          style={{ ...S.btn(kjTab === id ? "#0369a1" : "#e2e8f0"), color: kjTab === id ? "#fff" : "#334155", border: "1px solid #e2e8f0" }}>{t}</button>
      ))}
    </div>
  );
  if (vidiGps && kjTab === "gps") return (
    <div>
      <div style={S.header}><h1 style={S.h1}>🚗 Kniha jízd</h1></div>
      {zalozky}
      <AutoDne currentUser={currentUser} employees={employees} />
      <JizdyGps currentUser={currentUser} employees={employees} contracts={contracts || []} />
    </div>
  );

  return (
    <div>
      <div style={S.header}>
        <h1 style={S.h1}>🚗 Kniha jízd</h1>
        <button style={S.btn()} onClick={() => setShowForm(!showForm)}>+ Přidat jízdu</button>
      </div>
      {zalozky}
      <AutoDne currentUser={currentUser} employees={employees} />

      {/* Filtry */}
      <div style={{ display: "flex", gap: 12, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
        <input type="month" disabled={yearMode} style={{ ...S.input, width: 160, marginBottom: 0, opacity: yearMode ? 0.5 : 1 }} value={filterMonth} onChange={e => setFilterMonth(e.target.value)} />
        <button onClick={() => setYearMode(y => !y)} style={{ ...S.btn(yearMode ? "#0369a1" : "#e2e8f0"), border: "1px solid #e2e8f0" }}>
          📅 {yearMode ? `Celý rok ${(filterMonth || "").slice(0, 4)}` : "Celý rok"}
        </button>
        {isHR && (
          <select style={{ ...S.select, width: 200, marginBottom: 0 }} value={filterEmp} onChange={e => setFilterEmp(e.target.value)}>
            <option value="">— všichni zaměstnanci —</option>
            {(employees || []).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        )}
      </div>

      {/* Statistiky */}
      <div style={{ ...S.grid3, marginBottom: 20 }}>
        <div style={S.statCard("#0369a1")}><div style={S.statLabel}>{yearMode ? "Celkem km za rok" : "Celkem km"}</div><div style={S.statValue("#0369a1")}>{totalKm.toLocaleString("cs-CZ")} km</div></div>
        <div style={S.statCard("#F5821F")}><div style={S.statLabel}>Odhadované náklady</div><div style={S.statValue("#F5821F")}>{fmtKc(totalCost)}</div></div>
        <div style={S.statCard("#34d399")}><div style={S.statLabel}>Počet jízd</div><div style={S.statValue("#34d399")}>{logs.length}</div></div>
      </div>

      {/* Formulář */}
      {showForm && (
        <div style={{ ...S.card, marginBottom: 20, borderLeft: "3px solid #0369a1" }}>
          <div style={{ fontWeight: 700, color: "#1A1A1A", marginBottom: 14, fontSize: 14 }}>Nová jízda</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 12 }}>
            <div><label style={S.label}>Datum</label><input type="date" style={S.input} value={fDate} onChange={e => setFDate(e.target.value)} /></div>
            <div>
              <label style={S.label}>Vozidlo</label>
              <div style={{ display: "flex", gap: 6 }}>
                <select style={{ ...S.select, marginBottom: 0, flex: 1 }} value={fVehicleId} onChange={e => setFVehicleId(e.target.value)}>
                  <option value="">— vyberte vozidlo —</option>
                  {[...new Map(vehicles.map(v => [v.id, v])).values()].map(v => <option key={v.id} value={v.id}>{v.name}{v.spz ? " (" + v.spz + ")" : ""}</option>)}
                </select>
                <button type="button" style={{ ...S.btnGhost, padding: "0 10px", marginBottom: 0, fontSize: 18, lineHeight: 1 }} onClick={() => setShowAddVehicle(true)} title="Přidat vozidlo">+</button>
              </div>
            </div>
            {isHR && (
              <div>
                <label style={S.label}>Zaměstnanec</label>
                <select style={S.select} value={fEmpId} onChange={e => setFEmpId(e.target.value)}>
                  {(employees || []).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </div>
            )}
          </div>
          {canEditKm ? (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 2fr", gap: 12, marginBottom: 12 }}>
              <div><label style={S.label}>Stav km – start</label><input type="number" style={S.input} placeholder="0" value={fKmStart} onChange={e => onKmStartChange(e.target.value)} /></div>
              <div><label style={S.label}>Stav km – konec</label><input type="number" style={S.input} placeholder="0" value={fKmEnd} onChange={e => onKmEndChange(e.target.value)} /></div>
              <div>
                <label style={S.label}>Ujeto km</label>
                <input type="number" style={{ ...S.input, background: "#e0f2fe", color: "#0369a1", fontWeight: 700 }} placeholder="0" value={fUjeteKm} onChange={e => onUjeteKmChange(e.target.value)} />
              </div>
              <div>
                <label style={S.label}>Zakázka</label>
                <select style={S.select} value={fContractId} onChange={e => setFContractId(e.target.value)}>
                  <option value="">— bez zakázky —</option>
                  {contractList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12, marginBottom: 12 }}>
              <div>
                <label style={S.label}>Zakázka</label>
                <select style={S.select} value={fContractId} onChange={e => setFContractId(e.target.value)}>
                  <option value="">— bez zakázky —</option>
                  {contractList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div style={{ fontSize: 12, color: "#64748b" }}>Kilometry doplní Šárlota nebo Roman.</div>
            </div>
          )}
          <div><label style={S.label}>Poznámka</label><input style={S.input} placeholder="Účel jízdy..." value={fNote} onChange={e => setFNote(e.target.value)} /></div>
          <div style={{ display: "flex", gap: 10 }}>
            <button style={S.btn()} onClick={saveLog} disabled={saving}>{saving ? "Ukládám…" : "Uložit jízdu"}</button>
            <button style={S.btnGhost} onClick={() => setShowForm(false)}>Zrušit</button>
          </div>
        </div>
      )}

      {/* Modal: přidat vozidlo */}
      {showAddVehicle && (
        <div style={S.modal}>
          <div style={{ ...S.modalBox, width: 360 }}>
            <ModalHeader title="Přidat vozidlo" onClose={() => setShowAddVehicle(false)} />
            <div><label style={S.label}>Název vozidla *</label><input style={S.input} placeholder="např. IVECO Daily" value={newVName} onChange={e => setNewVName(e.target.value)} /></div>
            <div><label style={S.label}>SPZ</label><input style={S.input} placeholder="např. 1AB 2345" value={newVSpz} onChange={e => setNewVSpz(e.target.value)} /></div>
            <ModalActions onSave={addVehicle} onClose={() => setShowAddVehicle(false)} saveLabel={savingV ? "Ukládám…" : "Přidat vozidlo"} />
          </div>
        </div>
      )}

      {/* Modal: úprava záznamu */}
      {editLog && editLogRow && (
        <div style={S.modal}>
          <div style={{ ...S.modalBox, width: 480 }}>
            <ModalHeader title={`Upravit jízdu – ${fmtDateCz(editLogRow.date)}`} onClose={() => setEditLog(null)} />
            <div style={{ fontSize: 13, color: "#64748b", marginBottom: 14 }}>Vozidlo: <strong style={{ color: "#1A1A1A" }}>{editLogRow.vehicle}</strong></div>
            {isHR && (
              <div>
                <label style={S.label}>Řidič / zaměstnanec</label>
                <select style={S.select} value={editLog.empId} onChange={e => setEditLog({ ...editLog, empId: e.target.value })}>
                  <option value="">— bez řidiče —</option>
                  {(employees || []).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </div>
            )}
            <div>
              <label style={S.label}>Zakázka</label>
              <select style={S.select} value={editLog.contractId} onChange={e => setEditLog({ ...editLog, contractId: e.target.value })}>
                <option value="">— bez zakázky —</option>
                {editLogRow.contract_id != null && !contractList.some(c => c.id === editLogRow.contract_id) && (
                  <option value={editLogRow.contract_id}>{editLogRow.contract_name || ("#" + editLogRow.contract_id)}</option>
                )}
                {contractList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
              <div><label style={S.label}>Stav km – start</label><input type="number" style={S.input} disabled={!canEditKm} value={editLog.kmStart} onChange={e => editKmChange("kmStart", e.target.value)} /></div>
              <div><label style={S.label}>Stav km – konec</label><input type="number" style={S.input} disabled={!canEditKm} value={editLog.kmEnd} onChange={e => editKmChange("kmEnd", e.target.value)} /></div>
              <div><label style={S.label}>Ujeto km</label><input type="number" style={{ ...S.input, background: "#e0f2fe", color: "#0369a1", fontWeight: 700 }} disabled={!canEditKm} value={editLog.kmTotal} onChange={e => editKmChange("kmTotal", e.target.value)} /></div>
            </div>
            <div><label style={S.label}>Poznámka</label><input style={S.input} placeholder="Účel jízdy..." value={editLog.note} onChange={e => setEditLog({ ...editLog, note: e.target.value })} /></div>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>Náklad na dopravu u zakázky (6,5 Kč/km) se při uložení automaticky založí nebo upraví.</div>
            <ModalActions onSave={saveEditLog} onClose={() => setEditLog(null)} saveLabel={savingEdit ? "Ukládám…" : "Uložit změny"} />
          </div>
        </div>
      )}

      {/* Tabulka */}
      <div style={S.card}>
        {loading ? (
          <div style={{ textAlign: "center", padding: 40, color: "#64748b" }}>Načítám…</div>
        ) : logs.length === 0 ? (
          <Empty />
        ) : (
          <table style={S.table}>
            <thead>
              <tr>
                {["Datum", "Zaměstnanec", "Vozidlo", "Km start", "Km konec", "Km celkem", "Zakázka", "Poznámka", ""].map(h => (
                  <th key={h} style={S.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {logs.map(l => (
                <tr key={l.id}>
                  <td style={{ ...S.td, fontWeight: 600, color: "#1A1A1A" }}>{fmtDateCz(l.date)}</td>
                  <td style={S.td}>{l.employee_name || "—"}</td>
                  <td style={{ ...S.td, fontWeight: 600 }}>{l.vehicle}</td>
                  <td style={S.td}>
                    {editKmLog?.id === l.id ? (
                      <input type="number" style={{ ...S.input, marginBottom: 0, width: 80, padding: "3px 6px", fontSize: 13 }}
                        value={editKmLog.km_start} onChange={e => setEditKmLog({ ...editKmLog, km_start: e.target.value })} autoFocus />
                    ) : canEditKm ? (
                      <span onClick={() => setEditKmLog({ id: l.id, km_start: l.km_start ?? "", km_end: l.km_end ?? "" })} style={{ cursor: "pointer", borderBottom: "1px dashed #64748b" }} title="Klikněte pro úpravu">
                        {l.km_start != null ? l.km_start.toLocaleString("cs-CZ") : <span style={{ color: "#F5821F" }}>doplnit</span>}
                      </span>
                    ) : (
                      l.km_start != null ? l.km_start.toLocaleString("cs-CZ") : <span style={{ color: "#cbd5e1" }}>čeká na doplnění</span>
                    )}
                  </td>
                  <td style={S.td}>
                    {editKmLog?.id === l.id ? (
                      <div style={{ display: "flex", gap: 4 }}>
                        <input type="number" style={{ ...S.input, marginBottom: 0, width: 80, padding: "3px 6px", fontSize: 13 }}
                          value={editKmLog.km_end} onChange={e => setEditKmLog({ ...editKmLog, km_end: e.target.value })} />
                        <button style={{ ...S.btn("#16a34a"), padding: "3px 8px", fontSize: 11 }} onClick={saveKm}>✓</button>
                        <button style={{ ...S.btnGhost, padding: "3px 8px", fontSize: 11 }} onClick={() => setEditKmLog(null)}>✕</button>
                      </div>
                    ) : canEditKm ? (
                      <span onClick={() => setEditKmLog({ id: l.id, km_start: l.km_start ?? "", km_end: l.km_end ?? "" })} style={{ cursor: "pointer", borderBottom: "1px dashed #64748b" }} title="Klikněte pro úpravu">
                        {l.km_end != null ? l.km_end.toLocaleString("cs-CZ") : <span style={{ color: "#F5821F" }}>doplnit</span>}
                      </span>
                    ) : (
                      l.km_end != null ? l.km_end.toLocaleString("cs-CZ") : <span style={{ color: "#cbd5e1" }}>čeká na doplnění</span>
                    )}
                  </td>
                  <td style={{ ...S.td, fontWeight: 700, color: "#0369a1" }}>{l.km_total != null ? l.km_total?.toLocaleString("cs-CZ") + " km" : <span style={{ color: "#F5821F" }}>probíhá</span>}</td>
                  <td style={S.td}>{l.contract_name ? <span style={S.tag("#0369a1")}>{l.contract_name}</span> : <span style={{ color: "#cbd5e1" }}>—</span>}</td>
                  <td style={{ ...S.td, color: "#475569" }}>{l.note || "—"}</td>
                  <td style={{ ...S.td, whiteSpace: "nowrap" }}>
                    {(canEditKm || isHR) && <button style={{ ...S.btn("#0369a1"), padding: "3px 8px", fontSize: 11, marginRight: 6 }} title="Upravit záznam" onClick={() => openEditLog(l)}>✎ Upravit</button>}
                    {isHR && <button style={{ ...S.btn("#ef4444"), padding: "3px 8px", fontSize: 11 }} onClick={() => deleteLog(l.id)}>✕</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ─── EXPORT ───────────────────────────────────────────────────────────────────

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [loginName, setLoginName] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [employees, setEmployees] = useState([]);
  const [authChecking, setAuthChecking] = useState(true);
  const [loginDirectory, setLoginDirectory] = useState([]); // dynamický seznam pro přihlášení (jméno/email) — doplňuje AUTH_USERS
  const [needsPassword, setNeedsPassword] = useState(false); // po kliknutí na pozvánku/reset z e-mailu
  const [newPass1, setNewPass1] = useState("");
  const [newPass2, setNewPass2] = useState("");
  const [passErr, setPassErr] = useState("");
  const [passSaving, setPassSaving] = useState(false);

  // login_directory je veřejně čitelné (i bez přihlášení), aby šlo podle jména/uživatelského
  // jména dohledat email pro přihlášení. Nový přístup se sem přidá automaticky z HR.
  useEffect(() => {
    supabase.from("login_directory").select("*").then(({ data }) => setLoginDirectory(data || []));
  }, []);

  // Sloučený seznam pro přihlášení: nově založení lidé z HR (login_directory) + původní pevný seznam
  const ALL_LOGIN_USERS = [
    ...AUTH_USERS,
    ...loginDirectory
      .filter(d => !AUTH_USERS.some(u => u.username === d.username))
      .map(d => ({ username: d.username, email: d.email, name: d.name, role: d.role || "employee" })),
  ];

  // Sestaví currentUser z profilu podle přihlášeného Supabase Auth uživatele
  const loadProfileUser = async (authUser) => {
    const { data: profile } = await supabase.from("profiles").select("*").eq("id", authUser.id).single();
    const { data: perm } = await supabase.from("user_permissions").select("*").eq("profile_id", authUser.id).maybeSingle();
    const fallback = ALL_LOGIN_USERS.find(u => u.email.toLowerCase() === (authUser.email || "").toLowerCase());
    const role = profile?.role || fallback?.role || "employee";
    const user = {
      id: profile?.employee_id ?? authUser.id,
      authId: authUser.id,
      name: profile?.name || fallback?.name || authUser.email,
      role,
      employeeId: profile?.employee_id ?? null,
      vacationDays: profile?.vacation_days ?? 20,
      vacationUsed: profile?.vacation_used ?? 0,
      canEditKm: role === "admin" || !!perm?.can_edit_km,
      navOverride: perm?.nav_override || null,
    };
    setCurrentUser(user);
    return user;
  };

  useEffect(() => {
    // Odkaz z pozvánky/resetu hesla v e-mailu appku přesměruje s "type=invite"
    // nebo "type=recovery" v URL — appka pak místo přihlášení nabídne nastavení hesla.
    if (window.location.hash.includes("type=invite") || window.location.hash.includes("type=recovery")) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNeedsPassword(true);
    }

    // Obnov session, pokud je uživatel pořád přihlášený (Supabase si token drží sám)
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (session?.user) await loadProfileUser(session.user);
      setAuthChecking(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setNeedsPassword(true);
      if (!session?.user) setCurrentUser(null);
    });
    return () => sub?.subscription?.unsubscribe();
  }, []);

  const setOwnPassword = async () => {
    setPassErr("");
    if (!newPass1 || newPass1.length < 6) { setPassErr("Heslo musí mít alespoň 6 znaků."); return; }
    if (newPass1 !== newPass2) { setPassErr("Hesla se neshodují."); return; }
    setPassSaving(true);
    const { error } = await supabase.auth.updateUser({ password: newPass1 });
    if (error) { setPassErr("Nepodařilo se nastavit heslo: " + error.message); setPassSaving(false); return; }
    window.history.replaceState({}, "", window.location.pathname);
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) await loadProfileUser(session.user);
    setNeedsPassword(false);
    setNewPass1(""); setNewPass2(""); setPassSaving(false); setAuthChecking(false);
  };

  // employees se smí číst jen po přihlášení (RLS) — natáhni je až jakmile je currentUser hotový
  useEffect(() => {
    if (!currentUser) return;
    loadEmployeesWithRates().then(({ data, error }) => { if (!error) setEmployees(data); });
  }, [currentUser]);

  const handleLogin = async () => {
    setLoginErr("");
    const name = loginName.trim();
    if (!name || !loginPass) { setLoginErr("Zadejte jméno i heslo."); return; }

    const match = ALL_LOGIN_USERS.find(u => u.name.toLowerCase() === name.toLowerCase() || u.username.toLowerCase() === name.toLowerCase());
    if (!match) { setLoginErr("Zaměstnanec nenalezen."); return; }

    const { data, error } = await supabase.auth.signInWithPassword({ email: match.email, password: loginPass });
    if (error || !data?.user) { setLoginErr("Nesprávné heslo."); return; }

    await loadProfileUser(data.user);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setCurrentUser(null);
  };

  if (needsPassword) {
    return (
      <div style={{ minHeight: "100vh", background: "#f0f4f8", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'DM Sans', sans-serif" }}>
        <div style={{ background: "#fff", borderRadius: 16, padding: "40px 24px", width: 360, maxWidth: "92vw", boxSizing: "border-box", boxShadow: "0 8px 40px #0000001a", border: "1px solid #e2e8f0" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <ProudOSMark size={48} />
            <div style={{ fontWeight: 800, fontSize: 22, textAlign: "center" }}>
              <span style={{ color: "#0369a1" }}>Proud</span><span style={{ color: "#F5821F" }}>OS</span>
            </div>
          </div>
          <div style={{ color: "#475569", fontSize: 13, textAlign: "center", marginBottom: 24 }}>Vítej! Nastav si vlastní heslo pro přihlášení.</div>
          {passErr && <div style={{ background: "#fee2e2", color: "#dc2626", borderRadius: 8, padding: "10px 14px", fontSize: 13, marginBottom: 12 }}>{passErr}</div>}
          <label style={S.label}>Nové heslo</label>
          <input type="password" style={S.input} value={newPass1} onChange={e => setNewPass1(e.target.value)} onKeyDown={e => e.key === "Enter" && setOwnPassword()} placeholder="alespoň 6 znaků" />
          <label style={S.label}>Nové heslo znovu</label>
          <input type="password" style={S.input} value={newPass2} onChange={e => setNewPass2(e.target.value)} onKeyDown={e => e.key === "Enter" && setOwnPassword()} placeholder="zopakujte heslo" />
          <button style={{ ...S.btn(), width: "100%", padding: 12, fontSize: 15, marginTop: 6 }} disabled={passSaving} onClick={setOwnPassword}>
            {passSaving ? "Ukládám…" : "Nastavit heslo a pokračovat"}
          </button>
        </div>
      </div>
    );
  }

  if (authChecking) {
    return (
      <div style={{ minHeight: "100vh", background: "#f0f4f8", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'DM Sans', sans-serif" }}>
        <ProudOSMark size={40} />
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div style={{ minHeight: "100vh", background: "#f0f4f8", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'DM Sans', sans-serif" }}>
        <div style={{ background: "#fff", borderRadius: 16, padding: "40px 24px", width: 360, maxWidth: "92vw", boxSizing: "border-box", boxShadow: "0 8px 40px #0000001a", border: "1px solid #e2e8f0" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <ProudOSMark size={48} />
            <div style={{ fontWeight: 800, fontSize: 22, textAlign: "center" }}>
              <span style={{ color: "#0369a1" }}>Proud</span><span style={{ color: "#F5821F" }}>OS</span>
            </div>
          </div>
          <div style={{ color: "#475569", fontSize: 13, textAlign: "center", marginBottom: 28 }}>Přihlaste se do systému</div>
          {loginErr && <div style={{ background: "#fee2e2", color: "#dc2626", borderRadius: 8, padding: "10px 14px", fontSize: 13, marginBottom: 12 }}>{loginErr}</div>}
          <label style={S.label}>Jméno</label>
          <input style={S.input} value={loginName} onChange={e => setLoginName(e.target.value)} onKeyDown={e => e.key === "Enter" && handleLogin()} placeholder="Vaše jméno" />
          <label style={S.label}>Heslo</label>
          <input type="password" style={S.input} value={loginPass} onChange={e => setLoginPass(e.target.value)} onKeyDown={e => e.key === "Enter" && handleLogin()} placeholder="Heslo" />
          <button style={{ ...S.btn(), width: "100%", padding: 12, fontSize: 15, marginTop: 6 }} onClick={handleLogin}>Přihlásit se</button>
          <div style={{ marginTop: 16, borderTop: "1px solid #e2e8f0", paddingTop: 14 }}>
            <div style={{ fontSize: 11, color: "#64748b", marginBottom: 8, textAlign: "center" }}>Rychlé přihlášení</div>
            {ALL_LOGIN_USERS.map(u => (
              <button key={u.username} onClick={() => { setLoginName(u.name); setLoginPass(""); }}
                style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: "7px 12px", width: "100%", marginBottom: 6, display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}>
                <span style={{ fontSize: 12, color: "#1A1A1A", fontWeight: 500 }}>{u.name}</span>
                <span style={{ ...S.tag(ROLES[u.role]?.color || "#0369a1"), fontSize: 10 }}>{ROLES[u.role]?.label}</span>
              </button>
            ))}
          </div>
          <div style={{ textAlign: "center", marginTop: 12, fontSize: 12, color: "#64748b" }}>© 2026 ProudOS</div>
        </div>
      </div>
    );
  }

  return <MainApp currentUser={currentUser} setCurrentUser={setCurrentUser} onLogout={handleLogout} />;
}
