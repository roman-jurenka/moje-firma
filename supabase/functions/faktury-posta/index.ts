// supabase/functions/faktury-posta/index.ts
//
// Faktury od dodavatelů z Pošty → Fronta k přiřazení (invoice_queue).
// Pošta stahuje info@ každé 2 minuty a přílohy má v bucketu "posta", takže není potřeba
// prohlížeč ani zapnutý počítač. Běží přes pg_cron každou hodinu (hlavička x-cron-secret).
//
// Tady vznikne jen záznam s PDF a předběžnou hlavičkou (odesílatel, datum e-mailu). Částku, číslo,
// IČO a řádky doplní úloha „Doplnění řádků faktur“ přes funkci faktury-radky.
// Nic se neschvaluje a do nákladů ani skladu se nic nezapisuje.
//
// Akce: { akce: "tick", od?: "RRRR-MM-DD" } načte chybějící (výchozí posledních 45 dní),
//       { akce: "nahled", od? } jen vypíše, co by se načetlo. Smí cron a přihlášený admin.

import { createClient } from "jsr:@supabase/supabase-js@2";
import { vyberDoklady } from "./podklady.js";
import { chybiVeFronte, uidPrilohy } from "./fronta.js";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const NAJEDNOU = 25; // zbytek vezme další běh
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Doklad = { klic: string; zprava_id: number; datum: string; od: string; predmet: string; nazev: string; cesta: string | null; zaloha?: boolean };

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function smi(req: Request): Promise<boolean> {
  const secret = req.headers.get("x-cron-secret");
  if (secret) {
    const { data } = await db.rpc("hlaseni_cron_tajemstvi");
    return !!data && safeEqual(secret, String(data));
  }
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return false;
  const { data: p } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return p?.role === "admin";
}

// PostgREST vrací nejvýš 1000 řádků → stránkovat.
async function vse<T>(dotaz: (a: number, b: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, co: string): Promise<T[]> {
  const out: T[] = [];
  for (let a = 0; ; a += 1000) {
    const { data, error } = await dotaz(a, a + 999);
    if (error) throw new Error(`${co}: ${error.message}`);
    out.push(...((data || []) as T[]));
    if (((data || []) as T[]).length < 1000) return out;
  }
}

async function chybejici(od: string): Promise<Doklad[]> {
  const zpravy = await vse<Record<string, unknown>>((a, b) => db.from("posta_zpravy")
    .select("id, datum, od_email, od_jmeno, predmet, eiva_kategorie, smazano, prilohy")
    .eq("slozka", "prijate").gte("datum", `${od}T00:00:00Z`).order("id").range(a, b), "Pošta");
  const fronta = await vse<{ email_uid: string | null; invoice_number: string | null }>((a, b) => db.from("invoice_queue")
    .select("email_uid, invoice_number").eq("direction", "prijata").order("id").range(a, b), "Fronta");
  const v = vyberDoklady(zpravy);
  return chybiVeFronte([...v.doklady, ...v.zalohy.map((d: Doklad) => ({ ...d, zaloha: true }))], fronta);
}

async function nacti(d: Doklad): Promise<string | null> {
  const popis = `${d.datum} ${d.nazev}`;
  if (!d.cesta) return `${popis}: příloha není uložená`;
  const { data: blob, error: eS } = await db.storage.from("posta").download(d.cesta);
  if (eS || !blob) return `${popis}: přílohu se nepodařilo stáhnout`;
  const { data: f, error } = await db.from("invoice_queue").insert({
    direction: "prijata", status: "nova", source: "email", email_uid: uidPrilohy(d),
    doc_type: d.zaloha ? "zaloha" : "faktura", supplier_name: d.od.slice(0, 200), issue_date: d.datum,
    note: `Z Pošty ${d.datum}, předmět: ${d.predmet.slice(0, 150)}. Soubor: ${d.nazev.slice(0, 120)}.`,
  }).select("id").single();
  if (error) return error.code === "23505" ? null : `${popis}: ${error.message}`; // 23505 = mezitím ho načetl jiný běh
  const cesta = `prijata/${f.id}/faktura.pdf`;
  const { error: eU } = await db.storage.from("faktury-fronta").upload(cesta, blob, { contentType: "application/pdf", upsert: true });
  const { error: eP } = eU ? { error: eU } : await db.from("invoice_queue").update({ pdf_storage_path: cesta }).eq("id", f.id);
  if (eU || eP) {
    await db.from("invoice_queue").delete().eq("id", f.id); // bez PDF nemá záznam smysl, příště se zkusí znovu
    return `${popis}: ${(eU || eP)!.message}`;
  }
  return null;
}

// Nejvýš jednou za den, ať se při delším výpadku nehromadí.
async function upozornit(chyby: string[]) {
  const title = "Faktury z Pošty: něco se nenačetlo";
  const { data: uz } = await db.from("notifications").select("id").eq("title", title).gte("created_at", new Date(Date.now() - 86400_000).toISOString()).limit(1);
  if (uz?.length) return;
  const { data: admini } = await db.from("profiles").select("name").eq("role", "admin");
  const rows = ((admini || []) as { name: string | null }[]).filter((a) => a.name).map((a) => ({ user_name: a.name, title, message: chyby.slice(0, 3).join("; ").slice(0, 400), read: false }));
  if (rows.length) await db.from("notifications").insert(rows);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!(await smi(req))) return json({ error: "unauthorized" }, 401);
  const body = await req.json().catch(() => ({}));
  const od = /^\d{4}-\d{2}-\d{2}$/.test(String(body.od || "")) ? String(body.od) : new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 10);
  try {
    const chybi = await chybejici(od);
    if (body.akce === "nahled") return json({ od, pocet: chybi.length, doklady: chybi.map((d) => ({ datum: d.datum, od: d.od, nazev: d.nazev, zaloha: !!d.zaloha, ulozeno: !!d.cesta })) });
    if (body.akce !== "tick") return json({ error: "unknown_action" }, 400);
    const chyby: string[] = [];
    let nacteno = 0;
    for (const d of chybi.slice(0, NAJEDNOU)) {
      const ch = await nacti(d);
      if (ch) chyby.push(ch); else nacteno++;
    }
    if (chyby.length) await upozornit(chyby);
    return json({ od, nacteno, zbyva: Math.max(0, chybi.length - NAJEDNOU), chyby });
  } catch (e) {
    await upozornit([(e as Error).message]).catch(() => {});
    return json({ error: (e as Error).message }, 500);
  }
});
