import { supabase } from "./supabase";

const pad = (n) => String(n).padStart(2, "0");
// Datum podle místního času. toISOString() bere UTC, takže z místní půlnoci udělá předchozí den.
export const datumMistni = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function nextRecurrenceDate(dueStr, recurrence) {
  const d = dueStr ? new Date(dueStr.length === 10 ? dueStr + "T00:00:00" : dueStr) : new Date(); // bez termínu se opakuje ode dneška
  if (isNaN(d.getTime())) return null;
  if (recurrence === "denne") d.setDate(d.getDate() + 1);
  else if (recurrence === "tydne") d.setDate(d.getDate() + 7);
  else if (recurrence === "mesicne") { // 31. 1. → 28. 2., ne 3. 3.
    const den = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + 1);
    d.setDate(Math.min(den, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  else return null;
  return datumMistni(d);
}
// Při dokončení opakujícího se úkolu rovnou založí další instanci s posunutým
// termínem — dokud nepřekročí recurrence_until (pokud je nastaveno).
export async function spawnNextRecurrence(task, setTasks) {
  if (!task.recurrence) return;
  const nextDue = nextRecurrenceDate(task.due, task.recurrence);
  if (!nextDue) return;
  if (task.recurrence_until && nextDue > task.recurrence_until) return;
  const { data: row } = await supabase.from("tasks").insert({
    title: task.title, due: nextDue, priority: task.priority, done: false,
    customer_id: task.customer_id || null, contract_id: task.contract_id || null, deal_id: task.deal_id || null,
    created_by: task.created_by || "", assigned_to: task.assigned_to || "",
    visible_to: task.visible_to || [], recurrence: task.recurrence, recurrence_until: task.recurrence_until || null,
  }).select().single();
  if (row && setTasks) setTasks(prev => [...prev, { ...row, customerId: row.customer_id }]);
}
