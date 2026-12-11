import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { LlamadosService } from './llamados.service';

function servicio(respuestas: Record<string, any[]>) {
  const insertados: any[] = [];
  const db = {
    from: (tabla: string) => {
      const b: any = {
        select: () => b,
        eq: () => b,
        is: () => b,
        insert: (x: any) => (insertados.push(x), b),
        update: () => b,
        single: () => Promise.resolve(respuestas[tabla + '.insert']?.[0] ?? { data: { id: 'n' }, error: null }),
        maybeSingle: () => Promise.resolve(respuestas[tabla]?.shift() ?? { data: null, error: null }),
        then: (f: any) => Promise.resolve({ data: null, error: null }).then(f),
      };
      return b;
    },
  };
  return { svc: new LlamadosService({ db } as any), insertados };
}
const mesero = { id: 'm1', rol: 'mesero' } as any;

describe('LlamadosService', () => {
  it('rechaza un QR que no existe', async () => {
    const { svc } = servicio({});
    await expect(svc.crear('x'.repeat(20))).rejects.toBeInstanceOf(NotFoundException);
  });

  it('reutiliza la llamada abierta en vez de crear otra', async () => {
    const { svc, insertados } = servicio({
      tables: [{ data: { id: 'mesa' }, error: null }],
      llamados: [{ data: { id: 'l1', creado: 'ya' }, error: null }],
    });
    await expect(svc.crear('x'.repeat(20))).resolves.toEqual({ id: 'l1', creado: 'ya' });
    expect(insertados).toHaveLength(0);
  });

  it('crea la llamada si no hay una abierta', async () => {
    const { svc, insertados } = servicio({ tables: [{ data: { id: 'mesa' }, error: null }] });
    await svc.crear('x'.repeat(20));
    expect(insertados).toEqual([{ mesa_id: 'mesa' }]);
  });

  it('un mesero no atiende llamadas de mesas ajenas', async () => {
    const { svc } = servicio({ llamados: [{ data: { id: 'l1', atendido: null, tables: { mesero_id: 'otro' } }, error: null }] });
    await expect(svc.atender('l1', mesero)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
