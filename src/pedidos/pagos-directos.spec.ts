import { ConflictException, ForbiddenException } from '@nestjs/common';
import { PedidosService } from './pedidos.service';

function servicio(pedido: any) {
  const ops: { op: string; datos?: any }[] = [];
  const b: any = {
    select: () => b,
    eq: () => b,
    maybeSingle: () => Promise.resolve({ data: pedido, error: null }),
    insert: (d: any) => (ops.push({ op: 'insert', datos: d }), Promise.resolve({ error: null })),
    update: (d: any) => (ops.push({ op: 'update', datos: d }), b),
    then: (f: any) => Promise.resolve({ error: null }).then(f),
  };
  const svc = new PedidosService({ db: { from: () => b } } as any);
  return { svc, ops };
}
const base = (payments: any[], extra: any = {}) => ({ id: 'p1', estado: 'recibido', total: 700, tables: { mesero_id: 'm1' }, payments, ...extra });
const mesero = { id: 'm1', rol: 'mesero' } as any;

describe('Pagos por Yape/Plin', () => {
  it('el cliente declara el pago y queda pendiente por el total', async () => {
    const { svc, ops } = servicio(base([]));
    await svc.declararPago('p1', 'yape');
    expect(ops[0]).toEqual({ op: 'insert', datos: expect.objectContaining({ metodo: 'yape', estado: 'pendiente', monto: 700 }) });
  });

  it('si ya hay un pago pendiente lo cambia de método en vez de duplicarlo', async () => {
    const { svc, ops } = servicio(base([{ id: 'x', estado: 'pendiente', metodo: 'yape' }]));
    await svc.declararPago('p1', 'plin');
    expect(ops).toEqual([{ op: 'update', datos: { metodo: 'plin', monto: 700 } }]);
  });

  it('no deja declarar un pedido ya pagado o cerrado', async () => {
    await expect(servicio(base([{ estado: 'pagado', metodo: 'caja' }])).svc.declararPago('p1', 'yape')).rejects.toBeInstanceOf(ConflictException);
    await expect(servicio(base([], { estado: 'cerrado' })).svc.declararPago('p1', 'yape')).rejects.toBeInstanceOf(ConflictException);
  });

  it('confirmar marca el pago como pagado', async () => {
    const { svc, ops } = servicio(base([{ id: 'x', estado: 'pendiente', metodo: 'yape' }]));
    await svc.confirmarPago('p1', mesero);
    expect(ops).toEqual([{ op: 'update', datos: { estado: 'pagado' } }]);
  });

  it('rechazar marca el pago como fallido', async () => {
    const { svc, ops } = servicio(base([{ id: 'x', estado: 'pendiente', metodo: 'plin' }]));
    await svc.rechazarPago('p1', mesero);
    expect(ops).toEqual([{ op: 'update', datos: { estado: 'fallido' } }]);
  });

  it('sin pago pendiente no hay nada que confirmar', async () => {
    await expect(servicio(base([])).svc.confirmarPago('p1', mesero)).rejects.toBeInstanceOf(ConflictException);
  });

  it('un mesero no confirma pagos de mesas ajenas', async () => {
    const { svc } = servicio(base([{ id: 'x', estado: 'pendiente', metodo: 'yape' }], { tables: { mesero_id: 'otro' } }));
    await expect(svc.confirmarPago('p1', mesero)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
