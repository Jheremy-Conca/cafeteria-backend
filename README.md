# Café Central · API

API REST de una app para cafeterías con pedidos por QR: el cliente pide y paga desde su mesa, el personal atiende en paneles en tiempo real y la administración ve ventas y cuellos de botella.

Es la parte de servidor. La web está en [cafeteria-frontend](https://github.com/Jheremy-Conca/cafeteria-frontend), donde hay capturas de la aplicación.

## Qué resuelve

- **Pedidos** desde el QR de cada mesa, sin cuenta, con clave de idempotencia y límite por mesa. Los precios siempre salen de la base, nunca del navegador.
- **Flujo del pedido:** recibido, confirmado, en preparación, listo, servido y cerrado, con permisos por rol y registro de cada cambio.
- **Pagos** por Yape/Plin directo (el cliente avisa y el personal confirma) y en caja. También hay un webhook genérico firmado por si se elige una pasarela.
- **Llamar al mesero** desde la mesa, con avisos solo para el mesero asignado.
- **Métricas:** ventas, pedidos por día y hora, productos más vendidos, tiempo por etapa y alertas de pedidos atrasados.
- **Club de visitas:** campañas de reactivación con consentimiento, códigos de canje de un solo uso y baja firmada.
- **Personal:** administradores, meseros y barra, con mesas asignadas.

## Tecnología

NestJS 11, Zod, Supabase (Postgres con RLS, Auth y Realtime), `jose` para validar sesiones (JWKS), Jest y Sentry opcional. Corre en Node 22 y se despliega en Render con `render.yaml`.

Roles: `admin`, `mesero`, `barra`. Un guard global exige sesión salvo en las rutas públicas, y el rol se lee de la tabla `staff`.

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

### Pago por Yape/Plin y llamadas al mesero

| Ruta | Acceso |
| --- | --- |
| `POST /pedidos/:id/pago-declarado` | pública; el cliente avisa que pagó por `yape` o `plin` y el pago queda pendiente |
| `POST /pedidos/:id/confirmar-pago`, `POST /pedidos/:id/rechazar-pago` | admin, mesero (sus mesas); el personal comprueba que el dinero llegó |
| `POST /llamados` | pública; una sola llamada abierta por mesa, máx. 3 por minuto |
| `GET /llamados`, `POST /llamados/:id/atender` | admin, mesero (sus mesas), barra (solo ver) |

El pago por Yape/Plin es directo y no usa pasarela: la confirmación es manual y depende de que el personal revise su celular. Aplicar `supabase/migrations/0004_llamados.sql`.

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
