import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// whatsapp-webhook — příjem zpráv z WhatsApp Business (Cloud API v koexistenci s aplikací v telefonu).
// Meta posílá:
//   field "messages"           – zprávy od klientů (value.messages[]) + stavy doručení (ignorujeme)
//   field "smb_message_echoes" – zprávy, které Roman napsal v aplikaci WhatsApp Business (value.message_echoes[])
//   field "history"            – historie chatů (až 6 měsíců) po připojení čísla
// Vše se ukládá do public.whatsapp_zpravy; třídění a úkoly dělá Eiva (hodinové zpracování).
// GET = ověření webhooku (hub.verify_token = app_settings.whatsapp_verify_token.token)
// POST = podepsáno tajemstvím aplikace (x-hub-signature-256, secret META_APP_SECRET).

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const APP_SECRET = Deno.env.get("META_APP_SECRET") ?? "";

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function hmacHex(secret: string, data: Uint8Array) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, data))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const tel9 = (t: string) => String(t || "").replace(/\D/g, "").slice(-9);

// deno-lint-ignore no-explicit-any
function textZpravy(m: any): string {
  switch (m?.type) {
    case "text": return m.text?.body ?? "";
    case "image": case "video": case "document": return `[${m.type}] ${m[m.type]?.caption ?? m[m.type]?.filename ?? ""}`.trim();
    case "audio": return "[hlasová zpráva]";
    case "location": return `[poloha] ${m.location?.name ?? ""} ${m.location?.address ?? ""} ${m.location?.latitude ?? ""},${m.location?.longitude ?? ""}`.trim();
    case "contacts": return "[kontakt] " + (m.contacts || []).map((c: any) => c?.name?.formatted_name).join(", ");
    case "reaction": return `[reakce ${m.reaction?.emoji ?? ""}]`;
    case "button": return m.button?.text ?? "";
    case "interactive": return m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "[interaktivní]";
    default: return `[${m?.type ?? "zpráva"}]`;
  }
}

const zakaznici = new Map<string, number | null>();
async function zakaznik(telefon: string) {
  const k = tel9(telefon);
  if (!k) return null;
  if (!zakaznici.has(k)) {
    const { data } = await db.from("customers").select("id, phone").ilike("phone", `%${k.slice(-6)}%`).limit(20);
    const hit = (data || []).find((c) => tel9(c.phone) === k);
    zakaznici.set(k, hit?.id ?? null);
  }
  return zakaznici.get(k)!;
}

// deno-lint-ignore no-explicit-any
async function ulozit(m: any, smer: "prijata" | "odeslana", zdroj: string, telefon: string, jmeno: string | null) {
  if (!m?.id || !telefon) return 0;
  const cas = m.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString() : new Date().toISOString();
  const { error } = await db.from("whatsapp_zpravy").upsert({
    wa_id: m.id, smer, zdroj, telefon: String(telefon).replace(/\D/g, ""), jmeno, typ: m.type ?? null,
    text: textZpravy(m), cas, customer_id: await zakaznik(telefon), raw: m,
  }, { onConflict: "wa_id", ignoreDuplicates: true });
  if (error) console.error("whatsapp ulozit:", error.message);
  return error ? 0 : 1;
}

// deno-lint-ignore no-explicit-any
async function zpracuj(telo: any) {
  let n = 0;
  for (const entry of telo?.entry ?? []) {
    for (const ch of entry?.changes ?? []) {
      const v = ch?.value ?? {};
      const nase = String(v?.metadata?.display_phone_number ?? "").replace(/\D/g, "");
      if (ch.field === "messages") {
        const jmena = new Map((v.contacts ?? []).map((c: any) => [c.wa_id, c.profile?.name ?? null]));
        for (const m of v.messages ?? []) n += await ulozit(m, "prijata", "webhook", m.from, (jmena.get(m.from) as string) ?? null);
      } else if (ch.field === "smb_message_echoes") {
        for (const m of v.message_echoes ?? []) n += await ulozit(m, "odeslana", "echo", m.to, null);
      } else if (ch.field === "history") {
        for (const h of v.history ?? []) {
          for (const t of h.threads ?? []) {
            for (const m of t.messages ?? []) {
              const odNas = String(m.from ?? "").replace(/\D/g, "") === nase || m.history_context?.from_me === true;
              n += await ulozit(m, odNas ? "odeslana" : "prijata", "historie", odNas ? (m.to ?? t.id) : (m.from ?? t.id), null);
            }
          }
        }
      }
    }
  }
  return n;
}

Deno.serve(async (req) => {
  if (req.method === "GET") {
    const q = new URL(req.url).searchParams;
    const { data } = await db.from("app_settings").select("value").eq("key", "whatsapp_verify_token").maybeSingle();
    const token = String(data?.value?.token ?? "");
    if (q.get("hub.mode") === "subscribe" && token && safeEqual(q.get("hub.verify_token") ?? "", token)) {
      return new Response(q.get("hub.challenge") ?? "", { status: 200 });
    }
    return new Response("forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("method", { status: 405 });
  const raw = new Uint8Array(await req.arrayBuffer());
  const podpis = req.headers.get("x-hub-signature-256") ?? "";
  if (!APP_SECRET || !safeEqual(podpis, "sha256=" + await hmacHex(APP_SECRET, raw))) return new Response("bad signature", { status: 401 });
  try {
    const n = await zpracuj(JSON.parse(new TextDecoder().decode(raw)));
    console.log("whatsapp-webhook: uloženo", n);
  } catch (e) {
    console.error("whatsapp-webhook:", (e as Error).message);
  }
  return new Response("ok", { status: 200 });
});
