// ─── Náhled předvyplněné zkušební zprávy (technická kontrola FVE) ───────────
// Zpráva vykreslená stejně jako v PDF (záhlaví/zápatí podle firmy + obsah
// z htmlKontroly), zmenšená na šířku okna — funguje i na mobilu, bez stahování.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { htmlKontroly, grafikaHlavicky } from "./kontrolaFve.js";

const A4 = 794; // šířka stránky v px (stejně jako při tvorbě PDF)

export default function NahledKontroly({ h, firma }) {
  const obal = useRef(null);
  const stranka = useRef(null);
  const [grafika, setGrafika] = useState(null);
  const [meritko, setMeritko] = useState(1);
  const [vyska, setVyska] = useState(0);

  useEffect(() => {
    let platne = true;
    grafikaHlavicky(h?.hlavicka, firma || {}).then((g) => platne && setGrafika(g)).catch(() => platne && setGrafika(null));
    return () => { platne = false; };
  }, [h?.hlavicka, firma]);

  // přepočet měřítka a výšky při změně šířky okna nebo obsahu
  useLayoutEffect(() => {
    const prepocet = () => {
      const k = Math.min(1, (obal.current?.clientWidth || A4) / A4);
      setMeritko(k);
      setVyska((stranka.current?.offsetHeight || 0) * k);
    };
    prepocet();
    const ro = new ResizeObserver(prepocet);
    if (obal.current) ro.observe(obal.current);
    if (stranka.current) ro.observe(stranka.current);
    return () => ro.disconnect();
  }, [h, grafika]);

  if (!h) return null;
  return (
    <div ref={obal} style={{ width: "100%", overflow: "hidden", height: vyska || undefined, background: "#e5e7eb", borderRadius: 6 }}>
      <div ref={stranka} style={{ width: A4, background: "#fff", transform: `scale(${meritko})`, transformOrigin: "top left", boxShadow: "0 1px 4px #0002" }}>
        {grafika && <img src={grafika.zahlavi} alt="" style={{ width: "100%", display: "block" }} />}
        <div dangerouslySetInnerHTML={{ __html: htmlKontroly(h) }} />
        {grafika && <img src={grafika.zapati} alt="" style={{ width: "100%", display: "block", marginTop: 12 }} />}
      </div>
    </div>
  );
}
