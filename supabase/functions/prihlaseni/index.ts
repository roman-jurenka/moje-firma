import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// prihlaseni
// Přihlášení jménem (FirmaCRM i Eiva) bez toho, aby prohlížeč znal e-maily.
// Dřív byla tabulka login_directory (jméno → e-mail) čitelná komukoli z internetu.
// POST {jmeno, heslo} → {access_token, refresh_token} (klient zavolá auth.setSession).
// Nasazená s verify_jwt=false (volá se před přihlášením).

const URL = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Použij POST." }, 405);
  const { jmeno, heslo } = await req.json().catch(() => ({}));
  if (!jmeno || !heslo) return json({ error: "Zadejte jméno i heslo." }, 400);

  const { data: lide } = await db.from("login_directory").select("username, name, email");
  const hledane = norm(String(jmeno));
  const kandidati = (lide ?? []).filter((l) => l.email && (norm(l.username ?? "") === hledane || norm(l.name ?? "") === hledane)).slice(0, 3);
  if (!kandidati.length) return json({ error: "Zaměstnanec nenalezen." }, 404);

  for (const k of kandidati) {
    const anon = createClient(URL, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
    const { data, error } = await anon.auth.signInWithPassword({ email: k.email, password: String(heslo) });
    if (!error && data.session) {
      return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    }
  }
  return json({ error: "Nesprávné heslo." }, 401);
});
