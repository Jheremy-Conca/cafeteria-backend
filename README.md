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
