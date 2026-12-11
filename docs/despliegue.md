# Despliegue del piloto (sin dominio)

Orden recomendado: Supabase → API → Web → volver a la API con la dirección de la web.

## 1. Supabase
1. Crear un proyecto.
2. En el editor SQL ejecutar, en este orden: `supabase/migrations/0001_esquema_inicial.sql`, `0002_pedidos_tiempo_real.sql`, `0003_club.sql`, `0004_llamados.sql` y `supabase/seed.sql` (15 mesas). `seed_demo.sql` es opcional y solo sirve para ver el dashboard con datos; no cargarlo en el piloto real.
3. Carta inicial: ejecutar `supabase/carta_cafe_central.sql` (6 categorías, 20 productos con precios de referencia; editar antes o corregir después en `/admin/carta`).
4. Authentication → crear el primer usuario (el administrador) y copiar su UUID.
5. Insertar su ficha: `insert into staff (id, nombre, rol, activo) values ('<uuid>', 'Nombre', 'admin', true);`
6. Anotar: URL del proyecto, `service_role key`, `anon key` y el JWT secret (Settings → API).

## 2. API en Render
1. New → Blueprint, elegir el repo `cafeteria-backend` (usa `render.yaml`).
2. Completar `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `WEB_URL` (la de la web, paso 3). Más adelante, en Environment, se pueden añadir `SENTRY_DSN`, `CORREO_WEBHOOK_URL` y `CORREO_WEBHOOK_SECRET` (y `SUPABASE_JWT_SECRET` solo si el proyecto aún firma con HS256).
3. Comprobar `https://<api>.onrender.com/health`.
4. El plan gratuito duerme tras unos minutos sin tráfico y la primera petición tarda ~30 s. El repositorio incluye un flujo de GitHub Actions (`Mantener activo`) que consulta `/health` cada 10 minutos; con clientes reales conviene el plan de pago más barato.

## 3. Web en Cloudflare Workers
```bash
pnpm install
NUXT_PUBLIC_API_URL=https://<api>.onrender.com \
NUXT_PUBLIC_SUPABASE_URL=https://<proyecto>.supabase.co \
NUXT_PUBLIC_SUPABASE_KEY=<anon key> \
NUXT_PUBLIC_SITE_URL=https://<nombre>.<cuenta>.workers.dev \
NUXT_PUBLIC_NOMBRE_LOCAL="Nombre del local" \
NUXT_PUBLIC_YAPE_NUMERO=<número de Yape/Plin> \
pnpm build && npx wrangler deploy
```
Después, en la API poner `WEB_URL` con esa misma dirección (CORS y enlaces de baja).

## 4. Qué NO hacer todavía
- No imprimir los QR definitivos hasta que la dirección de la web sea la final: el QR lleva la URL dentro. Cambiar de `workers.dev` a un dominio propio obliga a reimprimir.
- No activar pasarela de pago: el cobro es por Yape/Plin directo (confirmado por el mesero) o en caja; el webhook de pagos es genérico.

## 5. Monitoreo
Con `SENTRY_DSN` la API envía los errores 5xx a Sentry. Sin la variable no envía nada. Además, `/health` sirve para un monitor externo (UptimeRobot u otro).
