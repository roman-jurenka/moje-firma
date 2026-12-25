import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { PREDMET, jeFormular, zFormulare } from "./formular.js";

// web-poptavka — poptávky z webů do Průběhu: zákazník + obchodní případ + poptávka + upozornění (push).
// 1) Hlídání FVE: veřejný příjem z formuláře stránky,
//    POST { zajem, jmeno, predvolba, telefon, email, obec, stridac, poznamka, web }
// 2) jurenkaelektro.cz: POST { akce: "posta" } s x-cron-secret. Formulář webu posílá e-mail do Pošty,
//    tady se z něj založí poptávka. Spouští trigger na posta_zpravy a pro jistotu cron každou hodinu.
//    Každý e-mail jen jednou (automatizace_beh, klíč web-posta:<id>), e-mail v Poště zůstává.
// Poděkování zákazníkovi posílá stávající trigger zakazky_prubeh → automatizace (akce "lead").
// Nasazeno s verify_jwt = false (formulář vyplňuje nepřihlášený návštěvník). Proto u 1):
//   past na roboty (skryté pole web), kontrola údajů, strop poptávek za hodinu, žádná data ven.

type Zdroj = { nazev: string; zdroj: string; ikona: string };
const FVEH: Zdroj = { nazev: "FVE hlídání", zdroj: "fve_hlidani", ikona: "☀️" }; // číslo leadu FVEH-RRRR-0001
const WEB: Zdroj = { nazev: "web jurenkaelektro.cz", zdroj: "web", ikona: "🌐" }; // číslo leadu WEB-RRRR-0001
// Starší e-maily z formuláře (zkoušky a vyřízené) se nezakládají.
const POSTA_OD = "2026-12-25T14:00:00Z";
const OBCHODNIK = "Roman Jurenka";
const MAX_ZA_HODINU = 15;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...CORS } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const cisty = (v: unknown, max: number) => (typeof v === "string" ? v : "").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, " ").trim().slice(0, max);
const radek = (v: unknown, max: number) => cisty(v, max).replace(/\s+/g, " ");
const telKlic = (t?: string | null) => String(t ?? "").replace(/\D/g, "").slice(-9);
// Jméno jde do oslovení v automatickém e-mailu, odkaz v něm by z formuláře udělal rozesílač spamu.
const ODKAZ = /(https?:|www\.|\/\/|@|\.(cz|sk|com|net|org|info|io|ru|top|xyz|shop|online)\b)/i;

// Telefon → „+420 702 172 622“. Zvládne číslo s předvolbou, s 00, bez ní i zdvojenou předvolbu.
// Neúplné vrátí null. Stejná funkce je ve stránce FVE hlídání a v src/telefon.js, při změně upravit všude.
function srovnatTelefon(predvolba: string, cislo: string): string | null {
  const p = /^\+\d{1,3}$/.test(predvolba) ? predvolba : "+420";
  let s = String(cislo || "").replace(/\(0\)/g, "").replace(/[^\d+]/g, "").replace(/^00/, "+");
  if (s.startsWith("+")) s = "+" + s.replace(/\D/g, "");
  else s = s.replace(/\D/g, "");
  if (!s.startsWith("+")) {
    const d = p.slice(1);
    if (s.startsWith(d) && s.length === d.length + 9) s = "+" + s;
    else s = p + s.replace(/^0+/, "");
  }
  s = s.replace(/^\+(420|421)(?:00)?\1(\d{9})$/, "+$1$2").replace(/^\+4210(\d{9})$/, "+421$1");
  const m = s.match(/^\+(420|421)(.*)$/);
  if (m) return /^[2-9]\d{8}$/.test(m[2]) ? `+${m[1]} ${m[2].slice(0, 3)} ${m[2].slice(3, 6)} ${m[2].slice(6)}` : null;
  const q = ["+48", "+49", "+43"].find((x) => s.startsWith(x));
  if (!/^\+\d{9,15}$/.test(s)) return null;
  return q ? `${q} ${s.slice(q.length)}` : s;
}

const zitra = () => {
  const d = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Prague" }));
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString("sv-SE");
};

type Kontakt = { jmeno: string; telefon: string; email: string; misto: string; krok: string };

// Zákazník (nový, nebo známý podle telefonu či e-mailu) → obchodní případ → poptávka v Průběhu → poznámka.
async function zalozit(z: Zdroj, k: Kontakt, radky: string[]) {
  const { data: zak, error: eZ } = await db.from("customers").select("id, name, phone, email").or("archived.is.null,archived.eq.false");
  if (eZ) throw new Error("Zákazníci: " + eZ.message);
  const tk = telKlic(k.telefon);
  const znamy = (zak ?? []).find((c) => (tk.length === 9 && telKlic(c.phone) === tk) || (k.email && String(c.email || "").toLowerCase() === k.email));
  let customerId = znamy?.id ?? null;
  if (!customerId) {
    const { data: c, error } = await db.from("customers").insert({
      name: k.jmeno, phone: k.telefon || null, email: k.email || null, address: k.misto || null, tag: "Nový", customer_type: "Koncový zákazník",
    }).select("id").single();
    if (error) throw new Error("Zákazník: " + error.message);
    customerId = c.id;
  }

  const nazev = z === FVEH ? `${k.jmeno} (${k.misto}) · ${z.nazev}` : k.misto ? `${k.jmeno} (${k.misto})` : `${k.jmeno} · poptávka z webu`;
  const { data: deal, error: eD } = await db.from("deals").insert({
    name: nazev, stage: "Nový", customer_id: customerId, assigned_to: OBCHODNIK, site_address: k.misto || null, site_contact_name: k.jmeno, site_contact_phone: k.telefon || null,
  }).select("id").single();
  if (eD) throw new Error("Obchodní případ: " + eD.message);

  const { data: pr, error: ePr } = await db.from("zakazky_prubeh").insert({
    nazev, customer_id: customerId, deal_id: deal.id, faze: "poptavka", stav: "otevrena", zdroj: z.zdroj, kampan: "Formulář webu",
    vlastnik_obchod: OBCHODNIK, dalsi_krok: `Ozvat se zákazníkovi (${k.krok})`, dalsi_krok_kdo: OBCHODNIK, dalsi_krok_termin: zitra(),
    misto_adresa: k.misto || null, misto_kontakt: k.jmeno, misto_telefon: k.telefon || null,
  }).select("id").single();
  if (ePr) throw new Error("Poptávka: " + ePr.message);

  const { error: eN } = await db.from("zakazky_poznamky").insert({
    prubeh_id: pr.id, kdo: z.nazev, system: true,
    text: [`Poptávka z webu (${z.nazev}).`, ...radky, znamy ? `Zákazník už v aplikaci byl (${znamy.name}), připojeno k němu.` : ""].filter(Boolean).join("\n"),
  });
  if (eN) console.error("web-poptavka poznámka:", eN.message);
  return { pr };
}

async function jeCron(req: Request) {
  const t = req.headers.get("x-cron-secret") ?? "";
  const { data } = await db.rpc("hlaseni_cron_tajemstvi");
  const v = String(data ?? "");
  if (!v || t.length !== v.length) return false;
  let r = 0;
  for (let i = 0; i < v.length; i++) r |= t.charCodeAt(i) ^ v.charCodeAt(i);
  return r === 0;
}

// Poptávky z formuláře jurenkaelektro.cz, které přišly do Pošty a ještě nejsou v Průběhu.
async function zPosty() {
  const od = new Date(Math.max(Date.parse(POSTA_OD), Date.now() - 7 * 86400_000)).toISOString();
  const { data: maily, error } = await db.from("posta_zpravy").select("id, predmet, message_id, html, datum")
    .eq("slozka", "prijate").eq("predmet", PREDMET).gte("datum", od).order("datum").limit(100);
  if (error) throw new Error("Pošta: " + error.message);
  const out: { id: number; stav: string }[] = [];
  let nove = 0;
  for (const m of maily ?? []) {
    if (!jeFormular(m) || nove >= MAX_ZA_HODINU) continue;
    const klic = `web-posta:${m.id}`;
    const { error: eK } = await db.from("automatizace_beh").insert({ klic });
    if (eK) { if (eK.code !== "23505") throw new Error("Zámek: " + eK.message); continue; } // už zpracováno
    nove++;
    const f = zFormulare(m.html);
    const jmeno = radek(f.jmeno, 80), email = radek(f.email, 120), misto = radek(f.adresa, 120), poznamka = cisty(f.poznamka, 1500);
    const platnyEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : "";
    // „420 774 097“ má devět číslic, ale je to předvolba a jen šest číslic čísla
    const jenPredvolba = /^420\d{6}$/.test(f.telefon.replace(/\D/g, ""));
    const cele = f.telefon && !jenPredvolba ? srovnatTelefon(f.predvolba, f.telefon) : null;
    const telefon = cele || radek(f.telefon, 40); // neúplné číslo necháme tak, jak ho člověk napsal
    const kontakt = [jmeno, misto, telefon ? `tel. ${telefon}` : "", platnyEmail].filter(Boolean).join(" · ");
    let stav = "zalozeno", prubeh: number | null = null;
    try {
      if (jmeno.length < 2 || ODKAZ.test(jmeno) || ODKAZ.test(misto)) stav = "podezrele";
      else {
        const { pr } = await zalozit(WEB, { jmeno, telefon, email: platnyEmail, misto, krok: "formulář na webu" }, [
          telefon ? `Telefon: ${telefon}${cele ? "" : " (číslo není úplné, ověřte ho)"}` : "", email ? `E-mail: ${email}${platnyEmail ? "" : " (neplatný)"}` : "",
          misto ? `Adresa instalace: ${misto}` : "", poznamka ? `Zpráva: ${poznamka}` : "",
        ]);
        prubeh = pr.id;
      }
    } catch (e) {
      // Zámek zůstane, aby opakování nezaložilo zákazníka podruhé. Upozornění odkáže na e-mail v Poště.
      stav = "chyba";
      console.error("web-poptavka z Pošty:", (e as Error).message);
    }
    const { error: eU } = await db.from("notifications").insert(prubeh
      ? { user_name: OBCHODNIK, title: `${WEB.ikona} Nová poptávka z webu`, message: kontakt, link_type: "prubeh", link_id: prubeh }
      : { user_name: OBCHODNIK, title: stav === "chyba" ? "⚠️ Poptávka z webu se neuložila" : "🌐 Zpráva z webu ke kontrole", message: `${kontakt}\nJe v Poště, do Průběhu ji založte ručně.`, link_type: "posta", link_id: m.id });
    if (eU) console.error("web-poptavka upozornění:", eU.message);
    await db.from("automatizace_beh").update({ dokonceno_at: new Date().toISOString(), vysledek: { stav, prubeh } }).eq("klic", klic);
    out.push({ id: m.id, stav });
  }
  return out;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ chyba: "Použijte formulář." }, 405);
  const raw = await req.text();
  if (raw.length > 10000) return json({ chyba: "Příliš dlouhá zpráva." }, 413);
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw); if (!b || typeof b !== "object") throw 0; } catch { return json({ chyba: "Neplatná data." }, 400); }

  if (b.akce === "posta") {
    if (!(await jeCron(req))) return json({ chyba: "Nepovoleno" }, 401);
    try { return json({ ok: true, zpracovano: await zPosty() }); }
    catch (e) { console.error("web-poptavka posta:", (e as Error).message); return json({ chyba: "Zpracování Pošty selhalo." }, 500); }
  }

  if (cisty(b.web, 200)) return json({ ok: true }); // robot vyplnil skryté pole

  const jmeno = radek(b.jmeno, 80), telefonVstup = radek(b.telefon, 40), email = radek(b.email, 120).toLowerCase();
  const obec = radek(b.obec, 80), stridac = radek(b.stridac, 40), poznamka = cisty(b.poznamka, 1500);
  const zajem = ["hlídání", "prohlídka", "čištění", "více služeb", "obojí"].includes(String(b.zajem)) ? String(b.zajem) : "hlídání";
  if (jmeno.length < 2 || ODKAZ.test(jmeno)) return json({ chyba: "Vyplňte prosím jméno." }, 400);
  if (!obec || ODKAZ.test(obec)) return json({ chyba: "Vyplňte prosím obec." }, 400);
  if (!telefonVstup && !email) return json({ chyba: "Vyplňte prosím telefon nebo e-mail." }, 400);
  const telefon = telefonVstup ? srovnatTelefon(radek(b.predvolba, 5), telefonVstup) : "";
  if (telefon === null) return json({ chyba: "Telefon není úplný, zkontrolujte ho prosím." }, 400);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ chyba: "Zkontrolujte prosím e-mail." }, 400);

  const kontakt = [jmeno, obec, `zájem: ${zajem}`, telefon ? `tel. ${telefon}` : "", email].filter(Boolean).join(" · ");
  try {
    const pred = (ms: number) => new Date(Date.now() - ms).toISOString();
    const { data: posledni, error: eP } = await db.from("zakazky_prubeh").select("id, misto_telefon, misto_kontakt, created_at")
      .eq("zdroj", FVEH.zdroj).gte("created_at", pred(3600_000));
    if (eP) throw new Error("Kontrola: " + eP.message);
    if ((posledni ?? []).length >= MAX_ZA_HODINU) return json({ chyba: "Teď přijímáme příliš mnoho poptávek. Zavolejte nám prosím." }, 429);
    // dvojklik na odeslat: stejné jméno a telefon do 10 minut už máme
    if ((posledni ?? []).some((p) => Date.parse(p.created_at) > Date.now() - 600_000 && p.misto_kontakt === jmeno && telKlic(p.misto_telefon) === telKlic(telefon))) return json({ ok: true });

    const { pr } = await zalozit(FVEH, { jmeno, telefon, email, misto: obec, krok: `${FVEH.nazev}, zájem: ${zajem}` }, [
      `Zájem: ${zajem}`, telefon ? `Telefon: ${telefon}` : "", email ? `E-mail: ${email}` : "", `Obec: ${obec}`,
      stridac ? `Střídač: ${stridac}` : "", poznamka ? `Poznámka: ${poznamka}` : "",
    ]);
    const { error: eU } = await db.from("notifications").insert({ user_name: OBCHODNIK, title: `${FVEH.ikona} ${FVEH.nazev}: nová poptávka`, message: kontakt, link_type: "prubeh", link_id: pr.id });
    if (eU) console.error("web-poptavka upozornění:", eU.message);
    return json({ ok: true });
  } catch (e) {
    console.error("web-poptavka:", (e as Error).message);
    // Zápis selhal: kontakt aspoň pošleme v upozornění, aby se neztratil.
    const { error } = await db.from("notifications").insert({ user_name: OBCHODNIK, title: `⚠️ ${FVEH.nazev}: poptávka se neuložila`, message: kontakt });
    return error ? json({ chyba: "Odeslání se nepovedlo." }, 500) : json({ ok: true });
  }
});
