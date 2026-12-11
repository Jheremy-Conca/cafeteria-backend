-- Avisos de "llamar al mesero" desde la mesa.
create table llamados (
  id uuid primary key default gen_random_uuid(),
  mesa_id uuid not null references tables(id) on delete cascade,
  creado timestamptz not null default now(),
  atendido timestamptz,
  staff_id uuid references staff(id) on delete set null
);
-- Una sola llamada abierta por mesa.
create unique index llamados_abierto_idx on llamados (mesa_id) where atendido is null;
alter table llamados enable row level security;
create policy llamados_staff on llamados for select using (rol_actual() is not null);
alter publication supabase_realtime add table llamados;
