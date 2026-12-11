-- Datos de prueba: carta, clientes y 30 días de pedidos con su historial.
-- Solo para desarrollo. Requiere haber cargado seed.sql (las 15 mesas).
-- Se puede ejecutar de nuevo: si ya hay productos, no hace nada.
do $$
declare
  cat_id uuid;
  v_dia int;
  v_n int;
  v_pedido uuid;
  v_mesa uuid;
  v_total int;
  v_inicio timestamptz;
  v_hora timestamptz;
  v_prod record;
  v_cant int;
  v_prep numeric;
  v_cliente uuid;
begin
  if exists (select 1 from products) then
    raise notice 'Ya hay productos, no se cargan datos de prueba.';
    return;
  end if;
  if not exists (select 1 from tables) then
    raise exception 'Carga primero seed.sql (mesas).';
  end if;

  -- Carta (precios en céntimos de sol)
  insert into categories (nombre, orden) values
    ('Cafés', 1), ('Bebidas frías', 2), ('Postres', 3), ('Sándwiches', 4);

  insert into products (categoria_id, nombre, descripcion, precio, destino)
  select c.id, p.nombre, p.descripcion, p.precio, p.destino::destino_producto
  from (values
    ('Cafés', 'Espresso', 'Doble, grano de altura', 800, 'barra'),
    ('Cafés', 'Americano', 'Espresso largo', 900, 'barra'),
    ('Cafés', 'Cappuccino', 'Con espuma cremosa', 1200, 'barra'),
    ('Cafés', 'Latte', 'Suave, con leche vaporizada', 1300, 'barra'),
    ('Cafés', 'Mocca', 'Espresso, chocolate y leche', 1400, 'barra'),
    ('Bebidas frías', 'Frappé de café', 'Café helado batido', 1500, 'barra'),
    ('Bebidas frías', 'Limonada', 'Limón y hierbabuena', 1000, 'barra'),
    ('Bebidas frías', 'Chicha morada', 'Casera', 900, 'barra'),
    ('Postres', 'Cheesecake de maracuyá', 'Porción', 1600, 'cocina'),
    ('Postres', 'Brownie con helado', 'Tibio', 1400, 'cocina'),
    ('Postres', 'Alfajor', 'Relleno de manjar blanco', 600, 'cocina'),
    ('Sándwiches', 'Triple de pollo', 'Pollo, palta y huevo', 1800, 'cocina'),
    ('Sándwiches', 'Pan con chicharrón', 'Camote y salsa criolla', 1700, 'cocina'),
    ('Sándwiches', 'Tostada con palta', 'Pan de masa madre', 1500, 'cocina')
  ) as p(categoria, nombre, descripcion, precio, destino)
  join categories c on c.nombre = p.categoria;

  insert into product_options (producto_id, nombre, precio_extra)
  select id, o.nombre, o.extra from products,
    (values ('Leche de almendras', 200), ('Shot extra', 300)) as o(nombre, extra)
  where products.nombre in ('Cappuccino', 'Latte');

  insert into customers (nombre, correo, acepta_ofertas, consentimiento_en, ultimo_pedido)
  values
    ('Lucía Prado', 'lucia.demo@example.com', true, now() - interval '40 days', now() - interval '25 days'),
    ('Marco Vega', 'marco.demo@example.com', true, now() - interval '30 days', now() - interval '3 days'),
    ('Ana Torres', 'ana.demo@example.com', false, null, now() - interval '9 days');

  -- 30 días de pedidos ya cerrados. Más afluencia a media mañana y a la hora de la tarde;
  -- la preparación se alarga los fines de semana para que el dashboard tenga un cuello de botella.
  for v_dia in 1..30 loop
    v_n := 14 + floor(random() * 14)::int
           + case when extract(isodow from now() - (v_dia || ' days')::interval) >= 6 then 8 else 0 end;
    for i in 1..v_n loop
      -- hora de Lima (UTC-5): picos a media mañana (9-12 h) y por la tarde (15-19 h)
      v_inicio := date_trunc('day', now() - (v_dia || ' days')::interval)
        + make_interval(
            hours => 5 + case when random() < 0.5 then 9 + floor(random() * 4)::int else 15 + floor(random() * 5)::int end,
            mins => floor(random() * 60)::int);
      select id into v_mesa from tables order by random() limit 1;
      select id into v_cliente from customers where random() < 0.15 order by random() limit 1;
      insert into orders (mesa_id, cliente_id, estado, total, creado, cerrado)
      values (v_mesa, v_cliente, 'cerrado', 0, v_inicio, v_inicio + interval '40 minutes')
      returning id into v_pedido;

      v_total := 0;
      for v_prod in select id, precio from products order by random() limit 1 + floor(random() * 3)::int loop
        v_cant := 1 + floor(random() * 2)::int;
        insert into order_items (pedido_id, producto_id, cantidad, precio_unitario)
        values (v_pedido, v_prod.id, v_cant, v_prod.precio);
        v_total := v_total + v_cant * v_prod.precio;
      end loop;
      update orders set total = v_total where id = v_pedido;

      v_prep := case when extract(isodow from v_inicio) >= 6 then 9 + random() * 10 else 4 + random() * 6 end;
      v_hora := v_inicio;
      insert into order_events (pedido_id, estado, hora) values (v_pedido, 'recibido', v_hora);
      v_hora := v_hora + make_interval(secs => 30 + random() * 150);
      insert into order_events (pedido_id, estado, hora) values (v_pedido, 'confirmado', v_hora);
      v_hora := v_hora + make_interval(secs => 20 + random() * 160);
      insert into order_events (pedido_id, estado, hora) values (v_pedido, 'en_preparacion', v_hora);
      v_hora := v_hora + make_interval(mins => 1, secs => (v_prep * 60)::int);
      insert into order_events (pedido_id, estado, hora) values (v_pedido, 'listo', v_hora);
      v_hora := v_hora + make_interval(secs => 40 + random() * 120);
      insert into order_events (pedido_id, estado, hora) values (v_pedido, 'servido', v_hora);
      v_hora := v_hora + interval '15 minutes';
      insert into order_events (pedido_id, estado, hora) values (v_pedido, 'cerrado', v_hora);

      insert into payments (pedido_id, metodo, estado, monto)
      values (v_pedido, (array['caja','yape','plin'])[1 + floor(random() * 3)::int]::metodo_pago, 'pagado', v_total);
    end loop;
  end loop;

  -- Algunos pedidos cancelados
  insert into orders (mesa_id, estado, total, creado)
  select id, 'cancelado', 1200, now() - (n || ' days')::interval from tables, generate_series(1, 3) n where numero = n;

  -- Pedidos abiertos ahora, algunos con retraso para ver las alertas
  insert into orders (mesa_id, estado, total, creado)
  select t.id, e.estado::estado_pedido, e.total, now() - (e.min || ' minutes')::interval
  from (values (1, 'recibido', 1200, 6), (2, 'en_preparacion', 2400, 21), (3, 'listo', 1500, 4), (4, 'confirmado', 900, 1)) as e(mesa, estado, total, min)
  join tables t on t.numero = e.mesa;

  insert into order_items (pedido_id, producto_id, cantidad, precio_unitario)
  select o.id, (select id from products order by nombre limit 1), 1, o.total from orders o where o.estado in ('recibido','confirmado','en_preparacion','listo');

  insert into order_events (pedido_id, estado, hora)
  select id, estado, creado from orders where estado in ('recibido','confirmado','en_preparacion','listo');
end $$;
