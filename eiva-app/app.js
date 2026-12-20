import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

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
  back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>'
};

const st = { view: 'zadat', typ: 'pokyn', projekt: null, text: '', foto: null, fotoUrl: null, filter: 'vse', rows: [], detail: null, busy: false, user: null,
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
    return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
  } catch { return file; }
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
const NAZEV = { zadat: 'Eiva · Inbox', prehled: 'Požadavky', kalendar: 'Kalendář', ukoly: 'Úkoly' };

function render() {
  if (!st.user) return renderLogin();
  if (st.detail) return renderDetail();
  if (st.formAkce) return renderFormAkce();
  if (st.formUkol) return renderFormUkol();
  const nove = st.rows.filter((r) => r.stav === 'nový').length;
  const head = `<header><div class="hrow"><div class="brand"><div class="logo" style="color:#14202E">${icon.bolt}</div>
    <div><h1>${NAZEV[st.view]}</h1><div class="sub">Jurenka Elektro</div></div></div>
    <button class="hbtn" data-a="prehled">${nove} nové</button></div>
    ${st.view === 'prehled' ? `<a class="go" href="${CLAUDE_URL}" target="_blank" rel="noopener">${icon.bolt}<span><b>Zpracuj${nove ? ` (${nove} nové)` : ''}</b><small>Otevře Clauda s pokynem „Eivo, inbox“</small></span></a>` : ''}
    </header>`;
  const nb = (v, ic, l) => `<button class="${st.view === v ? 'on' : ''}" data-a="${v}">${ic}${l}</button>`;
  const nav = `<nav>${nb('zadat', icon.plus, 'Zadat')}${nb('prehled', icon.list, 'Přehled')}${nb('kalendar', icon.cal, 'Kalendář')}${nb('ukoly', icon.check, 'Úkoly')}</nav>`;
  const telo = { zadat: zadatHtml, prehled: prehledHtml, kalendar: kalendarHtml, ukoly: ukolyHtml }[st.view]();
  app.innerHTML = head + telo + nav;
  const ta = document.getElementById('text');
  if (ta) ta.addEventListener('input', (e) => { st.text = e.target.value; });
}

function zadatHtml() {
  return `<main>
    <div class="seg" role="group" aria-label="Typ záznamu">
      <button class="${st.typ === 'poznámka' ? 'on' : ''}" data-typ="poznámka">Poznámka</button>
      <button class="${st.typ === 'pokyn' ? 'on' : ''}" data-typ="pokyn">Pokyn</button></div>
    <div class="field"><label for="text">Co je potřeba</label>
      <textarea id="text" placeholder="Např. Nacenit FVE pro Novákovou, Šumperk, střecha na jih, chce baterii.">${esc(st.text)}</textarea>
      <div class="hint">${icon.mic} Diktuj mikrofonem na klávesnici iPhonu</div></div>
    <div class="field"><div class="lbl">Projekt <span>(nepovinné – Eiva zařadí sama)</span></div>
      <div class="chips"><button class="chip ${!st.projekt ? 'on' : ''}" data-proj="">Automaticky</button>
      ${PROJEKTY.map((p) => `<button class="chip ${st.projekt === p ? 'on' : ''}" data-proj="${esc(p)}">${esc(p)}</button>`).join('')}</div></div>
    ${st.foto ? `<div class="thumb"><img src="${st.fotoUrl}" alt="Vybraná fotka"><button data-a="bezfoto">Odebrat fotku</button></div>`
      : `<label class="photo">${icon.cam} Přidat fotku<input type="file" accept="image/*" id="foto" hidden></label>`}
    <button class="primary" data-a="odeslat" ${st.busy ? 'disabled' : ''}>${st.busy ? 'Ukládám…' : 'Odeslat do inboxu'}</button>
  </main>`;
}

function card(r) {
  const [lab, cls] = STAV[r.stav] || [r.stav, 's-gray'];
  return `<button class="card" data-id="${r.id}"><div class="meta"><span>${r.typ === 'pokyn' ? 'Pokyn' : 'Poznámka'} · ${esc(r.projekt || 'automaticky')} · ${cas(r.vytvoreno)}</span>
    <span class="pill ${cls}">${lab}</span></div><div class="txt">${esc(r.obsah)}</div>
    ${r.odpoved_eivy ? `<div class="ans"><b>Eiva:</b> ${esc(r.odpoved_eivy)}</div>` : ''}${r.foto_url || r.foto_onedrive ? '<div class="hint">Fotka přiložena</div>' : ''}</button>`;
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
      <div class="field"><label for="u_prio">Priorita</label><select id="u_prio" class="sel"><option>Střední</option><option>Vysoká</option><option>Nízká</option></select></div></div>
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
  if (r.foto_onedrive) {
    const el = document.getElementById('img'); if (el) el.innerHTML = `<a class="sec" style="display:flex;align-items:center;justify-content:center;text-decoration:none" href="${esc(r.foto_onedrive)}" target="_blank" rel="noopener">📷 Fotka je na OneDrive – otevřít</a>`;
  } else if (r.foto_url) {
    const { data } = await sb.storage.from('eiva-inbox').createSignedUrl(r.foto_url, 600);
    const el = document.getElementById('img'); if (data && el) el.innerHTML = `<img class="detimg" src="${data.signedUrl}" alt="Fotka k požadavku">`;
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
    const { data: ukol, error } = await sb.from('tasks').insert({ title: v('u_title'), assigned_to: kdo || null, due: v('u_due') || null, priority: v('u_prio'),
      description: v('u_popis') || null, done: false, created_by: ja, visible_to: [...new Set([kdo, ja].filter(Boolean))] }).select().single();
    if (error) return toast('Neuloženo: ' + error.message);
    if (kdo && kdo !== ja) await sb.from('notifications').insert({ user_name: kdo, title: 'Nový úkol', message: `${ja || 'Eiva'} ti zadal: ${ukol.title}${ukol.due ? ' (do ' + new Date(ukol.due).toLocaleDateString('cs-CZ') + ')' : ''}`, link_type: 'task', link_id: ukol.id });
    st.formUkol = null; await nactiUkoly(); render(); toast('Úkol uložen');
  }
});

async function zmenStav(patch, zprava) {
  const { error } = await sb.from('eiva_inbox').update(patch).eq('id', st.detail.id);
  if (error) return toast('Chyba: ' + error.message);
  toast(zprava); st.detail = null; await nacti(); render();
}

app.addEventListener('change', async (e) => {
  if (e.target.id === 'foto' && e.target.files[0]) {
    st.foto = await zmensit(e.target.files[0]); st.fotoUrl = URL.createObjectURL(st.foto); render();
  }
});

app.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.a;
  if (b.dataset.typ) { st.typ = b.dataset.typ; return render(); }
  if (b.dataset.proj !== undefined) { st.projekt = b.dataset.proj || null; return render(); }
  if (b.dataset.f) { st.filter = b.dataset.f; return render(); }
  if (b.dataset.id) { st.detail = st.rows.find((r) => String(r.id) === b.dataset.id); return render(); }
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
  if (a === 'bezfoto') { st.foto = null; st.fotoUrl = null; return render(); }
  if (a === 'odeslat') {
    const text = st.text.trim(); if (!text && !st.foto) return toast('Napiš, co je potřeba.');
    st.busy = true; render();
    let foto_url = null;
    if (st.foto) {
      foto_url = `${st.user.id}/${Date.now()}.jpg`;
      const { error } = await sb.storage.from('eiva-inbox').upload(foto_url, st.foto, { contentType: 'image/jpeg' });
      if (error) { st.busy = false; render(); return toast('Fotku se nepodařilo nahrát: ' + error.message); }
    }
    const { error } = await sb.from('eiva_inbox').insert({ obsah: text || '(jen fotka)', typ: st.typ, projekt: st.projekt, foto_url, zdroj: st.foto ? 'foto' : 'text' });
    st.busy = false;
    if (error) { render(); return toast('Neuloženo: ' + error.message); }
    st.text = ''; st.foto = null; st.fotoUrl = null; await nacti(); render(); toast('Uloženo do inboxu');
  }
  const up = () => (document.getElementById('uprava')?.value || '').trim();
  if (a === 'schvalit') return zmenStav({ stav: 'schváleno', schvaleno_kdy: new Date().toISOString(), ...(up() ? { uprava: up() } : {}) }, 'Schváleno – zapíše se při dalším zpracování');
  if (a === 'vratit') { if (!up()) return toast('Napiš, co upravit.'); return zmenStav({ stav: 'vráceno', uprava: up() }, 'Vráceno Eivě'); }
  if (a === 'zamitnout') return zmenStav({ stav: 'zamítnuto' }, 'Zamítnuto');
  if (a === 'doplnit') { if (!up()) return toast('Napiš doplnění.'); return zmenStav({ stav: 'nový', obsah: st.detail.obsah + '\n\nDoplnění: ' + up() }, 'Doplněno – čeká na zpracování'); }
});

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && st.user && !st.detail && !st.formAkce && !st.formUkol) { await nacti(); render(); }
});

sb.auth.onAuthStateChange((_ev, session) => {
  st.user = session?.user || null;
  if (st.user) sb.from('profiles').select('employee_id').eq('id', st.user.id).maybeSingle().then(({ data }) => { st.mojeId = data?.employee_id ?? null; });
  setTimeout(async () => { if (st.user) await nacti(); render(); }, 0);
});
