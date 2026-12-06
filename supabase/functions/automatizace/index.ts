// supabase/functions/automatizace/index.ts
//
// Plánované automatizace kanceláře (pg_cron každou hodinu, hlavička x-cron-secret):
//   13) Týdenní souhrn pro vedení — v pondělí od 7:00 (Praha) e-mail adminům za minulý týden:
//       nové poptávky, nové zakázky, prohrané, co je po termínu, kolik peněz visí, příjmy/náklady/zisk.
//   14) Měsíční podklady pro účetní — 1. den v měsíci od 7:00: vydané faktury jako ISDOC (ZIP)
//       a přijaté faktury a účtenky (PDF/fotky v ZIPu) za minulý měsíc, e-mailem účetní.
//       Posílá se jen když je v app_settings „automatizace“ zapnuté ucetni_zapnuto a vyplněný ucetni_email.
// Každý běh se zapíše do tabulky automatizace_beh (klíč tyden:2026-12-07 / ucetni:2026-11),
// takže se nic nepošle dvakrát.
//
// Přihlášený admin (JWT) může: akce "souhrn_nahled" (vrátí HTML, nic neposílá), "souhrn_odeslat"
// (pošle souhrn adminům hned), "ucetni_nahled" { mesic? } (co by šlo účetní), "ucetni_odeslat" { mesic? }.
//
// Tajemství: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM (stejné jako funkce posta).

import { createClient } from "jsr:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";
import { zipSync, strToU8 } from "npm:fflate@0.8.2";
import { invoiceToIsdoc, nastavFirmu, cisloFaktury } from "./isdoc.js";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const APP_URL = "https://moje-firma.vercel.app";
const BUCKET_FRONTA = "faktury-fronta";
const MAX_PRILOHY = 18 * 1024 * 1024; // víc se do e-mailu nevejde

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const esc = (t: unknown) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const kc = (v: number) => `${Math.round(Number(v) || 0).toLocaleString("cs-CZ")} Kč`;
const csDatum = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${d}. ${m}. ${y}`; };
const MESICE = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function prahaTed() {
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short", hour12: false }).formatToParts(new Date());
  const g = (t: string) => parts.find((p) => p.type === t)?.value || "";
  const datum = `${g("year")}-${g("month")}-${g("day")}`;
  const den = new Date(datum + "T12:00:00Z").getUTCDay(); // 0 = neděle
  return { datum, hodina: Number(g("hour")) % 24, den };
}
const posunDny = (iso: string, n: number) => new Date(Date.parse(iso + "T12:00:00Z") + n * 86400_000).toISOString().slice(0, 10);

async function overit(req: Request): Promise<"cron" | "admin" | null> {
  const secret = req.headers.get("x-cron-secret");
  if (secret) {
    const { data } = await db.rpc("hlaseni_cron_tajemstvi");
    return data && safeEqual(secret, String(data)) ? "cron" : null;
  }
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return null;
  const { data: p } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return p?.role === "admin" ? "admin" : null;
}

type Nastaveni = { souhrn_zapnuto?: boolean; souhrn_komu?: string[]; ucetni_zapnuto?: boolean; ucetni_email?: string; ucetni_kopie_adminum?: boolean };
async function nastaveni(): Promise<Nastaveni> {
  const { data } = await db.from("app_settings").select("value").eq("key", "automatizace").maybeSingle();
  return (data?.value || {}) as Nastaveni;
}

async function adminEmaily(): Promise<{ jmeno: string; email: string }[]> {
  const { data } = await db.from("profiles").select("name, email, employees(email)").eq("role", "admin");
  const out: { jmeno: string; email: string }[] = [];
  for (const p of (data || []) as unknown as { name: string | null; email: string | null; employees: { email: string | null } | { email: string | null }[] | null }[]) {
    const emp = Array.isArray(p.employees) ? p.employees[0] : p.employees;
    const email = String(p.email || emp?.email || "").trim();
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) out.push({ jmeno: p.name || "", email });
  }
  return out;
}

async function odeslatEmail(komu: string[], predmet: string, html: string, text: string, prilohy: { filename: string; content: Uint8Array; contentType: string }[] = [], kopie: string[] = []) {
  const host = Deno.env.get("SMTP_HOST"), user = Deno.env.get("SMTP_USER"), pass = Deno.env.get("SMTP_PASS");
  if (!host || !user || !pass) throw new Error("Chybí SMTP nastavení (SMTP_HOST / SMTP_USER / SMTP_PASS).");
  const port = Number(Deno.env.get("SMTP_PORT") || 465);
  const t = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  await t.sendMail({
    from: Deno.env.get("SMTP_FROM") || user, to: komu, cc: kopie.length ? kopie : undefined,
    subject: predmet, html, text,
    attachments: prilohy.map((p) => ({ filename: p.filename, content: p.content, contentType: p.contentType })),
  });
}

// Rezervace běhu: vrátí true, pokud tento klíč ještě neběžel (a teď je zabraný).
async function zabrat(klic: string) {
  const { error } = await db.from("automatizace_beh").insert({ klic });
  return !error;
}
async function zapsat(klic: string, vysledek: unknown) {
  await db.from("automatizace_beh").update({ vysledek, dokonceno_at: new Date().toISOString() }).eq("klic", klic);
}
async function uvolnit(klic: string) {
  await db.from("automatizace_beh").delete().eq("klic", klic);
}

// ── 13) Týdenní souhrn ─────────────────────────────────────────────────────────

type Faktura = { id: number; number: string; cislo_ucetni: string | null; amount: number; tax: number; status: string; issued: string; due: string; invoice_type: string | null; paid_amount: number | null; discount_percent: number | null; customer_id: number | null };

async function souhrnData(od: string, doo: string) {
  const dnes = prahaTed().datum;
  const vTydnu = (d?: string | null) => !!d && d.slice(0, 10) >= od && d.slice(0, 10) <= doo;
  const odTs = `${od}T00:00:00+01:00`, doTs = `${posunDny(doo, 1)}T00:00:00+01:00`;

  const [leady, zakazky, prohrane, poTerminu, faktury, naklady, nakladyZak, dochazka] = await Promise.all([
    db.from("zakazky_prubeh").select("id, nazev, typ, zdroj, vlastnik_obchod").gte("created_at", odTs).lt("created_at", doTs),
    db.from("contracts").select("id, name, price").gte("created_at", odTs).lt("created_at", doTs),
    db.from("zakazky_prubeh").select("id, nazev, prohra_duvod").eq("stav", "prohrana").gte("updated_at", odTs).lt("updated_at", doTs),
    db.from("zakazky_prubeh").select("id, nazev, dalsi_krok, dalsi_krok_termin, dalsi_krok_kdo").eq("stav", "otevrena").lt("dalsi_krok_termin", dnes).order("dalsi_krok_termin"),
    db.from("invoices").select("id, number, cislo_ucetni, amount, tax, status, issued, due, invoice_type, paid_amount, discount_percent, customer_id"),
    db.from("costs").select("date, amount"),
    db.from("contract_cost_entries").select("date, amount_cost"),
    db.from("attendance").select("employee_id, date, checkin, checkout, contract_id").gte("date", od).lte("date", doo),
  ]);

  const fa = (faktury.data || []) as Faktura[];
  const vydane = fa.filter((f) => (f.invoice_type || "vydaná") === "vydaná" && f.status !== "Storno");
  const kUhrade = (f: Faktura) => ((Number(f.amount) || 0) + (Number(f.tax) || 0)) * (1 - (Number(f.discount_percent) || 0) / 100);
  const zbyva = (f: Faktura) => f.status === "Zaplacena" ? 0 : Math.max(0, kUhrade(f) - (Number(f.paid_amount) || 0));
  const nezaplacene = vydane.filter((f) => zbyva(f) > 0.5);
  const poSplatnosti = nezaplacene.filter((f) => f.due && f.due < dnes);

  // stejný výpočet jako Přehled firmy (financeSouhrn.js), jen bez dodacích listů (nemají datum)
  const prijmy = vydane.filter((f) => f.status === "Zaplacena" && vTydnu(f.issued)).reduce((s, f) => s + (Number(f.amount) || 0), 0);
  const nFirma = ((naklady.data || []) as { date: string; amount: number }[]).filter((c) => vTydnu(c.date)).reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const nZak = ((nakladyZak.data || []) as { date: string; amount_cost: number }[]).filter((c) => vTydnu(c.date)).reduce((s, c) => s + (Number(c.amount_cost) || 0), 0);
  const nPrij = fa.filter((f) => f.invoice_type === "přijatá" && f.status !== "Storno" && vTydnu(f.issued)).reduce((s, f) => s + (Number(f.amount) || 0) + (Number(f.tax) || 0), 0);
  const nakladyCelkem = nFirma + nZak + nPrij;
  const fakturovano = vydane.filter((f) => vTydnu(f.issued)).reduce((s, f) => s + (Number(f.amount) || 0), 0);

  const doch = (dochazka.data || []) as { checkin: string | null; checkout: string | null; contract_id: number | null }[];
  const hodiny = doch.reduce((s, r) => {
    if (!r.checkin || !r.checkout) return s;
    const [a, b] = [r.checkin, r.checkout].map((t) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); });
    return s + Math.max(0, (b < a ? b + 1440 : b) - a) / 60;
  }, 0);

  return {
    leady: (leady.data || []) as { nazev: string; typ: string | null; zdroj: string | null; vlastnik_obchod: string | null }[],
    zakazky: (zakazky.data || []) as { name: string; price: number | null }[],
    prohrane: (prohrane.data || []) as { nazev: string; prohra_duvod: string | null }[],
    poTerminu: (poTerminu.data || []) as { nazev: string; dalsi_krok: string | null; dalsi_krok_termin: string; dalsi_krok_kdo: string | null }[],
    visi: nezaplacene.reduce((s, f) => s + zbyva(f), 0), visiPocet: nezaplacene.length,
    poSplatnosti: poSplatnosti.reduce((s, f) => s + zbyva(f), 0), poSplatnostiPocet: poSplatnosti.length,
    prijmy, naklady: nakladyCelkem, zisk: prijmy - nakladyCelkem, fakturovano,
    hodiny, zaznamy: doch.length, bezZakazky: doch.filter((r) => !r.contract_id).length,
  };
}

function souhrnHtml(d: Awaited<ReturnType<typeof souhrnData>>, od: string, doo: string) {
  const blok = (nadpis: string, obsah: string) => `<h3 style="margin:22px 0 8px;font-size:15px;color:#0E3B5E">${nadpis}</h3>${obsah}`;
  const seznam = (polozky: string[], max = 10) => polozky.length
    ? `<ul style="margin:0;padding-left:18px">${polozky.slice(0, max).map((p) => `<li style="margin:2px 0">${p}</li>`).join("")}${polozky.length > max ? `<li style="color:#6B7280">… a dalších ${polozky.length - max}</li>` : ""}</ul>`
    : `<p style="margin:0;color:#6B7280">nic</p>`;
  const dlazdice = (popis: string, hodnota: string, barva = "#1F2937") => `<td style="padding:10px 12px;border:1px solid #E3E6EA;border-radius:8px;background:#fff;vertical-align:top"><div style="font-size:11px;color:#6B7280;text-transform:uppercase;letter-spacing:.05em">${popis}</div><div style="font-size:19px;font-weight:700;color:${barva};margin-top:2px">${hodnota}</div></td>`;
  return `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1F2937;max-width:640px">
<h2 style="margin:0 0 4px;font-size:20px">Týdenní souhrn firmy</h2>
<div style="color:#6B7280">${csDatum(od)} – ${csDatum(doo)}</div>
<table role="presentation" cellspacing="6" style="margin:14px -6px 0;border-collapse:separate"><tr>
${dlazdice("Nové poptávky", String(d.leady.length))}${dlazdice("Nové zakázky", String(d.zakazky.length))}${dlazdice("Prohrané", String(d.prohrane.length), d.prohrane.length ? "#B91C1C" : "#1F2937")}${dlazdice("Po termínu", String(d.poTerminu.length), d.poTerminu.length ? "#B91C1C" : "#1F2937")}
</tr><tr>
${dlazdice("Příjmy (zaplaceno)", kc(d.prijmy))}${dlazdice("Náklady", kc(d.naklady))}${dlazdice("Zisk", kc(d.zisk), d.zisk < 0 ? "#B91C1C" : "#1E7A3C")}${dlazdice("Vyfakturováno", kc(d.fakturovano))}
</tr></table>
${blok("💰 Peníze, které visí", `<p style="margin:0">Nezaplaceno celkem <b>${kc(d.visi)}</b> (${d.visiPocet} faktur), z toho po splatnosti <b style="color:${d.poSplatnostiPocet ? "#B91C1C" : "inherit"}">${kc(d.poSplatnosti)}</b> (${d.poSplatnostiPocet}).</p>`)}
${blok("📥 Nové poptávky", seznam(d.leady.map((l) => `${esc(l.nazev)}${l.zdroj ? ` <span style="color:#6B7280">· ${esc(l.zdroj)}</span>` : ""}${l.vlastnik_obchod ? ` <span style="color:#6B7280">· ${esc(l.vlastnik_obchod)}</span>` : ""}`)))}
${blok("✍️ Nové zakázky", seznam(d.zakazky.map((z) => `${esc(z.name)}${z.price ? ` — ${kc(z.price)}` : ""}`)))}
${blok("⏰ Po termínu", seznam(d.poTerminu.map((z) => `${esc(z.nazev)} — ${esc(z.dalsi_krok || "další krok")} <span style="color:#B91C1C">(${csDatum(z.dalsi_krok_termin)})</span>${z.dalsi_krok_kdo ? ` · ${esc(z.dalsi_krok_kdo)}` : ""}`)))}
${d.prohrane.length ? blok("✖ Prohrané", seznam(d.prohrane.map((z) => `${esc(z.nazev)}${z.prohra_duvod ? ` — ${esc(z.prohra_duvod)}` : ""}`))) : ""}
${blok("🕒 Docházka", `<p style="margin:0">${Math.round(d.hodiny)} h v ${d.zaznamy} záznamech${d.bezZakazky ? `, <b>${d.bezZakazky} bez zakázky</b>` : ""}.</p>`)}
<p style="margin:26px 0 0"><a href="${APP_URL}" style="background:#0E3B5E;color:#fff;text-decoration:none;padding:9px 16px;border-radius:6px;display:inline-block">Otevřít ProudOS</a></p>
<p style="margin:18px 0 0;font-size:12px;color:#6B7280">Zisk = zaplacené vydané faktury − náklady za týden (firemní, zakázkové, přijaté faktury), stejně jako v Přehledu firmy; dodací listy se do týdne nepočítají. Posílá se automaticky každé pondělí ráno.</p>
</div>`;
}

function souhrnText(d: Awaited<ReturnType<typeof souhrnData>>, od: string, doo: string) {
  return [
    `Týdenní souhrn firmy ${csDatum(od)} – ${csDatum(doo)}`, "",
    `Nové poptávky: ${d.leady.length}, nové zakázky: ${d.zakazky.length}, prohrané: ${d.prohrane.length}, po termínu: ${d.poTerminu.length}`,
    `Příjmy ${kc(d.prijmy)}, náklady ${kc(d.naklady)}, zisk ${kc(d.zisk)}, vyfakturováno ${kc(d.fakturovano)}`,
    `Nezaplaceno ${kc(d.visi)} (${d.visiPocet}), po splatnosti ${kc(d.poSplatnosti)} (${d.poSplatnostiPocet})`,
    `Docházka: ${Math.round(d.hodiny)} h, bez zakázky ${d.bezZakazky}`, "", APP_URL,
  ].join("\n");
}

function minulyTyden() {
  const { datum, den } = prahaTed();
  const pondeli = posunDny(datum, -((den + 6) % 7)); // pondělí tohoto týdne
  return { od: posunDny(pondeli, -7), doo: posunDny(pondeli, -1), pondeli };
}

async function souhrnOdeslat(rucne: boolean) {
  const { od, doo, pondeli } = minulyTyden();
  const n = await nastaveni();
  if (!rucne && n.souhrn_zapnuto === false) return { stav: "vypnuto" };
  const klic = `tyden:${pondeli}${rucne ? ":rucne:" + Date.now() : ""}`;
  if (!(await zabrat(klic))) return { stav: "uz_odeslano" };
  try {
    const komu = (n.souhrn_komu?.length ? n.souhrn_komu : (await adminEmaily()).map((a) => a.email)).filter(Boolean);
    if (!komu.length) { await zapsat(klic, { chyba: "Žádný admin nemá e-mail." }); return { stav: "chyba", chyba: "Žádný admin nemá vyplněný e-mail." }; }
    const d = await souhrnData(od, doo);
    await odeslatEmail(komu, `Týdenní souhrn ${csDatum(od)} – ${csDatum(doo)}`, souhrnHtml(d, od, doo), souhrnText(d, od, doo));
    await zapsat(klic, { komu: komu.length, leady: d.leady.length, zakazky: d.zakazky.length });
    return { stav: "odeslano", komu: komu.length };
  } catch (e) {
    await uvolnit(klic); // další hodina to zkusí znovu
    return { stav: "chyba", chyba: (e as Error).message };
  }
}

// ── 14) Měsíční podklady pro účetní ───────────────────────────────────────────

function minulyMesic(mesic?: string) {
  if (mesic && /^\d{4}-\d{2}$/.test(mesic)) return mesic;
  const { datum } = prahaTed();
  const [y, m] = datum.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}
const konecMesice = (mesic: string) => { const [y, m] = mesic.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

async function ucetniPodklady(mesic: string) {
  const od = `${mesic}-01`, doo = konecMesice(mesic);
  const { data: firma } = await db.from("app_settings").select("value").eq("key", "firma_udaje").maybeSingle();
  if (firma?.value) nastavFirmu(firma.value);

  const { data: vyd } = await db.from("invoices").select("*").gte("issued", od).lte("issued", doo).order("number");
  const vydane = ((vyd || []) as Record<string, unknown>[]).filter((f) => ((f.invoice_type as string) || "vydaná") === "vydaná");
  const custIds = [...new Set(vydane.map((f) => f.customer_id).filter(Boolean))];
  const { data: cust } = custIds.length ? await db.from("customers").select("*").in("id", custIds) : { data: [] };
  const isdoc: Record<string, Uint8Array> = {};
  for (const f of vydane) {
    const c = ((cust || []) as Record<string, unknown>[]).find((x) => x.id === f.customer_id);
    const nazev = `faktura-${String(cisloFaktury(f)).replace(/[^\w.-]/g, "_")}${f.status === "Storno" ? "-STORNO" : ""}.isdoc`;
    isdoc[nazev] = strToU8(invoiceToIsdoc(f, c));
  }

  const { data: prij } = await db.from("invoice_queue").select("id, doc_type, supplier_name, invoice_number, issue_date, total_amount, pdf_storage_path, fotky, status")
    .eq("direction", "prijata").gte("issue_date", od).lte("issue_date", doo).order("issue_date");
  const prijate = (prij || []) as { id: number; doc_type: string | null; supplier_name: string | null; invoice_number: string | null; issue_date: string; total_amount: number | null; pdf_storage_path: string | null; fotky: unknown; status: string }[];
  return { od, doo, vydane, isdoc, prijate };
}

async function ucetniOdeslat(mesic: string, rucne: boolean) {
  const n = await nastaveni();
  const email = String(n.ucetni_email || "").trim();
  if (!rucne && !n.ucetni_zapnuto) return { stav: "vypnuto" };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { stav: "chyba", chyba: "Chybí e-mail účetní (Hlášení → Automatizace)." };
  const klic = `ucetni:${mesic}${rucne ? ":rucne:" + Date.now() : ""}`;
  if (!(await zabrat(klic))) return { stav: "uz_odeslano" };
  try {
    const p = await ucetniPodklady(mesic);
    const prilohy: { filename: string; content: Uint8Array; contentType: string }[] = [];
    if (Object.keys(p.isdoc).length) prilohy.push({ filename: `vydane-faktury-${mesic}-isdoc.zip`, content: zipSync(p.isdoc), contentType: "application/zip" });

    // přijaté doklady: PDF z fronty (účtenky mají PDF složené z fotek)
    const soubory: Record<string, Uint8Array> = {};
    let velikost = 0;
    const chybi: string[] = [];
    for (const d of p.prijate) {
      const popis = `${d.doc_type === "uctenka" ? "uctenka" : d.doc_type === "zaloha" ? "zaloha" : "faktura"}-${d.issue_date}-${String(d.supplier_name || "dodavatel").slice(0, 40)}-${String(d.invoice_number || d.id)}`.replace(/[^\w.-]+/g, "_");
      if (!d.pdf_storage_path) { chybi.push(popis); continue; }
      const { data: blob } = await db.storage.from(BUCKET_FRONTA).download(d.pdf_storage_path);
      if (!blob) { chybi.push(popis); continue; }
      const buf = new Uint8Array(await blob.arrayBuffer());
      if (velikost + buf.length > MAX_PRILOHY) { chybi.push(popis + " (nevešlo se)"); continue; }
      velikost += buf.length;
      soubory[`${popis}.pdf`] = buf;
    }
    if (Object.keys(soubory).length) prilohy.push({ filename: `prijate-doklady-${mesic}.zip`, content: zipSync(soubory, { level: 0 }), contentType: "application/zip" });

    const [y, m] = mesic.split("-").map(Number);
    const nazevMesice = `${MESICE[m - 1]} ${y}`;
    const radkyVyd = p.vydane.map((f) => `<tr><td>${esc(cisloFaktury(f))}</td><td>${csDatum(String(f.issued))}</td><td style="text-align:right">${kc((Number(f.amount) || 0) + (Number(f.tax) || 0))}</td><td>${esc(f.status)}</td></tr>`).join("");
    const radkyPrij = p.prijate.map((d) => `<tr><td>${esc(d.doc_type === "uctenka" ? "účtenka" : d.doc_type === "zaloha" ? "záloha" : "faktura")}</td><td>${esc(d.supplier_name || "")}</td><td>${esc(d.invoice_number || "")}</td><td>${csDatum(d.issue_date)}</td><td style="text-align:right">${d.total_amount != null ? kc(d.total_amount) : ""}</td></tr>`).join("");
    const tab = (hlavicka: string[], radky: string) => radky
      ? `<table cellpadding="5" style="border-collapse:collapse;font-size:13px;margin-top:6px" border="1" bordercolor="#E3E6EA"><tr style="background:#F5F6F8">${hlavicka.map((h) => `<th align="left">${h}</th>`).join("")}</tr>${radky}</table>`
      : `<p style="color:#6B7280;margin:4px 0">žádné</p>`;
    const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1F2937;max-width:680px">
<p>Dobrý den,</p>
<p>posíláme podklady za <b>${nazevMesice}</b>:</p>
<ul>
<li>vydané faktury: <b>${p.vydane.length}</b> — v příloze jako ISDOC (načte Pohoda, Money S3, ABRA…)</li>
<li>přijaté faktury, zálohy a účtenky: <b>${p.prijate.length}</b> — v příloze jako PDF${chybi.length ? ` (${chybi.length} bez souboru nebo se nevešly, viz níže)` : ""}</li>
</ul>
<h3 style="font-size:15px;margin:18px 0 0">Vydané faktury</h3>${tab(["Číslo", "Vystaveno", "Celkem s DPH", "Stav"], radkyVyd)}
<h3 style="font-size:15px;margin:18px 0 0">Přijaté doklady</h3>${tab(["Druh", "Dodavatel", "Číslo", "Datum", "Celkem"], radkyPrij)}
${chybi.length ? `<p style="color:#B45309">Bez přílohy: ${chybi.map(esc).join(", ")}</p>` : ""}
<p>S pozdravem<br>Jurenka elektro s.r.o.</p>
<p style="font-size:12px;color:#6B7280">E-mail připravila automaticky aplikace ProudOS.</p>
</div>`;
    const text = `Dobrý den,\n\nposíláme podklady za ${nazevMesice}: vydané faktury ${p.vydane.length} (ISDOC v příloze), přijaté doklady ${p.prijate.length} (PDF v příloze).\n\nS pozdravem\nJurenka elektro s.r.o.`;
    const kopie = n.ucetni_kopie_adminum === false ? [] : (await adminEmaily()).map((a) => a.email).filter((e) => e.toLowerCase() !== email.toLowerCase());
    await odeslatEmail([email], `Podklady pro účetnictví — ${nazevMesice}`, html, text, prilohy, kopie);
    await zapsat(klic, { vydane: p.vydane.length, prijate: p.prijate.length, bez_prilohy: chybi.length });
    return { stav: "odeslano", vydane: p.vydane.length, prijate: p.prijate.length, bez_prilohy: chybi.length };
  } catch (e) {
    await uvolnit(klic);
    return { stav: "chyba", chyba: (e as Error).message };
  }
}

// Když účetní není nastavená, 1. den v měsíci jednou připomenout adminům v aplikaci.
async function pripomenoutNastaveni(mesic: string) {
  if (!(await zabrat(`ucetni-pripominka:${mesic}`))) return;
  const { data: admini } = await db.from("profiles").select("name").eq("role", "admin");
  const rows = ((admini || []) as { name: string | null }[]).filter((a) => a.name).map((a) => ({
    user_name: a.name, title: "Podklady pro účetní se neposlaly",
    message: `Za ${mesic} jsou připravené, ale není nastavený e-mail účetní. Doplň ho v Hlášení → Automatizace.`, read: false,
  }));
  if (rows.length) await db.from("notifications").insert(rows);
}

// ── Handler ───────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ chyba: "Použij POST." }, 405);
  try {
    const role = await overit(req);
    if (!role) return json({ chyba: "Neautorizováno." }, 401);
    const body = await req.json().catch(() => ({}));
    const akce = role === "cron" ? "tick" : String(body.akce || "");

    if (akce === "tick") {
      const { datum, hodina, den } = prahaTed();
      const out: Record<string, unknown> = { datum, hodina };
      if (den === 1 && hodina >= 7 && hodina < 12) out.souhrn = await souhrnOdeslat(false);
      if (datum.endsWith("-01") && hodina >= 7 && hodina < 12) {
        const mesic = minulyMesic();
        const n = await nastaveni();
        if (n.ucetni_zapnuto && n.ucetni_email) out.ucetni = await ucetniOdeslat(mesic, false);
        else { await pripomenoutNastaveni(mesic); out.ucetni = { stav: "nenastaveno" }; }
      }
      // úklid záznamů starších než rok
      await db.from("automatizace_beh").delete().lt("created_at", new Date(Date.now() - 400 * 86400_000).toISOString());
      return json({ ok: true, ...out });
    }

    if (akce === "souhrn_nahled") {
      const { od, doo } = minulyTyden();
      return json({ ok: true, od, do: doo, html: souhrnHtml(await souhrnData(od, doo), od, doo) });
    }
    if (akce === "souhrn_odeslat") return json(await souhrnOdeslat(true));
    if (akce === "ucetni_nahled") {
      const mesic = minulyMesic(body.mesic);
      const p = await ucetniPodklady(mesic);
      return json({ ok: true, mesic, vydane: p.vydane.length, prijate: p.prijate.length, bez_souboru: p.prijate.filter((d) => !d.pdf_storage_path).length });
    }
    if (akce === "ucetni_odeslat") return json(await ucetniOdeslat(minulyMesic(body.mesic), true));

    return json({ chyba: `Neznámá akce: ${akce}` }, 400);
  } catch (e) {
    return json({ chyba: (e as Error).message }, 500);
  }
});
