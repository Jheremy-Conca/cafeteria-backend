-- Carta inicial de Café Central. Los precios están en céntimos de sol (1200 = S/ 12.00).
-- Lista para ejecutar tal cual; los precios se pueden ajustar luego en /admin/carta.
-- Se puede ejecutar de nuevo: si ya hay productos, no hace nada.
do $$
begin
  if exists (select 1 from products) then
    raise notice 'Ya hay productos; no se carga la carta.';
    return;
  end if;

  insert into categories (nombre, orden) values
    ('Cafés calientes', 1),
    ('Cafés fríos', 2),
    ('Infusiones y chocolate', 3),
    ('Desayunos', 4),
    ('Sándwiches', 5),
    ('Postres', 6);

  insert into products (categoria_id, nombre, descripcion, precio, destino)
  select c.id, p.nombre, p.descripcion, p.precio, p.destino::destino_producto
  from (values
    ('Cafés calientes', 'Espresso', 'Café corto e intenso', 700, 'barra'),
    ('Cafés calientes', 'Americano', 'Espresso con agua caliente', 800, 'barra'),
    ('Cafés calientes', 'Cappuccino', 'Espresso con leche vaporizada y espuma', 1100, 'barra'),
    ('Cafés calientes', 'Latte', 'Espresso con abundante leche suave', 1200, 'barra'),
    ('Cafés calientes', 'Mocaccino', 'Espresso, chocolate y leche', 1300, 'barra'),
    ('Cafés fríos', 'Iced Latte', 'Espresso con leche fría y hielo', 1300, 'barra'),
    ('Cafés fríos', 'Cold Brew', 'Café infusionado en frío por 12 horas', 1400, 'barra'),
    ('Cafés fríos', 'Frappé de caramelo', 'Café frapeado con salsa de caramelo', 1600, 'barra'),
    ('Infusiones y chocolate', 'Chocolate caliente', 'Chocolate de taza con leche', 1200, 'barra'),
    ('Infusiones y chocolate', 'Té helado de maracuyá', 'Té negro frío con pulpa de maracuyá', 1000, 'barra'),
    ('Infusiones y chocolate', 'Infusión de hierbas', 'Manzanilla, hierba luisa o anís', 600, 'barra'),
    ('Desayunos', 'Pan con chicharrón', 'Pan francés, chicharrón, camote y salsa criolla', 1800, 'cocina'),
    ('Desayunos', 'Tostadas con palta', 'Pan de molde tostado, palta y huevo', 1500, 'cocina'),
    ('Desayunos', 'Tostadas con mermelada', 'Dos tostadas con mantequilla y mermelada', 900, 'cocina'),
    ('Sándwiches', 'Sándwich de pollo', 'Pollo deshilachado, lechuga y mayonesa', 1600, 'cocina'),
    ('Sándwiches', 'Sándwich mixto', 'Jamón y queso a la plancha', 1300, 'cocina'),
    ('Sándwiches', 'Triple de palta', 'Palta, tomate y huevo en pan de molde', 1400, 'cocina'),
    ('Postres', 'Cheesecake de maracuyá', 'Porción con base de galleta', 1400, 'cocina'),
    ('Postres', 'Torta de chocolate', 'Porción húmeda con cobertura', 1300, 'cocina'),
    ('Postres', 'Alfajor', 'Alfajor de manjar blanco', 500, 'cocina')
  ) as p(categoria, nombre, descripcion, precio, destino)
  join categories c on c.nombre = p.categoria;

  -- Opciones de los cafés con leche
  insert into product_options (producto_id, nombre, precio_extra)
  select pr.id, o.nombre, o.extra
  from products pr
  cross join (values ('Tamaño grande', 200), ('Leche de almendras', 200), ('Shot extra', 300)) as o(nombre, extra)
  where pr.nombre in ('Cappuccino', 'Latte', 'Mocaccino', 'Iced Latte');

  insert into product_options (producto_id, nombre, precio_extra)
  select pr.id, o.nombre, o.extra
  from products pr
  cross join (values ('Tamaño grande', 200), ('Shot extra', 300)) as o(nombre, extra)
  where pr.nombre in ('Espresso', 'Americano', 'Cold Brew');
end $$;
