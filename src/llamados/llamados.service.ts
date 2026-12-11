import { ForbiddenException, HttpException, HttpStatus, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { UsuarioActual } from '../auth/auth.guard';
import { LimitePorMinuto } from '../pedidos/pedidos.reglas';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class LlamadosService {
  private readonly limite = new LimitePorMinuto(3);

  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  private falla(e: { message: string } | null) {
    if (e) throw new InternalServerErrorException(e.message);
  }

  /** Pública: el cliente llama desde el QR. Si ya hay una llamada abierta, se reutiliza. */
  async crear(tokenMesa: string) {
    const mesa = await this.db.from('tables').select('id').eq('token', tokenMesa).eq('activa', true).maybeSingle();
    this.falla(mesa.error);
    if (!mesa.data) throw new NotFoundException('Mesa no encontrada');

    const abierto = await this.db.from('llamados').select('id, creado').eq('mesa_id', mesa.data.id).is('atendido', null).maybeSingle();
    this.falla(abierto.error);
    if (abierto.data) return abierto.data;

    if (!this.limite.permitir(mesa.data.id)) {
      throw new HttpException('Espera un momento antes de volver a llamar', HttpStatus.TOO_MANY_REQUESTS);
    }
    const r = await this.db.from('llamados').insert({ mesa_id: mesa.data.id }).select('id, creado').single();
    if (r.error?.code === '23505') {
      const otro = await this.db.from('llamados').select('id, creado').eq('mesa_id', mesa.data.id).is('atendido', null).maybeSingle();
      this.falla(otro.error);
      if (otro.data) return otro.data;
    }
    this.falla(r.error);
    return r.data;
  }

  /** Llamadas abiertas; el mesero solo ve las de sus mesas. */
  async listar(u: UsuarioActual) {
    const r = await this.db
      .from('llamados')
      .select('id, creado, tables(numero, zona, mesero_id)')
      .is('atendido', null)
      .order('creado');
    this.falla(r.error);
    const filas: any[] = r.data ?? [];
    return u.rol === 'mesero' ? filas.filter((l) => l.tables?.mesero_id === u.id) : filas;
  }

  async atender(id: string, u: UsuarioActual) {
    const l = await this.db.from('llamados').select('id, atendido, tables(mesero_id)').eq('id', id).maybeSingle();
    this.falla(l.error);
    if (!l.data) throw new NotFoundException();
    const fila = l.data as any;
    if (u.rol === 'mesero' && fila.tables?.mesero_id !== u.id) throw new ForbiddenException();
    if (fila.atendido) return { id };
    const r = await this.db.from('llamados').update({ atendido: new Date().toISOString(), staff_id: u.id }).eq('id', id).is('atendido', null);
    this.falla(r.error);
    return { id };
  }
}
