// supabase/functions/kontakty-carddav/index.ts
//
// Kontakty zákazníků ProudOS v iPhonu (i Androidu přes DAVx5): jednoduchý CardDAV server jen pro čtení.
// iPhone si účet přidá instalací profilu (.mobileconfig) a kontakty si sám pravidelně stahuje.
// Při příchozím hovoru tak vidí jméno zákazníka a krátce, co se s ním naposledy řešilo;
// v kartě kontaktu (poznámka) je zakázka, fáze, další krok a poslední poznámky.
//
// Cesty (vše pod /functions/v1/kontakty-carddav):
//   POST /            JSON {akce: "stav" | "novy" | "zrusit"} — jen přihlášený admin (JWT)
//   GET  /profil?k=…  jednorázový odkaz (15 min) na stažení profilu do iPhonu
//   PROPFIND/REPORT/GET /p/, /ab/, /ab/kontakty/, /ab/kontakty/<uid>.vcf — CardDAV, Basic auth (heslo = token)
//
// verify_jwt = false (iPhone posílá Basic auth, admin akce si JWT ověřují samy).

import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const HOST = "rbnqulgmywtvuryabzjc.supabase.co";
const BASE = "/functions/v1/kontakty-carddav";
const KNIHA = `${BASE}/ab/kontakty/`;
// Změna verze přinutí telefony stáhnout všechny kontakty znovu (např. po opravě formátu odpovědi).
const VERZE = "v3";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const FAZE: Record<string, string> = {
  poptavka: "poptávka", obhlidka: "obhlídka", nabidka: "nabídka", jednani: "jednání", smlouva: "smlouva",
  zaloha: "záloha", dokumentace: "projekt", distributor: "distributor", dotace: "dotace", material: "materiál a termín",
  zpracovani: "zpracování projekce", priprava: "příprava", montaz: "montáž", kontrola: "kontrola na místě",
  zprava: "zkušební zpráva", zprovozneni: "zprovoznění", revize: "revize", predani: "předání", pripojeni: "připojení",
  odeslani: "odeslání objednateli", odeslani_zpravy: "odeslání zprávy", predani_projekce: "předání projekce",
  vyuctovani: "vyúčtování", archiv: "archiv",
};
const STAV: Record<string, string> = { prohrana: "prohráno", hotova: "hotovo", zrusena: "zrušeno" };

// ── Pomocné ─────────────────────────────────────────────────────────────────
const enc = new TextEncoder();
async function sha256(t: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(t)));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}
const nahodne = (n: number) => {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const xml = (t: unknown) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const vc = (t: unknown) => String(t ?? "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
const datumCz = (iso: string) => { const [, m, d] = iso.slice(0, 10).split("-").map(Number); return `${d}. ${m}.`; };
const zkrat = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);
// Obec z adresy: „Ulice 12, 779 00 Olomouc“ → Olomouc (bez PSČ vezme poslední část za čárkou)
function obec(adresa: string | null | undefined) {
  const a = String(adresa || "").replace(/\s+/g, " ").trim();
  if (!a) return "";
  const psc = a.match(/\d{3}\s?\d{2}\s+([^,]+)/);
  const o = (psc ? psc[1] : a.split(",").pop() || "").replace(/\d+/g, "").replace(/\s*-\s*$/, "").trim();
  return o.length >= 2 && o.length <= 30 ? o : "";
}
const stejnaAdresa = (a: string | null | undefined, b: string | null | undefined) =>
  String(a || "").toLowerCase().replace(/[^a-z0-9á-ž]/g, "") === String(b || "").toLowerCase().replace(/[^a-z0-9á-ž]/g, "");

function telefony(t: string | null | undefined): string[] {
  return String(t || "").split(/[,;/]|\s{2,}/).map((x) => {
    const c = x.replace(/[^\d+]/g, "");
    if (/^\d{9}$/.test(c)) return `+420 ${c.slice(0, 3)} ${c.slice(3, 6)} ${c.slice(6)}`;
    if (/^00\d{9,}$/.test(c)) return "+" + c.slice(2);
    return c.length >= 9 ? c : "";
  }).filter(Boolean);
}

async function adminZJwt(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return null;
  const { data: p } = await db.from("profiles").select("id, role, name").eq("id", user.id).maybeSingle();
  return p?.role === "admin" ? p as { id: string; role: string; name: string | null } : null;
}

async function profilZBasic(req: Request) {
  const h = req.headers.get("authorization") || "";
  if (!/^Basic\s+/i.test(h)) return null;
  let heslo = "";
  try { heslo = atob(h.replace(/^Basic\s+/i, "")).split(":").slice(1).join(":"); } catch { return null; }
  if (heslo.length < 20) return null;
  const { data: t } = await db.from("carddav_tokeny").select("id, profile_id, posledni_pouziti").eq("token_hash", await sha256(heslo)).eq("zruseno", false).maybeSingle();
  if (!t) return null;
  const { data: p } = await db.from("profiles").select("id, role").eq("id", t.profile_id).maybeSingle();
  if (p?.role !== "admin") return null;
  if (!t.posledni_pouziti || Date.now() - Date.parse(t.posledni_pouziti) > 10 * 60_000) {
    await db.from("carddav_tokeny").update({ posledni_pouziti: new Date().toISOString() }).eq("id", t.id);
  }
  return t.profile_id as string;
}

// ── Kontakty ────────────────────────────────────────────────────────────────
type Foto = { jmeno: string; obec: string; zakazka: string; pozn: string; krok: string };
type Karta = { uid: string; vcard: string; etag: string; foto: Foto };

// ── Fotka kontaktu: bílá „karta“ s popisem, kterou iPhone ukáže u kontaktu (a při hovoru) ──
// Vykresluje se jen při stahování karet (multiget/GET); obsah plyne z údajů, které už jsou ve vCard,
// takže etag (z textu vCard) se změní vždy, když by se změnila i fotka.
let pisma: Promise<{ b: Uint8Array; r: Uint8Array }> | null = null;
const PISMO = "https://cdn.jsdelivr.net/gh/googlefonts/roboto@main/src/hinted/";
function nactiPisma() {
  if (!pisma) {
    pisma = Promise.all(["Roboto-Bold.ttf", "Roboto-Regular.ttf"].map(async (f) => {
      const r = await fetch(PISMO + f);
      if (!r.ok) throw new Error("písmo " + f + " " + r.status);
      return new Uint8Array(await r.arrayBuffer());
    })).then(([b, r]) => ({ b, r }));
    pisma.catch(() => { pisma = null; });
  }
  return pisma;
}
const fotoCache = new Map<string, string>();
async function fotka(f: Foto): Promise<string | null> {
  const klic = JSON.stringify(f);
  const hotova = fotoCache.get(klic);
  if (hotova) return hotova;
  try {
    const { Image, TextLayout } = await import("https://deno.land/x/imagescript@1.3.0/mod.ts");
    const { b, r } = await nactiPisma();
    const S = 640, W = 470; // čtverec; text drží uprostřed, aby ho neořízl kruh
    const img = new Image(S, S).fill(0xffffffff);
    const bloky: { t: string; font: Uint8Array; vel: number; barva: number; mez: number }[] = [
      { t: f.jmeno, font: b, vel: 50, barva: 0x111827ff, mez: 6 },
      { t: f.obec, font: r, vel: 34, barva: 0x6b7280ff, mez: 18 },
      { t: f.zakazka, font: b, vel: 30, barva: 0x1d4ed8ff, mez: 22 },
      { t: f.pozn, font: r, vel: 32, barva: 0x111827ff, mez: 14 },
      { t: f.krok ? "Další krok: " + f.krok : "", font: r, vel: 28, barva: 0xb45309ff, mez: 0 },
    ].filter((x) => x.t);
    const obr = await Promise.all(bloky.map(async (x) => ({ ...x, i: await Image.renderText(x.font, x.vel, x.t, x.barva, new TextLayout({ maxWidth: W, wrapStyle: "word", horizontalAlign: "middle" })) })));
    // Moc dlouhé bloky ořízni na výšku, ať se vše vejde
    for (const o of obr) if (o.i.height > o.vel * 4.2) o.i = o.i.crop(0, 0, o.i.width, Math.round(o.vel * 4.2));
    const vyska = obr.reduce((s, o) => s + o.i.height + o.mez, 0);
    let y = Math.max(40, Math.round((S - vyska) / 2));
    for (const o of obr) {
      if (y + o.i.height > S - 30) break;
      img.composite(o.i, Math.round((S - o.i.width) / 2), y);
      y += o.i.height + o.mez;
    }
    const jpg = await img.encodeJPEG(82);
    let bin = "";
    for (let i = 0; i < jpg.length; i += 0x8000) bin += String.fromCharCode(...jpg.subarray(i, i + 0x8000));
    const b64 = btoa(bin);
    if (fotoCache.size > 500) fotoCache.clear();
    fotoCache.set(klic, b64);
    return b64;
  } catch (e) {
    console.error("fotka", (e as Error).message);
    return null;
  }
}
// vCard s fotkou (řádek PHOTO zalomený po 74 znacích podle vCard 3.0)
async function sFotkou(k: Karta) {
  const b64 = await fotka(k.foto);
  if (!b64) return k.vcard;
  const radek = "PHOTO;ENCODING=b;TYPE=JPEG:" + b64;
  const kusy: string[] = [];
  for (let i = 0; i < radek.length; i += 74) kusy.push((i ? " " : "") + radek.slice(i, i + 74));
  return k.vcard.replace("END:VCARD\r\n", kusy.join("\r\n") + "\r\nEND:VCARD\r\n");
}

async function karty(): Promise<Karta[]> {
  const [{ data: cust }, { data: zak }, { data: pozn }] = await Promise.all([
    db.from("customers").select("id, name, company, phone, email, address, archived"),
    db.from("zakazky_prubeh").select("id, nazev, customer_id, typ, faze, stav, dalsi_krok, dalsi_krok_termin, dalsi_krok_kdo, vlastnik_obchod, misto_kontakt, misto_telefon, misto_adresa, updated_at, created_at").order("updated_at", { ascending: false }),
    db.from("zakazky_poznamky").select("prubeh_id, kdo, text, system, created_at, datum").order("created_at", { ascending: false }).limit(3000),
  ]);
  type Z = { id: number; nazev: string | null; customer_id: number | null; typ: string | null; faze: string | null; stav: string | null; dalsi_krok: string | null; dalsi_krok_termin: string | null; dalsi_krok_kdo: string | null; vlastnik_obchod: string | null; misto_kontakt: string | null; misto_telefon: string | null; misto_adresa: string | null; updated_at: string | null; created_at: string };
  type P = { prubeh_id: number; kdo: string | null; text: string | null; system: boolean | null; created_at: string; datum: string | null };
  const zakazky = (zak || []) as Z[];
  const poznamky = (pozn || []) as P[];
  const poznZak = new Map<number, P[]>();
  for (const p of poznamky) if (String(p.text || "").trim()) poznZak.set(p.prubeh_id, [...(poznZak.get(p.prubeh_id) || []), p]);

  const out: Karta[] = [];
  const pridej = async (uid: string, jmeno: string, firma: string | null, tel: string[], email: string | null, adresa: string | null, moje: Z[], archiv: boolean) => {
    if (!tel.length || !jmeno.trim()) return;
    const otevrene = moje.filter((z) => z.stav === "otevrena");
    const hlavni = otevrene[0] || moje[0] || null;
    const vsePozn = moje.flatMap((z) => (poznZak.get(z.id) || []).map((p) => ({ ...p, zakazka: z })))
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    const lidske = vsePozn.filter((p) => !p.system);
    const posledni = lidske[0] || null;

    // Krátký text vedle jména — to uvidíš při zvonění
    const typFaze = hlavni ? [hlavni.typ, hlavni.stav === "otevrena" ? FAZE[hlavni.faze || ""] : STAV[hlavni.stav || ""] || hlavni.stav].filter(Boolean).join(" ") : "";
    // Poslední ruční poznámka i s datem; bez ní další krok (ne výchozí „Kontakt a adresa zapsané“), jinak typ a fáze.
    const krok = hlavni?.dalsi_krok && !/^kontakt a adresa zapsan/i.test(hlavni.dalsi_krok.trim()) ? hlavni.dalsi_krok : "";
    const kratce = posledni
      ? `${datumCz(posledni.datum || posledni.created_at)} ${zkrat(String(posledni.text).replace(/\s+/g, " ").trim(), 34)}`
      : krok ? zkrat(krok, 38) : typFaze;
    const mistoInstalace = moje.map((z) => z.misto_adresa).find((a) => a && a.trim() && !stejnaAdresa(a, adresa)) || null;
    const odkud = obec(adresa) || obec(mistoInstalace);
    const zobrazene = [`${jmeno.trim()}${odkud ? ` (${odkud})` : ""}`, kratce].filter(Boolean).join(" · ");

    const radky: string[] = [];
    for (const z of moje.slice(0, 4)) {
      radky.push(`${z.nazev || "Zakázka"} — ${[z.typ, z.stav === "otevrena" ? FAZE[z.faze || ""] || z.faze : STAV[z.stav || ""] || z.stav].filter(Boolean).join(", ")}${z.vlastnik_obchod ? ` (${z.vlastnik_obchod})` : ""}`);
      if (z.stav === "otevrena" && z.dalsi_krok) radky.push(`  Další krok: ${z.dalsi_krok}${z.dalsi_krok_termin ? ` do ${datumCz(z.dalsi_krok_termin)}` : ""}${z.dalsi_krok_kdo ? ` · ${z.dalsi_krok_kdo}` : ""}`);
    }
    const poznVypis = (lidske.length ? lidske : vsePozn).slice(0, 4);
    if (poznVypis.length) {
      radky.push("", "Poslední poznámky:");
      for (const p of poznVypis) radky.push(`${datumCz(p.datum || p.created_at)} ${p.kdo || ""}: ${String(p.text).replace(/\s+/g, " ").trim().slice(0, 300)}`);
    }
    radky.push("", "Z aplikace ProudOS — změny dělej v aplikaci, tady se přepíšou.");

    const titul = [hlavni?.typ, hlavni ? (hlavni.stav === "otevrena" ? FAZE[hlavni.faze || ""] : STAV[hlavni.stav || ""]) : "", hlavni?.vlastnik_obchod, archiv ? "archiv" : ""].filter(Boolean).join(" · ");
    const v = [
      "BEGIN:VCARD", "VERSION:3.0", "PRODID:-//ProudOS//Kontakty//CS",
      `UID:${uid}`,
      `FN:${vc(zobrazene)}`,
      `N:;${vc(zobrazene)};;;`,
      `ORG:${vc(firma || "ProudOS")}`,
      titul ? `TITLE:${vc(titul)}` : "",
      ...tel.map((t, i) => `TEL;TYPE=${i === 0 ? "CELL,VOICE,pref" : "VOICE"}:${t}`),
      email ? `EMAIL;TYPE=INTERNET:${vc(email)}` : "",
      adresa ? `ADR;TYPE=HOME:;;${vc(adresa)};;;;` : "",
      mistoInstalace ? `item1.ADR:;;${vc(mistoInstalace)};;;;` : "",
      mistoInstalace ? "item1.X-ABLabel:Místo instalace" : "",
      `NOTE:${vc(radky.join("\n"))}`,
      hlavni ? `URL:https://moje-firma.vercel.app/?otevrit=prubeh:${hlavni.id}` : "",
      "CATEGORIES:ProudOS",
      "END:VCARD",
    ].filter(Boolean).join("\r\n") + "\r\n";
    out.push({ uid, vcard: v, etag: `"${(await sha256(VERZE + v)).slice(0, 24)}"`, foto: {
      jmeno: jmeno.trim(), obec: odkud, zakazka: typFaze,
      pozn: posledni ? `${datumCz(posledni.datum || posledni.created_at)} ${zkrat(String(posledni.text).replace(/\s+/g, " ").trim(), 120)}` : "",
      krok: hlavni?.stav === "otevrena" && krok ? zkrat(krok, 70) : "",
    } });
  };

  const podleZak = new Map<number, Z[]>();
  for (const z of zakazky) if (z.customer_id) podleZak.set(z.customer_id, [...(podleZak.get(z.customer_id) || []), z]);
  const pouzite = new Set<string>();
  for (const c of (cust || []) as { id: number; name: string | null; company: string | null; phone: string | null; email: string | null; address: string | null; archived: boolean | null }[]) {
    const moje = podleZak.get(c.id) || [];
    const tel = [...new Set([...telefony(c.phone), ...moje.filter((z) => !z.misto_kontakt || z.misto_kontakt === c.name).flatMap((z) => telefony(z.misto_telefon))])];
    tel.forEach((t) => pouzite.add(t));
    await pridej(`proudos-c${c.id}`, c.name || c.company || "", c.company && c.name ? c.company : null, tel, c.email, c.address, moje, !!c.archived);
  }
  // Kontaktní osoby na místě (jiné než zákazník) a zakázky bez zákazníka
  for (const z of zakazky) {
    const tel = telefony(z.misto_telefon).filter((t) => !pouzite.has(t));
    if (!tel.length) continue;
    tel.forEach((t) => pouzite.add(t));
    const jmeno = z.misto_kontakt || z.nazev || "Kontakt";
    await pridej(`proudos-z${z.id}`, jmeno, z.nazev && z.nazev !== jmeno ? z.nazev : null, tel, null, z.misto_adresa, [z], false);
  }
  return out;
}

// ── CardDAV odpovědi ────────────────────────────────────────────────────────
const NS = `xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav" xmlns:cs="http://calendarserver.org/ns/"`;
const multistatus = (odpovedi: string[]) => new Response(`<?xml version="1.0" encoding="utf-8"?>\n<d:multistatus ${NS}>${odpovedi.join("")}</d:multistatus>`,
  { status: 207, headers: { "Content-Type": "application/xml; charset=utf-8", DAV: "1, 3, addressbook" } });
const resp = (href: string, props: string) => `<d:response><d:href>${xml(href)}</d:href><d:propstat><d:prop>${props}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
const principalProps = `<d:current-user-principal><d:href>${BASE}/p/</d:href></d:current-user-principal><d:principal-URL><d:href>${BASE}/p/</d:href></d:principal-URL><card:addressbook-home-set><d:href>${BASE}/ab/</d:href></card:addressbook-home-set><d:displayname>ProudOS</d:displayname>`;
const jenCteni = `<d:current-user-privilege-set><d:privilege><d:read/></d:privilege><d:privilege><d:read-current-user-privilege-set/></d:privilege></d:current-user-privilege-set>`;
const knihaProps = (ctag: string) => `<d:resourcetype><d:collection/><card:addressbook/></d:resourcetype><d:displayname>ProudOS – zákazníci</d:displayname><cs:getctag>${ctag}</cs:getctag><d:getetag>"${ctag}"</d:getetag><d:supported-report-set><d:supported-report><d:report><card:addressbook-multiget/></d:report></d:supported-report><d:supported-report><d:report><card:addressbook-query/></d:report></d:supported-report></d:supported-report-set>${jenCteni}<d:current-user-principal><d:href>${BASE}/p/</d:href></d:current-user-principal>`;
const kartaProps = (k: Karta, data?: string) => `<d:getetag>${xml(k.etag)}</d:getetag><d:getcontenttype>text/vcard; charset=utf-8</d:getcontenttype><d:resourcetype/>${jenCteni}${data ? `<card:address-data>${xml(data)}</card:address-data>` : ""}`;

async function carddav(req: Request, rel: string) {
  const m = req.method.toUpperCase();
  if (m === "PUT" || m === "DELETE" || m === "MKCOL" || m === "PROPPATCH" || m === "MOVE" || m === "COPY") {
    return new Response("Kontakty z ProudOS jsou jen pro čtení — upravuj je v aplikaci.", { status: 403 });
  }
  const hloubka = req.headers.get("depth") || "0";
  console.log(m, rel, "depth", hloubka, req.headers.get("user-agent") || "");
  const vse = rel.startsWith("/ab/kontakty") ? await karty() : [];
  const ctag = rel.startsWith("/ab/") ? (await sha256(VERZE + vse.map((k) => k.etag).join(""))).slice(0, 24) : "";

  if (m === "GET" || m === "HEAD") {
    const uid = rel.match(/^\/ab\/kontakty\/([\w-]+)\.vcf$/)?.[1];
    const k = vse.find((x) => x.uid === uid);
    if (!k) return new Response("Nenalezeno", { status: 404 });
    return new Response(m === "HEAD" ? null : await sFotkou(k), { headers: { "Content-Type": "text/vcard; charset=utf-8", ETag: k.etag } });
  }

  if (m === "PROPFIND") {
    if (rel === "" || rel === "/" || rel === "/p/" || rel === "/p" || rel.startsWith("/.well-known")) {
      return multistatus([resp(rel.startsWith("/p") ? `${BASE}/p/` : `${BASE}/`, `<d:resourcetype><d:collection/>${rel.startsWith("/p") ? "<d:principal/>" : ""}</d:resourcetype>${principalProps}`)]);
    }
    if (rel === "/ab/" || rel === "/ab") {
      const o = [resp(`${BASE}/ab/`, `<d:resourcetype><d:collection/></d:resourcetype><d:displayname>Adresáře</d:displayname><d:current-user-principal><d:href>${BASE}/p/</d:href></d:current-user-principal>`)];
      if (hloubka !== "0") {
        const kk = await karty();
        o.push(resp(KNIHA, knihaProps((await sha256(VERZE + kk.map((k) => k.etag).join(""))).slice(0, 24))));
      }
      return multistatus(o);
    }
    if (rel === "/ab/kontakty/" || rel === "/ab/kontakty") {
      const o = [resp(KNIHA, knihaProps(ctag))];
      if (hloubka !== "0") for (const k of vse) o.push(resp(`${KNIHA}${k.uid}.vcf`, kartaProps(k)));
      return multistatus(o);
    }
    const uid = rel.match(/^\/ab\/kontakty\/([\w-]+)\.vcf$/)?.[1];
    const k = vse.find((x) => x.uid === uid);
    if (k) return multistatus([resp(`${KNIHA}${k.uid}.vcf`, kartaProps(k))]);
    return new Response("Nenalezeno", { status: 404 });
  }

  if (m === "REPORT") {
    const telo = await req.text();
    console.log("REPORT", telo.slice(0, 600).replace(/\s+/g, " "));
    if (/addressbook-multiget/i.test(telo)) {
      // iPhone píše href i s atributy (<A:href xmlns:A="DAV:">) a někdy jako celou adresu; odpovídáme stejným zápisem.
      const hrefy = [...telo.matchAll(/<(?:[\w-]+:)?href(?:\s[^>]*)?>([^<]+)<\/(?:[\w-]+:)?href>/gi)].map((x) => x[1].trim());
      const o: string[] = [];
      for (const h of hrefy) {
        let cesta = h;
        try { cesta = decodeURIComponent(h); } catch { /* nech jak je */ }
        const uid = cesta.match(/([\w-]+)\.vcf$/)?.[1];
        const k = vse.find((x) => x.uid === uid);
        o.push(k ? resp(h, kartaProps(k, await sFotkou(k))) : `<d:response><d:href>${xml(h)}</d:href><d:status>HTTP/1.1 404 Not Found</d:status></d:response>`);
      }
      console.log("multiget", hrefy.length, "nalezeno", o.filter((x) => x.includes("200 OK")).length);
      return multistatus(o);
    }
    if (/addressbook-query/i.test(telo)) { const o: string[] = []; for (const k of vse) o.push(resp(`${KNIHA}${k.uid}.vcf`, kartaProps(k, await sFotkou(k)))); return multistatus(o); }
    return new Response("Nepodporováno", { status: 501 });
  }

  return new Response("Nepodporováno", { status: 405 });
}

// ── Profil pro iPhone ───────────────────────────────────────────────────────
function mobileconfig(token: string, kdo: string) {
  const u1 = crypto.randomUUID().toUpperCase(), u2 = crypto.randomUUID().toUpperCase();
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>CardDAVAccountDescription</key><string>ProudOS – zákazníci</string>
      <key>CardDAVHostName</key><string>${HOST}</string>
      <key>CardDAVPort</key><integer>443</integer>
      <key>CardDAVPrincipalURL</key><string>https://${HOST}${BASE}/p/</string>
      <key>CardDAVUseSSL</key><true/>
      <key>CardDAVUsername</key><string>proudos</string>
      <key>CardDAVPassword</key><string>${xml(token)}</string>
      <key>PayloadType</key><string>com.apple.carddav.account</string>
      <key>PayloadIdentifier</key><string>cz.proudos.kontakty.carddav</string>
      <key>PayloadUUID</key><string>${u1}</string>
      <key>PayloadVersion</key><integer>1</integer>
      <key>PayloadDisplayName</key><string>Kontakty zákazníků</string>
    </dict>
  </array>
  <key>PayloadDisplayName</key><string>ProudOS – kontakty zákazníků</string>
  <key>PayloadDescription</key><string>Přidá do Kontaktů účet ProudOS se zákazníky (jen pro čtení) pro ${xml(kdo)}. Při hovoru uvidíš jméno a co se naposledy řešilo.</string>
  <key>PayloadOrganization</key><string>ProudOS</string>
  <key>PayloadIdentifier</key><string>cz.proudos.kontakty</string>
  <key>PayloadType</key><string>Configuration</string>
  <key>PayloadUUID</key><string>${u2}</string>
  <key>PayloadVersion</key><integer>1</integer>
</dict>
</plist>
`;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const i = url.pathname.indexOf("kontakty-carddav");
  const rel = i >= 0 ? url.pathname.slice(i + "kontakty-carddav".length) : url.pathname;
  const m = req.method.toUpperCase();

  if (m === "OPTIONS") {
    return new Response(null, { headers: { ...CORS, DAV: "1, 3, addressbook", Allow: "OPTIONS, GET, HEAD, PROPFIND, REPORT, POST" } });
  }

  try {
    // Stažení profilu jednorázovým odkazem
    if (m === "GET" && rel.startsWith("/profil")) {
      const k = url.searchParams.get("k") || "";
      if (k.length < 16) return new Response("Neplatný odkaz.", { status: 400 });
      const { data: t } = await db.from("carddav_tokeny").select("id, profile_id, stazeni_token, stazeni_do").eq("stazeni_kod_hash", await sha256(k)).eq("zruseno", false).maybeSingle();
      if (!t?.stazeni_token || !t.stazeni_do || Date.parse(t.stazeni_do) < Date.now()) {
        return new Response("Odkaz vypršel nebo už byl použitý. Vytvoř nový v ProudOS (Hlášení → Automatizace).", { status: 410, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
      // Odkaz jde použít opakovaně až do vypršení: iPhone ho při naskenování QR / povolení stažení
      // načítá víckrát (náhled + stažení), jednorázový odkaz se tím „spotřeboval“ dřív, než se profil stáhl.
      const { data: p } = await db.from("profiles").select("name").eq("id", t.profile_id).maybeSingle();
      return new Response(mobileconfig(t.stazeni_token, p?.name || ""), {
        headers: { "Content-Type": "application/x-apple-aspen-config", "Content-Disposition": 'attachment; filename="ProudOS-kontakty.mobileconfig"', "Cache-Control": "no-store" },
      });
    }

    // Ukázka fotky s vymyšlenými údaji (bez přihlášení, žádná data zákazníků)
    if (m === "GET" && rel.startsWith("/ukazka-foto")) {
      const b64 = await fotka({ jmeno: "Jan Novák", obec: "Olomouc", zakazka: "FVE nabídka", pozn: "6. 12. Chce baterii 10 kWh, rozhodne se do Vánoc, volat po 15. hodině", krok: "Poslat upravenou nabídku" });
      if (!b64) return new Response("Fotku se nepodařilo vykreslit", { status: 500 });
      return new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
    }

    // Správa z aplikace
    if (m === "POST") {
      const admin = await adminZJwt(req);
      if (!admin) return json({ chyba: "Jen pro přihlášeného admina." }, 401);
      const body = await req.json().catch(() => ({}));
      await db.from("carddav_tokeny").update({ stazeni_token: null, stazeni_kod_hash: null }).lt("stazeni_do", new Date().toISOString());
      if (body.akce === "stav") {
        const { data } = await db.from("carddav_tokeny").select("created_at, posledni_pouziti").eq("profile_id", admin.id).eq("zruseno", false).order("created_at", { ascending: false }).limit(1);
        return json({ ok: true, aktivni: data?.[0] || null, pocet: (await karty()).length });
      }
      if (body.akce === "novy") {
        await db.from("carddav_tokeny").update({ zruseno: true }).eq("profile_id", admin.id).eq("zruseno", false);
        const token = nahodne(32), kod = nahodne(24);
        const { error } = await db.from("carddav_tokeny").insert({
          profile_id: admin.id, token_hash: await sha256(token),
          stazeni_kod_hash: await sha256(kod), stazeni_token: token, stazeni_do: new Date(Date.now() + 15 * 60_000).toISOString(),
        });
        if (error) return json({ chyba: error.message }, 500);
        return json({ ok: true, odkaz: `https://${HOST}${BASE}/profil?k=${kod}`, plati_min: 15 });
      }
      if (body.akce === "zrusit") {
        await db.from("carddav_tokeny").update({ zruseno: true, stazeni_token: null, stazeni_kod_hash: null }).eq("profile_id", admin.id).eq("zruseno", false);
        return json({ ok: true });
      }
      return json({ chyba: "Neznámá akce." }, 400);
    }

    // CardDAV
    const profil = await profilZBasic(req);
    if (!profil) return new Response("Přihlášení vyžadováno", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="ProudOS"' } });
    return await carddav(req, rel);
  } catch (e) {
    console.error(e);
    return new Response("Chyba serveru: " + (e as Error).message, { status: 500 });
  }
});
