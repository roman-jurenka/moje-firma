// Co z vybraných dokladů ještě není ve Frontě k přiřazení. Čisté funkce (testuje e2e/faktury-posta.spec.js).
const holy = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "");

// Trvalé označení přílohy v invoice_queue.email_uid — podle něj se nic nenačte dvakrát.
export const uidPrilohy = (d) => `posta:${d.zprava_id}:${d.klic}`.slice(0, 300);

// fronta: [{ email_uid, invoice_number }] — všechny doklady včetně zamítnutých.
// Doklad je ve frontě, když sedí příloha (i přeposlaná v jiné zprávě), nebo když
// název souboru či předmět obsahuje číslo už zapsané faktury (aspoň 6 číslic).
export function chybiVeFronte(doklady, fronta) {
  const uid = new Set(), klice = new Set(), cisla = [];
  for (const f of fronta) {
    const u = String(f.email_uid || "");
    uid.add(u);
    const m = u.match(/^posta:\d+:(.+)$/);
    if (m) klice.add(m[1]);
    const c = holy(f.invoice_number);
    if (c.replace(/\D/g, "").length >= 6) cisla.push(c);
  }
  return doklady.filter((d) => {
    if (uid.has(uidPrilohy(d)) || klice.has(d.klic)) return false;
    const nazev = holy(d.nazev), predmet = holy(d.predmet);
    return !cisla.some((c) => nazev.includes(c) || predmet.includes(c));
  });
}
