-- Idempotencia: una clave por envío, aunque el pedido se sume a una cuenta abierta.
create table idempotency_keys (
  clave uuid primary key,
  pedido_id uuid not null references orders(id) on delete cascade,
  creado timestamptz not null default now()
);
alter table idempotency_keys enable row level security;

-- Tiempo real para los paneles del personal (las políticas de lectura ya limitan por rol).
alter publication supabase_realtime add table orders, order_items, order_events, payments;
