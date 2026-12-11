import { ConflictException, NotFoundException } from '@nestjs/common';
import { ClubService } from './club.service';

/** Base simulada: cada consulta resuelve con lo que devuelve `responder(tabla, operacion, filtros)`. */
function fakeDb(responder: (tabla: string, op: string, args: any) => any, registro: any[]) {
  return {
    from(tabla: string) {
      let op = 'select';
      const args: any = {};
      const b: any = new Proxy(
        {},
        {
          get(_, m: string) {
            if (m === 'then') {
              registro.push({ tabla, op, args });
              return (res: any) => res(responder(tabla, op, args) ?? { data: null, error: null });
            }
            return (...a: any[]) => {
              if (['insert', 'update', 'delete', 'select'].includes(m) && (op === 'select' || m !== 'select')) op = m === 'select' ? op : m;
              args[m] = a;
              return b;
            };
          },
        },
      );
      return b;
    },
  };
}

const config = (o: Record<string, string> = {}) => ({ get: (k: string) => o[k] }) as any;

function servicio(responder: any, correo: any, cfg = {}) {
  const registro: any[] = [];
  const supabase = { db: fakeDb(responder, registro) } as any;
  return { s: new ClubService(supabase, correo, config({ CLUB_SECRET: 's', WEB_URL: 'https://x.test', ...cfg })), registro };
}

describe('canjear', () => {
  const vigente = { id: 'e1', vence: new Date(Date.now() + 86400000).toISOString(), canjeado: null, campaigns: { oferta: '2x1' }, customers: { nombre: 'Ana' } };

  it('canjea un código vigente', async () => {
    const { s } = servicio((t: string, op: string) => (op === 'update' ? { data: [{ id: 'e1' }], error: null } : { data: vigente, error: null }), {});
    await expect(s.canjear('ABCD2345')).resolves.toEqual({ oferta: '2x1', cliente: 'Ana' });
  });

  it('rechaza un código que no existe, ya canjeado o vencido', async () => {
    await expect(servicio(() => ({ data: null, error: null }), {}).s.canjear('X')).rejects.toBeInstanceOf(NotFoundException);
    await expect(servicio(() => ({ data: { ...vigente, canjeado: 'ayer' }, error: null }), {}).s.canjear('X')).rejects.toBeInstanceOf(ConflictException);
    await expect(servicio(() => ({ data: { ...vigente, vence: '2020-01-01T00:00:00Z' }, error: null }), {}).s.canjear('X')).rejects.toBeInstanceOf(ConflictException);
  });

  it('si otro lo canjeó a la vez, no lo entrega dos veces', async () => {
    const { s } = servicio((t: string, op: string) => (op === 'update' ? { data: [], error: null } : { data: vigente, error: null }), {});
    await expect(s.canjear('ABCD2345')).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('enviar', () => {
  const campana = { id: 'k1', activa: true, dias_inactivo: 21, oferta: '2x1', asunto: 'Vuelve' };
  const antiguo = new Date(Date.now() - 40 * 86400000).toISOString();
  const clientes = [
    { id: 'c1', nombre: 'Ana', correo: 'ana@example.com', acepta_ofertas: true, baja: false, ultimo_pedido: antiguo },
    { id: 'c2', nombre: 'Luis', correo: 'luis@example.com', acepta_ofertas: true, baja: false, ultimo_pedido: antiguo },
  ];
  const resp = (t: string, op: string) => {
    if (t === 'campaigns') return { data: campana, error: null };
    if (t === 'customers') return { data: clientes, error: null };
    if (t === 'campaign_sends' && op === 'select') return { data: [], error: null };
    return { data: null, error: null };
  };

  it('envía a los elegibles y cuenta los fallos, sin dejar código de un correo que falló', async () => {
    const correo = { configurado: true, enviar: jest.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('x')) };
    const { s, registro } = servicio(resp, correo);
    const r = await s.enviar('k1');
    expect(r.enviados).toBe(1);
    expect(r.fallidos).toBe(1);
    expect(registro.filter((x) => x.tabla === 'campaign_sends' && x.op === 'delete')).toHaveLength(1);
    expect(correo.enviar.mock.calls[0][0].urlBaja).toMatch(/^https:\/\/x\.test\/baja\?c=c1&f=[0-9a-f]{64}$/);
  });

  it('no envía si el correo no está configurado ni si la campaña está apagada', async () => {
    await expect(servicio(resp, { configurado: false }).s.enviar('k1')).rejects.toThrow();
    await expect(servicio((t: string) => (t === 'campaigns' ? { data: { ...campana, activa: false }, error: null } : null), { configurado: true }).s.enviar('k1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza un segundo envío mientras el primero sigue en curso', async () => {
    let soltar: () => void = () => {};
    const correo = { configurado: true, enviar: jest.fn(() => new Promise<void>((r) => (soltar = r))) };
    const { s } = servicio(resp, correo);
    const primero = s.enviar('k1');
    await new Promise((r) => setTimeout(r, 20));
    await expect(s.enviar('k1')).rejects.toBeInstanceOf(ConflictException);
    soltar();
    await new Promise((r) => setTimeout(r, 20));
    soltar();
    await primero;
  });
});
