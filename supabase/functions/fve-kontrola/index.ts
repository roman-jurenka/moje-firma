import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// fve-kontrola — jednou denně (12:40 Praha) zkontroluje hlídané elektrárny (tabulka fve_elektrarny).
// SolaX Cloud: getRealtimeInfo podle sériového čísla Wi-Fi/LAN modulu, token účtu je v secretu
// SOLAX_TOKEN_<UCET> (např. SOLAX_TOKEN_SULKO). Výsledek: stav u elektrárny + jedno souhrnné
// upozornění adminům (push přes tabulku notifications), jen když je něco špatně.
// Spouští pg_cron (x-cron-secret), nebo admin ručně z obrazovky Elektrárny: POST {} vše, { id } jedna.
// Ruční kontrola upozornění neposílá, výsledek je hned na obrazovce.

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...CORS } });
const MAX_ZA_BEH = 18; // 7 s na dotaz (limit SolaX) a strop běhu funkce 150 s
const SOLAX = "https://www.solaxcloud.com/proxyApp/proxy/api/getRealtimeInfo.do";
const STAV_SOLAX: Record<string, string> = {
  "100": "čeká", "101": "kontrola", "102": "normální", "103": "PORUCHA", "104": "TRVALÁ PORUCHA", "105": "aktualizace",
  "106": "EPS kontrola", "107": "EPS (ostrov)", "108": "autotest", "109": "nečinný", "110": "pohotovost",
  "111": "probouzení baterie z PV", "112": "kontrola generátoru", "113": "běh generátoru",
};
const cekej = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

type Elektrarna = { id: number; platforma: string; ucet: string; sn: string; nazev: string | null; contract_id: number | null };

async function solax(e: Elektrarna): Promise<{ stav: string; text: string; detail: Record<string, unknown> | null }> {
  const token = Deno.env.get(`SOLAX_TOKEN_${e.ucet.toUpperCase()}`);
  if (!token) return { stav: "chyba_api", text: `v Supabase chybí SOLAX_TOKEN_${e.ucet.toUpperCase()}`, detail: null };
  const r = await fetch(`${SOLAX}?tokenId=${encodeURIComponent(token)}&sn=${encodeURIComponent(e.sn)}`);
  const j = await r.json().catch(() => null);
  if (!j?.success || !j.result) return { stav: "chyba_api", text: `SolaX: ${j?.exception || r.status}`, detail: null };
  const v = j.result;
  const kod = String(v.inverterStatus ?? "");
  // utcDateTime je jednoznačný; uploadTime je místní čas bez pásma (v létě by byl o hodinu vedle)
  const nahrano = v.utcDateTime ? new Date(v.utcDateTime) : v.uploadTime ? new Date(String(v.uploadTime).replace(" ", "T") + "+01:00") : null;
  const stariH = nahrano && !isNaN(nahrano.getTime()) ? (Date.now() - nahrano.getTime()) / 3600_000 : 999;
  const detail = { kod, stav: STAV_SOLAX[kod] ?? kod, vykon_w: v.acpower, dnes_kwh: v.yieldtoday, celkem_kwh: v.yieldtotal, soc: v.soc, nahrano: v.uploadTime };
  if (kod === "103" || kod === "104") return { stav: "porucha", text: `${STAV_SOLAX[kod]} (kód ${kod})`, detail };
  if (stariH > 6) return { stav: "nekomunikuje", text: `poslední data před ${Math.round(stariH)} h`, detail };
  if (Number(v.yieldtoday) === 0 && Number(v.acpower || 0) <= 0) return { stav: "nevyrabi", text: "v poledne 0 kWh a 0 W", detail };
  return { stav: "ok", text: `${detail.stav}, dnes ${v.yieldtoday} kWh`, detail };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (!(await opravneni(req))) return json({ error: "Nepovoleno" }, 401);
    const zCronu = !!req.headers.get("x-cron-secret");
    const telo = await req.json().catch(() => ({}));
    let dotaz = db.from("fve_elektrarny").select("id, platforma, ucet, sn, nazev, contract_id");
    dotaz = Number(telo?.id) ? dotaz.eq("id", Number(telo.id)) : dotaz.eq("hlidat", true);
    // nejdéle nekontrolované první, při víc než 18 elektrárnách se tak vystřídají
    const { data: list, error: eL } = await dotaz.order("posledni_kontrola", { ascending: true, nullsFirst: true }).order("id").limit(MAX_ZA_BEH);
    if (eL) throw new Error(eL.message);
    const problemy: string[] = [];
    let ok = 0, volano = false;
    for (const e of (list || []) as Elektrarna[]) {
      let v;
      if (e.platforma === "solax") {
        if (volano) await cekej(7000); // limit SolaX ~10 dotazů/min
        volano = true;
        v = await solax(e).catch((x) => ({ stav: "chyba_api", text: `SolaX neodpovídá: ${(x as Error).message}`.replace(/tokenId=[^&\s]+/g, "tokenId=…"), detail: null }));
      }
      else v = { stav: "chyba_api", text: `${e.platforma}: zatím nepřipojeno`, detail: null };
      await db.from("fve_elektrarny").update({ posledni_stav: v.stav, posledni_detail: { ...(v.detail ?? {}), text: v.text }, posledni_kontrola: new Date().toISOString() }).eq("id", e.id);
      if (v.stav === "ok") ok++;
      else problemy.push(`${v.stav === "porucha" ? "🔴" : v.stav === "chyba_api" ? "⚙️" : "🟠"} ${e.nazev || e.sn}: ${v.text}`);
    }
    if (problemy.length && zCronu) {
      const zprava = `${problemy.length} z ${(list || []).length} elektráren má problém:\n` + problemy.slice(0, 15).join("\n") + (problemy.length > 15 ? `\n…a dalších ${problemy.length - 15}` : "");
      const { data: admini } = await db.from("profiles").select("employee_id").eq("role", "admin");
      const ids = (admini || []).map((a) => a.employee_id).filter(Boolean);
      const { data: jmena } = ids.length ? await db.from("employees").select("name").in("id", ids) : { data: [] };
      for (const j of jmena || []) {
        await db.from("notifications").insert({ user_name: j.name, title: "☀️ Kontrola FVE", message: zprava, link_type: "fve" });
      }
    }
    return json({ zkontrolovano: (list || []).length, ok, problemy });
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
