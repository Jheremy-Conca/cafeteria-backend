# Cafetería · API

API REST (NestJS) de la app de gestión de la cafetería.

## Desarrollo

```bash
pnpm install
cp .env.example .env
pnpm start:dev
```

- `GET /health` comprueba que la api responde.
- `src/shared/` contiene los esquemas Zod y tipos; el frontend mantiene una copia idéntica.
- `supabase/migrations/` tiene las tablas y las reglas RLS; `supabase/seed.sql` crea las 15 mesas.

## Pruebas

```bash
pnpm test
pnpm typecheck
```

## Rutas (fase 1)

| Ruta | Acceso |
| --- | --- |
| `GET /menu` | pública, categorías visibles con productos |
| `GET /mesas/token/:token` | pública, resuelve el QR |
| `GET /admin/menu`, `POST/PATCH/DELETE /categorias`, `/productos` | admin |
| `PATCH /productos/:id/agotado` | admin, mesero, barra |
| `GET /mesas`, `PATCH /mesas/:id`, `POST /mesas/:id/rotar-token` | admin (listar también mesero) |

## Pedidos y pagos (fase 2)

| Ruta | Acceso |
| --- | --- |
| `POST /pedidos` | pública; clave de idempotencia, máx. 5 por minuto por mesa; los precios salen de la base |
| `GET /pedidos/:id`, `POST /pedidos/:id/cancelar` | pública (solo en "recibido") |
| `GET /pedidos`, `PATCH /pedidos/:id/estado` | admin, mesero (sus mesas), barra |
| `POST /pedidos/:id/pago-caja` | admin, mesero |
| `POST /pagos/webhook` | firma HMAC-SHA256 en `x-signature` con `PASARELA_WEBHOOK_SECRET` |

El formato del webhook es genérico: al elegir pasarela hay que adaptar `webhookPagoSchema` y el encabezado de la firma. Aplicar también `supabase/migrations/0002_pedidos_tiempo_real.sql`.

## Dashboard y cuellos de botella (fase 3)

| Ruta | Acceso |
| --- | --- |
| `GET /metricas?dias=7` | admin; ventas, pedidos por día y hora, productos más vendidos, tiempo por etapa, cuello de botella y alertas de pedidos atrasados |

Los umbrales por etapa están en `src/metricas/metricas.calculo.ts` (`ETAPAS`). Las horas se agrupan en hora de Lima.

### Datos de prueba

`supabase/seed_demo.sql` (después de `seed.sql`) carga una carta de ejemplo, tres clientes, 30 días de pedidos cerrados y cuatro pedidos abiertos, uno de ellos atrasado. Solo para desarrollo; si ya hay productos no hace nada.
