-- Esquema inicial de la cafetería. Precios en céntimos de sol.
create extension if not exists pgcrypto;

create type rol_staff as enum ('admin', 'mesero', 'barra');
create type destino_producto as enum ('barra', 'cocina');
create type estado_pedido as enum
  ('recibido','confirmado','en_preparacion','listo','servido','cerrado','cancelado');
create type metodo_pago as enum ('yape', 'plin', 'caja');
create type estado_pago as enum ('pendiente', 'pagado', 'fallido', 'reembolsado');

create table staff (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  rol rol_staff not null,
  activo boolean not null default true
);

create table tables (
  id uuid primary key default gen_random_uuid(),
  numero int not null unique check (numero between 1 and 15),
  zona text,
  token text not null unique default encode(gen_random_bytes(18), 'hex'),
  activa boolean not null default true,
  mesero_id uuid references staff(id) on delete set null
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  orden int not null default 0,
  visible boolean not null default true
);

create table products (
  id uuid primary key default gen_random_uuid(),
  categoria_id uuid not null references categories(id),
  nombre text not null,
  descripcion text,
  foto_url text,
  precio int not null check (precio >= 0),
  agotado boolean not null default false,
  destino destino_producto not null
);

create table product_options (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references products(id) on delete cascade,
  nombre text not null,
  precio_extra int not null default 0 check (precio_extra >= 0)
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  correo text unique,
  acepta_ofertas boolean not null default false,
  consentimiento_en timestamptz,
  ultimo_pedido timestamptz,
  baja boolean not null default false
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  mesa_id uuid not null references tables(id),
  cliente_id uuid references customers(id),
  estado estado_pedido not null default 'recibido',
  total int not null default 0 check (total >= 0),
  nota text,
  clave_idempotencia uuid unique,
  creado timestamptz not null default now(),
  cerrado timestamptz
);
create index orders_mesa_estado_idx on orders (mesa_id, estado);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references orders(id) on delete cascade,
  producto_id uuid not null references products(id),
  cantidad int not null check (cantidad > 0),
  precio_unitario int not null check (precio_unitario >= 0), -- copiado al pedir
  opciones jsonb not null default '[]'
);

create table order_events (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references orders(id) on delete cascade,
  estado estado_pedido not null,
  staff_id uuid references staff(id),
  hora timestamptz not null default now()
);
create index order_events_pedido_idx on order_events (pedido_id, hora);

create table payments (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references orders(id),
  pasarela text,
  metodo metodo_pago not null,
  id_transaccion text unique,
  estado estado_pago not null default 'pendiente',
  monto int not null check (monto >= 0)
);

create table campaigns (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  dias_inactivo int not null default 21,
  asunto text not null,
  oferta text not null,
  activa boolean not null default true
);

create table campaign_sends (
  id uuid primary key default gen_random_uuid(),
  campana_id uuid not null references campaigns(id),
  cliente_id uuid not null references customers(id),
  codigo text not null unique,
  enviado timestamptz not null default now(),
  vence timestamptz not null default now() + interval '7 days',
  canjeado timestamptz
);

-- RLS en todas las tablas.
alter table staff enable row level security;
alter table tables enable row level security;
alter table categories enable row level security;
alter table products enable row level security;
alter table product_options enable row level security;
alter table customers enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table order_events enable row level security;
alter table payments enable row level security;
alter table campaigns enable row level security;
alter table campaign_sends enable row level security;

create function rol_actual() returns rol_staff
language sql stable security definer set search_path = public as $$
  select rol from staff where id = auth.uid() and activo
$$;

-- Carta: lectura pública solo de lo visible; escritura solo por la api (clave de servicio).
create policy carta_categorias on categories for select using (visible);
create policy carta_productos on products for select using (true);
create policy carta_opciones on product_options for select using (true);

-- Personal: ve su propia ficha; el admin ve todo.
create policy staff_propio on staff for select
  using (id = auth.uid() or rol_actual() = 'admin');

-- Mesas, pedidos y pagos: solo personal autenticado (el cliente pasa por la api).
create policy mesas_staff on tables for select using (rol_actual() is not null);
create policy pedidos_staff on orders for select using (rol_actual() is not null);
create policy items_staff on order_items for select using (rol_actual() is not null);
create policy eventos_staff on order_events for select using (rol_actual() is not null);
create policy pagos_admin on payments for select using (rol_actual() = 'admin');
create policy clientes_admin on customers for select using (rol_actual() = 'admin');
create policy campanas_admin on campaigns for select using (rol_actual() = 'admin');
create policy envios_admin on campaign_sends for select using (rol_actual() = 'admin');
-- Idempotencia: una clave por envío, aunque el pedido se sume a una cuenta abierta.
create table idempotency_keys (
  clave uuid primary key,
  pedido_id uuid not null references orders(id) on delete cascade,
  creado timestamptz not null default now()
);
alter table idempotency_keys enable row level security;

-- Tiempo real para los paneles del personal (las políticas de lectura ya limitan por rol).
alter publication supabase_realtime add table orders, order_items, order_events, payments;
-- Consultas del club: clientes inactivos y envíos recientes.
create index customers_ultimo_pedido_idx on customers (ultimo_pedido) where acepta_ofertas and not baja;
create index campaign_sends_cliente_idx on campaign_sends (cliente_id, enviado);
-- Datos de arranque: 15 mesas con token aleatorio.
insert into tables (numero)
select n from generate_series(1, 15) as n
on conflict (numero) do nothing;

-- Avisos de "llamar al mesero" desde la mesa.
create table llamados (
  id uuid primary key default gen_random_uuid(),
  mesa_id uuid not null references tables(id) on delete cascade,
  creado timestamptz not null default now(),
  atendido timestamptz,
  staff_id uuid references staff(id) on delete set null
);
create unique index llamados_abierto_idx on llamados (mesa_id) where atendido is null;
alter table llamados enable row level security;
create policy llamados_staff on llamados for select using (rol_actual() is not null);
alter publication supabase_realtime add table llamados;
