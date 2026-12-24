import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// eiva-zapis
// Zápis rychlé poznámky do eiva_inbox z iPhone zkratky ("Hej Eivo").
// POST, hlavička x-eiva-klic: <klíč>, tělo JSON {"text": "...", "typ": "poznámka"|"pokyn"}
// nebo prostý text v těle. Klíč se ověřuje proti SHA-256 v tabulce eiva_klice;
// záznam se uloží pod vlastníka klíče (eiva_klice.vlastnik → eiva_inbox.vytvoril),
// takže každý má svou Eivu (Roman, Šárlota…).
// Nasazená s verify_jwt=false (zkratka nemá přihlášení do Supabase).
//
// Filtr falešných záznamů: když diktování zachytí jen šum nebo jedno-dvě slova
// ("Napiš", "Ne Ne"), nic se neuloží a zkratka řekne, ať to zopakuje.

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const odpoved = (text: string, status = 200) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

const MIN_SLOV = 3;
const MIN_PISMEN = 10;

async function sha256(s: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function jeSmysluplny(text: string) {
  const slova = text.toLowerCase().match(/\p{L}+|\d+/gu) ?? [];
  const ruzna = new Set(slova);
  const pismen = (text.match(/\p{L}/gu) ?? []).length;
  return slova.length >= MIN_SLOV && ruzna.size >= 2 && pismen >= MIN_PISMEN;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return odpoved("Použij POST.", 405);
  const klic = (req.headers.get("x-eiva-klic") ?? "").trim();
  if (!klic) return odpoved("Chybí klíč.", 401);
  const { data: k } = await db.from("eiva_klice").select("id, vlastnik").eq("klic_sha256", await sha256(klic)).eq("aktivni", true).maybeSingle();
  if (!k) return odpoved("Neplatný klíč.", 401);

  const surove = await req.text();
  let text = surove, typ = "poznámka";
  try {
    const j = JSON.parse(surove);
    if (j && typeof j === "object") { text = String(j.text ?? ""); if (j.typ === "pokyn") typ = "pokyn"; }
  } catch { /* prostý text */ }
  text = text.trim().slice(0, 4000);
  if (!text) return odpoved("Nic jsem neslyšela. Zkus to znovu.");
  if (!jeSmysluplny(text)) return odpoved(`Slyšela jsem jen: ${text}. To je moc krátké, nezapsala jsem to. Zkus to znovu.`);

  const { error } = await db.from("eiva_inbox").insert({ obsah: text, typ, zdroj: "hlas", vytvoril: k.vlastnik ?? null });
  if (error) { console.error(error); return odpoved("Nepodařilo se uložit.", 500); }
  await db.from("eiva_klice").update({ posledni_pouziti: new Date().toISOString() }).eq("id", k.id);
  return odpoved("Zapsáno.");
});
