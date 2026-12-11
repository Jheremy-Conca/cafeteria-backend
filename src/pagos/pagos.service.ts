import { Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { PedidosService } from '../pedidos/pedidos.service';
import { WebhookPago } from '../shared';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class PagosService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly pedidos: PedidosService,
  ) {}

  /** Idempotente: la pasarela puede repetir el mismo aviso. */
  async registrar(w: WebhookPago) {
    const db = this.supabase.db;
    const p = await db.from('orders').select('id, estado, total').eq('id', w.pedidoId).maybeSingle();
    if (p.error) throw new InternalServerErrorException(p.error.message);
    if (!p.data) throw new NotFoundException();

    const ya = await db
      .from('payments')
      .select('id, estado')
      .eq('id_transaccion', w.idTransaccion)
      .maybeSingle();
    if (ya.error) throw new InternalServerErrorException(ya.error.message);
    if (ya.data?.estado === 'pagado') return { ok: true, repetido: true };

    const fila = {
      pedido_id: w.pedidoId,
      pasarela: 'pasarela',
      metodo: w.metodo,
      id_transaccion: w.idTransaccion,
      estado: w.estado,
      monto: w.monto,
    };
    const g = ya.data
      ? await db.from('payments').update(fila).eq('id', ya.data.id)
      : await db.from('payments').insert(fila);
    if (g.error) throw new InternalServerErrorException(g.error.message);

    if (w.estado === 'pagado' && w.monto >= p.data.total && p.data.estado === 'recibido') {
      await this.pedidos.aplicar(w.pedidoId, 'recibido', 'confirmado', null);
    }
    return { ok: true };
  }
}
