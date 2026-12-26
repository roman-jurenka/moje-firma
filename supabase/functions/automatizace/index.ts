// supabase/functions/automatizace/index.ts
//
// Plánované automatizace kanceláře (pg_cron každou hodinu, hlavička x-cron-secret):
//   13) Týdenní souhrn pro vedení — v pondělí od 7:00 (Praha) e-mail adminům za minulý týden:
//       nové poptávky, nové zakázky, prohrané, co je po termínu, kolik peněz visí, příjmy/náklady/zisk.
//   14) Měsíční podklady pro účetní — 5. den v měsíci od 7:00: vydané faktury jako ISDOC (ZIP)
//       a přijaté doklady za minulý měsíc (PDF z Pošty + účtenky z Fronty), e-mailem účetní.
//       15. den odejde doplněk, jen když mezitím přibylo něco, co ještě nedostala.
//       Co už dostala, se pozná z Odeslané pošty a z výsledků předchozích běhů (automatizace_beh).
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
import MailComposer from "npm:nodemailer@6.9.16/lib/mail-composer/index.js";
import { Imap } from "./imap.ts";
import { zipSync, strToU8 } from "npm:fflate@0.8.2";
import { invoiceToIsdoc, nastavFirmu, cisloFaktury } from "./isdoc.js";
import { vyberDoklady, vyberVydane, klicSouboru } from "./podklady.js";
import { odesilatel } from "./odesilatel.js";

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

type Nastaveni = { lead_odpoved_zapnuto?: boolean; podpis_html?: string; souhrn_zapnuto?: boolean; souhrn_komu?: string[]; ucetni_zapnuto?: boolean; ucetni_email?: string; ucetni_kopie_adminum?: boolean; ucetni_vydane_od?: string; ucetni_vydane_hotovo?: number[] };
async function nastaveni(): Promise<Nastaveni> {
  const { data } = await db.from("app_settings").select("value").eq("key", "automatizace").maybeSingle();
  return (data?.value || {}) as Nastaveni;
}

// Firemní souhrny a kopie podkladů chodí jen na firemní e-mail (Fakturace → Údaje firmy), ne na adresy
// u zaměstnanců: ty jsou jen zástupné (…@firma.cz je cizí doména) a finance by odešly cizímu člověku.
async function adminEmaily(): Promise<{ jmeno: string; email: string }[]> {
  const { data, error } = await db.from("app_settings").select("value").eq("key", "firma_udaje").maybeSingle();
  if (error) throw new Error("Údaje firmy: " + error.message);
  const email = String((data?.value as { email?: string } | null)?.email || "").trim();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? [{ jmeno: "", email }] : [];
}

// Odešle e-mail z firemní schránky (stejné SMTP jako Pošta) a kopii uloží do Odeslaných na serveru,
// takže ji uvidíš v Pošte → Odeslané i ve webmailu WEDOS. Kopie je „best effort“ — její chyba odeslání nezruší.
async function odeslatEmail(komu: string[], predmet: string, html: string, text: string, prilohy: { filename: string; content: Uint8Array; contentType: string }[] = [], kopie: string[] = [], doOdeslanych = true) {
  const host = Deno.env.get("SMTP_HOST"), user = Deno.env.get("SMTP_USER"), pass = Deno.env.get("SMTP_PASS");
  if (!host || !user || !pass) throw new Error("Chybí SMTP nastavení (SMTP_HOST / SMTP_USER / SMTP_PASS).");
  const port = Number(Deno.env.get("SMTP_PORT") || 465);
  const mail = {
    from: odesilatel(Deno.env.get("SMTP_FROM"), user), to: komu.join(", "), cc: kopie.length ? kopie.join(", ") : undefined,
    subject: predmet, html, text,
    attachments: prilohy.map((p) => ({ filename: p.filename, content: p.content, contentType: p.contentType })),
  };
  const raw: Uint8Array = await new Promise((ok, chyba) => new MailComposer(mail).compile().build((e: Error | null, m: Uint8Array) => (e ? chyba(e) : ok(m))));
  const t = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  await t.sendMail({ envelope: { from: user, to: [...komu, ...kopie] }, raw });
  if (!doOdeslanych) return;
  let k: Imap | null = null;
  try {
    k = await Imap.pripojit(Deno.env.get("IMAP_HOST") || host.replace("smtp", "imap"), Number(Deno.env.get("IMAP_PORT") || 993),
      Deno.env.get("IMAP_USER") || user, Deno.env.get("IMAP_PASS") || pass);
    const list = await k.slozky();
    const sent = list.find((m) => m.atributy.some((a) => a.toLowerCase() === "\\sent"))?.jmeno
      || list.find((m) => ["sent", "sent items", "sent messages", "odeslané", "odeslana posta"].includes(m.jmeno.toLowerCase().split(/[./]/).pop() || ""))?.jmeno || "Sent";
    await k.pridat(sent, raw);
  } catch (e) {
    console.error("Kopie do Odeslaných se nepovedla:", (e as Error).message);
  } finally {
    if (k) await k.odhlasit();
  }
}

// Podpis z Pošty (Pošta → Podpisy): podpis obchodníka označený jako výchozí, jinak jakýkoli výchozí.
async function podpisZPosty(jmeno: string | null) {
  const { data: prof } = jmeno ? await db.from("profiles").select("id").eq("name", jmeno) : { data: [] };
  const ids = ((prof || []) as { id: string }[]).map((x) => String(x.id));
  const { data } = await db.from("posta_podpisy").select("autor, text, vychozi").order("vychozi", { ascending: false }).order("id");
  const vse = (data || []) as { autor: string | null; text: string | null; vychozi: boolean | null }[];
  const p = vse.find((x) => ids.includes(String(x.autor)) && x.vychozi) || vse.find((x) => ids.includes(String(x.autor))) || vse.find((x) => x.vychozi) || null;
  return String(p?.text || "").trim();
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
    if (!komu.length) { await zapsat(klic, { chyba: "Chybí e-mail firmy (Fakturace → Údaje firmy)." }); return { stav: "chyba", chyba: "Chybí e-mail firmy (Fakturace → Údaje firmy)." }; }
    const d = await souhrnData(od, doo);
    await odeslatEmail(komu, `Týdenní souhrn ${csDatum(od)} – ${csDatum(doo)}`, souhrnHtml(d, od, doo), souhrnText(d, od, doo), [], [], false);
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

type Prijaty = { druh: string; dodavatel: string; cislo: string; datum: string; castka: number | null; bucket: string; cesta: string | null; soubor: string; klic?: string; fronta_id?: number };

async function vse<T>(dotaz: (od: number, doo: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, co: string): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += 500) {
    const { data, error } = await dotaz(i, i + 499);
    if (error) throw new Error(`${co}: ${error.message}`);
    out.push(...((data || []) as T[]));
    if (((data || []) as T[]).length < 500) return out;
  }
}

// Co účetní už dostala: přílohy e-mailů na její adresu (i ručně poslaných) a obsah předchozích balíků.
async function jizOdeslano(email: string, n: Nastaveni) {
  const soubory = new Set<string>(), vydane = new Set<number>(n.ucetni_vydane_hotovo || []), fronta = new Set<number>();
  const posta = await vse<{ komu: { email?: string }[] | null; prilohy: { nazev?: string; velikost?: number }[] | null }>((a, b) =>
    db.from("posta_zpravy").select("id, komu, prilohy").eq("slozka", "odeslane").order("id").range(a, b), "Odeslaná pošta");
  for (const z of posta) {
    if (!(z.komu || []).some((k) => String(k?.email || "").toLowerCase() === email.toLowerCase())) continue;
    for (const p of z.prilohy || []) if (/\.pdf$/i.test(p.nazev || "")) soubory.add(klicSouboru(p.nazev, p.velikost));
  }
  const { data: behy, error } = await db.from("automatizace_beh").select("vysledek").like("klic", "ucetni:%");
  if (error) throw new Error("Předchozí balíky: " + error.message);
  for (const b of (behy || []) as { vysledek: { soubory?: string[]; vydane_ids?: number[]; fronta_ids?: number[] } | null }[]) {
    (b.vysledek?.soubory || []).forEach((x) => soubory.add(x));
    (b.vysledek?.vydane_ids || []).forEach((x) => vydane.add(x));
    (b.vysledek?.fronta_ids || []).forEach((x) => fronta.add(x));
  }
  return { soubory, vydane, fronta };
}

async function ucetniPodklady(mesic: string, n: Nastaveni) {
  const od = `${mesic}-01`, doo = konecMesice(mesic), konecSberu = posunDny(doo, 16);
  const hotovo = await jizOdeslano(String(n.ucetni_email || "").trim(), n);
  const { data: firma } = await db.from("app_settings").select("value").eq("key", "firma_udaje").maybeSingle();
  if (firma?.value) nastavFirmu(firma.value);

  // vydané: i zpětně datované z minulých 2 měsíců, které účetní ještě nemá
  const odVydane = [posunDny(od, -62), n.ucetni_vydane_od || ""].sort().pop()!;
  const { data: vyd, error: eV } = await db.from("invoices").select("*").gte("issued", odVydane).order("number");
  if (eV) throw new Error("Vydané faktury: " + eV.message);
  const vydane = vyberVydane((vyd || []) as Record<string, unknown>[], doo, odVydane, hotovo.vydane) as Record<string, unknown>[];
  const custIds = [...new Set(vydane.map((f) => f.customer_id).filter(Boolean))];
  const { data: cust, error: eC } = custIds.length ? await db.from("customers").select("*").in("id", custIds) : { data: [], error: null };
  if (eC) throw new Error("Zákazníci: " + eC.message);
  const zakaznik = (f: Record<string, unknown>) => ((cust || []) as Record<string, unknown>[]).find((x) => x.id === f.customer_id);
  const isdoc: Record<string, Uint8Array> = {};
  for (const f of vydane) {
    const nazev = `faktura-${String(cisloFaktury(f)).replace(/[^\w.-]/g, "_")}${f.status === "Storno" ? "-STORNO" : ""}.isdoc`;
    isdoc[nazev] = strToU8(invoiceToIsdoc(f, zakaznik(f)));
  }

  // přijaté z Pošty (faktury za měsíc často dorazí až na začátku dalšího)
  const zpravy = await vse<Record<string, unknown>>((a, b) => db.from("posta_zpravy")
    .select("id, datum, od_email, od_jmeno, predmet, eiva_kategorie, smazano, prilohy")
    .eq("slozka", "prijate").gte("datum", `${od}T00:00:00+01:00`).lt("datum", `${konecSberu}T00:00:00+01:00`).order("id").range(a, b), "Pošta");
  const p = vyberDoklady(zpravy, hotovo.soubory);
  const zPosty = (druh: string) => (d: { klic: string; od: string; nazev: string; datum: string; cesta: string }): Prijaty => ({
    druh, dodavatel: d.od, cislo: d.nazev.replace(/\.pdf$/i, ""), datum: d.datum, castka: null, bucket: "posta", cesta: d.cesta, klic: d.klic,
    soubor: `${d.datum > doo ? "prislo-po-konci-mesice/" : ""}${druh}-${d.datum}-${bezDiakritiky(d.od).slice(0, 30)}-${bezDiakritiky(d.nazev.replace(/\.pdf$/i, ""))}.pdf`,
  });

  // účtenky a doklady vyfocené v terénu (Fronta)
  const { data: prij, error: eF } = await db.from("invoice_queue").select("id, doc_type, supplier_name, invoice_number, issue_date, total_amount, pdf_storage_path, status")
    .eq("direction", "prijata").eq("source", "foto").neq("status", "zamitnuta").gte("issue_date", od).lte("issue_date", doo).order("issue_date");
  if (eF) throw new Error("Fronta: " + eF.message);
  const zFronty = ((prij || []) as { id: number; doc_type: string | null; supplier_name: string | null; invoice_number: string | null; issue_date: string; total_amount: number | null; pdf_storage_path: string | null }[])
    .filter((d) => !hotovo.fronta.has(d.id))
    .map((d): Prijaty => ({ druh: d.doc_type === "uctenka" ? "uctenka" : d.doc_type === "zaloha" ? "zaloha" : "faktura", dodavatel: d.supplier_name || "nepřečteno", cislo: d.invoice_number || "", datum: d.issue_date, castka: d.total_amount,
      bucket: BUCKET_FRONTA, cesta: d.pdf_storage_path, fronta_id: d.id, soubor: `${d.doc_type === "uctenka" ? "uctenka" : "doklad"}-${d.issue_date}-${bezDiakritiky(d.supplier_name || "neprecteno").slice(0, 30)}-${d.id}.pdf` }));

  return { od, doo, vydane, zakaznik, isdoc, prijate: [...p.doklady.map(zPosty("faktura")), ...p.zalohy.map(zPosty("zaloha")), ...zFronty].sort((a, b) => a.datum.localeCompare(b.datum)), zkontrolovat: p.zkontrolovat };
}
const bezDiakritiky = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_");

async function ucetniOdeslat(mesic: string, rucne: boolean, doplnek = false) {
  const n = await nastaveni();
  const email = String(n.ucetni_email || "").trim();
  if (!rucne && !n.ucetni_zapnuto) return { stav: "vypnuto" };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { stav: "chyba", chyba: "Chybí e-mail účetní (Hlášení → Automatizace)." };
  const klic = `ucetni:${mesic}${rucne ? ":rucne:" + Date.now() : doplnek ? ":doplnek" : ""}`;
  if (!(await zabrat(klic))) return { stav: "uz_odeslano" };
  let odeslano = false;
  try {
    const p = await ucetniPodklady(mesic, n);
    if (!p.vydane.length && !p.prijate.length) {
      await zapsat(klic, { nic_noveho: true });
      if (!doplnek) await upozornitAdminy("Podklady pro účetní: nic k odeslání", `Za ${mesic} se nenašel žádný nový doklad. Zkontroluj Poštu a Fakturaci.`);
      return { stav: "nic_noveho" };
    }
    const prilohy: { filename: string; content: Uint8Array; contentType: string }[] = [];
    if (Object.keys(p.isdoc).length) prilohy.push({ filename: `vydane-faktury-${mesic}-isdoc.zip`, content: zipSync(p.isdoc), contentType: "application/zip" });

    const soubory: Record<string, Uint8Array> = {};
    let velikost = 0;
    const chybi: string[] = [], poslano: Prijaty[] = [];
    for (const d of p.prijate) {
      const popis = `${d.dodavatel} ${d.cislo}`.trim();
      const { data: blob } = d.cesta ? await db.storage.from(d.bucket).download(d.cesta) : { data: null };
      if (!blob) { chybi.push(popis); continue; }
      const buf = new Uint8Array(await blob.arrayBuffer());
      if (velikost + buf.length > MAX_PRILOHY) { chybi.push(popis + " (nevešlo se)"); continue; }
      velikost += buf.length;
      let jmeno = d.soubor;
      for (let i = 2; soubory[jmeno]; i++) jmeno = d.soubor.replace(/\.pdf$/, `-${i}.pdf`);
      soubory[jmeno] = buf;
      poslano.push(d);
    }
    if (poslano.length) prilohy.push({ filename: `prijate-doklady-${mesic}.zip`, content: zipSync(soubory, { level: 0 }), contentType: "application/zip" });

    const [y, m] = mesic.split("-").map(Number);
    const nazevMesice = `${MESICE[m - 1]} ${y}`;
    const kc2 = (v: unknown) => `${(Number(v) || 0).toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Kč`;
    const vpravo = (t: string) => `<td style="text-align:right;white-space:nowrap">${t}</td>`;
    const radkyVyd = p.vydane.map((f) => `<tr><td>${esc(cisloFaktury(f))}</td><td>${esc(p.zakaznik(f)?.company || p.zakaznik(f)?.name || "")}</td><td>${csDatum(String(f.issued))}</td><td>${f.is_deposit ? "záloha" : csDatum(String(f.duzp || f.issued))}</td>${vpravo(kc2(f.amount))}${vpravo(f.prenesena_dph ? "přenesená" : kc2(f.tax))}<td>${esc(f.status)}</td></tr>`).join("");
    const DRUH: Record<string, string> = { faktura: "faktura", zaloha: "záloha / proforma", uctenka: "účtenka" };
    const radkyPrij = poslano.map((d) => `<tr><td>${DRUH[d.druh] || d.druh}</td><td>${esc(d.dodavatel)}</td><td>${esc(d.cislo)}</td><td style="white-space:nowrap">${csDatum(d.datum)}</td></tr>`).join("");
    const tab = (hlavicka: string[], radky: string) => radky
      ? `<table cellpadding="5" style="border-collapse:collapse;font-size:13px;margin-top:6px" border="1" bordercolor="#E3E6EA"><tr style="background:#F5F6F8">${hlavicka.map((h) => `<th align="left">${h}</th>`).join("")}</tr>${radky}</table>`
      : `<p style="color:#6B7280;margin:4px 0">žádné</p>`;
    const uvod = doplnek ? `posíláme doplnění podkladů za <b>${nazevMesice}</b>. Jsou v něm jen doklady, které jste od nás ještě nedostala:` : `posíláme podklady za <b>${nazevMesice}</b>:`;
    const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1F2937;max-width:680px">
<p>Dobrý den,</p>
<p>${uvod}</p>
<ul>
<li>vydané faktury: <b>${p.vydane.length}</b>, v příloze jako ISDOC</li>
<li>přijaté doklady: <b>${poslano.length}</b>, v příloze jako PDF</li>
</ul>
<h3 style="font-size:15px;margin:18px 0 0">Vydané faktury</h3>${tab(["Číslo", "Odběratel", "Vystaveno", "DUZP", "Základ", "DPH", "Stav"], radkyVyd)}
<h3 style="font-size:15px;margin:18px 0 0">Přijaté doklady</h3>${tab(["Druh", "Dodavatel", "Číslo / soubor", "Přišlo / datum"], radkyPrij)}
${chybi.length ? `<p style="color:#B45309">Bez přílohy, dopošleme: ${chybi.map(esc).join(", ")}</p>` : ""}
<p>Doklady, které přišly až po konci měsíce, jsou v ZIPu ve zvláštní složce.</p>
<p>S pozdravem<br>Roman Jurenka<br>Jurenka elektro s.r.o.</p>
</div>`;
    const text = `Dobrý den,\n\nposíláme ${doplnek ? "doplnění podkladů" : "podklady"} za ${nazevMesice}: vydané faktury ${p.vydane.length} (ISDOC v příloze), přijaté doklady ${poslano.length} (PDF v příloze).\n\nS pozdravem\nRoman Jurenka\nJurenka elektro s.r.o.`;
    const kopie = n.ucetni_kopie_adminum === false ? [] : (await adminEmaily()).map((a) => a.email).filter((e) => e.toLowerCase() !== email.toLowerCase());
    await odeslatEmail([email], `Podklady pro účetnictví – ${nazevMesice}${doplnek ? " (doplnění)" : ""}`, html, text, prilohy, kopie);
    odeslano = true;
    const vysledek = { vydane: p.vydane.length, prijate: poslano.length, bez_prilohy: chybi.length };
    await zapsat(klic, { ...vysledek, vydane_ids: p.vydane.map((f) => f.id), soubory: poslano.map((d) => d.klic).filter(Boolean), fronta_ids: poslano.map((d) => d.fronta_id).filter(Boolean) });
    const kontrola = [chybi.length ? `Bez přílohy: ${chybi.length}.` : "", p.zkontrolovat.length ? `K ruční kontrole: ${p.zkontrolovat.length} (Hlášení → Automatizace → Co by se poslalo).` : ""].filter(Boolean).join(" ");
    await upozornitAdminy(`Podklady za ${nazevMesice} odešly účetní`, `Vydané ${vysledek.vydane}, přijaté ${vysledek.prijate}. ${kontrola}`.trim());
    return { stav: "odeslano", ...vysledek };
  } catch (e) {
    if (!odeslano) await uvolnit(klic); // po odeslání klíč držet, ať účetní nepřijde totéž znovu
    return { stav: "chyba", chyba: (e as Error).message };
  }
}

async function upozornitAdminy(title: string, message: string) {
  const { data: admini } = await db.from("profiles").select("name").eq("role", "admin");
  const rows = ((admini || []) as { name: string | null }[]).filter((a) => a.name).map((a) => ({ user_name: a.name, title, message, read: false }));
  if (rows.length) await db.from("notifications").insert(rows);
}

// Když účetní není nastavená, 5. den v měsíci jednou připomenout adminům v aplikaci.
async function pripomenoutNastaveni(mesic: string) {
  if (!(await zabrat(`ucetni-pripominka:${mesic}`))) return;
  const { data: admini } = await db.from("profiles").select("name").eq("role", "admin");
  const rows = ((admini || []) as { name: string | null }[]).filter((a) => a.name).map((a) => ({
    user_name: a.name, title: "Podklady pro účetní se neposlaly",
    message: `Za ${mesic} jsou připravené, ale odesílání je vypnuté nebo chybí e-mail účetní. Nastav to v Hlášení → Automatizace.`, read: false,
  }));
  if (rows.length) await db.from("notifications").insert(rows);
}

// ── 5) Odpověď na nový lead ───────────────────────────────────────────────────
// Hned po založení poptávky (trigger na zakazky_prubeh → akce "lead") a pro jistotu i v hodinovém
// ticku (leady z posledních 2 h) odejde zákazníkovi poděkování. Jen když je to zapnuté
// (app_settings automatizace.lead_odpoved_zapnuto) a zákazník má e-mail. Každý lead jen jednou.
// Pravidlo termínu: lead v pátek, sobotu nebo neděli → „ozveme se v pondělí {datum} nebo v úterý {datum}“,
// jinak „do 24 hodin“.

const TYP_TEXT: Record<string, string> = {
  FVE: "fotovoltaickou elektrárnu", FVR: "rozšíření fotovoltaické elektrárny", FVO: "fotovoltaický ohřev vody",
  HRM: "hromosvod", ELK: "elektroinstalaci",
};
const LEAD_BEZ_ODPOVEDI = ["SRV", "REA", "TKF", "PRJ"]; // servis a firemní objednávky mají vlastní postup
const DNY_TYDNE = ["neděle", "pondělí", "úterý", "středa", "čtvrtek", "pátek", "sobota"];
const kratkeDatum = (iso: string) => { const [, m, d] = iso.split("-").map(Number); return `${d}. ${m}.`; };

// Den v Praze, kdy lead přišel → věta o tom, kdy se ozveme.
export function kdyOzveme(prisloIso: string) {
  const datum = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(prisloIso));
  const den = new Date(datum + "T12:00:00Z").getUTCDay(); // 0 ne, 5 pá, 6 so
  if (den === 5 || den === 6 || den === 0) {
    const doPondeli = den === 5 ? 3 : den === 6 ? 2 : 1;
    const po = posunDny(datum, doPondeli), ut = posunDny(datum, doPondeli + 1);
    return { vikend: true, veta: `Ozveme se Vám v pondělí ${kratkeDatum(po)} nebo v úterý ${kratkeDatum(ut)} a domluvíme další postup.` };
  }
  return { vikend: false, veta: "Ozveme se Vám do 24 hodin a domluvíme další postup." };
}

type Lead = { id: number; typ: string | null; zdroj?: string | null; jmeno_vzor?: string; faze: string; stav: string; created_at: string; customer_id: number | null; vlastnik_obchod: string | null };

async function leadText(z: Lead) {
  const [{ data: c }, { data: obch }, { data: firma }, podpisPosta] = await Promise.all([
    z.customer_id ? db.from("customers").select("name, email").eq("id", z.customer_id).maybeSingle() : Promise.resolve({ data: null }),
    z.vlastnik_obchod ? db.from("employees").select("name, phone, email").eq("name", z.vlastnik_obchod).maybeSingle() : Promise.resolve({ data: null }),
    db.from("app_settings").select("value").eq("key", "firma_udaje").maybeSingle(),
    podpisZPosty(z.vlastnik_obchod),
  ]);
  const f = (firma?.value || {}) as Record<string, string>;
  const jmenoZak = String((c as { name?: string } | null)?.name || z.jmeno_vzor || "").replace(/\s+/g, " ").trim();
  const o = obch as { name: string | null; phone: string | null; email: string | null } | null;
  const telefon = String(o?.phone || f.mobil || f.tel || "").trim();
  // Zákazníkům vždy firemní info@ (ne osobní e-mail obchodníka ani adresa odesílací schránky)
  const email = "info@jurenkaelektro.cz";
  const kdo = o?.name || "";
  // WhatsApp na stejné číslo (wa.me chce číslo s předvolbou, bez + a mezer)
  const cisla = telefon.replace(/\D/g, "");
  const wa = cisla.length === 9 ? `420${cisla}` : cisla.replace(/^00/, "");
  // leady z Facebooku a Instagramu jsou na FVE (i když typ ještě není vyplněný)
  const co = TYP_TEXT[String(z.typ || "")] || (["facebook", "instagram"].includes(String(z.zdroj || "")) ? TYP_TEXT.FVE : "naše služby");
  const { veta } = kdyOzveme(z.created_at);
  const kontakt = [
    telefon ? `Pokud spěcháte, zavolejte nám nebo napište přes WhatsApp na tel. ${telefon}${kdo ? ` (${kdo})` : ""}.` : "",
    email ? `${telefon ? "Můžete také psát" : "Pokud spěcháte, napište nám"} na e-mail ${email}.` : "",
  ].filter(Boolean);
  const podpis = [kdo, "Jurenka elektro s.r.o."].filter(Boolean);
  // Podpis: 1) HTML podpis z WEDOSu (Hlášení → Automatizace), 2) podpis z Pošty → Podpisy, 3) jednoduchý.
  const podpisHtml = String((await nastaveni()).podpis_html || "").trim();
  const podpisHtmlText = podpisHtml
    ? podpisHtml.replace(/<(br|\/p|\/div|\/tr|\/h\d)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
      .split("\n").map((r) => r.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n")
    : "";
  const telo = [
    jmenoZak ? `Dobrý den, ${jmenoZak},` : "Dobrý den,", "",
    `děkujeme za Váš zájem o ${co}. Vaši poptávku jsme přijali.`,
    veta, "",
    ...kontakt,
  ];
  const podpisRadky = podpisHtml ? podpisHtmlText.split("\n") : podpisPosta ? podpisPosta.split(/\r?\n/) : ["S pozdravem", ...podpis];
  const text = [...telo, "", ...podpisRadky].filter((r, i, a) => !(r === "" && a[i - 1] === "")).join("\n");
  // HTML: telefon, WhatsApp a e-mail jako klikací odkazy
  const odkazy = (r: string) => {
    let h = esc(r);
    if (telefon) h = h.replace(esc(`tel. ${telefon}`), `tel. <a href="tel:+${wa}">${esc(telefon)}</a>`).replace(esc(`tel. a WhatsApp: ${telefon}`), `tel. <a href="tel:+${wa}">${esc(telefon)}</a> · <a href="https://wa.me/${wa}">WhatsApp</a>`);
    if (telefon && wa) h = h.replace("přes WhatsApp", `přes <a href="https://wa.me/${wa}">WhatsApp</a>`);
    if (email) h = h.split(esc(email)).join(`<a href="mailto:${esc(email)}">${esc(email)}</a>`);
    return h;
  };
  const radkyHtml = (rr: string[]) => rr.map((r) => r ? odkazy(r) : "").join("<br>");
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1F2937;line-height:1.5">${radkyHtml(telo)}<br><br>${
    podpisHtml || radkyHtml(podpisRadky)}</div>`;
  return { email: String((c as { email?: string } | null)?.email || "").trim(), predmet: "Děkujeme za poptávku – Jurenka elektro", text, html };
}

async function leadOdpoved(id: number) {
  const n = await nastaveni();
  if (!n.lead_odpoved_zapnuto) return { stav: "vypnuto" };
  const { data } = await db.from("zakazky_prubeh").select("id, typ, zdroj, faze, stav, created_at, customer_id, vlastnik_obchod").eq("id", id).maybeSingle();
  const z = data as Lead | null;
  if (!z || z.stav !== "otevrena" || z.faze !== "poptavka") return { stav: "neni_novy_lead" };
  if (LEAD_BEZ_ODPOVEDI.includes(String(z.typ || ""))) return { stav: "typ_bez_odpovedi" };
  if (Date.now() - Date.parse(z.created_at) > 2 * 3600_000) return { stav: "stary" };
  const t = await leadText(z);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t.email)) return { stav: "bez_emailu" };
  const klic = `lead:${z.id}`;
  if (!(await zabrat(klic))) return { stav: "uz_odeslano" };
  try {
    await odeslatEmail([t.email], t.predmet, t.html, t.text);
    await zapsat(klic, { ok: true });
    await db.from("zakazky_poznamky").insert({ prubeh_id: z.id, kdo: "Automatika", text: "Zákazníkovi automaticky odešlo poděkování za poptávku (e-mail).", system: true }).then(() => {}, () => {});
    return { stav: "odeslano" };
  } catch (e) {
    await uvolnit(klic);
    return { stav: "chyba", chyba: (e as Error).message };
  }
}

// ── Handler ───────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ chyba: "Použij POST." }, 405);
  try {
    const role = await overit(req);
    if (!role) return json({ chyba: "Neautorizováno." }, 401);
    const body = await req.json().catch(() => ({}));
    const akce = role === "cron" ? (body.akce === "lead" ? "lead" : "tick") : String(body.akce || "");

    if (akce === "tick") {
      const { datum, hodina, den } = prahaTed();
      const out: Record<string, unknown> = { datum, hodina };
      if (den === 1 && hodina >= 7 && hodina < 12) out.souhrn = await souhrnOdeslat(false);
      const doplnek = datum.endsWith("-15");
      if ((doplnek || datum.endsWith("-05")) && hodina >= 7 && hodina < 12) {
        const mesic = minulyMesic();
        const n = await nastaveni();
        if (n.ucetni_zapnuto && n.ucetni_email) out.ucetni = await ucetniOdeslat(mesic, false, doplnek);
        else if (!doplnek) { await pripomenoutNastaveni(mesic); out.ucetni = { stav: "nenastaveno" }; }
      }
      // pojistka k triggeru: leady z posledních 2 hodin, kterým ještě nic neodešlo
      const { data: nove } = await db.from("zakazky_prubeh").select("id").eq("faze", "poptavka").eq("stav", "otevrena").gte("created_at", new Date(Date.now() - 2 * 3600_000).toISOString());
      const leady: unknown[] = [];
      for (const l of (nove || []) as { id: number }[]) leady.push(await leadOdpoved(l.id));
      if (leady.length) out.leady = leady;
      // úklid záznamů starších než rok
      await db.from("automatizace_beh").delete().lt("created_at", new Date(Date.now() - 400 * 86400_000).toISOString());
      return json({ ok: true, ...out });
    }

    if (akce === "lead") return json(await leadOdpoved(Number(body.id)));
    if (akce === "lead_nahled") {
      // ukázka textu: všední den a víkend (bez odeslání)
      const vzor = (iso: string) => leadText({ id: 0, typ: "FVE", faze: "poptavka", stav: "otevrena", created_at: iso, customer_id: null, vlastnik_obchod: body.obchodnik || null, jmeno_vzor: "Jan Novák" });
      const d = prahaTed().datum;
      const posun = (cil: number) => posunDny(d, ((cil - new Date(d + "T12:00:00Z").getUTCDay()) + 7) % 7);
      const [vsedni, vikend] = await Promise.all([vzor(posun(2) + "T10:00:00Z"), vzor(posun(5) + "T10:00:00Z")]);
      return json({ ok: true, vsedni: { den: `${DNY_TYDNE[2]} ${kratkeDatum(posun(2))}`, text: vsedni.text, html: vsedni.html }, vikend: { den: `${DNY_TYDNE[5]} ${kratkeDatum(posun(5))}`, text: vikend.text, html: vikend.html }, predmet: vsedni.predmet });
    }

    if (akce === "souhrn_nahled") {
      const { od, doo } = minulyTyden();
      return json({ ok: true, od, do: doo, html: souhrnHtml(await souhrnData(od, doo), od, doo) });
    }
    if (akce === "souhrn_odeslat") return json(await souhrnOdeslat(true));
    if (akce === "ucetni_nahled") {
      const mesic = minulyMesic(body.mesic);
      const p = await ucetniPodklady(mesic, await nastaveni());
      return json({ ok: true, mesic, vydane: p.vydane.length, prijate: p.prijate.length, bez_souboru: p.prijate.filter((d) => !d.cesta).length,
        seznam: { vydane: p.vydane.map((f) => ({ cislo: cisloFaktury(f), odberatel: p.zakaznik(f)?.name || "", datum: f.issued })), prijate: p.prijate.map((d) => ({ druh: d.druh, dodavatel: d.dodavatel, cislo: d.cislo, datum: d.datum })), zkontrolovat: p.zkontrolovat } });
    }
    if (akce === "ucetni_odeslat") return json(await ucetniOdeslat(minulyMesic(body.mesic), true));

    return json({ chyba: `Neznámá akce: ${akce}` }, 400);
  } catch (e) {
    return json({ chyba: (e as Error).message }, 500);
  }
});
