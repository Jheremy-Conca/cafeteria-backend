import { calcularAlertas, calcularMetricas, duracionesPorEstado, enLima, PedidoMetrica, percentil } from './metricas.calculo';

const t = (hhmm: string, dia = '2026-12-10') => `${dia}T${hhmm}:00.000Z`;

function pedido(id: string, creado: string, tiempos: number[], extra: Partial<PedidoMetrica> = {}): PedidoMetrica {
  // tiempos: minutos en recibido, confirmado, en_preparacion, listo
  const estados = ['recibido', 'confirmado', 'en_preparacion', 'listo', 'servido'] as const;
  let ms = new Date(creado).getTime();
  const eventos = estados.map((estado, i) => {
    const e = { estado, hora: new Date(ms).toISOString() };
    ms += (tiempos[i] ?? 0) * 60000;
    return e;
  });
  return {
    id,
    estado: 'cerrado',
    total: 2000,
    creado,
    mesa: 3,
    items: [{ cantidad: 2, precio_unitario: 1000, producto: 'Café' }],
    eventos,
    pagos: [{ metodo: 'caja', estado: 'pagado', monto: 2000 }],
    ...extra,
  };
}

describe('métricas', () => {
  it('convierte a hora de Lima', () => {
    expect(enLima('2026-12-10T03:30:00Z')).toEqual({ dia: '2026-12-09', hora: 22 });
  });

  it('calcula percentiles', () => {
    expect(percentil([1, 2, 3, 4, 10], 90)).toBe(10);
    expect(percentil([], 90)).toBe(0);
  });

  it('mide el tiempo que pasó en cada estado', () => {
    const d = duracionesPorEstado(pedido('a', t('15:00'), [1, 2, 8, 2]).eventos);
    expect(d.map((x) => x.min)).toEqual([1, 2, 8, 2]);
  });

  it('suma ventas sin contar cancelados', () => {
    const m = calcularMetricas([
      pedido('a', t('15:00'), [1, 1, 5, 1]),
      pedido('b', t('16:00'), [1, 1, 5, 1]),
      pedido('c', t('16:10'), [1, 1, 5, 1], { estado: 'cancelado' }),
    ]);
    expect(m.resumen).toEqual({ ventas: 4000, pedidos: 2, cancelados: 1, ticketPromedio: 2000 });
    expect(m.topProductos[0]).toEqual({ nombre: 'Café', cantidad: 4, monto: 4000 });
    expect(m.metodosPago).toEqual([{ metodo: 'caja', monto: 4000 }]);
  });

  it('señala la etapa que más se pasa de su umbral', () => {
    const m = calcularMetricas([
      pedido('a', t('15:00'), [1, 1, 20, 1]),
      pedido('b', t('16:00'), [1, 1, 16, 1]),
    ]);
    expect(m.cuelloDeBotella?.estado).toBe('en_preparacion');
    expect(m.cuelloDeBotella?.promedioMin).toBe(18);
  });

  it('no marca cuello de botella si todo va dentro de lo normal', () => {
    const m = calcularMetricas([pedido('a', t('15:00'), [1, 1, 5, 1])]);
    expect(m.cuelloDeBotella).toBeNull();
  });

  it('avisa de pedidos abiertos que llevan demasiado en su estado', () => {
    const ahora = new Date(t('15:30'));
    const lento = pedido('lento', t('15:00'), [0], { estado: 'en_preparacion', eventos: [{ estado: 'en_preparacion', hora: t('15:10') }] });
    const bien = pedido('bien', t('15:00'), [0], { estado: 'en_preparacion', eventos: [{ estado: 'en_preparacion', hora: t('15:25') }] });
    const a = calcularAlertas([lento, bien], ahora);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ pedidoId: 'lento', minutos: 20, umbralMin: 10 });
  });
});
