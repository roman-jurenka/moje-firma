// ─── Nabídka jako PDF a rozepsaný e-mail v Poště ────────────────────────────
// Nic se neodesílá — vznikne jen koncept ve složce Rozepsané.
import { supabase } from "./supabase.js";
import { datasheetBlob } from "./datasheety.js";

// Přílohy se v e-mailu zvětší asi o třetinu; 15 MB projde u běžných schránek.
const MAX_PRILOHY = 15 * 1024 * 1024;

// Samostatné HTML nabídky (už se stránkuje samo na .nb-list) → PDF A4.
export async function htmlNabidkyDoPdf(html) {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import("jspdf"), import("html2canvas")]);
  const ram = document.createElement("iframe");
  Object.assign(ram.style, { position: "fixed", left: "-10000px", top: "0", width: "900px", height: "1200px", border: "0" });
  ram.setAttribute("aria-hidden", "true");
  document.body.appendChild(ram);
  try {
    const dok = ram.contentDocument;
    dok.open();
    dok.write(html.replace("</head>", "<style>body{padding:0!important;background:#fff!important}.nb-list{margin:0!important;box-shadow:none!important}</style></head>"));
    dok.close();
    const konec = Date.now() + 20000;
    while (!dok.querySelector(".nb-list-cislo")) {
      if (Date.now() > konec) throw new Error("Nabídku se nepodařilo převést do PDF.");
      await new Promise((r) => setTimeout(r, 100));
    }
    await Promise.all([...dok.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
    // html2canvas neumí object-fit a fotky by zdeformoval — vyříznou se předem
    for (const img of [...dok.images]) {
      const st = ram.contentWindow.getComputedStyle(img);
      const w = img.clientWidth, h = img.clientHeight;
      if (st.objectFit !== "cover" || !w || !h || !img.naturalWidth) continue;
      const c = dok.createElement("canvas");
      c.width = w * 2; c.height = h * 2;
      const k = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
      const dw = img.naturalWidth * k, dh = img.naturalHeight * k;
      c.getContext("2d").drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
      Object.assign(c.style, { width: `${w}px`, height: `${h}px`, display: "block" });
      img.replaceWith(c);
    }
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const listy = [...dok.querySelectorAll(".nb-list")];
    for (let i = 0; i < listy.length; i++) {
      const c = await html2canvas(listy[i], { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false, windowWidth: 900 });
      if (i) pdf.addPage();
      pdf.addImage(c.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, 210, 297);
    }
    return pdf.output("blob");
  } finally {
    ram.remove();
  }
}

const bezpecne = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_");

async function nahrajPrilohu(nazev, blob) {
  const cesta = `odchozi/${crypto.randomUUID()}/${bezpecne(nazev)}`;
  const { error } = await supabase.storage.from("posta").upload(cesta, blob, { contentType: "application/pdf" });
  if (error) throw new Error(`Přílohu ${nazev} se nepodařilo uložit: ${error.message}`);
  return { nazev, typ: "application/pdf", velikost: blob.size, cesta };
}

// Vrací { id, pripojeno, vynechano } — vynechané listy se hlásí uživateli.
export async function ulozKonceptNabidky({ konceptId, komu, predmet, text, nabidky, datasheety }) {
  // nabidky = [{ html, nazevPdf }] — víc variant = víc PDF v jednom e-mailu
  const prilohy = [];
  const vynechano = [];
  let soucet = 0;
  for (const n of nabidky) {
    const pdf = await htmlNabidkyDoPdf(n.html);
    prilohy.push(await nahrajPrilohu(n.nazevPdf, pdf));
    soucet += pdf.size;
  }
  for (const ds of datasheety) {
    try {
      const b = await datasheetBlob(ds);
      if (soucet + b.size > MAX_PRILOHY) { vynechano.push(`${ds.nazev} (přílohy by byly moc velké)`); continue; }
      prilohy.push(await nahrajPrilohu(ds.nazev, b));
      soucet += b.size;
    } catch (e) {
      vynechano.push(e?.message || ds.nazev);
    }
  }
  const pripojeno = prilohy.length - nabidky.length;
  const telo = pripojeno ? text.replace(/\n\n(S pozdravem|S přátelským pozdravem|Děkuji|Hezký den)/i, "\n\nTechnické listy hlavních komponent posílám také v příloze.\n\n$1") : text;
  // Je-li nastavený firemní podpis s logem, použije se místo podpisu opsaného v šabloně
  const { data: aut } = await supabase.from("app_settings").select("value").eq("key", "automatizace").maybeSingle();
  const sLogem = !!String(aut?.value?.podpis_html || "").trim();
  const teloBezPodpisu = sLogem ? telo.replace(/\n\n(S pozdravem|S přátelským pozdravem|S přáním)[\s\S]*$/i, "") : telo;
  const radek = { komu, kopie: "", predmet, telo: teloBezPodpisu, citace: "", podpis_id: sLogem ? -1 : null, prilohy, updated_at: new Date().toISOString() };
  // Opakované vytvoření přepíše původní koncept, ať v Rozepsaných nezůstane stará cena.
  if (konceptId) {
    const { data } = await supabase.from("posta_koncepty").update(radek).eq("id", konceptId).select("id").maybeSingle();
    if (data) return { id: data.id, pripojeno, vynechano };
  }
  const { data, error } = await supabase.from("posta_koncepty").insert(radek).select("id").single();
  if (error) throw new Error(`E-mail se nepodařilo uložit do Rozepsaných: ${error.message}`);
  return { id: data.id, pripojeno, vynechano };
}
