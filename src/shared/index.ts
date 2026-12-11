import { z } from 'zod';

export const ROLES_STAFF = ['admin', 'mesero', 'barra'] as const;
export const DESTINOS = ['barra', 'cocina'] as const;
export const ESTADOS_PEDIDO = [
  'recibido',
  'confirmado',
  'en_preparacion',
  'listo',
  'servido',
  'cerrado',
  'cancelado',
] as const;
export const METODOS_PAGO = ['yape', 'plin', 'caja'] as const;
export const ESTADOS_PAGO = ['pendiente', 'pagado', 'fallido', 'reembolsado'] as const;

export const NUMERO_MESAS = 15;

export type RolStaff = (typeof ROLES_STAFF)[number];
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];

/** Se puede cancelar solo hasta "en preparación" (inclusive). */
export function puedeCancelar(estado: EstadoPedido): boolean {
  return ['recibido', 'confirmado', 'en_preparacion'].includes(estado);
}

const SIGUIENTE: Partial<Record<EstadoPedido, EstadoPedido>> = {
  recibido: 'confirmado',
  confirmado: 'en_preparacion',
  en_preparacion: 'listo',
  listo: 'servido',
  servido: 'cerrado',
};

export function siguienteEstado(estado: EstadoPedido): EstadoPedido | null {
  return SIGUIENTE[estado] ?? null;
}

export const itemPedidoSchema = z.object({
  productoId: z.string().uuid(),
  cantidad: z.number().int().min(1).max(20),
  opciones: z.array(z.string().uuid()).default([]),
});

export const crearPedidoSchema = z.object({
  tokenMesa: z.string().min(16),
  claveIdempotencia: z.string().uuid(),
  nota: z.string().max(300).optional(),
  items: z.array(itemPedidoSchema).min(1).max(50),
  cliente: z
    .object({
      nombre: z.string().min(1).max(80),
      correo: z.string().email().optional(),
      aceptaOfertas: z.boolean().default(false),
    })
    .optional(),
});

export const cambiarEstadoSchema = z.object({
  estado: z.enum(ESTADOS_PEDIDO),
});

export const productoSchema = z.object({
  categoriaId: z.string().uuid(),
  nombre: z.string().min(1).max(80),
  descripcion: z.string().max(300).optional(),
  fotoUrl: z.string().url().optional(),
  precio: z.number().int().min(0), // en céntimos de sol
  agotado: z.boolean().default(false),
  destino: z.enum(DESTINOS),
});

export type CrearPedido = z.infer<typeof crearPedidoSchema>;
export type Producto = z.infer<typeof productoSchema>;

export const categoriaSchema = z.object({
  nombre: z.string().min(1).max(60),
  orden: z.number().int().min(0).default(0),
  visible: z.boolean().default(true),
});

export const productoActualizarSchema = productoSchema.partial();
export const categoriaActualizarSchema = categoriaSchema.partial();

export const mesaActualizarSchema = z.object({
  zona: z.string().max(40).nullable().optional(),
  activa: z.boolean().optional(),
  meseroId: z.string().uuid().nullable().optional(),
});

export type Categoria = z.infer<typeof categoriaSchema>;

export const cancelarPedidoSchema = z.object({}).optional();

/** Cuerpo que la api espera de la pasarela (se adapta al formato real de la pasarela elegida). */
export const webhookPagoSchema = z.object({
  idTransaccion: z.string().min(1),
  pedidoId: z.string().uuid(),
  metodo: z.enum(['yape', 'plin']),
  estado: z.enum(['pagado', 'fallido']),
  monto: z.number().int().min(0),
});
export type WebhookPago = z.infer<typeof webhookPagoSchema>;

export const campanaSchema = z.object({
  nombre: z.string().min(1).max(80),
  diasInactivo: z.number().int().min(7).max(365).default(21),
  asunto: z.string().min(1).max(120),
  oferta: z.string().min(1).max(200),
  activa: z.boolean().default(true),
});
export const campanaActualizarSchema = campanaSchema.partial();
export type Campana = z.infer<typeof campanaSchema>;

export const canjearSchema = z.object({
  codigo: z
    .string()
    .trim()
    .min(4)
    .max(16)
    .transform((s) => s.toUpperCase()),
});

export const bajaSchema = z.object({
  clienteId: z.string().uuid(),
  firma: z.string().regex(/^[0-9a-f]{64}$/),
});

export const personalSchema = z.object({
  nombre: z.string().trim().min(1).max(60),
  correo: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(72),
  rol: z.enum(ROLES_STAFF),
});
export type Personal = z.infer<typeof personalSchema>;

export const personalActualizarSchema = z.object({
  nombre: z.string().trim().min(1).max(60).optional(),
  rol: z.enum(ROLES_STAFF).optional(),
  activo: z.boolean().optional(),
});
