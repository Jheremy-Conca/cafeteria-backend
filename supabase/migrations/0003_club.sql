-- Consultas del club: clientes inactivos y envíos recientes.
create index customers_ultimo_pedido_idx on customers (ultimo_pedido) where acepta_ofertas and not baja;
create index campaign_sends_cliente_idx on campaign_sends (cliente_id, enviado);
