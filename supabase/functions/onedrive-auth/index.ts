import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// onedrive-auth
// Firemní připojení k OneDrivu držené na serveru, ne v prohlížeči.
// Proč: aplikace přihlášená z prohlížeče (SPA) dostává od Microsoftu refresh
// token platný jen 24 hodin, a proto se OneDrive pořád odpojoval. Tady se
// přihlašuje jako webová aplikace s client secretem → refresh token se při
// každém použití obnoví a vydrží (noční přesun fotek ho používá denně).
//
// Akce (POST s přihlášeným uživatelem FirmaCRM, hlavička Authorization):
//   {action:"start", navrat:"https://..."} → {url} pro přihlášení k Microsoftu (jen admin)
//   {action:"token"}                       → {access_token, expires_at, user_name, user_email}
//   {action:"stav"}                        → {pripojeno, user_name, user_email}
// GET ?code&state = návrat od Microsoftu (redirect URI této funkce).
//
// Secrets: ONEDRIVE_CLIENT_SECRET (z Azure, Certificates & secrets).
// Token je v tabulce onedrive_ucet (RLS bez politik = jen service role).
// Nasazená s verify_jwt=false (Microsoft volá bez JWT); JWT se ověřuje ručně.

const CLIENT_ID = "acc593cf-5c70-408d-bc5d-ccb99a043972";
const AUTH = "https://login.microsoftonline.com/common/oauth2/v2.0";
const SCOPES = "User.Read Files.ReadWrite offline_access";
const SELF = `${Deno.env.get("SUPABASE_URL")}/functions/v1/onedrive-auth`;
const POVOLENE_NAVRATY = [/^https:\/\/moje-firma(-[a-z0-9-]+)?\.vercel\.app\//, /^https?:\/\/localhost(:\d+)?\//, /^capacitor:\/\//];

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const tajemstvi = () => {
  const s = Deno.env.get("ONEDRIVE_CLIENT_SECRET");
  if (!s) throw new Error("Chybí ONEDRIVE_CLIENT_SECRET v secrets funkce.");
  return s;
};

// ─── podepsaný state (HMAC client secretem) ──────────────────────────────────
const b64u = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function hmac(text: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(tajemstvi()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
}
async function podepsat(data: Record<string, unknown>) {
  const telo = b64u(new TextEncoder().encode(JSON.stringify(data)));
  return `${telo}.${await hmac(telo)}`;
}
async function overit(state: string) {
  const [telo, podpis] = state.split(".");
  if (!telo || !podpis || podpis !== await hmac(telo)) return null;
  const data = JSON.parse(atob(telo.replace(/-/g, "+").replace(/_/g, "/")));
  return Date.now() - data.t < 15 * 60 * 1000 ? data : null; // state platí 15 min
}

// ─── přihlášený uživatel FirmaCRM ────────────────────────────────────────────
async function uzivatel(req: Request) {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data } = await db.auth.getUser(jwt);
  if (!data?.user) return null;
  const { data: p } = await db.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  return { id: data.user.id, admin: p?.role === "admin" };
}

async function zMicrosoftu(params: Record<string, string>) {
  const res = await fetch(`${AUTH}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: tajemstvi(), scope: SCOPES, ...params }),
  });
  return await res.json();
}

async function ulozit(t: Record<string, unknown>, profil?: { name: string; email: string }) {
  const radek: Record<string, unknown> = {
    id: 1,
    refresh_token: t.refresh_token,
    access_token: t.access_token,
    expires_at: new Date(Date.now() + Number(t.expires_in) * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  };
  if (profil) { radek.user_name = profil.name; radek.user_email = profil.email; radek.pripojeno_at = new Date().toISOString(); }
  const { error } = await db.from("onedrive_ucet").upsert(radek);
  if (error) throw new Error("Uložení tokenu selhalo: " + error.message);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = new URL(req.url);

    // ── návrat od Microsoftu ──
    if (req.method === "GET") {
      const state = await overit(url.searchParams.get("state") ?? "");
      const navrat = state?.navrat || "https://moje-firma.vercel.app/";
      const zpet = (vysledek: string) => Response.redirect(`${navrat}${navrat.includes("?") ? "&" : "?"}onedrive=${vysledek}`, 302);
      if (!state) return zpet("chyba-state");
      const code = url.searchParams.get("code");
      if (!code) return zpet("zruseno");
      const t = await zMicrosoftu({ grant_type: "authorization_code", code, redirect_uri: SELF });
      if (t.error || !t.refresh_token) { console.error("token", t); return zpet("chyba-token"); }
      const me = await (await fetch("https://graph.microsoft.com/v1.0/me", { headers: { Authorization: `Bearer ${t.access_token}` } })).json();
      const profil = { name: me.displayName || me.userPrincipalName || "", email: me.mail || me.userPrincipalName || "" };
      await ulozit(t, profil);
      // pro zobrazení v appce (bez tokenů)
      await db.from("app_settings").upsert({ key: "onedrive_shared", value: { user_name: profil.name, user_email: profil.email, server: true }, updated_at: new Date().toISOString() });
      return zpet("ok");
    }

    const kdo = await uzivatel(req);
    if (!kdo) return json({ error: "Nepřihlášen" }, 401);
    const { action, navrat } = await req.json().catch(() => ({}));

    if (action === "start") {
      if (!kdo.admin) return json({ error: "OneDrive může připojit jen administrátor." }, 403);
      if (!POVOLENE_NAVRATY.some((r) => r.test(String(navrat)))) return json({ error: "Nepovolená návratová adresa." }, 400);
      const state = await podepsat({ u: kdo.id, navrat, t: Date.now() });
      const p = new URLSearchParams({ client_id: CLIENT_ID, response_type: "code", redirect_uri: SELF, scope: SCOPES, state, response_mode: "query", prompt: "select_account" });
      return json({ url: `${AUTH}/authorize?${p}` });
    }

    const { data: ucet } = await db.from("onedrive_ucet").select("*").eq("id", 1).maybeSingle();

    if (action === "stav") {
      return json({ pripojeno: !!ucet?.refresh_token, user_name: ucet?.user_name ?? null, user_email: ucet?.user_email ?? null });
    }

    if (action === "token") {
      if (!ucet?.refresh_token) return json({ error: "OneDrive není připojený." }, 409);
      if (ucet.access_token && new Date(ucet.expires_at).getTime() - Date.now() > 5 * 60 * 1000) {
        return json({ access_token: ucet.access_token, expires_at: ucet.expires_at, user_name: ucet.user_name, user_email: ucet.user_email });
      }
      const t = await zMicrosoftu({ grant_type: "refresh_token", refresh_token: ucet.refresh_token });
      if (t.error) {
        console.error("refresh", t.error, t.error_description);
        return json({ error: t.error === "invalid_grant" ? "Připojení k OneDrivu vypršelo — administrátor ho musí připojit znovu." : "Obnovení tokenu selhalo." }, 409);
      }
      if (!t.refresh_token) t.refresh_token = ucet.refresh_token;
      await ulozit(t);
      return json({ access_token: t.access_token, expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(), user_name: ucet.user_name, user_email: ucet.user_email });
    }

    return json({ error: "Neznámá akce" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
