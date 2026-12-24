import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// onedrive-presun
// Noční přesun souborů ze Supabase Storage (bezplatný limit 1 GB) na firemní OneDrive.
//  1) Fotky a dokumenty zakázek (contract_photos), které se nahrály do bucketu
//     zakazky-fotky, když OneDrive nebyl připojený → FirmaCRM/Zakázky/<zakázka>/Fotky|Dokumenty.
//  2) Fotky z aplikace Eiva (eiva_inbox.foto_url, bucket eiva-inbox) starší než 2 dny
//     → FirmaCRM/Eiva/<RRRR-MM>/.
// Soubor se ze Supabase smaže AŽ když OneDrive potvrdí stejnou velikost a záznam
// v databázi je přepsaný na OneDrive. Při jakékoli chybě zůstává původní soubor.
//
// Spouští pg_cron (hlavička x-cron-secret = tajemství hlaseni_cron_secret z Vaultu)
// nebo přihlášený admin (ruční běh, body {"nanecisto": true} = jen spočítá, nic nemění).

const CLIENT_ID = "acc593cf-5c70-408d-bc5d-ccb99a043972";
const AUTH = "https://login.microsoftonline.com/common/oauth2/v2.0";
const SCOPES = "User.Read Files.ReadWrite offline_access";
const GRAPH = "https://graph.microsoft.com/v1.0";
const MAX_ZA_BEH = 60;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const bezpecnyNazev = (s: string) => String(s || "").replace(/[/\\?%*:|"<>]/g, "_").replace(/\s+/g, " ").trim() || "Bez názvu";
const cesta = (p: string) => p.split("/").map(encodeURIComponent).join("/");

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

async function token() {
  const { data: u } = await db.from("onedrive_ucet").select("*").eq("id", 1).maybeSingle();
  if (!u?.refresh_token) throw new Error("OneDrive není připojený.");
  if (u.access_token && new Date(u.expires_at).getTime() - Date.now() > 10 * 60 * 1000) return u.access_token as string;
  const secret = Deno.env.get("ONEDRIVE_CLIENT_SECRET");
  if (!secret) throw new Error("Chybí ONEDRIVE_CLIENT_SECRET.");
  const r = await fetch(`${AUTH}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: secret, scope: SCOPES, grant_type: "refresh_token", refresh_token: u.refresh_token }),
  });
  const t = await r.json();
  if (t.error) throw new Error("Obnovení tokenu OneDrive selhalo: " + t.error);
  await db.from("onedrive_ucet").upsert({
    id: 1, access_token: t.access_token, refresh_token: t.refresh_token || u.refresh_token,
    expires_at: new Date(Date.now() + Number(t.expires_in) * 1000).toISOString(), updated_at: new Date().toISOString(),
  });
  return t.access_token as string;
}

// Nahraje soubor (max ~4 MB jedním PUT, větší přes upload session) a ověří velikost.
async function nahrat(tok: string, slozka: string, nazev: string, data: Uint8Array, typ: string) {
  const plna = `${slozka}/${bezpecnyNazev(nazev)}`;
  let item: Record<string, unknown>;
  if (data.byteLength <= 4 * 1024 * 1024) {
    const r = await fetch(`${GRAPH}/me/drive/root:/${cesta(plna)}:/content?@microsoft.graph.conflictBehavior=rename`, {
      method: "PUT", headers: { Authorization: `Bearer ${tok}`, "Content-Type": typ || "application/octet-stream" }, body: data,
    });
    if (!r.ok) throw new Error(`PUT ${r.status}: ${(await r.text()).slice(0, 160)}`);
    item = await r.json();
  } else {
    const s = await fetch(`${GRAPH}/me/drive/root:/${cesta(plna)}:/createUploadSession`, {
      method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
      body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "rename" } }),
    });
    if (!s.ok) throw new Error(`session ${s.status}`);
    const { uploadUrl } = await s.json();
    const KUS = 5 * 1024 * 1024; // násobek 320 KiB
    let posledni: Response | null = null;
    for (let od = 0; od < data.byteLength; od += KUS) {
      const kus = data.subarray(od, Math.min(od + KUS, data.byteLength));
      posledni = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Range": `bytes ${od}-${od + kus.byteLength - 1}/${data.byteLength}` }, body: kus });
      if (![200, 201, 202].includes(posledni.status)) throw new Error(`kus ${posledni.status}`);
    }
    item = await posledni!.json();
  }
  // ověření: OneDrive musí hlásit stejnou velikost
  const k = await fetch(`${GRAPH}/me/drive/items/${item.id}?$select=id,name,size,webUrl`, { headers: { Authorization: `Bearer ${tok}` } });
  const over = await k.json();
  if (!k.ok || Number(over.size) !== data.byteLength) throw new Error(`ověření nesedí (${over.size} ≠ ${data.byteLength})`);
  return { id: String(over.id), name: String(over.name), webUrl: String(over.webUrl) };
}

async function stahnout(bucket: string, path: string) {
  const { data, error } = await db.storage.from(bucket).download(path);
  if (error || !data) throw new Error(`stažení ${bucket}/${path}: ${error?.message ?? "nic"}`);
  return { bytes: new Uint8Array(await data.arrayBuffer()), typ: data.type };
}

Deno.serve(async (req) => {
  try {
    if (!(await opravneni(req))) return json({ error: "Nepovoleno" }, 401);
    const { nanecisto = false } = await req.json().catch(() => ({}));
    const vysledek = { zakazky: { presunuto: 0, chyby: [] as string[] }, eiva: { presunuto: 0, chyby: [] as string[] }, zbyva: 0 };

    // ── 1) fotky a dokumenty zakázek ──
    const { data: fotky } = await db.from("contract_photos")
      .select("id, contract_id, storage_path, url, category")
      .not("storage_path", "like", "onedrive:%").not("storage_path", "is", null)
      .like("url", "%/storage/v1/object/public/zakazky-fotky/%")
      .order("id").limit(MAX_ZA_BEH);
    const { count: zbyva } = await db.from("contract_photos").select("id", { count: "exact", head: true })
      .not("storage_path", "like", "onedrive:%").like("url", "%/storage/v1/object/public/zakazky-fotky/%");
    vysledek.zbyva = zbyva ?? 0;
    if (nanecisto) return json({ nanecisto: true, ke_presunu_zakazky: zbyva });

    const tok = await token();
    const nazvy = new Map<number, string>();
    for (const f of (fotky || []) as { id: number; contract_id: number | null; storage_path: string; category: string | null }[]) {
      try {
        let zak = "Bez zakázky";
        if (f.contract_id) {
          if (!nazvy.has(f.contract_id)) {
            const { data: c } = await db.from("contracts").select("name").eq("id", f.contract_id).maybeSingle();
            nazvy.set(f.contract_id, c?.name || String(f.contract_id));
          }
          zak = nazvy.get(f.contract_id)!;
        }
        const { bytes, typ } = await stahnout("zakazky-fotky", f.storage_path);
        const obrazek = /^image\//.test(typ) || /\.(jpe?g|png|gif|webp|heic|heif|bmp|avif)$/i.test(f.storage_path);
        const doDokumentu = !obrazek || ["Dokumenty", "Předávací protokol"].includes(f.category ?? "");
        const nazev = f.storage_path.split("/").pop()!;
        const it = await nahrat(tok, `FirmaCRM/Zakázky/${bezpecnyNazev(zak)}/${doDokumentu ? "Dokumenty" : "Fotky"}`, nazev, bytes, typ);
        const { error } = await db.from("contract_photos").update({ url: it.webUrl, item_id: it.id, storage_path: "onedrive:" + it.name }).eq("id", f.id);
        if (error) throw new Error("zápis záznamu: " + error.message);
        const { error: smaz } = await db.storage.from("zakazky-fotky").remove([f.storage_path]);
        if (smaz) vysledek.zakazky.chyby.push(`#${f.id} přesunuto, ale původní soubor se nesmazal: ${smaz.message}`);
        vysledek.zakazky.presunuto++;
      } catch (e) {
        vysledek.zakazky.chyby.push(`#${f.id}: ${(e as Error).message}`.slice(0, 200));
      }
    }

    // ── 2) fotky z Eivy ──
    const hranice = new Date(Date.now() - 2 * 86400_000).toISOString();
    const { data: eiva } = await db.from("eiva_inbox").select("id, foto_url, vytvoreno")
      .not("foto_url", "is", null).is("foto_onedrive", null).lt("vytvoreno", hranice).order("id").limit(MAX_ZA_BEH);
    for (const r of (eiva || []) as { id: number; foto_url: string; vytvoreno: string }[]) {
      try {
        const { bytes, typ } = await stahnout("eiva-inbox", r.foto_url);
        const mesic = r.vytvoreno.slice(0, 7);
        const it = await nahrat(tok, `FirmaCRM/Eiva/${mesic}`, `${r.id}-${r.foto_url.split("/").pop()}`, bytes, typ || "image/jpeg");
        const { error } = await db.from("eiva_inbox").update({ foto_onedrive: it.webUrl, foto_onedrive_id: it.id }).eq("id", r.id);
        if (error) throw new Error("zápis záznamu: " + error.message);
        const { error: smaz } = await db.storage.from("eiva-inbox").remove([r.foto_url]);
        if (smaz) vysledek.eiva.chyby.push(`#${r.id} přesunuto, ale původní soubor se nesmazal: ${smaz.message}`);
        vysledek.eiva.presunuto++;
      } catch (e) {
        vysledek.eiva.chyby.push(`#${r.id}: ${(e as Error).message}`.slice(0, 200));
      }
    }

    // ── 3) další fotky z Eivy (záznamy s víc fotkami, sloupec fotky) ──
    let rozpocet = MAX_ZA_BEH;
    const { data: vice } = await db.from("eiva_inbox").select("id, foto_url, foto_onedrive, fotky, vytvoreno")
      .eq("fotky_na_onedrive", false).neq("fotky", "[]").lt("vytvoreno", hranice).order("id").limit(30);
    for (const r of (vice || []) as { id: number; foto_url: string | null; foto_onedrive: string | null; fotky: { path: string; onedrive?: string; onedrive_id?: string }[]; vytvoreno: string }[]) {
      if (rozpocet <= 0) break;
      const fotky = [...r.fotky];
      for (let i = 0; i < fotky.length && rozpocet > 0; i++) {
        const f = fotky[i];
        if (f.onedrive) continue;
        if (f.path === r.foto_url) { if (r.foto_onedrive) fotky[i] = { ...f, onedrive: r.foto_onedrive }; continue; } // první fotku řeší krok 2
        try {
          const { bytes, typ } = await stahnout("eiva-inbox", f.path);
          const it = await nahrat(tok, `FirmaCRM/Eiva/${r.vytvoreno.slice(0, 7)}`, `${r.id}-${f.path.split("/").pop()}`, bytes, typ || "image/jpeg");
          fotky[i] = { ...f, onedrive: it.webUrl, onedrive_id: it.id };
          const { error } = await db.from("eiva_inbox").update({ fotky }).eq("id", r.id);
          if (error) throw new Error("zápis záznamu: " + error.message);
          const { error: smaz } = await db.storage.from("eiva-inbox").remove([f.path]);
          if (smaz) vysledek.eiva.chyby.push(`#${r.id} fotka ${i + 1} přesunuta, ale původní soubor se nesmazal: ${smaz.message}`);
          vysledek.eiva.presunuto++; rozpocet--;
        } catch (e) {
          vysledek.eiva.chyby.push(`#${r.id} fotka ${i + 1}: ${(e as Error).message}`.slice(0, 200));
        }
      }
      const vse = fotky.every((f) => f.onedrive);
      await db.from("eiva_inbox").update({ fotky, fotky_na_onedrive: vse }).eq("id", r.id);
    }

    vysledek.zbyva = Math.max(0, vysledek.zbyva - vysledek.zakazky.presunuto);
    await db.from("app_settings").upsert({ key: "onedrive_presun_posledni", value: { ...vysledek, kdy: new Date().toISOString() }, updated_at: new Date().toISOString() });
    return json(vysledek);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
