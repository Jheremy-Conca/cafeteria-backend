import { correoReactivacion, elegibles, firmaBaja, firmaBajaValida, generarCodigo, ClienteClub } from './club.reglas';

const ahora = new Date('2026-12-11T12:00:00Z');
const hace = (d: number) => new Date(ahora.getTime() - d * 86400000).toISOString();
const cli = (o: Partial<ClienteClub> = {}): ClienteClub => ({
  id: 'c1', nombre: 'Ana', correo: 'ana@example.com', acepta_ofertas: true, baja: false, ultimo_pedido: hace(30), ...o,
});

describe('club', () => {
  it('elige a quien dio consentimiento y lleva tiempo sin venir', () => {
    expect(elegibles([cli()], [], 21, ahora)).toHaveLength(1);
  });

  it('excluye sin consentimiento, de baja, sin correo, recientes o sin pedidos', () => {
    const lista = [
      cli({ id: 'a', acepta_ofertas: false }),
      cli({ id: 'b', baja: true }),
      cli({ id: 'c', correo: null }),
      cli({ id: 'd', ultimo_pedido: hace(5) }),
      cli({ id: 'e', ultimo_pedido: null }),
    ];
    expect(elegibles(lista, [], 21, ahora)).toHaveLength(0);
  });

  it('no repite el correo si se envió hace menos de 14 días', () => {
    expect(elegibles([cli()], [{ cliente_id: 'c1', enviado: hace(3) }], 21, ahora)).toHaveLength(0);
    expect(elegibles([cli()], [{ cliente_id: 'c1', enviado: hace(20) }], 21, ahora)).toHaveLength(1);
  });

  it('genera códigos legibles y distintos', () => {
    const c = generarCodigo();
    expect(c).toMatch(/^[A-HJKMN-Z2-9]{8}$/);
    expect(generarCodigo()).not.toBe(c);
  });

  it('valida la firma de baja y rechaza otra', () => {
    const f = firmaBaja('c1', 'secreto');
    expect(firmaBajaValida('c1', f, 'secreto')).toBe(true);
    expect(firmaBajaValida('c2', f, 'secreto')).toBe(false);
    expect(firmaBajaValida('c1', f, 'otro')).toBe(false);
    expect(firmaBajaValida('c1', 'abcd', 'secreto')).toBe(false);
  });

  it('escapa el HTML y trae enlace de baja', () => {
    const { html, text } = correoReactivacion({
      local: 'Café', nombre: '<b>Ana</b>', oferta: 'Un café "gratis"', codigo: 'ABCD2345', vence: ahora, urlBaja: 'https://x.test/baja?c=1&f=2',
    });
    expect(html).not.toContain('<b>Ana</b>');
    expect(html).toContain('&lt;b&gt;Ana');
    expect(html).toContain('Darme de baja');
    expect(text).toContain('https://x.test/baja?c=1&f=2');
  });
});
