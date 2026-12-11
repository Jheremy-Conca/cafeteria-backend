import { BadRequestException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class MesasService {
  constructor(private readonly supabase: SupabaseService) {}

  async listar() {
    const r = await this.supabase.db.from('tables').select('*').order('numero');
    if (r.error) throw new InternalServerErrorException(r.error.message);
    return r.data;
  }

  /** Resuelve el token del QR; solo mesas activas. */
  async porToken(token: string) {
    const r = await this.supabase.db
      .from('tables')
      .select('id, numero, zona')
      .eq('token', token)
      .eq('activa', true)
      .maybeSingle();
    if (r.error) throw new InternalServerErrorException(r.error.message);
    if (!r.data) throw new NotFoundException('Mesa no encontrada');
    return r.data;
  }

  async actualizar(
    id: string,
    dto: { zona?: string | null; activa?: boolean; meseroId?: string | null },
  ) {
    if (dto.meseroId) {
      const m = await this.supabase.db
        .from('staff')
        .select('id')
        .eq('id', dto.meseroId)
        .eq('rol', 'mesero')
        .eq('activo', true)
        .maybeSingle();
      if (m.error) throw new InternalServerErrorException(m.error.message);
      if (!m.data) throw new BadRequestException('Ese usuario no es un mesero activo');
    }
    const cambios = {
      ...(dto.zona !== undefined && { zona: dto.zona }),
      ...(dto.activa !== undefined && { activa: dto.activa }),
      ...(dto.meseroId !== undefined && { mesero_id: dto.meseroId }),
    };
    const r = await this.supabase.db
      .from('tables')
      .update(cambios)
      .eq('id', id)
      .select()
      .maybeSingle();
    if (r.error) throw new InternalServerErrorException(r.error.message);
    if (!r.data) throw new NotFoundException();
    return r.data;
  }

  /** Genera un token nuevo; el QR impreso anterior deja de funcionar. */
  async rotarToken(id: string) {
    const r = await this.supabase.db
      .from('tables')
      .update({ token: randomBytes(18).toString('hex') })
      .eq('id', id)
      .select()
      .maybeSingle();
    if (r.error) throw new InternalServerErrorException(r.error.message);
    if (!r.data) throw new NotFoundException();
    return r.data;
  }
}
