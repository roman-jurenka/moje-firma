import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { udajeZFotky } from './vymeraUdaje.js';
import { prenesUdaje } from './fotkaUdaje.js';

const sb = createClient('https://rbnqulgmywtvuryabzjc.supabase.co', 'sb_publishable_KIhJk4oqQKCguH1rVgC49g_M9P0lZfg', {
  auth: { persistSession: true, autoRefreshToken: true }
});
const CLAUDE_URL = 'https://claude.ai/new?q=' + encodeURIComponent('Eivo, inbox');
const PROJEKTY = ['Nacenění', 'Kilometry', 'SEFY', 'FVE servis', 'Web', 'FirmaCRM'];
const STAV = {
  'nový': ['Nový', 's-novy'], 'ke schválení': ['Ke schválení', 's-wait'], 'doplň info': ['Doplň info', 's-info'],
  'schváleno': ['Schváleno', 's-done'], 'vráceno': ['Vráceno', 's-wait'], 'zamítnuto': ['Zamítnuto', 's-gray'], 'hotovo': ['Hotovo', 's-done']
};
const OBLAST = { obchod: ['Obchod', '#1B4F9C', '#E3EDFB', 'Obchod'], realizace: ['Realizace', '#1E6B3A', '#E2F2E7', 'Realizace'], rozvoj: ['Rozvoj', '#6B3FA0', '#EEE6F8', 'Rozvoj'], osobni: ['Osobní', '#9A3A0A', '#FBE4D8', 'Osobní'] };
const DNY = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
const ymd = (d) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cas = (t) => { const d = new Date(t); const dnes = new Date().toDateString() === d.toDateString();
  return dnes ? d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }); };
const icon = {
  bolt: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  plus: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  list: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  cam: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h3l2-3h8l2 3h3v12H3z"/><circle cx="12" cy="13" r="4"/></svg>',
  mic: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  cal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  check: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg>',
  sun: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/></svg>',
  back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>'
};

const MAX_FOTEK = 50;
const st = { view: 'ted', jinde: [], odpoved: {}, dnes: { akce: [], ukoly: [] }, rozbal: {}, typ: 'pokyn', projekt: null, text: '', fotky: [], strecha: null, strechaZak: '', zakazky: null, filter: 'vse', rows: [], detail: null, busy: false, user: null,
  akce: [], ukolyTyden: [], tyden: 0, oblastF: 'vse', kdoF: 'vse', formAkce: null, ukoly: [], lide: [], ukolF: 'otevrene', formUkol: null };

function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

async function zmensit(file) {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    // zmenšením by zmizela výška letu, náklon, poloha a datum – přenesou se z originálu
    return await prenesUdaje(file, await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82)));
  } catch { return file; }
}

// ── Výměra střechy ── údaje z DJI fotky se musí přečíst z PŮVODNÍHO souboru, zmenšením zmizí.
// Stejné čtení jako v ProudOS (src/vymeraStrechy.js, sem se kopíruje jako vymeraUdaje.js).
const chceStrechu = () => st.fotky.length > 0 && (st.strecha ?? /(výměr|vymer|spočít|spočti|zaměř|změř)\S*\s+(\S+\s+)?střech/i.test(st.text));
function ukazStrechu() {
  const on = chceStrechu(); const b = app.querySelector('[data-a="strecha"]'); const d = document.getElementById('strechaBox');
  if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } if (d) d.style.display = on ? '' : 'none';
}
async function nactiZakazky() {
  const { data } = await sb.from('zakazky_prubeh').select('id, nazev').eq('stav', 'otevrena').order('nazev');
  st.zakazky = data || [];
}
async function zalozVymeru(inboxId, text) {
  // z víc fotek se bere ta nejvíc kolmo shora s uloženou výškou letu
  const f = [...st.fotky].sort((a, b) => (b.meta?.vyskaLetu ? 1 : 0) - (a.meta?.vyskaLetu ? 1 : 0) || (a.meta?.naklon ?? 0) - (b.meta?.naklon ?? 0))[0];
  const velka = await prekresli(f.puvodni, 2400, 0.82); const nahled = await prekresli(f.puvodni, 1280, 0.7);
  const cesta = `vymery/eiva/${crypto.randomUUID()}.jpg`;
  const up = await sb.storage.from('zakazky-fotky').upload(cesta, velka.blob, { contentType: 'image/jpeg' });
  if (up.error) return up.error;
  const { data, error } = await sb.from('vymery_strech').insert({ prubeh_id: Number(st.strechaZak) || null, eiva_inbox_id: inboxId, poznamka: text || null, fotka_cesta: cesta, nahled: nahled.base64,
    meta: { ...f.meta, sirka: velka.sirka, vyska: velka.vyska }, zadal: st.lide.find((l) => l.id === st.mojeId)?.name || null }).select('id').single();
  if (error) return error;
  return (await sb.from('eiva_inbox').update({ navrh_akce: { akce: 'vymera_strechy', vymera_id: data.id } }).eq('id', inboxId)).error;
}
async function prekresli(file, max, kvalita) {
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return { sirka: bmp.width, vyska: bmp.height, blob: await prenesUdaje(file, await new Promise((r) => c.toBlob(r, 'image/jpeg', kvalita))), base64: c.toDataURL('image/jpeg', kvalita).split(',')[1] };
}

async function nacti() {
  const { data, error } = await sb.from('eiva_inbox').select('*').order('vytvoreno', { ascending: false }).limit(150);
  if (error) { toast('Nepodařilo se načíst: ' + error.message); return; }
  st.rows = data || [];
}

function dnyTydne() {
  const d = new Date(); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + st.tyden * 7); // pondělí
  return Array.from({ length: 7 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return ymd(x); });
}
async function nactiKalendar() {
  const dny = dnyTydne(); const od = dny[0]; const doD = dny[6];
  const [{ data, error }, { data: uk }] = await Promise.all([
    sb.from('calendar_events').select('*').gte('date', od).lte('date', doD).order('date').order('cas_od', { nullsFirst: true }),
    sb.from('tasks').select('id,title,due,assigned_to,created_by,done,priority').gte('due', od).lte('due', doD + 'T23:59'),
  ]);
  if (error) return toast('Kalendář se nenačetl: ' + error.message);
  st.akce = data || [];
  st.ukolyTyden = uk || [];
}
const jaJmeno = () => st.lide.find((l) => l.id === st.mojeId)?.name || '';
async function nactiDnes() {
  const d = ymd(new Date()); const z = ymd(new Date(Date.now() + 86400000));
  const [{ data: ak }, { data: uk }] = await Promise.all([
    sb.from('calendar_events').select('*').gte('date', d).lte('date', z).order('date').order('cas_od', { nullsFirst: true }),
    sb.from('tasks').select('id,title,due,due_cas,assigned_to,created_by,done,priority,description').eq('done', false).order('due', { nullsFirst: false }),
  ]);
  st.dnes = { akce: ak || [], ukoly: uk || [] };
}
// Stejná akce pro víc lidí (stejný název, den a čas) = jedna karta se jmény.
function sloucit(akce) {
  const m = new Map();
  for (const a of akce) {
    const k = [a.date, a.cas_od || '', (a.title || '').trim().toLowerCase()].join('|');
    if (!m.has(k)) m.set(k, { ...a, lidi: [] });
    if (a.employee_name && !m.get(k).lidi.includes(a.employee_name)) m.get(k).lidi.push(a.employee_name);
  }
  return [...m.values()];
}
async function nactiUkoly() {
  const { data, error } = await sb.from('tasks').select('*').order('created_at', { ascending: false }).limit(300);
  if (error) return toast('Úkoly se nenačetly: ' + error.message);
  st.ukoly = data || [];
}
async function nactiLidi() {
  if (st.lide.length) return;
  const { data } = await sb.from('employees').select('id,name').or('archived.is.null,archived.eq.false').order('name');
  st.lide = data || [];
}
const NAZEV = { ted: 'Eiva', dnes: 'Můj den', zadat: 'Nový záznam', prehled: 'Historie', kalendar: 'Kalendář', ukoly: 'Úkoly' };

function render() {
  if (!st.user) return renderLogin();
  if (st.detail) return renderDetail();
  if (st.formAkce) return renderFormAkce();
  if (st.formUkol) return renderFormUkol();
  const nove = st.rows.filter((r) => r.stav === 'nový').length; const ceka = cekaNaMe().length + st.jinde.length;
  const vedlejsi = st.view === 'zadat' || st.view === 'dnes';
  const datum = new Date().toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'numeric' });
  const head = `<header><div class="hrow"><div class="brand">${vedlejsi ? `<button class="back" data-a="ted" aria-label="Zpět">${icon.back}</button>` : `<div class="logo" style="color:#14202E">${icon.bolt}</div>`}
    <div><h1>${NAZEV[st.view]}</h1><div class="sub">${esc(datum.charAt(0).toUpperCase() + datum.slice(1))}</div></div></div>
    ${st.view === 'prehled' ? `<a class="hbtn" style="display:flex;align-items:center;text-decoration:none" href="${CLAUDE_URL}" target="_blank" rel="noopener">Zpracovat hned${nove ? ` (${nove})` : ''}</a>` : ''}</div></header>`;
  const nb = (v, ic, l, n = 0) => `<button class="${st.view === v || (v === 'ted' && vedlejsi) ? 'on' : ''}" data-a="${v}">${ic}${l}${n ? `<i class="odznak">${n}</i>` : ''}</button>`;
  const nav = `<nav class="n4">${nb('ted', icon.bolt, 'Teď', ceka)}${nb('kalendar', icon.cal, 'Kalendář')}${nb('ukoly', icon.check, 'Úkoly')}${nb('prehled', icon.list, 'Historie')}</nav>`;
  const telo = { ted: tedHtml, dnes: dnesHtml, zadat: zadatHtml, prehled: prehledHtml, kalendar: kalendarHtml, ukoly: ukolyHtml }[st.view]();
  app.innerHTML = head + telo + nav;
  const ta = document.getElementById('text');
  if (ta) ta.addEventListener('input', (e) => { st.text = e.target.value; ukazStrechu(); });
}

// ── Hlavní obrazovka: nadiktovat a vyřídit, co čeká na mě ──
const cekaNaMe = () => st.rows.filter((r) => (r.stav === 'ke schválení' || r.stav === 'doplň info') && (!r.vytvoril || r.vytvoril === st.user.id));
const PROUDOS = 'https://moje-firma.vercel.app/?otevrit=prubeh:';
// Co čeká na rozhodnutí v ProudOS, ať je všechno na jednom místě
async function nactiJinde() {
  const [v, p] = await Promise.all([
    sb.from('vymery_strech').select('id, prubeh_id, nazev, stav, vysledek, zakazky_prubeh(nazev)').eq('stav', 'ke_kontrole').not('prubeh_id', 'is', null),
    sb.from('zakazky_pripominky').select('id, prubeh_id, pozadavek, zakazky_prubeh(nazev)').eq('stav', 'ke_schvaleni'),
  ]);
  st.jinde = [
    ...(v.data || []).map((x) => ({ id: 'v' + x.id, prubeh: x.prubeh_id, co: 'Zkontroluj střechu', text: `${x.zakazky_prubeh?.nazev || x.nazev}${x.vysledek ? `, ${x.vysledek.panelu} panelů` : ''}` })),
    ...(p.data || []).map((x) => ({ id: 'p' + x.id, prubeh: x.prubeh_id, co: 'Schval změnu u zakázky', text: `${x.zakazky_prubeh?.nazev || ''}: ${x.pozadavek}` })),
  ];
}
function tedHtml() {
  const ja = jaJmeno(); const dnes = ymd(new Date()); const ted = new Date().toTimeString().slice(0, 5);
  const ceka = cekaNaMe(); const n = ceka.length + st.jinde.length;
  const polozka = (r) => { const otazka = r.stav === 'doplň info';
    return `<div class="vyrid"><button class="vy-text" data-id="${r.id}"><b>${esc(String(r.obsah).split('\n')[0].slice(0, 90))}</b>
      <span>${esc(r.odpoved_eivy || r.navrh_akce?.popis || '')}</span></button>
      ${otazka ? `<div class="vy-odp"><input type="text" data-odp="${r.id}" value="${esc(st.odpoved[r.id] || '')}" aria-label="Odpověď Eivě" placeholder="Odpověz Eivě"><button class="ok" data-rychle="doplnit" data-rid="${r.id}">Odeslat</button></div>`
        : `<div class="vy-tl"><button class="ok" data-rychle="schvalit" data-rid="${r.id}">Schválit</button><button class="sec" data-id="${r.id}">Upravit</button></div>`}</div>`; };
  const moje = sloucit(st.dnes.akce.filter((a) => a.date === dnes)).filter((g) => g.lidi.includes(ja) || !g.lidi.length);
  const dalsi = moje.filter((a) => a.cas_od && (a.cas_do ? a.cas_do.slice(0, 5) > ted : a.cas_od.slice(0, 5) >= ted)).sort((a, b) => a.cas_od.localeCompare(b.cas_od))[0];
  const ukoly = st.dnes.ukoly.filter((u) => u.assigned_to === ja && u.due && u.due.slice(0, 10) <= dnes);
  const pozde = ukoly.filter((u) => u.due.slice(0, 10) < dnes).length;
  return `<main class="ted">
    <button class="mluv" data-a="nadiktovat">${icon.mic.replace(/width="\d+" height="\d+"/, 'width="34" height="34"')}<span>Nadiktovat</span></button>
    <div class="two"><label class="sec lab">${icon.cam} Fotky<input type="file" accept="image/*" id="foto" multiple hidden></label><button class="sec" data-a="zadat">Napsat</button></div>
    <section><h2>Čeká na tebe${n ? ` <em>${n}</em>` : ''}</h2>
      ${n ? ceka.map(polozka).join('') + st.jinde.map((x) => `<a class="vyrid odkaz" href="${PROUDOS}${x.prubeh}" target="_blank" rel="noopener"><b>${esc(x.co)}</b><span>${esc(x.text)}</span><small>Otevřít v ProudOS</small></a>`).join('') : '<div class="klid">Nic. Všechno je vyřízené.</div>'}</section>
    <section><h2>Dnes</h2><button class="dnes-r" data-a="dnes"><b>${dalsi ? dalsi.cas_od.slice(0, 5) : 'Volno'}</b><span>${dalsi ? esc(dalsi.title) : 'V kalendáři už dnes nic není'}${dalsi?.address ? `<small>${esc(dalsi.address)}</small>` : ''}</span></button>
      <button class="dnes-r" data-a="ukoly"><b class="${pozde ? 'late' : ''}">${ukoly.length}</b><span>${ukoly.length === 1 ? 'úkol na dnes' : ukoly.length > 1 && ukoly.length < 5 ? 'úkoly na dnes' : 'úkolů na dnes'}${pozde ? `<small class="late">${pozde} po termínu</small>` : ''}</span></button></section>
  </main>`;
}
// Diktování přímo v aplikaci; kde ho prohlížeč neumí, otevře se pole a mikrofon je na klávesnici
function nadiktovat() {
  st.view = 'zadat'; render();
  const ta = document.getElementById('text'); ta?.focus();
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R || navigator.standalone) return;
  try { const z = new R(); z.lang = 'cs-CZ'; z.interimResults = true; const pred = st.text ? st.text + ' ' : '';
    z.onresult = (e) => { st.text = pred + [...e.results].map((x) => x[0].transcript).join(''); const t = document.getElementById('text'); if (t) t.value = st.text; ukazStrechu(); };
    z.start(); } catch { /* zbývá klávesnice */ }
}
async function rychle(co, id) {
  const r = st.rows.find((x) => String(x.id) === id); if (!r) return;
  if (co === 'schvalit') {
    const pred = { stav: r.stav, schvaleno_kdy: r.schvaleno_kdy ?? null };
    const { error } = await sb.from('eiva_inbox').update({ stav: 'schváleno', schvaleno_kdy: new Date().toISOString() }).eq('id', r.id);
    if (error) return toast('Chyba: ' + error.message);
    r.stav = 'schváleno'; render();
    return toastZpet('Schváleno', async () => { const { error: e2 } = await sb.from('eiva_inbox').update(pred).eq('id', r.id).eq('stav', 'schváleno'); if (e2) return toast('Chyba: ' + e2.message); await nacti(); render(); });
  }
  const text = (st.odpoved[id] || '').trim(); if (!text) return toast('Napiš odpověď.');
  st.detail = r; await doplnit(text); delete st.odpoved[id];
}
function toastZpet(msg, zpet) {
  document.querySelectorAll('.toast').forEach((x) => x.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.innerHTML = `${esc(msg)} <button>Vrátit</button>`; document.body.appendChild(t);
  const c = setTimeout(() => t.remove(), 6000); t.querySelector('button').onclick = () => { clearTimeout(c); t.remove(); zpet(); };
}

function dnesHtml() {
  const ja = jaJmeno(); const dnes = ymd(new Date());
  const ted = new Date(); const min = ted.getHours() * 60 + ted.getMinutes();
  const mins = (t) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);
  const zitraD = ymd(new Date(Date.now() + 86400000));
  const skupiny = sloucit(st.dnes.akce.filter((a) => a.date === dnes));
  const zitraMoje = sloucit(st.dnes.akce.filter((a) => a.date === zitraD)).filter((g) => g.lidi.includes(ja) || !g.lidi.length);
  const mojeU = skupiny.filter((g) => g.lidi.includes(ja) || !g.lidi.length).sort((a, b) => (a.cas_od || '').localeCompare(b.cas_od || ''));
  // Bez času konce: realizace trvá do 18:00, ostatní hodinu.
  const konec = (a) => (a.cas_do ? mins(a.cas_do) : (a.cas_od ? (a.oblast === 'realizace' ? Math.max(18 * 60, mins(a.cas_od) + 60) : mins(a.cas_od) + 60) : null));
  const probehle = mojeU.filter((a) => a.cas_od && konec(a) <= min);
  const celodenni = mojeU.filter((a) => !a.cas_od);
  const zbyva = mojeU.filter((a) => a.cas_od && konec(a) > min);
  const prave = zbyva.find((a) => mins(a.cas_od) <= min);
  const dalsi = zbyva.find((a) => mins(a.cas_od) > min);
  const zaKolik = (a) => { const d = mins(a.cas_od) - min; return d < 60 ? `za ${d} min` : `za ${Math.floor(d / 60)} h ${d % 60 ? (d % 60) + ' min' : ''}`; };
  const hhmm = (a) => `${a.cas_od.slice(0, 5)}${a.cas_do ? '–' + a.cas_do.slice(0, 5) : ''}`;
  const odkazy = (a) => [a.address ? `<a href="https://mapy.cz/zakladni?q=${encodeURIComponent(a.address)}" target="_blank" rel="noopener">📍 ${esc(a.address)}</a>` : '',
    a.contact_phone ? `<a href="tel:${esc(a.contact_phone.replace(/\s/g, ''))}">📞 ${esc(a.contact_name || '')} ${esc(a.contact_phone)}</a>` : ''].filter(Boolean).join('');
  const sKym = (a) => { const o = a.lidi.filter((x) => x !== ja); return o.length ? ` · spolu: ${esc(o.map((x) => x.split(' ')[0]).join(', '))}` : ''; };
  const hlavni = prave || dalsi;
  const tedTxt = ted.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
  const ukolyCas = st.dnes.ukoly.filter((u) => u.assigned_to === ja && u.due && u.due.slice(0, 10) === dnes && u.due_cas)
    .map((u) => ({ ukol: u, id: 'u' + u.id, cas_od: u.due_cas, title: u.title, lidi: [ja] }));
  const casove = [...mojeU.filter((a) => a.cas_od), ...ukolyCas].sort((a, b) => a.cas_od.localeCompare(b.cas_od));
  let tedVlozen = false;
  const milnik = (a) => {
    const minul = a.ukol ? false : konec(a) <= min; const je = a === hlavni;
    let pred = '';
    if (!tedVlozen && !minul && mins(a.cas_od) > min) { tedVlozen = true; pred = `<div class="ml-ted"><span>teď ${tedTxt}</span></div>`; }
    if (!tedVlozen && a === prave) { tedVlozen = true; }
    if (a.ukol) { const poz = mins(a.cas_od) < min;
      return pred + `<div class="ml uk ${poz ? 'pozde' : ''}"><div class="ml-t">${a.cas_od.slice(0, 5)}</div><div class="ml-d"></div>
        <div class="ml-n"><span class="ml-uk"><button class="tick" data-hotovo-dnes="${a.ukol.id}" aria-label="Hotovo"></button>${esc(a.title)}</span>${poz ? '<small class="late">nestihnuto – odškrtni, až bude hotovo</small>' : '<small>úkol</small>'}</div></div>`; }
    return pred + `<div class="ml ${minul ? 'hot' : ''} ${je ? 'akt' : ''}" data-upravit-akci-dnes="${a.id}">
      <div class="ml-t">${a.cas_od.slice(0, 5)}</div><div class="ml-d"></div>
      <div class="ml-n">${minul ? '✓ ' : ''}${esc(a.title)}${je ? `<small>${prave ? 'PRÁVĚ TEĎ' : zaKolik(a)}${sKym(a)}</small><div class="links">${odkazy(a)}</div>` : (sKym(a) ? `<small>${sKym(a).replace(' · ', '')}</small>` : '')}</div></div>`;
  };
  const linka = casove.map(milnik).join('') + (!tedVlozen && casove.length ? `<div class="ml-ted"><span>teď ${tedTxt}</span></div>` : '');
  const hero = `<div class="milniky"><div class="ml-head">Milníky dne</div>
    ${celodenni.map((a) => `<div class="ml-cd">Celý den: ${esc(a.title)}${sKym(a)}</div>`).join('')}
    ${linka || '<div class="hint">Dnes nemáš v kalendáři nic.</div>'}
    ${!hlavni ? `<div class="ml-konec">V kalendáři už dnes nic · __ZBYVA__${zitraMoje.length ? `<br>Zítra první: ${zitraMoje[0].cas_od ? zitraMoje[0].cas_od.slice(0, 5) + ' · ' : ''}${esc(zitraMoje[0].title)}` : ''}</div>` : ''}</div>`;
  const radek = (a, cls = '') => `<button class="row ${cls}" data-upravit-akci-dnes="${a.id}"><span class="t">${a.cas_od ? hhmm(a) : 'celý den'}</span>
      <span class="n">${esc(a.title)}<small>${sKym(a).replace(' · ', '')}${a.address ? (sKym(a) ? ' · ' : '') + esc(a.address) : ''}</small></span></button>`;
  const osa = zbyva.filter((a) => a !== hlavni);
  // úkoly
  const mojeUk = st.dnes.ukoly.filter((u) => u.assigned_to === ja);
  const poTerm = mojeUk.filter((u) => u.due && u.due.slice(0, 10) < dnes);
  const naDnes = mojeUk.filter((u) => u.due && u.due.slice(0, 10) === dnes && !u.due_cas);
  const bezTerm = mojeUk.filter((u) => !u.due);
  const eivaCeka = st.rows.filter((r) => (r.stav === 'doplň info' || r.stav === 'ke schválení') && (!r.vytvoril || r.vytvoril === st.user.id)).length;
  const ukRadek = (u, pozde) => `<div class="row task-row"><button class="tick" data-hotovo-dnes="${u.id}" aria-label="Hotovo"></button>
      <span class="n">${esc(u.title)}${pozde ? `<small class="late">po termínu ${esc(u.due.slice(8, 10))}. ${esc(u.due.slice(5, 7))}.</small>` : ''}${u.priority === 'Vysoká' ? '<small class="late">vysoká priorita</small>' : ''}</span></div>`;
  const udelat = [...poTerm.map((u) => ukRadek(u, true)), ...naDnes.map((u) => ukRadek(u, false))].join('')
    + (eivaCeka ? `<button class="row task-row" data-a="prehled"><span class="tick ico">?</span><span class="n">Odpověz Eivě – ${eivaCeka} ${eivaCeka === 1 ? 'požadavek čeká' : 'požadavky čekají'}<small>ťukni pro otevření</small></span></button>` : '');
  const pocetUdelat = poTerm.length + naDnes.length + (eivaCeka ? 1 : 0);
  // pro info
  const ostatni = skupiny.filter((g) => g.lidi.length && !g.lidi.includes(ja) && g.oblast !== 'osobni');
  const sbal = (k, nadpis, n, obsah) => n ? `<div class="sekce"><button class="sh" data-rozbal="${k}">${nadpis} <span>${n}</span><b>${st.rozbal[k] ? '▾' : '▸'}</b></button>${st.rozbal[k] ? obsah : ''}</div>` : '';
  const datum = new Date().toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'numeric' });
  return `<main class="dnes">
    <div class="den-nad">${esc(datum.charAt(0).toUpperCase() + datum.slice(1))}</div>
    ${((n) => hero.replace('__ZBYVA__', n ? `zbývá udělat ${n} ${n === 1 ? 'úkol' : n < 5 ? 'úkoly' : 'úkolů'}` : 'vše hotovo ✓'))(pocetUdelat + ukolyCas.length)}
    <div class="sekce ukoly-s"><div class="sh2">Udělat dnes <span>${pocetUdelat}</span></div>${udelat || '<div class="hint">Na dnešek nemáš žádný úkol.</div>'}</div>
    ${sbal('bez', 'Úkoly bez termínu', bezTerm.length, bezTerm.map((u) => ukRadek(u, false)).join(''))}
    ${sbal('zitra', 'Zítra', zitraMoje.length, zitraMoje.map((a) => radek(a)).join(''))}
    ${sbal('info', 'Jen pro info – co dělají ostatní', ostatni.length, ostatni.map((a) => `<div class="row past"><span class="t">${a.cas_od ? hhmm(a) : 'celý den'}</span><span class="n">${esc(a.title)}<small>${esc(a.lidi.join(', '))}</small></span></div>`).join(''))}
    <button class="sec" data-a="novaakce">+ Přidat akci</button>
  </main>`;
}

function zadatHtml() {
  return `<main>
    <div class="seg" role="group" aria-label="Typ záznamu">
      <button class="${st.typ === 'poznámka' ? 'on' : ''}" data-typ="poznámka">Poznámka</button>
      <button class="${st.typ === 'pokyn' ? 'on' : ''}" data-typ="pokyn">Pokyn</button></div>
    <div class="field"><label for="text">Co je potřeba</label>
      <textarea id="text" placeholder="Např. Nacenit FVE pro Novákovou, Šumperk, střecha na jih, chce baterii.">${esc(st.text)}</textarea>
      <div class="hint">${icon.mic} Diktuj mikrofonem na klávesnici iPhonu</div></div>
    <details class="dalsi" ${st.projekt ? 'open' : ''}><summary>Zařadit ručně<span>Jinak to zařadí Eiva</span></summary>
      <div class="chips"><button class="chip ${!st.projekt ? 'on' : ''}" data-proj="">Automaticky</button>
      ${PROJEKTY.map((p) => `<button class="chip ${st.projekt === p ? 'on' : ''}" data-proj="${esc(p)}">${esc(p)}</button>`).join('')}</div></details>
    ${st.fotky.length ? `<div class="fgrid">${st.fotky.map((f, i) => `<div class="fbox"><img src="${f.url}" alt="Fotka ${i + 1}"><button data-bezfoto="${i}" aria-label="Odebrat fotku ${i + 1}">×</button></div>`).join('')}</div>
      <div class="hint">${st.fotky.length} ${st.fotky.length === 1 ? 'fotka' : st.fotky.length < 5 ? 'fotky' : 'fotek'} z max. ${MAX_FOTEK}</div>` : ''}
    ${st.fotky.length < MAX_FOTEK ? `<label class="photo">${icon.cam} ${st.fotky.length ? 'Přidat další fotky' : 'Přidat fotky (až ' + MAX_FOTEK + ')'}<input type="file" accept="image/*" id="foto" multiple hidden></label>` : ''}
    ${st.fotky.length ? `<button class="chip ${chceStrechu() ? 'on' : ''}" data-a="strecha" aria-pressed="${chceStrechu()}">Spočítat střechu z fotky</button>` : ''}
    ${st.fotky.length ? `<div class="field" id="strechaBox" ${chceStrechu() ? '' : 'style="display:none"'}><label for="strechaZak">Zakázka</label><select class="sel" id="strechaZak"><option value="">Najdi podle textu</option>${(st.zakazky || []).map((z) => `<option value="${z.id}" ${String(z.id) === st.strechaZak ? 'selected' : ''}>${esc(z.nazev)}</option>`).join('')}</select>
      <div class="hint">${st.fotky.some((f) => f.meta?.vyskaLetu) ? 'Výška letu je ve fotce uložená.' : 'Ve fotce chybí výška letu. Přilož původní soubor z dronu přes Soubory, jinak to bude jen odhad.'}</div></div>` : ''}
    <button class="primary" data-a="odeslat" ${st.busy ? 'disabled' : ''}>${st.busy ? (st.prubeh || 'Ukládám…') : 'Odeslat Eivě'}</button>
  </main>`;
}

function card(r) {
  const [lab, cls] = STAV[r.stav] || [r.stav, 's-gray'];
  return `<button class="card" data-id="${r.id}"><div class="meta"><span>${r.typ === 'pokyn' ? 'Pokyn' : 'Poznámka'} · ${esc(r.projekt || 'automaticky')} · ${cas(r.vytvoreno)}</span>
    <span class="pill ${cls}">${lab}</span></div><div class="txt">${esc(r.obsah)}</div>
    ${r.odpoved_eivy ? `<div class="ans"><b>Eiva:</b> ${esc(r.odpoved_eivy)}</div>` : ''}${((n) => n ? `<div class="hint">📷 ${n} ${n === 1 ? 'fotka' : n < 5 ? 'fotky' : 'fotek'}</div>` : '')((r.fotky && r.fotky.length) || (r.foto_url || r.foto_onedrive ? 1 : 0))}</button>`;
}

function prehledHtml() {
  const F = [['vse', 'Vše'], ['nový', 'Nové'], ['ke schválení', 'Ke schválení'], ['doplň info', 'Doplň info'], ['hotovo', 'Hotovo']];
  const pocet = (k) => st.rows.filter((r) => r.stav === k).length;
  const rows = st.rows.filter((r) => st.filter === 'vse' || r.stav === st.filter);
  return `<main><div class="chips scroll">${F.map(([k, l]) => `<button class="chip ${st.filter === k ? 'on' : ''}" data-f="${k}">${l}${k !== 'vse' && pocet(k) ? ' ' + pocet(k) : ''}</button>`).join('')}</div>
    ${rows.length ? rows.map(card).join('') : '<div class="empty">Zatím tu nic není.</div>'}</main>`;
}

function kalendarHtml() {
  const F = [['vse', 'Vše'], ...Object.entries(OBLAST).map(([k, v]) => [k, v[0]])];
  const dnes = ymd(new Date());
  const zitra = ymd(new Date(Date.now() + 86400000));
  const ja = st.lide.find((l) => l.id === st.mojeId)?.name || '';
  const kdoOk = (pro, od) => st.kdoF === 'vse' || (st.kdoF === 'moje' ? pro === ja : od === ja);
  const akce = st.akce.filter((a) => (st.oblastF === 'vse' || a.oblast === st.oblastF) && kdoOk(a.employee_name, a.zadal_jmeno));
  const ukoly = st.oblastF === 'vse' || st.oblastF === 'ukoly' ? st.ukolyTyden.filter((u) => kdoOk(u.assigned_to, u.created_by)) : [];
  const kdo = (pro, od) => [pro ? `pro <b>${esc(pro === ja ? 'mě' : pro)}</b>` : '', od && od !== pro ? `od ${esc(od === ja ? 'mě' : od)}` : ''].filter(Boolean).join(' · ');
  const DNY_PLNE = ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'];
  const tyden = dnyTydne();
  const kratce = (d) => { const x = new Date(d + 'T12:00'); return `${x.getDate()}. ${x.getMonth() + 1}.`; };
  const den = (d) => { const x = new Date(d + 'T12:00');
    return `${DNY_PLNE[x.getDay()]} ${x.getDate()}. ${x.getMonth() + 1}.${d === dnes ? ' · dnes' : d === zitra ? ' · zítra' : ''}`; };
  const karta = (a) => { const o = OBLAST[a.oblast]; const cas = a.cas_od ? a.cas_od.slice(0, 5) + (a.cas_do ? '–' + a.cas_do.slice(0, 5) : '') : 'celý den';
    return `<div class="card"><div class="meta"><span>${cas}${kdo(a.employee_name, a.zadal_jmeno) ? ' · ' + kdo(a.employee_name, a.zadal_jmeno) : ''}</span>
      <span class="pill" style="${o ? `background:${o[2]};color:${o[1]}` : ''}">${esc(o ? o[0] : a.work_type || 'Akce')}</span></div>
      <div class="txt">${esc(a.title || a.customer_name || a.work_type)}</div>
      ${a.work_description ? `<div class="hint">${esc(a.work_description)}</div>` : ''}
      <div class="links">${a.address ? `<a href="https://mapy.cz/zakladni?q=${encodeURIComponent(a.address)}" target="_blank" rel="noopener">📍 ${esc(a.address)}</a>` : ''}
      ${a.contact_phone ? `<a href="tel:${esc(a.contact_phone.replace(/\s/g, ''))}">📞 ${esc(a.contact_name || a.contact_phone)}</a>` : ''}</div>
      <button class="mini" data-upravit-akci="${a.id}">Upravit</button></div>`; };
  const ukolKarta = (u) => `<div class="card task ${u.done ? 'done' : ''}"><button class="tick" data-hotovo-kal="${u.id}" aria-label="${u.done ? 'Vrátit' : 'Hotovo'}">${u.done ? '✓' : ''}</button>
    <div style="flex:1"><div class="meta"><span>Úkol${kdo(u.assigned_to, u.created_by) ? ' · ' + kdo(u.assigned_to, u.created_by) : ''}</span>${u.priority === 'Vysoká' ? '<span class="pill s-info">vysoká</span>' : ''}</div>
    <div class="txt">${esc(u.title)}</div></div></div>`;
  const K = [['vse', 'Všichni'], ['moje', 'Moje'], ['odemne', 'Zadal(a) jsem']];
  return `<main><button class="primary" data-a="novaakce">+ Nová akce</button>
    <div class="chips scroll">${K.map(([k, l]) => `<button class="chip ${st.kdoF === k ? 'on' : ''}" data-kf="${k}">${l}</button>`).join('')}</div>
    <div class="chips scroll">${[...F, ['ukoly', 'Jen úkoly']].map(([k, l]) => `<button class="chip ${st.oblastF === k ? 'on' : ''}" data-of="${k}">${l}</button>`).join('')}</div>
    <div class="tyden"><button class="mini" data-tyden="-1" aria-label="Předchozí týden">‹</button>
      <b>${kratce(tyden[0])} – ${kratce(tyden[6])}</b>
      ${st.tyden ? '<button class="mini" data-tyden="0">Dnes</button>' : ''}<button class="mini" data-tyden="1" aria-label="Další týden">›</button></div>
    ${tyden.map((d) => { const list = st.oblastF === 'ukoly' ? [] : akce.filter((a) => a.date === d); const ul = ukoly.filter((u) => String(u.due).slice(0, 10) === d);
      return `<div class="den ${d === dnes ? 'dnes' : ''} ${d < dnes ? 'minuly' : ''}"><div class="lbl">${den(d)}</div>${list.length || ul.length ? list.map(karta).join('') + ul.map(ukolKarta).join('') : '<div class="hint volno">volno</div>'}</div>`; }).join('')}</main>`;
}

function renderFormAkce() {
  const f = st.formAkce;
  const lide = st.lide.map((l) => `<option value="${l.id}" ${String(f.employee_id) === String(l.id) ? 'selected' : ''}>${esc(l.name)}</option>`).join('');
  app.innerHTML = `<header><div class="hrow"><div class="brand"><button class="back" data-a="zrusit" aria-label="Zpět">${icon.back}</button><h1>${f.id ? 'Upravit akci' : 'Nová akce'}</h1></div></div></header>
  <main><form id="fakce" class="field" style="gap:14px">
    <div class="chips">${Object.entries(OBLAST).map(([k, v]) => `<button type="button" class="chip ${f.oblast === k ? 'on' : ''}" data-fo="${k}">${v[0]}</button>`).join('')}</div>
    <div class="field"><label for="a_title">Co</label><input type="text" id="a_title" value="${esc(f.title)}" required placeholder="Např. Obhlídka FVE Novák"></div>
    <div class="three"><div class="field"><label for="a_date">Den</label><input type="date" id="a_date" value="${f.date}" required></div>
      <div class="field"><label for="a_od">Od</label><input type="time" id="a_od" value="${f.cas_od || ''}"></div>
      <div class="field"><label for="a_do">Do</label><input type="time" id="a_do" value="${f.cas_do || ''}"></div></div>
    <div class="field"><label for="a_adresa">Adresa (otevře Mapy.cz)</label><input type="text" id="a_adresa" value="${esc(f.address)}"></div>
    <div class="two"><div class="field"><label for="a_kontakt">Kontakt</label><input type="text" id="a_kontakt" value="${esc(f.contact_name)}"></div>
      <div class="field"><label for="a_tel">Telefon</label><input type="tel" id="a_tel" value="${esc(f.contact_phone)}"></div></div>
    <div class="field"><label for="a_kdo">Kdo</label><select id="a_kdo" class="sel"><option value="">—</option>${lide}</select></div>
    <div class="field"><label for="a_pozn">Poznámka</label><textarea id="a_pozn" style="height:90px">${esc(f.work_description)}</textarea></div>
    <button class="primary" type="submit">Uložit</button>
    ${f.id ? '<button type="button" class="sec danger" data-a="smazatakci">Smazat akci</button>' : ''}
  </form></main>`;
}

function ukolyHtml() {
  const ja = st.lide.find((l) => l.id === st.mojeId)?.name;
  const F = [['otevrene', 'Otevřené'], ['moje', 'Moje'], ['lide', 'Podle lidí'], ['hotove', 'Hotové']];
  const radek = (u) => `<div class="card task ${u.done ? 'done' : ''}"><button class="tick" data-hotovo="${u.id}" aria-label="${u.done ? 'Vrátit' : 'Hotovo'}">${u.done ? '✓' : ''}</button>
    <div style="flex:1"><div class="txt">${esc(u.title)}</div><div class="hint">${[u.assigned_to, u.due ? 'do ' + new Date(u.due).toLocaleDateString('cs-CZ') : '', u.priority === 'Vysoká' ? '❗ vysoká' : ''].filter(Boolean).map(esc).join(' · ')}</div>
    ${u.description ? `<div class="hint">${esc(u.description)}</div>` : ''}</div></div>`;
  let telo;
  if (st.ukolF === 'lide') {
    const jmena = [...new Set([...st.lide.map((l) => l.name), ...st.ukoly.map((u) => u.assigned_to).filter(Boolean)])];
    telo = jmena.map((j) => { const u = st.ukoly.filter((x) => x.assigned_to === j && !x.done);
      return u.length ? `<div class="lbl">${esc(j)} · ${u.length} otevřené</div>${u.slice(0, 3).map(radek).join('')}` : ''; }).join('') || '<div class="empty">Nikdo nemá otevřený úkol.</div>';
  } else {
    const u = st.ukoly.filter((x) => st.ukolF === 'hotove' ? x.done : !x.done && (st.ukolF !== 'moje' || x.assigned_to === ja));
    telo = u.length ? u.map(radek).join('') : '<div class="empty">Žádné úkoly.</div>';
  }
  return `<main><button class="primary" data-a="novyukol">+ Nový úkol</button>
    <div class="chips scroll">${F.map(([k, l]) => `<button class="chip ${st.ukolF === k ? 'on' : ''}" data-uf="${k}">${l}</button>`).join('')}</div>${telo}</main>`;
}

function renderFormUkol() {
  const f = st.formUkol;
  const lide = st.lide.map((l) => `<option ${f.assigned_to === l.name ? 'selected' : ''}>${esc(l.name)}</option>`).join('');
  app.innerHTML = `<header><div class="hrow"><div class="brand"><button class="back" data-a="zrusit" aria-label="Zpět">${icon.back}</button><h1>Nový úkol</h1></div></div></header>
  <main><form id="fukol" class="field" style="gap:14px">
    <div class="field"><label for="u_title">Úkol</label><input type="text" id="u_title" required placeholder="Např. Objednat chrániče Zlatnický"></div>
    <div class="field"><label for="u_kdo">Komu</label><select id="u_kdo" class="sel"><option value="">— nikomu —</option>${lide}</select></div>
    <div class="two"><div class="field"><label for="u_due">Termín</label><input type="date" id="u_due"></div>
      <div class="field"><label for="u_cas">Čas <span class="hint">(milník)</span></label><input type="time" id="u_cas"></div></div>
    <div class="field"><div class="field"><label for="u_prio">Priorita</label><select id="u_prio" class="sel"><option>Střední</option><option>Vysoká</option><option>Nízká</option></select></div></div>
    <div class="field"><label for="u_popis">Popis</label><textarea id="u_popis" style="height:90px"></textarea></div>
    <button class="primary" type="submit">Uložit úkol</button></form></main>`;
}

async function renderDetail() {
  const r = st.detail; const [lab, cls] = STAV[r.stav] || [r.stav, 's-gray'];
  const akce = r.navrh_akce ? (r.navrh_akce.popis ? esc(r.navrh_akce.popis) : `<pre>${esc(JSON.stringify(r.navrh_akce, null, 2))}</pre>`) : '';
  let tlacitka = '';
  if (r.stav === 'ke schválení') tlacitka = `<div class="field"><label for="uprava">Úprava pro Eivu (nepovinné)</label><input type="text" id="uprava" placeholder="Např. přidej i dopravu"></div>
      <div class="actions"><button class="ok" data-a="schvalit">Schválit</button><div class="two"><button class="sec" data-a="vratit">Vrátit s úpravou</button><button class="sec danger" data-a="zamitnout">Zamítnout</button></div></div>`;
  if (r.stav === 'doplň info') tlacitka = `<div class="field"><label for="uprava">Doplnění</label><input type="text" id="uprava" placeholder="Odpověď na otázku Eivy"></div>
      <div class="actions"><button class="ok" data-a="doplnit">Odeslat doplnění</button></div>`;
  app.innerHTML = `<header><div class="hrow"><div class="brand"><button class="back" data-a="zpet" aria-label="Zpět na přehled">${icon.back}</button><h1>Detail</h1></div>
    <span class="pill ${cls}">${lab}</span></div></header>
    <main><div class="field"><div class="lbl">TVŮJ POŽADAVEK · ${r.typ === 'pokyn' ? 'Pokyn' : 'Poznámka'} · ${esc(r.projekt || 'automaticky')} · ${cas(r.vytvoreno)}</div>
      <div class="box"><div class="txt">${esc(r.obsah)}</div><div id="img"></div></div></div>
      ${r.odpoved_eivy || akce ? `<div class="field"><div class="lbl">ODPOVĚĎ EIVY${r.zpracovano_kdy ? ' · ' + cas(r.zpracovano_kdy) : ''}</div><div class="box">
        ${r.odpoved_eivy ? `<div class="txt" style="font-weight:400">${esc(r.odpoved_eivy)}</div>` : ''}${akce ? `<div class="lbl">Co se po schválení zapíše</div>${akce}` : ''}
        ${r.stav === 'ke schválení' ? '<div class="warn">Nic se nezapíše, dokud to neschválíš. Zápis proběhne při dalším „Zpracuj“.</div>' : ''}</div></div>` : ''}
      ${r.uprava ? `<div class="field"><div class="lbl">TVOJE ÚPRAVA</div><div class="ans">${esc(r.uprava)}</div></div>` : ''}
      ${tlacitka}</main>`;
  const seznam = (r.fotky && r.fotky.length ? r.fotky : (r.foto_url || r.foto_onedrive ? [{ path: r.foto_url }] : []))
    .map((f) => ({ ...f, onedrive: f.onedrive || (f.path && f.path === r.foto_url ? r.foto_onedrive : null) || (!f.path ? r.foto_onedrive : null) }));
  const el = document.getElementById('img');
  if (el && seznam.length) {
    const cesty = seznam.filter((f) => !f.onedrive && f.path).map((f) => f.path);
    const { data: podp } = cesty.length ? await sb.storage.from('eiva-inbox').createSignedUrls(cesty, 600) : { data: [] };
    const url = new Map((podp || []).map((x) => [x.path, x.signedUrl]));
    el.innerHTML = `<div class="fgrid det">${seznam.map((f, i) => f.onedrive
      ? `<a class="fbox od" href="${esc(f.onedrive)}" target="_blank" rel="noopener">📷<span>OneDrive</span></a>`
      : url.get(f.path) ? `<a class="fbox" href="${url.get(f.path)}" target="_blank" rel="noopener"><img src="${url.get(f.path)}" alt="Fotka ${i + 1}"></a>` : '').join('')}</div>`;
  }
}

async function renderLogin(chyba = '') {
  const { data: lide } = await sb.rpc('prihlaseni_jmena');
  const opt = (lide || []).map((l) => `<option value="${esc(l.name)}">${esc(l.name)}</option>`).join('');
  app.innerHTML = `<header><div class="brand"><div class="logo" style="color:#14202E">${icon.bolt}</div><div><h1>Eiva · Inbox</h1><div class="sub">Přihlášení jako do FirmaCRM</div></div></div></header>
    <main><form id="login" class="field" style="gap:14px">
      <div class="field"><label for="em">Jméno a příjmení</label><select id="em" required style="min-height:50px;border:1.5px solid #C9CFD8;border-radius:12px;padding:0 12px;font-size:16px;background:#fff;color:#14202E"><option value="">Vyber…</option>${opt}</select></div>
      <div class="field"><label for="pw">Heslo</label><input type="password" id="pw" autocomplete="current-password" required></div>
      ${chyba ? `<div class="warn">${esc(chyba)}</div>` : ''}
      <button class="primary" type="submit">Přihlásit</button></form></main>`;
  document.getElementById('login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { data: tok, error: chyba } = await sb.functions.invoke('prihlaseni', { body: { jmeno: document.getElementById('em').value, heslo: document.getElementById('pw').value } });
    if (chyba || !tok?.access_token) {
      let zprava = 'špatné jméno nebo heslo.';
      try { const j = await chyba?.context?.json?.(); if (j?.error) zprava = j.error; } catch { /* výchozí */ }
      return renderLogin('Přihlášení se nepovedlo: ' + zprava);
    }
    const { error } = await sb.auth.setSession({ access_token: tok.access_token, refresh_token: tok.refresh_token });
    if (error) renderLogin('Přihlášení se nepovedlo: ' + error.message);
  });
}

function ulozFormAkce() {
  const v = (id) => document.getElementById(id)?.value ?? '';
  if (!document.getElementById('fakce')) return;
  Object.assign(st.formAkce, { title: v('a_title'), date: v('a_date'), cas_od: v('a_od'), cas_do: v('a_do'), address: v('a_adresa'),
    contact_name: v('a_kontakt'), contact_phone: v('a_tel'), employee_id: v('a_kdo'), work_description: v('a_pozn') });
}

app.addEventListener('submit', async (e) => {
  if (e.target.id === 'fakce') {
    e.preventDefault(); ulozFormAkce(); const f = st.formAkce;
    const clovek = st.lide.find((l) => String(l.id) === String(f.employee_id));
    const zaznam = { oblast: f.oblast, work_type: OBLAST[f.oblast][3], title: f.title.trim(), date: f.date, cas_od: f.cas_od || null, cas_do: f.cas_do || null,
      address: f.address.trim() || null, contact_name: f.contact_name.trim() || null, contact_phone: f.contact_phone.trim() || null,
      employee_id: clovek ? clovek.id : null, employee_name: clovek ? clovek.name : null, work_description: f.work_description.trim() || null };
    if (!f.id) zaznam.zadal_jmeno = st.lide.find((l) => l.id === st.mojeId)?.name || null;
    const { data: ulozeno, error } = f.id ? await sb.from('calendar_events').update(zaznam).eq('id', f.id).select().single() : await sb.from('calendar_events').insert(zaznam).select().single();
    if (error) return toast('Neuloženo: ' + error.message);
    // Upozornění na telefon stejně jako ve FirmaCRM (tabulka notifications → push), jen když akci dostal někdo jiný
    if (clovek && clovek.id !== st.mojeId && f.oblast !== 'osobni' && (!f.id || String(f.employee_id) !== String(f.puvodni_kdo))) {
      const ja = st.lide.find((l) => l.id === st.mojeId)?.name || 'Eiva';
      await sb.from('notifications').insert({ user_name: clovek.name, title: 'Nová akce v kalendáři',
        message: `${ja}: ${zaznam.title} · ${new Date(f.date + 'T12:00').toLocaleDateString('cs-CZ')}${f.cas_od ? ' ' + f.cas_od : ''}${zaznam.address ? ' · ' + zaznam.address : ''}`,
        link_type: 'calendar', link_id: ulozeno?.id ?? null });
    }
    { const d0 = new Date(); d0.setHours(12, 0, 0, 0); d0.setDate(d0.getDate() - ((d0.getDay() + 6) % 7));
      st.tyden = Math.floor((new Date(f.date + 'T12:00') - d0) / (7 * 86400000)); }
    st.formAkce = null; await nactiKalendar(); render(); toast('Uloženo do kalendáře');
  }
  if (e.target.id === 'fukol') {
    e.preventDefault(); const v = (id) => document.getElementById(id).value.trim();
    const kdo = v('u_kdo'); const ja = st.lide.find((l) => l.id === st.mojeId)?.name || null;
    const { data: ukol, error } = await sb.from('tasks').insert({ title: v('u_title'), assigned_to: kdo || null, due: v('u_due') || null, due_cas: (v('u_due') && v('u_cas')) || null, priority: v('u_prio'),
      description: v('u_popis') || null, done: false, created_by: ja, visible_to: [...new Set([kdo, ja].filter(Boolean))] }).select().single();
    if (error) return toast('Neuloženo: ' + error.message);
    if (kdo && kdo !== ja) await sb.from('notifications').insert({ user_name: kdo, title: 'Nový úkol', message: `${ja || 'Eiva'} ti zadal: ${ukol.title}${ukol.due ? ' (do ' + new Date(ukol.due).toLocaleDateString('cs-CZ') + (ukol.due_cas ? ' ' + ukol.due_cas.slice(0, 5) : '') + ')' : ''}`, link_type: 'task', link_id: ukol.id });
    st.formUkol = null; await nactiUkoly(); render(); toast('Úkol uložen');
  }
});

async function zmenStav(patch, zprava) {
  const { error } = await sb.from('eiva_inbox').update(patch).eq('id', st.detail.id);
  if (error) return toast('Chyba: ' + error.message);
  toast(zprava); st.detail = null; await nacti(); render();
}

async function doplnit(text) {
  const obsah = st.detail.obsah + '\n\nDoplnění: ' + text;
  if (st.detail.navrh_akce?.akce === 'vymera_strechy') {
    const { error } = await sb.from('vymery_strech').update({ stav: 'ceka', otazka: null, poznamka: obsah }).eq('id', st.detail.navrh_akce.vymera_id); if (error) return toast('Chyba: ' + error.message);
    return zmenStav({ stav: 'hotovo', obsah, odpoved_eivy: 'Doplněno, střecha se spočítá do hodiny.' }, 'Doplněno, střecha se spočítá do hodiny');
  }
  return zmenStav({ stav: 'nový', obsah }, 'Doplněno – čeká na zpracování');
}

app.addEventListener('input', (e) => { if (e.target.dataset.odp) st.odpoved[e.target.dataset.odp] = e.target.value; });
app.addEventListener('change', async (e) => {
  if (e.target.id === 'strechaZak') { st.strechaZak = e.target.value; return; }
  if (e.target.id === 'foto' && e.target.files.length) {
    const vybrane = [...e.target.files]; const volno = MAX_FOTEK - st.fotky.length;
    if (vybrane.length > volno) toast(`Najednou jde max. ${MAX_FOTEK} fotek – beru prvních ${volno}.`);
    if (vybrane.length > 3) toast(`Připravuji ${Math.min(vybrane.length, volno)} fotek…`);
    for (const f of vybrane.slice(0, volno)) { const meta = udajeZFotky(await f.slice(0, 1000000).arrayBuffer()); const blob = await zmensit(f); st.fotky.push({ blob, meta, puvodni: f, url: URL.createObjectURL(blob) }); }
    if (!st.zakazky) await nactiZakazky();
    if (st.view === 'ted') st.view = 'zadat';
    render();
  }
});

app.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'strecha') { st.strecha = !chceStrechu(); return ukazStrechu(); }
  if (b.dataset.rychle) return rychle(b.dataset.rychle, b.dataset.rid);
  if (a === 'nadiktovat') return nadiktovat();
  if (a === 'ted') { st.view = a; await Promise.all([nacti(), nactiDnes(), nactiJinde()]); return render(); }
  if (b.dataset.typ) { st.typ = b.dataset.typ; return render(); }
  if (b.dataset.proj !== undefined) { st.projekt = b.dataset.proj || null; return render(); }
  if (b.dataset.f) { st.filter = b.dataset.f; return render(); }
  if (b.dataset.id) { st.detail = st.rows.find((r) => String(r.id) === b.dataset.id); return render(); }
  if (a === 'dnes') { st.view = a; await Promise.all([nactiDnes(), nactiLidi(), nacti()]); return render(); }
  if (b.dataset.rozbal) { st.rozbal[b.dataset.rozbal] = !st.rozbal[b.dataset.rozbal]; return render(); }
  if (b.dataset.hotovoDnes) { const { error } = await sb.from('tasks').update({ done: true }).eq('id', b.dataset.hotovoDnes); if (error) return toast('Chyba: ' + error.message);
    st.dnes.ukoly = st.dnes.ukoly.filter((u) => String(u.id) !== b.dataset.hotovoDnes); render(); return toast('Hotovo ✓'); }
  if (b.dataset.upravitAkciDnes) { const x = st.dnes.akce.find((r) => String(r.id) === b.dataset.upravitAkciDnes); if (!x) return;
    st.formAkce = { ...x, puvodni_kdo: x.employee_id, cas_od: x.cas_od?.slice(0, 5) || '', cas_do: x.cas_do?.slice(0, 5) || '', oblast: x.oblast || 'realizace' }; return render(); }
  if (a === 'zadat' || a === 'prehled') { st.view = a; if (a === 'prehled') await nacti(); return render(); }
  if (a === 'kalendar') { st.view = a; await Promise.all([nactiKalendar(), nactiLidi()]); return render(); }
  if (a === 'ukoly') { st.view = a; await Promise.all([nactiUkoly(), nactiLidi()]); return render(); }
  if (b.dataset.of) { st.oblastF = b.dataset.of; return render(); }
  if (b.dataset.tyden !== undefined) { st.tyden = b.dataset.tyden === '0' ? 0 : st.tyden + Number(b.dataset.tyden); await nactiKalendar(); return render(); }
  if (b.dataset.uf) { st.ukolF = b.dataset.uf; return render(); }
  if (b.dataset.kf) { st.kdoF = b.dataset.kf; return render(); }
  if (b.dataset.hotovoKal) { const u = st.ukolyTyden.find((x) => String(x.id) === b.dataset.hotovoKal);
    const { error } = await sb.from('tasks').update({ done: !u.done }).eq('id', u.id); if (error) return toast('Chyba: ' + error.message);
    u.done = !u.done; render(); return toast(u.done ? 'Hotovo ✓' : 'Vráceno mezi otevřené'); }
  if (b.dataset.fo) { ulozFormAkce(); st.formAkce.oblast = b.dataset.fo; return render(); }
  if (a === 'novaakce') { st.formAkce = { oblast: 'obchod', title: '', date: ymd(new Date()), cas_od: '', cas_do: '', address: '', contact_name: '', contact_phone: '', employee_id: st.mojeId || '', work_description: '' }; return render(); }
  if (b.dataset.upravitAkci) { const x = st.akce.find((r) => String(r.id) === b.dataset.upravitAkci); st.formAkce = { ...x, puvodni_kdo: x.employee_id, cas_od: x.cas_od?.slice(0, 5) || '', cas_do: x.cas_do?.slice(0, 5) || '', oblast: x.oblast || 'realizace' }; return render(); }
  if (a === 'novyukol') { st.formUkol = {}; return render(); }
  if (a === 'zrusit') { st.formAkce = null; st.formUkol = null; return render(); }
  if (a === 'smazatakci') { if (!confirm('Opravdu smazat tuto akci?')) return;
    const { error } = await sb.from('calendar_events').delete().eq('id', st.formAkce.id); if (error) return toast('Chyba: ' + error.message);
    st.formAkce = null; await nactiKalendar(); render(); return toast('Smazáno'); }
  if (b.dataset.hotovo) { const u = st.ukoly.find((x) => String(x.id) === b.dataset.hotovo);
    const { error } = await sb.from('tasks').update({ done: !u.done }).eq('id', u.id); if (error) return toast('Chyba: ' + error.message);
    u.done = !u.done; render(); return toast(u.done ? 'Hotovo ✓' : 'Vráceno mezi otevřené'); }
  if (a === 'zpet') { st.detail = null; return render(); }
  if (b.dataset.bezfoto !== undefined) { const [f] = st.fotky.splice(Number(b.dataset.bezfoto), 1); if (f) URL.revokeObjectURL(f.url); return render(); }
  if (a === 'odeslat') {
    const text = st.text.trim(); if (!text && !st.fotky.length) return toast('Napiš, co je potřeba.');
    st.busy = true; st.prubeh = st.fotky.length ? `Nahrávám fotky 0/${st.fotky.length}…` : null; render();
    const zaklad = `${st.user.id}/${Date.now()}`; const cesty = new Array(st.fotky.length); let hotovo = 0; let chyba = null;
    // nahrávání po 3 souběžně, ať to na mobilních datech nezamrzne
    let dalsi = 0;
    const pracovnik = async () => { while (dalsi < st.fotky.length && !chyba) { const i = dalsi++; const path = `${zaklad}-${i + 1}.jpg`;
      const { error } = await sb.storage.from('eiva-inbox').upload(path, st.fotky[i].blob, { contentType: 'image/jpeg' });
      if (error) { chyba = error; return; } cesty[i] = path; hotovo++; st.prubeh = `Nahrávám fotky ${hotovo}/${st.fotky.length}…`;
      const btn = app.querySelector('[data-a="odeslat"]'); if (btn) btn.textContent = st.prubeh; } };
    await Promise.all([pracovnik(), pracovnik(), pracovnik()]);
    if (chyba) { st.busy = false; st.prubeh = null; render(); return toast(`Nahrálo se ${hotovo} z ${st.fotky.length} fotek, zbytek ne: ${chyba.message}. Zkus odeslat znovu.`); }
    const strecha = chceStrechu();
    // výměru střechy zpracuje její vlastní úloha, proto záznam nejde do běžné fronty (stav 'nový')
    const { data: novy, error } = await sb.from('eiva_inbox').insert({ obsah: text || '(jen fotky)', typ: st.typ, projekt: st.projekt, foto_url: cesty[0] || null,
      fotky: cesty.map((path, i) => ({ path, ...(st.fotky[i].meta?.vyskaLetu ? { meta: st.fotky[i].meta } : {}) })), zdroj: cesty.length ? 'foto' : 'text',
      ...(strecha ? { stav: 'hotovo', zpracovano: true, zpracovano_kdy: new Date().toISOString(), odpoved_eivy: 'Předáno k výpočtu střechy. Výsledek najdeš u zakázky v záložce Výměra střechy.' } : {}) }).select('id').single();
    let chybaStrechy = null;
    if (!error && strecha) { try { chybaStrechy = await zalozVymeru(novy.id, text); } catch (x) { chybaStrechy = x; }
      if (chybaStrechy) await sb.from('eiva_inbox').update({ stav: 'nový', zpracovano: false, zpracovano_kdy: null, odpoved_eivy: null }).eq('id', novy.id); }
    st.busy = false; st.prubeh = null;
    if (error) { render(); return toast('Neuloženo: ' + error.message); }
    if (chybaStrechy) toast('Záznam je uložený, ale výpočet střechy se nezaložil: ' + chybaStrechy.message);
    st.strecha = null; st.strechaZak = '';
    st.fotky.forEach((f) => URL.revokeObjectURL(f.url)); st.text = ''; st.fotky = []; st.view = 'ted'; await nacti(); render(); if (!chybaStrechy) toast(strecha ? 'Uloženo, střecha se spočítá do hodiny' : 'Uloženo do inboxu');
  }
  const up = () => (document.getElementById('uprava')?.value || '').trim();
  if (a === 'schvalit') return zmenStav({ stav: 'schváleno', schvaleno_kdy: new Date().toISOString(), ...(up() ? { uprava: up() } : {}) }, 'Schváleno – zapíše se při dalším zpracování');
  if (a === 'vratit') { if (!up()) return toast('Napiš, co upravit.'); return zmenStav({ stav: 'vráceno', uprava: up() }, 'Vráceno Eivě'); }
  if (a === 'zamitnout') return zmenStav({ stav: 'zamítnuto' }, 'Zamítnuto');
  if (a === 'doplnit') { if (!up()) return toast('Napiš doplnění.'); return doplnit(up()); }
});

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && st.user && !st.detail && !st.formAkce && !st.formUkol) { await nacti(); if (['dnes', 'ted'].includes(st.view)) await Promise.all([nactiDnes(), nactiJinde()]); render(); }
});

sb.auth.onAuthStateChange((_ev, session) => {
  st.user = session?.user || null;
  if (st.user) sb.from('profiles').select('employee_id').eq('id', st.user.id).maybeSingle().then(({ data }) => { st.mojeId = data?.employee_id ?? null; });
  setTimeout(async () => { if (st.user) { const { data } = await sb.from('profiles').select('employee_id').eq('id', st.user.id).maybeSingle(); st.mojeId = data?.employee_id ?? null; await Promise.all([nacti(), nactiLidi(), nactiDnes(), nactiJinde()]); } render(); }, 0);
});
