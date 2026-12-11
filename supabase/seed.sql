-- Datos de arranque: 15 mesas con token aleatorio.
insert into tables (numero)
select n from generate_series(1, 15) as n
on conflict (numero) do nothing;
