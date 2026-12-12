// ─── Zápisy z terénu (Můj den) ───────────────────────────────────────────────
// Fotky a odškrtnuté úkoly montéra. Stejná funkce zapisuje rovnou i z fronty
// v telefonu (offlineQueue.js), když zrovna není signál.

// retry(false): bez signálu nečekat na opakované pokusy knihovny, o opakování se stará fronta.
import { supabase } from "./supabase.js";
import { nahratFotkuZakazky } from "./fotkyZakazky.js";

// payload: { soubor (už zmenšený), moznosti, stav } — do `stav` se poznamená hotový
// přenos souboru, aby se při opakování nenahrál podruhé, když chybí jen záznam.
export const zapsatFotkuTeren = (p) => nahratFotkuZakazky(p.soubor, { ...p.moznosti, pripraveno: true, stav: p.stav });

// payload: { prubehId, klic, ano, text, kdo, kdy }
// Úkoly se přečtou čerstvé a změní se jen ten jeden — zápis odeslaný z fronty
// o hodinu později tak nepřepíše, co mezitím odškrtla kancelář.
export async function zapsatUkolZakazky(p) {
  const { data: z, error } = await supabase.from("zakazky_prubeh").select("hotove_ukoly").eq("id", p.prubehId).single().retry(false);
  if (error) throw error;
  const hotove = { ...(z.hotove_ukoly || {}), [p.klic]: p.ano };
  if (!p.ano) delete hotove[p.klic];
  const { data: zmeneno, error: e2 } = await supabase.from("zakazky_prubeh").update({ hotove_ukoly: hotove, updated_at: new Date().toISOString() }).eq("id", p.prubehId).select("id");
  if (e2) throw e2;
  if (!zmeneno?.length) throw new Error("zakázku nejde upravit (chybí oprávnění)");
  const { error: e3 } = await supabase.from("zakazky_poznamky").insert({ prubeh_id: p.prubehId, kdo: p.kdo, text: p.text, created_at: p.kdy });
  if (e3) throw e3;
  return hotove;
}

// payload: { id, done } — úkol z modulu Úkoly. Vrací false, když už v tom stavu byl.
export async function zapsatHotovyUkol(p) {
  const { data: t, error } = await supabase.from("tasks").select("done").eq("id", p.id).single().retry(false);
  if (error) throw error;
  if (!!t.done === p.done) return false;
  const { error: e2 } = await supabase.from("tasks").update({ done: p.done }).eq("id", p.id);
  if (e2) throw e2;
  return true;
}
