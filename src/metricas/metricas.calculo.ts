import { EstadoPedido } from '../shared';

/** Lima no tiene horario de verano: UTC-5 fijo. */
const DESFASE_LIMA_MS = -5 * 60 * 60 * 1000;

export const ETAPAS = [
  { estado: 'recibido', nombre: 'Confirmación', umbralMin: 3 },
  { estado: 'confirmado', nombre: 'Espera en cola', umbralMin: 3 },
  { estado: 'en_preparacion', nombre: 'Preparación', umbralMin: 10 },
  { estado: 'listo', nombre: 'Entrega a la mesa', umbralMin: 3 },
] as const;

export interface EventoPedido {
  estado: EstadoPedido;
  hora: string;
}

export interface PedidoMetrica {
  id: string;
  estado: EstadoPedido;
  total: number;
  creado: string;
  mesa?: number | null;
  items: { cantidad: number; precio_unitario: number; producto: string }[];
  eventos: EventoPedido[];
  pagos: { metodo: string; estado: string; monto: number }[];
}

const minutos = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 60000;

const redondear = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

/** Fecha y hora locales de Lima de un instante. */
export function enLima(iso: string) {
  const d = new Date(new Date(iso).getTime() + DESFASE_LIMA_MS);
  return { dia: d.toISOString().slice(0, 10), hora: d.getUTCHours() };
}

export function percentil(valores: number[], p: number) {
  if (!valores.length) return 0;
  const orden = [...valores].sort((a, b) => a - b);
  const i = Math.min(orden.length - 1, Math.ceil((p / 100) * orden.length) - 1);
  return orden[Math.max(0, i)];
}

/** Minutos que el pedido pasó en cada estado, a partir de su historial. */
export function duracionesPorEstado(eventos: EventoPedido[]) {
  const orden = [...eventos].sort((a, b) => a.hora.localeCompare(b.hora));
  const r: { estado: EstadoPedido; min: number }[] = [];
  for (let i = 0; i < orden.length - 1; i++) {
    r.push({ estado: orden[i].estado, min: minutos(orden[i].hora, orden[i + 1].hora) });
  }
  return r;
}

export function calcularMetricas(pedidos: PedidoMetrica[]) {
  const validos = pedidos.filter((p) => p.estado !== 'cancelado');
  const cancelados = pedidos.length - validos.length;
  const ventas = validos.reduce((s, p) => s + p.total, 0);

  const porDia = new Map<string, { ventas: number; pedidos: number }>();
  const porHora = Array.from({ length: 24 }, (_, hora) => ({ hora, pedidos: 0, ventas: 0 }));
  const productos = new Map<string, { cantidad: number; monto: number }>();
  const metodos = new Map<string, number>();

  for (const p of validos) {
    const { dia, hora } = enLima(p.creado);
    const d = porDia.get(dia) ?? { ventas: 0, pedidos: 0 };
    d.ventas += p.total;
    d.pedidos += 1;
    porDia.set(dia, d);
    porHora[hora].pedidos += 1;
    porHora[hora].ventas += p.total;
    for (const it of p.items) {
      const x = productos.get(it.producto) ?? { cantidad: 0, monto: 0 };
      x.cantidad += it.cantidad;
      x.monto += it.cantidad * it.precio_unitario;
      productos.set(it.producto, x);
    }
    for (const pg of p.pagos) {
      if (pg.estado === 'pagado') metodos.set(pg.metodo, (metodos.get(pg.metodo) ?? 0) + pg.monto);
    }
  }

  const tiempos = new Map<EstadoPedido, number[]>();
  for (const p of validos) {
    for (const d of duracionesPorEstado(p.eventos)) {
      tiempos.set(d.estado, [...(tiempos.get(d.estado) ?? []), d.min]);
    }
  }
  const etapas = ETAPAS.map((e) => {
    const v = tiempos.get(e.estado) ?? [];
    const promedio = v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0;
    return {
      estado: e.estado,
      nombre: e.nombre,
      umbralMin: e.umbralMin,
      muestras: v.length,
      promedioMin: redondear(promedio),
      p90Min: redondear(percentil(v, 90)),
      // Cuántas veces supera el promedio a lo tolerable: 1 = justo en el límite.
      razon: redondear(promedio / e.umbralMin, 2),
    };
  });
  const conDatos = etapas.filter((e) => e.muestras > 0);
  const peor = conDatos.length ? conDatos.reduce((a, b) => (b.razon > a.razon ? b : a)) : null;

  return {
    resumen: {
      ventas,
      pedidos: validos.length,
      cancelados,
      ticketPromedio: validos.length ? Math.round(ventas / validos.length) : 0,
    },
    porDia: [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, v]) => ({ dia, ...v })),
    porHora: porHora.filter((h) => h.pedidos > 0),
    topProductos: [...productos.entries()]
      .map(([nombre, v]) => ({ nombre, ...v }))
      .sort((a, b) => b.cantidad - a.cantidad)
      .slice(0, 8),
    metodosPago: [...metodos.entries()].map(([metodo, monto]) => ({ metodo, monto })),
    etapas,
    cuelloDeBotella: peor && peor.razon >= 1 ? peor : null,
  };
}

/** Pedidos abiertos que llevan demasiado tiempo en su estado actual. */
export function calcularAlertas(abiertos: PedidoMetrica[], ahora: Date = new Date()) {
  const r: {
    pedidoId: string;
    mesa: number | null;
    estado: EstadoPedido;
    etapa: string;
    minutos: number;
    umbralMin: number;
  }[] = [];
  for (const p of abiertos) {
    const etapa = ETAPAS.find((e) => e.estado === p.estado);
    if (!etapa) continue;
    const ultimo = [...p.eventos].sort((a, b) => b.hora.localeCompare(a.hora))[0]?.hora ?? p.creado;
    const min = minutos(ultimo, ahora.toISOString());
    if (min > etapa.umbralMin) {
      r.push({
        pedidoId: p.id,
        mesa: p.mesa ?? null,
        estado: p.estado,
        etapa: etapa.nombre,
        minutos: Math.floor(min),
        umbralMin: etapa.umbralMin,
      });
    }
  }
  return r.sort((a, b) => b.minutos / b.umbralMin - a.minutos / a.umbralMin);
}
