// Adresa odesílatele e-mailů. Stejná kopie je ve funkcích posta, automatizace a servis-zprava-odeslat.
// Adresa je vždy skutečná schránka (SMTP_USER), ze SMTP_FROM se bere jen jméno. V prosinci 2026 tam byl
// překlep v doméně (jurenka-elektro.cz neexistuje) a odpovědi zákazníků se vracely jako nedoručitelné.
export function odesilatel(from, user) {
  const adresa = String(user || "").trim();
  const zFrom = String(from || "").trim();
  if (!/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(adresa)) return zFrom || adresa; // přihlašovací jméno není e-mail
  const jmeno = (zFrom.match(/^(.*?)<[^>]*>$/)?.[1] || "").replace(/["\r\n]/g, "").trim() || "Jurenka elektro s.r.o.";
  return `"${jmeno}" <${adresa}>`;
}
