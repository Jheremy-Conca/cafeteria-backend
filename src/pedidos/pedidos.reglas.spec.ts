import { createHmac } from 'crypto';
import { calcularTotal, firmaValida, LimitePorMinuto, puedeTransicionar } from './pedidos.reglas';

describe('puedeTransicionar', () => {
  it('cada rol hace solo lo suyo', () => {
    expect(puedeTransicionar('mesero', 'recibido', 'confirmado')).toBe(true);
    expect(puedeTransicionar('barra', 'recibido', 'confirmado')).toBe(false);
    expect(puedeTransicionar('barra', 'en_preparacion', 'listo')).toBe(true);
    expect(puedeTransicionar('mesero', 'listo', 'servido')).toBe(true);
  });
  it('no salta estados', () => {
    expect(puedeTransicionar('admin', 'recibido', 'listo')).toBe(false);
  });
  it('cancela hasta en preparación, no la barra', () => {
    expect(puedeTransicionar('mesero', 'en_preparacion', 'cancelado')).toBe(true);
    expect(puedeTransicionar('mesero', 'listo', 'cancelado')).toBe(false);
    expect(puedeTransicionar('barra', 'recibido', 'cancelado')).toBe(false);
  });
});

describe('calcularTotal', () => {
  it('suma extras por cantidad', () => {
    expect(calcularTotal([{ precio: 1000, cantidad: 2, extras: [200] }, { precio: 500, cantidad: 1, extras: [] }])).toBe(2900);
  });
});

describe('firmaValida', () => {
  const cuerpo = '{"a":1}';
  const firma = createHmac('sha256', 's3').update(cuerpo).digest('hex');
  it('acepta la firma correcta', () => expect(firmaValida(cuerpo, firma, 's3')).toBe(true));
  it('rechaza firma mala, ausente o secreto vacío', () => {
    expect(firmaValida(cuerpo, 'abc', 's3')).toBe(false);
    expect(firmaValida(cuerpo, undefined, 's3')).toBe(false);
    expect(firmaValida(cuerpo, firma, '')).toBe(false);
  });
});

describe('LimitePorMinuto', () => {
  it('bloquea al pasar el máximo y libera tras un minuto', () => {
    const l = new LimitePorMinuto(2);
    expect(l.permitir('m1', 0)).toBe(true);
    expect(l.permitir('m1', 1)).toBe(true);
    expect(l.permitir('m1', 2)).toBe(false);
    expect(l.permitir('m2', 2)).toBe(true);
    expect(l.permitir('m1', 61_000)).toBe(true);
  });
});
