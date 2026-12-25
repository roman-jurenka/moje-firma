import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { klient, seznam, zkontrolovat } from "./solax.js";

// fve-kontrola — jednou denně (12:40 Praha) zkontroluje hlídané elektrárny (tabulka fve_elektrarny).
// SolaX přes Developer API (solax.js), sloupec sn = číslo elektrárny (plantId). Výsledek: stav u elektrárny
// + jedno souhrnné upozornění adminům (push přes tabulku notifications), jen když je něco špatně.
// Spouští pg_cron (x-cron-secret), nebo admin z obrazovky Elektrárny:
//   POST {} vše, { id } jedna, { akce: "seznam", ucet } elektrárny účtu k výběru (nic neukládá).
// Ruční kontrola upozornění neposílá, výsledek je hned na obrazovce.

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...CORS } });
const STROP_MS = 110_000; // běh funkce smí trvat 150 s; co se nestihne, je na řadě příště jako první

// Klient účtu podle klíčů v Secrets, jeden na běh (společný token a rozestup dotazů).
const klienti = () => {
  const m = new Map<string, ReturnType<typeof klient>>();
  return (ucet: string) => {
    const u = String(ucet || "").toUpperCase().replace(/[^A-Z0-9_]/g, "");
    const id = Deno.env.get(`SOLAX_CLIENT_ID_${u}`), secret = Deno.env.get(`SOLAX_CLIENT_SECRET_${u}`);
    if (!u || !id || !secret) throw new Error(`v Supabase chybí SOLAX_CLIENT_ID_${u} nebo SOLAX_CLIENT_SECRET_${u}`);
    if (!m.has(u)) m.set(u, klient(id.trim(), secret.trim()));
    return m.get(u)!;
  };
};

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function opravneni(req: Request) {
  const secret = req.headers.get("x-cron-secret");
  if (secret) {
    const { data } = await db.rpc("hlaseni_cron_tajemstvi");
    return !!data && safeEqual(secret, String(data));
  }
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return false;
  const { data } = await db.auth.getUser(jwt);
  if (!data?.user) return false;
  const { data: p } = await db.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  return p?.role === "admin";
}

type Elektrarna = { id: number; platforma: string; ucet: string; sn: string; nazev: string | null; business_type: number };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (!(await opravneni(req))) return json({ error: "Nepovoleno" }, 401);
    const zCronu = !!req.headers.get("x-cron-secret");
    const telo = await req.json().catch(() => ({}));
    const ucet = klienti();
    if (telo?.akce === "seznam") {
      try { return json({ elektrarny: await seznam(ucet(telo.ucet)) }); }
      catch (e) { return json({ error: (e as Error).message }); }
    }
    let dotaz = db.from("fve_elektrarny").select("id, platforma, ucet, sn, nazev, business_type");
    dotaz = Number(telo?.id) ? dotaz.eq("id", Number(telo.id)) : dotaz.eq("hlidat", true);
    const { data: list, error: eL } = await dotaz.order("posledni_kontrola", { ascending: true, nullsFirst: true }).order("id");
    if (eL) throw new Error(eL.message);
    const zacatek = Date.now(), problemy: string[] = [];
    let ok = 0, hotovo = 0;
    for (const e of (list || []) as Elektrarna[]) {
      if (Date.now() - zacatek > STROP_MS) break;
      let v: { stav: string; text: string; detail: Record<string, unknown> | null };
      try {
        if (e.platforma !== "solax") throw new Error(`${e.platforma}: zatím nepřipojeno`);
        v = await zkontrolovat(ucet(e.ucet), { plantId: e.sn, typ: e.business_type });
      } catch (x) { v = { stav: "chyba_api", text: (x as Error).message, detail: null }; }
      const { error: eU } = await db.from("fve_elektrarny").update({ posledni_stav: v.stav, posledni_detail: { ...(v.detail ?? {}), text: v.text }, posledni_kontrola: new Date().toISOString() }).eq("id", e.id);
      if (eU) console.error("fve-kontrola zápis:", eU.message);
      hotovo++;
      if (v.stav === "ok") ok++;
      else problemy.push(`${v.stav === "porucha" ? "🔴" : v.stav === "chyba_api" ? "⚙️" : "🟠"} ${e.nazev || e.sn}: ${v.text}`);
    }
    if (problemy.length && zCronu) {
      const zprava = `${problemy.length} z ${hotovo} elektráren má problém:\n` + problemy.slice(0, 15).join("\n") + (problemy.length > 15 ? `\n…a dalších ${problemy.length - 15}` : "");
      const { data: admini } = await db.from("profiles").select("employee_id").eq("role", "admin");
      const ids = (admini || []).map((a) => a.employee_id).filter(Boolean);
      const { data: jmena } = ids.length ? await db.from("employees").select("name").in("id", ids) : { data: [] };
      for (const j of jmena || []) {
        await db.from("notifications").insert({ user_name: j.name, title: "☀️ Kontrola FVE", message: zprava, link_type: "fve" });
      }
    }
    return json({ zkontrolovano: hotovo, zbyva: (list || []).length - hotovo, ok, problemy });
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
