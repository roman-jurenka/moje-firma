// ─── OneDrive Integration — OAuth2 PKCE + Microsoft Graph API ────────────────
// Osobní Microsoft účet (consumers tenant)
// Přihlášení drží server (supabase/functions/onedrive-auth), tady jen Graph API.

import { supabase } from "./supabase.js";

const GRAPH = "https://graph.microsoft.com/v1.0";
const FOLDER_ROOT = "FirmaCRM";

// Sdílený firemní účet — všichni zaměstnanci používají stejné připojení
// (uložené v Supabase), místo aby se každý přihlašoval zvlášť.
const SETTINGS_TABLE = "app_settings";
const SHARED_KEY = "onedrive_shared";

// ─── Token storage ────────────────────────────────────────────────────────────
const LS = {
  set: (k, v) => localStorage.setItem("od_" + k, JSON.stringify(v)),
  get: (k) => { try { return JSON.parse(localStorage.getItem("od_" + k)); } catch { return null; } },
  del: (k) => localStorage.removeItem("od_" + k),
};

export function isConnected() {
  return !!LS.get("access_token") && !!LS.get("user_name");
}

export function getUser() {
  return { name: LS.get("user_name"), email: LS.get("user_email") };
}

// ─── PŘIHLÁŠENÍ PŘES SERVER (Supabase funkce onedrive-auth) ──────────────────
// Dřív se appka přihlašovala přímo z prohlížeče. Microsoft takové aplikaci
// (SPA) dává refresh token platný jen 24 hodin, proto se OneDrive pořád
// odpojoval. Teď token drží server: prohlížeč si od něj jen bere krátký
// access token. Připojuje administrátor jednou, ostatní ho sdílejí.
const FUNKCE = "onedrive-auth";

async function zavolat(body) {
  const { data, error } = await supabase.functions.invoke(FUNKCE, { body });
  if (error) {
    let zprava = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) zprava = j.error; } catch { /* necháme původní */ }
    throw new Error(zprava);
  }
  return data;
}

export async function login() {
  try {
    const { url } = await zavolat({ action: "start", navrat: window.location.origin + "/" });
    window.location.href = url;
  } catch (e) {
    alert("OneDrive se nepodařilo začít připojovat: " + e.message);
  }
}

// Návrat ze serveru: ?onedrive=ok | chyba-… | zruseno
export async function handleOAuthCallback() {
  const params = new URLSearchParams(window.location.search);
  const vysledek = params.get("onedrive");
  if (!vysledek) return false;
  params.delete("onedrive");
  const zbytek = params.toString();
  window.history.replaceState({}, "", window.location.pathname + (zbytek ? "?" + zbytek : ""));
  if (vysledek !== "ok") { console.warn("OneDrive připojení:", vysledek); return false; }
  logout();
  return connectSharedAccount();
}

// ─── LOGOUT (jen v tomto prohlížeči — firemní připojení na serveru zůstává) ──
export function logout() {
  ["access_token", "refresh_token", "token_expires", "user_name", "user_email", "shared_mode"].forEach(k => LS.del(k));
}

// Info o firemním účtu (jméno, e-mail; tokeny v app_settings nejsou)
export async function getSharedAccountInfo() {
  const { data } = await supabase.from(SETTINGS_TABLE).select("value").eq("key", SHARED_KEY).maybeSingle();
  return data?.value || null;
}

// Načte firemní připojení ze serveru do tohoto prohlížeče.
export async function connectSharedAccount() {
  if (isConnected()) return true;
  try {
    await getValidToken(true);
    return isConnected();
  } catch (e) {
    console.warn("OneDrive není připojený:", e.message);
    return false;
  }
}

// ─── ACCESS TOKEN ze serveru ─────────────────────────────────────────────────
let probihajici = null;
async function getValidToken(vynutit = false) {
  const expires = LS.get("token_expires") || 0;
  if (!vynutit && LS.get("access_token") && Date.now() < expires - 60000) return LS.get("access_token");
  if (!probihajici) {
    probihajici = zavolat({ action: "token" }).finally(() => { probihajici = null; });
  }
  let data;
  try {
    data = await probihajici;
  } catch (e) {
    logout();
    throw e;
  }
  LS.set("access_token", data.access_token);
  LS.set("token_expires", new Date(data.expires_at).getTime());
  LS.set("user_name", data.user_name || "OneDrive");
  LS.set("user_email", data.user_email || "");
  LS.set("shared_mode", true);
  return data.access_token;
}

// ─── GRAPH API helpers ────────────────────────────────────────────────────────
async function graphGet(path) {
  const token = await getValidToken();
  const res = await fetch(GRAPH + path, { headers: { Authorization: "Bearer " + token } });
  if (!res.ok) throw new Error(`Graph GET ${path} → ${res.status}`);
  return res.json();
}

async function graphPut(path, body, contentType = "application/octet-stream") {
  const token = await getValidToken();
  const res = await fetch(GRAPH + path, {
    method: "PUT",
    headers: { Authorization: "Bearer " + token, "Content-Type": contentType },
    body,
  });
  if (!res.ok) { const e = await res.text(); throw new Error(`Graph PUT ${path} → ${res.status}: ${e}`); }
  return res.json();
}

async function graphPost(path, body) {
  const token = await getValidToken();
  const res = await fetch(GRAPH + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) { const e = await res.text(); throw new Error(`Graph POST ${path} → ${res.status}: ${e}`); }
  return res.json();
}

// ─── SLOŽKY ───────────────────────────────────────────────────────────────────
const zalozeneSlozky = new Set(); // v tomhle okně už založené — při nahrání celé složky se nezakládají znovu
async function ensureFolder(path) {
  // path = "FirmaCRM/Zakázky/Moje zakázka"
  if (zalozeneSlozky.has(path)) return;
  const parts = path.split("/");
  let current = "";
  for (const part of parts) {
    const parent = current ? `/me/drive/root:/${current}:/children` : "/me/drive/root/children";
    current = current ? `${current}/${part}` : part;
    try {
      await graphPost(parent, { name: part, folder: {}, "@microsoft.graph.conflictBehavior": "ignore" });
    } catch { /* složka už existuje */ }
  }
  // Každá složka zakázky má vždy i podsložku Dokumenty (nabídky, smlouvy, protokoly)
  const zak = path.match(/^FirmaCRM\/Zakázky\/[^/]+/);
  if (zak && !path.startsWith(`${zak[0]}/Dokumenty`)) {
    try {
      await graphPost(`/me/drive/root:/${zak[0]}:/children`, { name: "Dokumenty", folder: {}, "@microsoft.graph.conflictBehavior": "ignore" });
    } catch { /* složka už existuje */ }
  }
  zalozeneSlozky.add(path);
}

// Založí složku (i s nadřazenými) — u složky zakázky vznikne i podsložka Dokumenty.
export async function vytvoritSlozku(path) {
  await ensureFolder(path);
}

// ─── NAHRÁT SOUBOR NA ONEDRIVE ────────────────────────────────────────────────
// Vrátí { webUrl, itemId } — webUrl je odkaz na otevření v OneDrive (nemusí
// jít vždy použít přímo jako <img src>, viz getDirectDownloadUrl), itemId
// slouží k pozdějšímu načtení čerstvého přímého odkazu na obsah souboru.
// prejmenovat = když soubor se stejným názvem už existuje, OneDrive přidá číslo
// (např. „zpráva 1.pdf“) místo přepsání.
export async function uploadFile(folderPath, fileName, content, contentType = "application/octet-stream", { prejmenovat = false } = {}) {
  await ensureFolder(folderPath);
  const safeName = fileName.replace(/[/\\?%*:|"<>]/g, "_");
  const fullPath = `${folderPath}/${safeName}`;
  const result = await graphPut(`/me/drive/root:/${fullPath}:/content${prejmenovat ? "?@microsoft.graph.conflictBehavior=rename" : ""}`, content, contentType);

  // Vytvoř sharing link (na organizačních/firemních tenantech bývá anonymní
  // sdílení zakázané politikou — pak se použije autentizovaný webUrl, který
  // ale nejde přímo vykreslit jako <img src>; proto si necháváme i itemId).
  let webUrl = result.webUrl;
  try {
    const share = await graphPost(`/me/drive/items/${result.id}/createLink`, { type: "view", scope: "anonymous" });
    webUrl = share.link?.webUrl || result.webUrl;
  } catch { /* anonymní odkaz se nepovedlo vytvořit, použije se webUrl ze souboru */ }

  return { webUrl, itemId: result.id, name: result.name || safeName };
}

// Odkaz ke sdílení celé složky (např. fotky zakázky pro objednatele) —
// anonymní „jen prohlížení“, kde to tenant nedovolí, aspoň odkaz na složku.
// Vrací null, když složka neexistuje nebo OneDrive není připojený.
export async function odkazNaSlozku(folderPath) {
  try {
    const item = await graphGet(`/me/drive/root:/${folderPath}`);
    try {
      const share = await graphPost(`/me/drive/items/${item.id}/createLink`, { type: "view", scope: "anonymous" });
      return share.link?.webUrl || item.webUrl || null;
    } catch {
      return item.webUrl || null;
    }
  } catch {
    return null;
  }
}

// Obsah složky (soubory i podsložky). Neexistující složka → null.
export async function seznamSlozky(folderPath) {
  try {
    const res = await graphGet(`/me/drive/root:/${folderPath}:/children?$select=id,name,webUrl,size,lastModifiedDateTime,file,folder&$top=200`);
    return res.value || [];
  } catch (e) {
    if (/→ 404/.test(e.message)) return null;
    throw e;
  }
}

// Verze pro File objekt z input[type=file]
export async function uploadFileObject(folderPath, file, moznosti = {}) {
  const buffer = await file.arrayBuffer();
  return uploadFile(folderPath, file.name, buffer, file.type || "application/octet-stream", moznosti);
}

// ─── ČERSTVÝ PŘÍMÝ ODKAZ NA OBSAH SOUBORU ─────────────────────────────────────
// Na rozdíl od sdíleného webUrl funguje spolehlivě vždy (jde přes náš vlastní
// přihlášený přístup), ale platí jen dočasně — volej těsně před zobrazením.
export async function getDirectDownloadUrl(itemId) {
  if (!itemId) return null;
  try {
    const item = await graphGet(`/me/drive/items/${itemId}`);
    return item["@microsoft.graph.downloadUrl"] || null;
  } catch {
    return null;
  }
}

// ─── NÁHLEDY DOKUMENTŮ (PDF, Word, Excel…) ───────────────────────────────────
// Miniatura první stránky (OneDrive ji vyrobí i z PDF a Office souborů).
export async function getThumbnailUrl(itemId, velikost = "large") {
  if (!itemId) return null;
  try {
    const t = await graphGet(`/me/drive/items/${itemId}/thumbnails/0/${velikost}`);
    return t?.url || null;
  } catch {
    return null;
  }
}
// Adresa pro vložený prohlížeč (iframe) — listování, zoom, PDF i Office.
export async function getPreviewUrl(itemId) {
  if (!itemId) return null;
  try {
    const p = await graphPost(`/me/drive/items/${itemId}/preview`, {});
    return p?.getUrl || null;
  } catch {
    return null;
  }
}

// ─── CESTA KE SLOŽCE ZAKÁZKY ──────────────────────────────────────────────────
// zakazkaFolderPath("Novák Jan", "Fotky") → "FirmaCRM/Zakázky/Novák Jan/Fotky"
export function zakazkaFolderPath(nazevZakazky, podslozka) {
  const safe = (nazevZakazky || "Nezařazená zakázka").replace(/[\\/:*?"<>|]/g, "_").trim() || "Nezařazená zakázka";
  return `${FOLDER_ROOT}/Zakázky/${safe}/${podslozka}`;
}

// Přímý (stažitelný) odkaz na obrázek — pro <img src> náhledy
export function toDirectImageUrl(webUrl) {
  if (!webUrl) return webUrl;
  return webUrl + (webUrl.includes("?") ? "&" : "?") + "download=1";
}

// ─── ZÁLOHA DAT ZE SUPABASE ───────────────────────────────────────────────────
function toCSV(rows) {
  if (!rows || rows.length === 0) return "Žádná data\n";
  const keys = Object.keys(rows[0]);
  const escape = (v) => {
    if (v == null) return "";
    const s = String(v);
    return s.includes(",") || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.join(","), ...rows.map(r => keys.map(k => escape(r[k])).join(","))].join("\n");
}

// Vrací { folder, failed, succeeded } místo pouhé cesty ke složce — dřív se
// chyba jednotlivé tabulky jen tiše zalogovala do konzole a záloha se i tak
// nahlásila jako "100 % hotovo", takže nikdo netušil, že část dat na
// OneDrive ve skutečnosti nedorazila (audit appky, bod 8). Volající (viz
// OneDrivePanel.jsx) teď z výsledku pozná přesně, co se nepovedlo, místo
// falešného zeleného "hotovo".
export async function backupToOneDrive(supabase, onProgress, tablesOverride) {
  const date = new Date().toISOString().slice(0, 10);
  const folder = `${FOLDER_ROOT}/Zálohy/${date}`;

  const tables = tablesOverride || [
    "contracts", "employees", "attendance", "contract_cost_entries",
    "customers", "deals", "tasks", "invoices", "delivery_notes",
    "delivery_note_items", "products",
  ];

  onProgress?.("Připravuji zálohu...", 0);

  const failed = [];
  const succeeded = [];
  for (let i = 0; i < tables.length; i++) {
    const table = tables[i];
    onProgress?.(`Exportuji ${table}...`, Math.round((i / tables.length) * 90));
    try {
      // Plat a sazby zaměstnanců nejdou číst přímo z tabulky — jen přes funkci.
      const { data, error } = table === "employees"
        ? await supabase.rpc("get_employees_full")
        : await supabase.from(table).select("*");
      if (error) throw error;
      const csv = toCSV(data || []);
      const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }); // BOM pro Excel
      const buffer = await blob.arrayBuffer();
      await uploadFile(folder, `${table}.csv`, buffer, "text/csv");
      succeeded.push(table);
    } catch (e) {
      console.warn(`Záloha tabulky ${table} selhala:`, e.message);
      failed.push({ table, message: e.message });
    }
  }

  onProgress?.(failed.length === 0 ? "Záloha dokončena ✓" : `Záloha dokončena s chybami (${failed.length}/${tables.length})`, 100);
  return { folder, failed, succeeded };
}

// ─── PLÁNOVANÁ AUTOMATICKÁ ZÁLOHA ─────────────────────────────────────────────
// Appka nemá vlastní server/cron — zálohu proto spustí automaticky na pozadí
// první zaměstnanec, který ten den appku otevře (prakticky jistota, protože se
// appka používá denně kvůli docházce). Stav "poslední zálohy" se ukládá do
// Supabase (ne jen do localStorage), ať je vidět napříč všemi zařízeními a ať
// se záloha nespouští opakovaně, i když appku otevře víc lidí ve stejný den.
const BACKUP_STATUS_KEY = "onedrive_last_backup";
const BACKUP_LOCK_KEY = "onedrive_backup_lock";
const LOCK_TTL_MS = 10 * 60 * 1000; // 10 min — kdyby záloha spadla uprostřed, zámek po chvíli sám vyprší

export async function getLastBackupInfo(supabase) {
  const { data } = await supabase.from(SETTINGS_TABLE).select("value").eq("key", BACKUP_STATUS_KEY).maybeSingle();
  return data?.value || null;
}

// Zapíše stav poslední zálohy sdíleně (Supabase), ať ji vidí i ostatní
// zaměstnanci/zařízení — volá se jak po automatické, tak po ruční záloze
// (OneDrivePanel), aby se automatická záloha zbytečně nespouštěla znovu
// týž den jen proto, že už ji někdo pustil ručně.
export async function recordBackupStatus(supabase, result, auto = false) {
  const today = new Date().toISOString().slice(0, 10);
  await supabase.from(SETTINGS_TABLE).upsert({
    key: BACKUP_STATUS_KEY,
    value: { date: today, timestamp: new Date().toISOString(), folder: result.folder, succeeded: result.succeeded, failed: result.failed, auto },
    updated_at: new Date().toISOString(),
  });
}

// Volá se jednou při startu appky. Nic neudělá, pokud: OneDrive není
// nastavené / sdílený účet není platný, dnešní záloha už proběhla, nebo právě
// běží (zámek) v jiném prohlížeči. Běží potichu na pozadí — bez progress baru,
// bez alertů; případné selhání se jen zapíše do stavu zálohy pro OneDrivePanel.
export async function maybeAutoBackup(supabase) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const last = await getLastBackupInfo(supabase);
    if (last?.date === today) return; // dnes už proběhla (automaticky i ručně)

    const { data: lockRow } = await supabase.from(SETTINGS_TABLE).select("value").eq("key", BACKUP_LOCK_KEY).maybeSingle();
    const lockedAt = lockRow?.value?.startedAt ? new Date(lockRow.value.startedAt).getTime() : 0;
    if (lockedAt && Date.now() - lockedAt < LOCK_TTL_MS) return; // jiný prohlížeč právě zálohuje

    await supabase.from(SETTINGS_TABLE).upsert({ key: BACKUP_LOCK_KEY, value: { startedAt: new Date().toISOString() }, updated_at: new Date().toISOString() });

    const connected = isConnected() || await connectSharedAccount();
    if (!connected) return; // OneDrive vůbec nepřipojené — nemá smysl zkoušet

    const result = await backupToOneDrive(supabase);
    await recordBackupStatus(supabase, result, true);
  } catch (e) {
    console.warn("Automatická záloha OneDrive selhala:", e.message);
  }
}
