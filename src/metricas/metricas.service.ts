import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import { calcularAlertas, calcularMetricas, ETAPAS, PedidoMetrica } from './metricas.calculo';

const SELECT =
  'id, estado, total, creado, tables(numero), order_items(cantidad, precio_unitario, products(nombre)), order_events(estado, hora), payments(metodo, estado, monto)';

function aPedido(f: any): PedidoMetrica {
  return {
    id: f.id,
    estado: f.estado,
    total: f.total,
    creado: f.creado,
    mesa: f.tables?.numero ?? null,
    items: (f.order_items ?? []).map((i: any) => ({
      cantidad: i.cantidad,
      precio_unitario: i.precio_unitario,
      producto: i.products?.nombre ?? 'Producto',
    })),
    eventos: f.order_events ?? [],
    pagos: f.payments ?? [],
  };
}

@Injectable()
export class MetricasService {
  constructor(private readonly supabase: SupabaseService) {}

  private async pedidos(consulta: (q: any) => any): Promise<PedidoMetrica[]> {
    const r = await consulta(this.supabase.db.from('orders').select(SELECT));
    if (r.error) throw new InternalServerErrorException(r.error.message);
    return (r.data ?? []).map(aPedido);
  }

  async dashboard(dias: number) {
    const desde = new Date(Date.now() - dias * 86400000).toISOString();
    const [periodo, abiertos] = await Promise.all([
      this.pedidos((q) => q.gte('creado', desde).order('creado')),
      this.pedidos((q) => q.not('estado', 'in', '(cerrado,cancelado)')),
    ]);
    return {
      dias,
      umbrales: ETAPAS.map((e) => ({ estado: e.estado, nombre: e.nombre, umbralMin: e.umbralMin })),
      ...calcularMetricas(periodo),
      alertas: calcularAlertas(abiertos),
    };
  }
}
