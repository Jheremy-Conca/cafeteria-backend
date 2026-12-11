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

El pago por Yape/Plin es directo: el cliente avisa que pagó y el mesero lo confirma en su panel. "Llamar al mesero" necesita aplicar `supabase/migrations/0004_llamados.sql`.

## Dashboard y cuellos de botella (fase 3)

| Ruta | Acceso |
| --- | --- |
| `GET /metricas?dias=7` | admin; ventas, pedidos por día y hora, productos más vendidos, tiempo por etapa, cuello de botella y alertas de pedidos atrasados |

Los umbrales por etapa están en `src/metricas/metricas.calculo.ts` (`ETAPAS`). Las horas se agrupan en hora de Lima.

### Datos de prueba

`supabase/seed_demo.sql` (después de `seed.sql`) carga una carta de ejemplo, tres clientes, 30 días de pedidos cerrados y cuatro pedidos abiertos, uno de ellos atrasado. Solo para desarrollo; si ya hay productos no hace nada.

## Club y correos de reactivación (fase 4)

| Ruta | Acceso |
| --- | --- |
| `GET/POST /campanas`, `PATCH /campanas/:id` | admin |
| `GET /campanas/:id/destinatarios` | admin; vista previa de a quién se enviaría hoy |
| `POST /campanas/:id/enviar` | admin; máx. 200 correos por envío |
| `POST /campanas/canjear` | admin, mesero; el código se canjea una sola vez y antes de vencer |
| `GET /club/clientes` | admin; visitas, consentimiento y baja |
| `POST /club/baja` | pública; enlace firmado del correo |

Reglas: solo se escribe a clientes con consentimiento, sin baja, con correo y sin pedidos hace `dias_inactivo` días; nunca a quien recibió otra campaña en los últimos 14 días. Cada correo lleva un código de canje (vigencia de 7 días) y un enlace de baja firmado con `CLUB_SECRET`.

Variables nuevas: `CLUB_SECRET` (cadena larga aleatoria), `NOMBRE_LOCAL` y una de estas dos formas de enviar correo:

- **Webhook (n8n u otro)**, sin dominio propio: `CORREO_WEBHOOK_URL` y, opcional, `CORREO_WEBHOOK_SECRET` (se envía en el encabezado `x-webhook-secret`). La api manda un POST JSON con `para`, `asunto`, `html`, `text` y `urlBaja`; el flujo debe responder 2xx cuando el correo salió. En n8n: nodo Webhook (POST) → nodo Gmail o SMTP "enviar" usando esos campos. Gmail limita los envíos diarios, suficiente para un local.
- **Resend**: `RESEND_API_KEY` y `EMAIL_FROM` (requiere dominio verificado).

Sin ninguna se puede ver la vista previa, pero no enviar. Aplicar `supabase/migrations/0003_club.sql`.

## Personal y asignación de meseros

| Ruta | Acceso |
| --- | --- |
| `GET/POST /personal`, `PATCH /personal/:id` | admin; crea usuarios (Auth + ficha en `staff`), cambia rol o desactiva |
| `PATCH /mesas/:id` con `meseroId` | admin; solo acepta meseros activos |

Al desactivar a un mesero (o cambiarle el rol) sus mesas quedan sin asignar. Un administrador no puede quitarse su propio acceso.
