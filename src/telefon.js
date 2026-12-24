// Telefonní čísla v jednom tvaru: „+420 702 172 622“.
// Stejná funkce srovnatTelefon je v supabase/functions/web-poptavka a ve stránce FVE hlídání — při změně upravit všude.

// Zvládne číslo s předvolbou, s 00, bez ní i zdvojenou předvolbu. Neúplné vrátí null.
export function srovnatTelefon(predvolba, cislo) {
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

// Ruční zadání v appce → tvar k uložení. Co není jedno celé číslo (dvě čísla, poznámka
// „702… (syn)“, neúplné číslo), zůstane přesně tak, jak to člověk napsal — nic se neztratí.
export function telefonKUlozeni(v) {
  const t = String(v ?? "").trim();
  if (!t || !/^[+\d\s()./-]+$/.test(t)) return t;
  return srovnatTelefon("+420", t) || t;
}
