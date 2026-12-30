// Testovací prostředí: appka běží lokálně na vymyšlených datech. Každý požadavek
// na Supabase obslouží databáze v paměti, vše ostatní mimo localhost se zahodí —
// testy se nikdy nedotknou ostrých dat ani nic neodešlou.
import fs from "node:fs";
import { CENIK } from "./cenik.js";

const SCHEMA = Object.fromEntries(fs.readFileSync(new URL("./schema.txt", import.meta.url), "utf8").trim().split(/\r?\n/).map((l) => {
  const [t, c] = l.split(": ");
  const sl = c.trim().split(/\s+/);
  return [t, { sloupce: new Set(sl.map((x) => x.replace("!", ""))), povinne: sl.filter((x) => x.endsWith("!")).map((x) => x.slice(0, -1)) }];
}));
const UID = "00000000-0000-4000-8000-000000000001";
const den = (posun = 0) => { const d = new Date(); d.setDate(d.getDate() + posun); return d.toLocaleDateString("sv-SE"); };
const ted = () => new Date().toISOString();

function data() {
  const lide = ["Testovací Admin", "Jan Zkušební", "Petr Pokusný"];
  return {
    profiles: [{ id: UID, employee_id: 1, name: lide[0], role: "admin", vacation_days: 20, vacation_used: 0, email: "test@example.test" }],
    employees: lide.map((name, i) => ({ id: i + 1, name, position: i ? "Montér" : "Jednatel", department: "Realizace", email: `t${i}@example.test`, phone: "600000000", status: "Aktivní", start_date: "2024-01-01", role: i ? "employee" : "admin", archived: false, vacation_days: 20, vacation_used: 0, hourly_rate_cost: 250, hourly_rate_client: 500, dovednosti: [] })),
    customers: [1, 2, 3].map((id) => ({ id, name: `Zákazník Test${id}`, company: id === 3 ? "Zkušební s.r.o." : "", email: `z${id}@example.test`, phone: "600000001", tag: "Aktivní", address: `Zkušební ${id}, 700 00 Testov`, archived: false, created_at: ted() })),
    deals: [{ id: 1, name: "FVE Testov", value: 250000, stage: "Poptávka", customer_id: 1, assigned_to: lide[0], type: "FVE", created_at: ted() }],
    contracts: [1, 2].map((id) => ({ id, customer_id: id, name: `Zakázka Test ${id}`, status: "Probíhá", price: 300000, code: `26FVE00${id}`, type: "FVE", address: `Zkušební ${id}, Testov`, budget_prace: 60000, budget_material: 150000, budget_doprava: 3000, budget_vice_prace: 0, budget_vice_material: 0, budget_vice_doprava: 0, milestones: [], contacts_info: [], created_at: ted() })),
    zakazky_prubeh: [
      ["Lead Test", "poptavka", null, 3, "FVE"], ["Zakázka Test 1", "montaz", 1, 1, "FVE"], ["Zakázka Test 2", "zaloha", 2, 2, "REA"],
    ].map(([nazev, faze, contract_id, customer_id, typ], i) => ({ id: i + 1, nazev, faze, contract_id, customer_id, typ, hodnota: 250000, faze_od: ted(), stav: "otevrena", hotove_ukoly: {}, preskocene: [], potrebne: [], vlastnik_obchod: lide[0], vlastnik_bo: lide[0], vlastnik_re: lide[1], created_at: ted(), updated_at: ted(), misto_adresa: "Zkušební 1, Testov", udaje: {}, dokumenty: [], deal_id: null, quote_id: null })),
    tasks: [{ id: 1, title: "Zkušební úkol", due: den(1), priority: "Vysoká", done: false, created_by: lide[0], assigned_to: lide[0], visible_to: [], photos: [], created_at: ted() }],
    invoices: [1, 2].map((id) => ({ id, number: `20269900${id}`, customer_id: id, amount: 10000 * id, tax: 2100 * id, status: id === 1 ? "Zaplacena" : "Čeká", issued: den(-20), due: den(-5), invoice_type: "vydaná", variable_symbol: `20269900${id}`, contract_id: id, items: [{ desc: "Práce", qty: 1, unit: "ks", price: 10000 * id, vatRate: 21 }], paid_amount: id === 1 ? 12100 : 0, created_at: ted() })),
    products: [{ id: 1, name: "Zkušební kabel", sku: "K1", category: "Kabely", price: 20, price_sell: 30, stock: 100, min_stock: 10, unit: "m" }],
    attendance: [{ id: 1, employee_id: 2, date: den(-1), checkin: "07:00", checkout: "15:30", contract_id: 1, activity: "Montáž", popis_prace: "Zkouška", schvaleno: false }],
    calendar_events: [{ id: 1, employee_id: 2, employee_name: lide[1], date: den(0), work_type: "Montáž", title: "Zkušební montáž", contract_id: 1 }],
    service_tickets: [{ id: 1, cislo: "S26001", contract_id: 1, customer_id: 1, nazev: "Zkušební servis", priorita: "normalni", stav: "novy", created_at: ted() }],
    quotes: [{ id: 1, name: "Stará nabídka", customer_id: 1, status: "Návrh", type: "ELK", data: {}, created_at: ted(), updated_at: ted() }],
    fve_cenik_items: CENIK.map((x) => ({ ...x })),
    vehicles: [{ id: 1, name: "Zkušební auto", spz: "1T1 0001" }],
    sklad_mista: [{ id: 1, nazev: "Hlavní sklad", typ: "sklad", hlavni: true, aktivni: true }],
    sklad_zasoby: [{ product_id: 1, misto_id: 1, mnozstvi: 100 }],
    app_settings: [{ key: "rea_firmy", value: { firmy: [{ id: "a", nazev: "Firma A", minimum: "", hodinoveSazby: [], strechy: [], pravidla: [
      { id: "s", nazev: "Střecha", typ: "pasmo", jednotka: "panelů", sazba: "1000", cast: "strecha", hladiny: [{ id: "h", od: "15", sazba: "2000" }] },
      { id: "e", nazev: "Elektro základ", typ: "pausal", sazba: "5000", cast: "elektro" },
      { id: "k", nazev: "Doprava", typ: "jednotka", jednotka: "km", sazba: "10", cast: "doprava" }] }] } }],
  };
}

const hodnota = (s) => (s === "null" ? null : s === "true" ? true : s === "false" ? false : s.replace(/^"|"$/g, ""));
const splnuje = (v, podm) => {
  if (podm.startsWith("not.")) return !splnuje(v, podm.slice(4));
  const [, op, a] = podm.match(/^(\w+)\.(.*)$/s) || [];
  if (op === "in") return a.slice(1, -1).split(",").some((x) => String(v) === String(hodnota(x)));
  if (op === "is") return (v ?? null) === hodnota(a);
  if (v == null) return false;
  if (op === "eq") return String(v) === a;
  if (op === "neq") return String(v) !== a;
  const c = isNaN(v) || isNaN(a) ? String(v).localeCompare(a) : v - a;
  if (op === "gte") return c >= 0; if (op === "gt") return c > 0; if (op === "lte") return c <= 0; if (op === "lt") return c < 0;
  // cs (contains): jsonb pole objektů jen jako platný JSON, stejně přísně jako databáze
  if (op === "cs" && Array.isArray(v)) {
    if (a.startsWith("{")) return !a.includes("[object") && a.slice(1, -1).split(",").every((x) => v.map(String).includes(hodnota(x)));
    return JSON.parse(a).every((h) => v.some((x) => (h && typeof h === "object" ? Object.entries(h).every(([k, y]) => x?.[k] === y) : x === h)));
  }
  if (op === "ilike" || op === "like") return String(v).toLowerCase().includes(a.replace(/[%*]/g, "").toLowerCase());
  return true;
};

export async function pripravit(context, role = "admin") {
  const db = data();
  db.profiles[0].role = role;
  const log = { zapisy: [], chyby: [], funkce: [], volani: [], zahozeno: [], soubory: [], nacteniNezname: new Set() };
  let dalsiId = 1000;
  const hlavicky = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };

  await context.addInitScript(([uid]) => {
    if (window.top !== window) return; // jen hlavní stránka (ne náhledy v iframe)
    const exp = Math.floor(Date.now() / 1000) + 86400;
    const b = (o) => btoa(JSON.stringify(o)).replace(/=/g, "");
    const user = { id: uid, email: "test@example.test", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} };
    localStorage.setItem("sb-rbnqulgmywtvuryabzjc-auth-token", JSON.stringify({ access_token: `${b({ alg: "HS256" })}.${b({ sub: uid, exp })}.test`, refresh_token: "test", token_type: "bearer", expires_in: 86400, expires_at: exp, user }));
    window.print = () => {};
  }, [UID]);
  await context.routeWebSocket(/supabase\.co/, () => {});

  await context.route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (["localhost", "127.0.0.1"].includes(url.hostname) || ["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (!url.hostname.endsWith("supabase.co")) { log.zahozeno.push(`${req.method()} ${url.hostname}`); return route.abort(); }
    const metoda = req.method();
    const posli = (telo, status = 200, h = {}) => route.fulfill({ status, headers: { ...hlavicky, ...h }, contentType: "application/json", body: telo === undefined ? "" : JSON.stringify(telo) });
    if (metoda === "OPTIONS") return posli(undefined, 204);
    const p = url.pathname;
    if (p.startsWith("/auth/v1/user")) return posli({ id: UID, email: "test@example.test", aud: "authenticated" });
    if (p.startsWith("/auth/")) return posli({});
    if (p.startsWith("/functions/")) { log.funkce.push(`${metoda} ${p}`); try { log.volani.push({ p, telo: req.postDataJSON() }); } catch { /* bez těla */ } return posli({ ok: true }); }
    if (p.startsWith("/storage/v1/object/posta/")) log.soubory.push({ cesta: decodeURIComponent(p.slice(25)), telo: req.postDataBuffer() });
    if (p.startsWith("/storage/")) return posli(metoda === "POST" ? { Key: "test", signedURL: "/test" } : []);
    if (p.startsWith("/rest/v1/rpc/")) {
      const f = p.split("/").pop();
      log.funkce.push(`rpc ${f}`);
      if (f === "get_attendance_full") return posli(db.attendance);
      if (f === "get_employees_full") return posli(db.employees);
      if (f === "next_contract_code_number") return posli(99);
      return posli(/^(jizdy|sdilet|schvalit)/.test(f) ? [] : null);
    }
    const t = p.replace("/rest/v1/", "");
    const tab = (db[t] ||= []);
    const jeden = (req.headers().accept || "").includes("pgrst.object");
    const filtry = [...url.searchParams].filter(([k]) => !["select", "order", "limit", "offset", "on_conflict", "columns", "or", "and"].includes(k) && !k.includes("."));
    const sedi = (r) => filtry.every(([k, v]) => k.includes("->") || splnuje(r[k], v));
    const vrat = (radky, status = 200) => {
      const rozsah = { "content-range": `0-${Math.max(0, radky.length - 1)}/${radky.length}` };
      if (!jeden) return posli(radky, status, rozsah);
      return radky.length === 1 ? posli(radky[0], status) : posli({ code: "PGRST116", message: "0 rows", details: `The result contains ${radky.length} rows` }, 406);
    };
    if (metoda === "GET" || metoda === "HEAD") {
      let r = tab.filter(sedi).map((x) => ({ ...x }));
      const s = url.searchParams.get("select") || "";
      for (const m of s.matchAll(/(?:(\w+):)?(\w+)(?:!\w+)?\(/g)) r.forEach((x) => { const k = m[1] || m[2]; const cizi = `${m[2].replace(/s$/, "")}_id`; x[k] ??= cizi in x ? (db[m[2]] || []).find((y) => y.id === x[cizi]) || null : []; });
      for (const o of (url.searchParams.get("order") || "").split(",").filter(Boolean).reverse()) { const [k, smer] = o.split("."); r.sort((a, b) => (a[k] == null ? 1 : b[k] == null ? -1 : a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (smer === "desc" ? -1 : 1)); }
      const lim = url.searchParams.get("limit"), off = Number(url.searchParams.get("offset")) || 0;
      if (lim || off) r = r.slice(off, off + (Number(lim) || 1000));
      return vrat(r);
    }
    const telo = metoda === "DELETE" ? null : req.postDataJSON();
    const radky = telo == null ? [] : Array.isArray(telo) ? telo : [telo];
    log.zapisy.push({ metoda, tabulka: t, telo });
    const sch = SCHEMA[t];
    if (sch) for (const r of radky) { // stejné odmítnutí, jaké by vrátila ostrá databáze
      const navic = Object.keys(r).filter((k) => !sch.sloupce.has(k));
      const chybi = metoda === "POST" ? sch.povinne.filter((k) => r[k] == null) : sch.povinne.filter((k) => k in r && r[k] == null);
      if (navic.length || chybi.length) { const message = `${metoda} ${t}: ${navic.length ? `neznámý sloupec ${navic}` : `chybí povinné ${chybi}`}`; log.chyby.push(message); return posli({ message }, 400); }
    }
    const chceZpet = (req.headers().prefer || "").includes("return=representation") || jeden;
    let vysl;
    if (metoda === "POST") {
      const klic = url.searchParams.get("on_conflict") || (t === "app_settings" ? "key" : "id");
      vysl = radky.map((r) => {
        const st = (req.headers().prefer || "").includes("resolution=") && tab.find((x) => klic.split(",").every((k) => r[k] != null && x[k] === r[k]));
        if (st) return Object.assign(st, r);
        const n = { ...(t === "app_settings" ? {} : { id: dalsiId++ }), created_at: ted(), ...r }; tab.push(n); return n;
      });
    } else if (metoda === "PATCH") vysl = tab.filter(sedi).map((x) => Object.assign(x, telo));
    else { vysl = tab.filter(sedi); db[t] = tab.filter((x) => !sedi(x)); }
    return chceZpet ? vrat(vysl, metoda === "POST" ? 201 : 200) : posli(undefined, metoda === "POST" ? 201 : 204);
  });
  return { db, log };
}

export function hlidat(page) {
  const chyby = [];
  page.on("pageerror", (e) => { if (!/Access is denied for this document/.test(e.message)) chyby.push(`PÁD: ${e.message}`); }); // zablokované přihlášení Microsoftu
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_FAILED|WebSocket/.test(m.text())) chyby.push(`konzole: ${m.text().slice(0, 300)}`); });
  return chyby;
}

// Text, který skoro splývá s pozadím (kontrast pod 1,6)
export const necitelne = (page) => page.evaluate(() => {
  const c = (s) => { const m = (s.match(/[0-9.]+/g) || []).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const L = (x) => [x.r, x.g, x.b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const out = new Set();
  for (const e of document.querySelectorAll(".main-content *")) {
    const t = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join("");
    if (t.length < 2 || !e.offsetParent || e.closest("svg, [disabled]")) continue;
    let p = e, bg = null;
    while (p && !bg) { const st = getComputedStyle(p); if (st.backgroundImage !== "none") break; const x = c(st.backgroundColor); if (x.a > 0.5) bg = x; p = p.parentElement; }
    if (!bg) continue;
    const a = L(c(getComputedStyle(e).color)), b = L(bg);
    if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 1.6) out.add(t.slice(0, 40));
  }
  return [...out];
});

export const SEKCE = ["Průběh zakázek", "Kalendář", "Úkoly", "Leady a zakázky", "Pošta", "Facebook leady", "Zákazníci", "Nacenění", "Zakázky back office", "Fakturace", "Ekonomika zakázek", "Podpisy", "Zakázky realizace", "Servis", "Sklad", "Docházka", "Kniha jízd", "3D návrh FVE a hromosvodu", "Statika FVE", "Elektro CAD", "Technické kontroly", "Elektrárny", "Finanční tok", "Reporty", "Instagram", "Zaměstnanci", "Oprávnění", "Hlášení", "Návod", "Diagram chodu", "Přehled"];

export async function otevrit(page, sekce) {
  const vice = page.locator(".mobile-tabbar-item", { hasText: "Více" });
  if (await vice.isVisible()) await vice.click();
  await page.locator(".sidebar-nav").getByText(sekce, { exact: true }).last().click();
  await page.waitForTimeout(350);
}
