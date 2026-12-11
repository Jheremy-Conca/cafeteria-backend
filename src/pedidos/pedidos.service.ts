import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { UsuarioActual } from '../auth/auth.guard';
import { CrearPedido, EstadoPedido } from '../shared';
import { SupabaseService } from '../supabase/supabase.service';
import { calcularTotal, LimitePorMinuto, puedeTransicionar } from './pedidos.reglas';

const SELECT_PEDIDO =
  '*, tables(numero, zona, mesero_id), order_items(*, products(nombre, destino)), payments(id, metodo, estado, monto)';

@Injectable()
export class PedidosService {
  private readonly limite = new LimitePorMinuto(5);

  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  private falla(e: { message: string } | null) {
    if (e) throw new InternalServerErrorException(e.message);
  }

  async crear(dto: CrearPedido) {
    // Doble toque o reintento: devolver el pedido ya creado con esa clave.
    const previo = await this.db
      .from('idempotency_keys')
      .select('pedido_id')
      .eq('clave', dto.claveIdempotencia)
      .maybeSingle();
    this.falla(previo.error);
    if (previo.data) return this.publico(previo.data.pedido_id);

    const mesa = await this.db
      .from('tables')
      .select('id')
      .eq('token', dto.tokenMesa)
      .eq('activa', true)
      .maybeSingle();
    this.falla(mesa.error);
    if (!mesa.data) throw new NotFoundException('Mesa no encontrada');
    if (!this.limite.permitir(mesa.data.id)) {
      throw new HttpException('Demasiados pedidos, espera un momento', HttpStatus.TOO_MANY_REQUESTS);
    }

    // Precios siempre desde la base, nunca desde el navegador.
    const ids = [...new Set(dto.items.map((i) => i.productoId))];
    const prods = await this.db
      .from('products')
      .select('id, nombre, precio, agotado, product_options(id, nombre, precio_extra)')
      .in('id', ids);
    this.falla(prods.error);
    const porId = new Map((prods.data ?? []).map((p: any) => [p.id, p]));

    const lineas = dto.items.map((it) => {
      const p: any = porId.get(it.productoId);
      if (!p) throw new BadRequestException('Producto inexistente');
      if (p.agotado) throw new ConflictException(`${p.nombre} está agotado`);
      const opciones = it.opciones.map((oid) => {
        const o = p.product_options.find((x: any) => x.id === oid);
        if (!o) throw new BadRequestException('Opción inválida');
        return o;
      });
      return {
        producto_id: p.id,
        cantidad: it.cantidad,
        precio_unitario: p.precio + opciones.reduce((a: number, o: any) => a + o.precio_extra, 0),
        opciones,
        calculo: { precio: p.precio, cantidad: it.cantidad, extras: opciones.map((o: any) => o.precio_extra) },
      };
    });
    const total = calcularTotal(lineas.map((l) => l.calculo));

    let clienteId: string | null = null;
    if (dto.cliente) {
      const c = dto.cliente;
      // El consentimiento solo se registra cuando se da; pedir sin marcarlo no retira uno anterior.
      const fila: Record<string, unknown> = {
        nombre: c.nombre,
        correo: c.correo ?? null,
        ultimo_pedido: new Date().toISOString(),
      };
      if (c.correo && c.aceptaOfertas) {
        fila.acepta_ofertas = true;
        fila.consentimiento_en = new Date().toISOString();
      }
      const r = c.correo
        ? await this.db.from('customers').upsert(fila, { onConflict: 'correo' }).select('id').single()
        : await this.db.from('customers').insert(fila).select('id').single();
      this.falla(r.error);
      clienteId = r.data!.id;
    }

    // Si la mesa tiene un pedido aún sin confirmar, se suma a ese.
    const abierto = await this.db
      .from('orders')
      .select('id, total, nota')
      .eq('mesa_id', mesa.data.id)
      .eq('estado', 'recibido')
      .order('creado', { ascending: false })
      .limit(1)
      .maybeSingle();
    this.falla(abierto.error);

    let pedidoId: string;
    if (abierto.data) {
      pedidoId = abierto.data.id;
      const nota = [abierto.data.nota, dto.nota].filter(Boolean).join(' | ') || null;
      const u = await this.db
        .from('orders')
        .update({ total: abierto.data.total + total, nota })
        .eq('id', pedidoId);
      this.falla(u.error);
    } else {
      const n = await this.db
        .from('orders')
        .insert({ mesa_id: mesa.data.id, cliente_id: clienteId, total, nota: dto.nota ?? null })
        .select('id')
        .single();
      this.falla(n.error);
      pedidoId = n.data!.id;
      const ev = await this.db.from('order_events').insert({ pedido_id: pedidoId, estado: 'recibido' });
      this.falla(ev.error);
    }

    const it = await this.db.from('order_items').insert(
      lineas.map(({ calculo, ...l }) => ({ ...l, pedido_id: pedidoId })),
    );
    this.falla(it.error);
    const k = await this.db
      .from('idempotency_keys')
      .insert({ clave: dto.claveIdempotencia, pedido_id: pedidoId });
    this.falla(k.error);

    return this.publico(pedidoId);
  }

  /** Vista del cliente: el id del pedido (uuid) funciona como enlace de seguimiento. */
  async publico(id: string) {
    const r = await this.db
      .from('orders')
      .select('id, estado, total, nota, creado, tables(numero), order_items(cantidad, precio_unitario, products(nombre)), payments(metodo, estado)')
      .eq('id', id)
      .maybeSingle();
    this.falla(r.error);
    if (!r.data) throw new NotFoundException();
    return r.data;
  }

  async listar(u: UsuarioActual) {
    const r = await this.db
      .from('orders')
      .select(SELECT_PEDIDO)
      .not('estado', 'in', '(cerrado,cancelado)')
      .order('creado');
    this.falla(r.error);
    const filas: any[] = r.data ?? [];
    return u.rol === 'mesero' ? filas.filter((p) => p.tables?.mesero_id === u.id) : filas;
  }

  private async cargar(id: string) {
    const r = await this.db.from('orders').select(SELECT_PEDIDO).eq('id', id).maybeSingle();
    this.falla(r.error);
    if (!r.data) throw new NotFoundException();
    return r.data as any;
  }

  async cambiarEstado(id: string, nuevo: EstadoPedido, u: UsuarioActual) {
    const p = await this.cargar(id);
    if (u.rol === 'mesero' && p.tables?.mesero_id !== u.id) throw new ForbiddenException();
    if (!puedeTransicionar(u.rol, p.estado, nuevo)) {
      throw new ConflictException(`No se puede pasar de ${p.estado} a ${nuevo}`);
    }
    if (nuevo === 'cerrado') {
      const pagado = (p.payments as any[])
        .filter((x) => x.estado === 'pagado')
        .reduce((a, x) => a + x.monto, 0);
      if (pagado < p.total) throw new ConflictException('La cuenta aún no está pagada');
    }
    return this.aplicar(id, p.estado, nuevo, u.id);
  }

  /** El cliente solo puede cancelar mientras el pedido siga en "recibido". */
  async cancelarCliente(id: string) {
    const p = await this.cargar(id);
    if (p.estado !== 'recibido') throw new ConflictException('El pedido ya está en curso');
    if ((p.payments as any[]).some((x) => x.estado === 'pagado')) {
      throw new ConflictException('El pedido ya fue pagado: pide ayuda al personal');
    }
    return this.aplicar(id, p.estado, 'cancelado', null);
  }

  /** Cambio de estado atómico respecto al estado anterior, con su evento. */
  async aplicar(id: string, desde: EstadoPedido, nuevo: EstadoPedido, staffId: string | null) {
    const u = await this.db
      .from('orders')
      .update({ estado: nuevo, ...(nuevo === 'cerrado' || nuevo === 'cancelado' ? { cerrado: new Date().toISOString() } : {}) })
      .eq('id', id)
      .eq('estado', desde)
      .select('id')
      .maybeSingle();
    this.falla(u.error);
    if (!u.data) throw new ConflictException('El pedido cambió, vuelve a intentar');
    const e = await this.db.from('order_events').insert({ pedido_id: id, estado: nuevo, staff_id: staffId });
    this.falla(e.error);
    return this.publico(id);
  }

  async pagarEnCaja(id: string, u: UsuarioActual) {
    const p = await this.cargar(id);
    if (u.rol === 'mesero' && p.tables?.mesero_id !== u.id) throw new ForbiddenException();
    if (['cancelado', 'cerrado'].includes(p.estado)) throw new ConflictException('Pedido no cobrable');
    const ya = (p.payments as any[]).some((x) => x.estado === 'pagado');
    if (ya) throw new ConflictException('Ya está pagado');
    const r = await this.db
      .from('payments')
      .insert({ pedido_id: id, pasarela: null, metodo: 'caja', estado: 'pagado', monto: p.total });
    this.falla(r.error);
    return this.publico(id);
  }

  /** Pública: el cliente avisa que pagó por Yape o Plin; queda pendiente hasta que el personal lo confirme. */
  async declararPago(id: string, metodo: 'yape' | 'plin') {
    const p = await this.cargar(id);
    if (['cancelado', 'cerrado'].includes(p.estado)) throw new ConflictException('Pedido no cobrable');
    const pagos = p.payments as any[];
    if (pagos.some((x) => x.estado === 'pagado')) throw new ConflictException('Ya está pagado');
    const pendiente = pagos.find((x) => x.estado === 'pendiente' && x.metodo !== 'caja');
    const r = pendiente
      ? await this.db.from('payments').update({ metodo, monto: p.total }).eq('id', pendiente.id)
      : await this.db.from('payments').insert({ pedido_id: id, pasarela: null, metodo, estado: 'pendiente', monto: p.total });
    this.falla(r.error);
    return this.publico(id);
  }

  private async pagoPendiente(id: string, u: UsuarioActual) {
    const p = await this.cargar(id);
    if (u.rol === 'mesero' && p.tables?.mesero_id !== u.id) throw new ForbiddenException();
    const pagos = p.payments as any[];
    if (pagos.some((x) => x.estado === 'pagado')) throw new ConflictException('Ya está pagado');
    const pendiente = pagos.find((x) => x.estado === 'pendiente' && x.metodo !== 'caja');
    if (!pendiente) throw new ConflictException('No hay un pago por confirmar');
    return pendiente;
  }

  /** El personal comprobó en su Yape/Plin que el dinero llegó. */
  async confirmarPago(id: string, u: UsuarioActual) {
    const pendiente = await this.pagoPendiente(id, u);
    const r = await this.db.from('payments').update({ estado: 'pagado' }).eq('id', pendiente.id).eq('estado', 'pendiente');
    this.falla(r.error);
    return this.publico(id);
  }

  /** El dinero no llegó: el cliente puede volver a intentar o pagar en caja. */
  async rechazarPago(id: string, u: UsuarioActual) {
    const pendiente = await this.pagoPendiente(id, u);
    const r = await this.db.from('payments').update({ estado: 'fallido' }).eq('id', pendiente.id).eq('estado', 'pendiente');
    this.falla(r.error);
    return this.publico(id);
  }
}
