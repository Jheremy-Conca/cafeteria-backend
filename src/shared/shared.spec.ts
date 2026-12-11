import {
  crearPedidoSchema,
  puedeCancelar,
  siguienteEstado,
} from './index';

describe('estados de pedido', () => {
  it('avanza en orden', () => {
    expect(siguienteEstado('recibido')).toBe('confirmado');
    expect(siguienteEstado('servido')).toBe('cerrado');
    expect(siguienteEstado('cerrado')).toBeNull();
  });
  it('cancela solo hasta en preparación', () => {
    expect(puedeCancelar('en_preparacion')).toBe(true);
    expect(puedeCancelar('listo')).toBe(false);
  });
});

describe('crearPedidoSchema', () => {
  const base = {
    tokenMesa: 'a'.repeat(24),
    claveIdempotencia: '3f2b8c1e-6d4a-4b9e-8a52-1c7d9e0f4a11',
    items: [{ productoId: '3f2b8c1e-6d4a-4b9e-8a52-1c7d9e0f4a12', cantidad: 2 }],
  };
  it('acepta un pedido válido', () => {
    expect(crearPedidoSchema.safeParse(base).success).toBe(true);
  });
  it('rechaza un pedido sin items', () => {
    expect(crearPedidoSchema.safeParse({ ...base, items: [] }).success).toBe(false);
  });
});
