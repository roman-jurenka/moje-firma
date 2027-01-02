// Pomocník hodinové úlohy „Výměra střechy“ (stejný výpočet jako v aplikaci).
//   node scripts/vymera-strechy.mjs nahled <soubor s výsledkem dotazu> <ven.jpg>   náhled z base64 na obrázek
//   node scripts/vymera-strechy.mjs mrizka <foto.jpg> <ven.html>                   náhled s mřížkou 0–1 pro odečet rohů
//   node scripts/vymera-strechy.mjs vysky  <vstup.json>                            odkazy na výšky ČÚZK (povrch a terén)
//   node scripts/vymera-strechy.mjs sql    <vstup.json>                            výpočet a hotové SQL k zápisu
// vstup.json: { id, zakazka: { nazev, contract_id }, nazev, eiva_inbox_id, prubeh_id, meta, body, prekazky, nastaveni, poznamkaEivy }
import fs from "node:fs";
import { navrhZVymery, odkazVysky, polohaPlochy, spocitej, VYCHOZI_NASTAVENI } from "../src/vymeraStrechy.js";

const [akce, a, b] = process.argv.slice(2);
const text = (s) => (s == null ? "null" : `'${String(s).replace(/'/g, "''")}'`);
const json = (o) => `${text(JSON.stringify(o))}::jsonb`;

if (akce === "nahled") {
  const m = fs.readFileSync(a, "utf8").match(/\/9j\/[A-Za-z0-9+/=]{1000,}/);
  if (!m) throw new Error("V souboru není náhled JPEG v base64.");
  fs.writeFileSync(b, Buffer.from(m[0], "base64"));
  console.log(`uloženo ${b}`);
} else if (akce === "mrizka") {
  const cary = Array.from({ length: 19 }, (_, i) => (i + 1) * 5).map((p) => `<i style="left:${p}%;top:0;bottom:0;width:1px"></i><i style="top:${p}%;left:0;right:0;height:1px"></i>${p % 10 ? "" : `<b style="left:${p}%;top:0">${p / 100}</b><b style="top:${p}%;left:0">${p / 100}</b>`}`).join("");
  const body = process.argv[5] ? JSON.parse(process.argv[5]) : null;
  const tvar = body ? `<svg viewBox="0 0 1 1" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%"><polygon points="${body.map((q) => q.join()).join(" ")}" fill="rgba(255,120,0,.3)" stroke="red" stroke-width=".002"/></svg>` : "";
  fs.writeFileSync(b, `<style>body{margin:0}div{position:relative;width:1400px}img{width:100%;display:block}i{position:absolute;background:rgba(0,255,255,.45)}b{position:absolute;font:12px sans-serif;background:#000;color:#fff}</style><div><img src="data:image/jpeg;base64,${fs.readFileSync(a).toString("base64")}">${cary}${tvar}</div>`);
  console.log(`uloženo ${b}`);
} else if (akce === "vysky") {
  const x = JSON.parse(fs.readFileSync(a, "utf8"));
  const p = polohaPlochy(x.meta, x.body, x.nastaveni);
  if (!p) console.log("Fotka nemá polohu, výšky z ČÚZK nejdou.");
  else for (const [nazev, bod] of [["hřeben uprostřed", p.hreben], ["střed plochy", p.stred], ["okap vlevo", p.rohy[0]], ["okap vpravo", p.rohy[1]]]) console.log(`${nazev}\n  povrch ${odkazVysky("dmp", bod)}\n  terén  ${odkazVysky("dmr5g", bod)}`);
} else if (akce === "sql") {
  const x = JSON.parse(fs.readFileSync(a, "utf8"));
  const n = { ...VYCHOZI_NASTAVENI, ...x.nastaveni }, v = spocitej({ meta: x.meta, body: x.body, prekazky: x.prekazky || [], nastaveni: n });
  const nazev = x.nazev || "Střecha", id = `nv${Number(x.id)}`;
  const navrh = navrhZVymery(v, n, { id, nazev: `${x.zakazka.nazev} – ${nazev}`, zakaznik: x.zakazka.nazev, contractId: x.zakazka.contract_id ?? null, vytvoril: "Eiva" });
  const shrnuti = `${v.panelu} panelů, ${String(v.kwp).replace(".", ",")} kWp. Okap ${String(v.okap).replace(".", ",")} m, spád ${String(v.spad).replace(".", ",")} m.`;
  console.log(`-- ${shrnuti} rozmezí ${v.rozmezi.join("–")}; upozornění: ${v.upozorneni.join(" ") || "nic"}
with n as (
  insert into public.navrhy_3d (id, nazev, zakaznik, contract_id, data, vytvoril, upravil)
  select ${text(id)}, ${text(navrh.nazev)}, ${text(navrh.zakaznik)}, ${navrh.contractId ?? "null"}, ${json(navrh)}, 'Eiva', 'Eiva'
  where exists (select 1 from public.vymery_strech where id = ${Number(x.id)} and stav = 'ceka')
  on conflict (id) do update set data = excluded.data, nazev = excluded.nazev, upravil = 'Eiva' where navrhy_3d.upravil = 'Eiva' returning id),
v as (
  update public.vymery_strech set prubeh_id = ${Number(x.prubeh_id)}, nazev = ${text(nazev)}, body = ${json(x.body)}, prekazky = ${json(x.prekazky || [])}, nastaveni = ${json(n)}, vysledek = ${json(v)},
    stav = 'ke_kontrole', otazka = ${text(x.poznamkaEivy || null)}, navrh3d_id = ${text(id)}, updated_at = now()
  where id = ${Number(x.id)} and stav = 'ceka' returning prubeh_id, eiva_inbox_id),
e as (
  update public.eiva_inbox set odpoved_eivy = ${text(`Střecha spočítaná: ${shrnuti} Zkontroluj rohy u zakázky ${x.zakazka.nazev}, záložka Výměra střechy.`)} where id = (select eiva_inbox_id from v) returning id)
insert into public.notifications (user_name, title, message, link_type, link_id)
select 'Roman Jurenka', 'Střecha spočítaná', ${text(`${x.zakazka.nazev}: ${shrnuti} Zkontroluj rohy.`)}, 'prubeh', prubeh_id from v returning id;`);
} else { console.error("Použití: nahled | mrizka | vysky | sql"); process.exit(1); }
