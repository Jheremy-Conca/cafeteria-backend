import { createHmac, timingSafeEqual } from 'crypto';
import { EstadoPedido, RolStaff, puedeCancelar, siguienteEstado } from '../shared';

/** Qué transición puede hacer cada rol. El admin puede avanzar cualquier estado. */
const ESTADOS_ORIGEN: Record<RolStaff, EstadoPedido[]> = {
  admin: ['recibido', 'confirmado', 'en_preparacion', 'listo', 'servido'],
  mesero: ['recibido', 'listo', 'servido'],
  barra: ['confirmado', 'en_preparacion'],
};

export function puedeTransicionar(rol: RolStaff, de: EstadoPedido, a: EstadoPedido): boolean {
  if (a === 'cancelado') return rol !== 'barra' && puedeCancelar(de);
  return siguienteEstado(de) === a && ESTADOS_ORIGEN[rol].includes(de);
}

export interface LineaPrecio {
  precio: number;
  cantidad: number;
  extras: number[];
}

export function calcularTotal(lineas: LineaPrecio[]): number {
  return lineas.reduce(
    (t, l) => t + (l.precio + l.extras.reduce((a, b) => a + b, 0)) * l.cantidad,
    0,
  );
}

export function firmaValida(cuerpo: Buffer | string, firma: string | undefined, secreto: string): boolean {
  if (!firma || !secreto) return false;
  const esperada = createHmac('sha256', secreto).update(cuerpo).digest('hex');
  const a = Buffer.from(esperada);
  const b = Buffer.from(firma);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Límite de pedidos por minuto, por clave (mesa). En memoria: sirve para una sola instancia. */
export class LimitePorMinuto {
  private marcas = new Map<string, number[]>();
  constructor(private readonly max: number) {}

  permitir(clave: string, ahora = Date.now()): boolean {
    const recientes = (this.marcas.get(clave) ?? []).filter((t) => ahora - t < 60_000);
    if (recientes.length >= this.max) {
      this.marcas.set(clave, recientes);
      return false;
    }
    recientes.push(ahora);
    this.marcas.set(clave, recientes);
    return true;
  }
}
