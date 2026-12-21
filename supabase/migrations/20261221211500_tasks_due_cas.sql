-- Čas úkolu (volitelný). Úkol s časem se v Eivě ukazuje jako milník dne.
alter table public.tasks add column if not exists due_cas time;
