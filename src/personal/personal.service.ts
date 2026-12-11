import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Personal } from '../shared';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class PersonalService {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  async listar() {
    const r = await this.db.from('staff').select('id, nombre, rol, activo').order('nombre');
    if (r.error) throw new InternalServerErrorException(r.error.message);
    // El correo vive en Auth; si no se puede leer, se muestra la lista sin él.
    const correos = new Map<string, string>();
    try {
      const u = await this.db.auth.admin.listUsers({ perPage: 200 });
      for (const x of u.data?.users ?? []) if (x.email) correos.set(x.id, x.email);
    } catch {
      /* sin correos */
    }
    return (r.data ?? []).map((s: any) => ({ ...s, correo: correos.get(s.id) ?? null }));
  }

  async crear(dto: Personal) {
    const u = await this.db.auth.admin.createUser({ email: dto.correo, password: dto.password, email_confirm: true });
    if (u.error || !u.data.user) {
      throw new ConflictException(u.error?.message ?? 'No se pudo crear el usuario');
    }
    const id = u.data.user.id;
    const f = await this.db.from('staff').insert({ id, nombre: dto.nombre, rol: dto.rol });
    if (f.error) {
      // Sin ficha el usuario no podría entrar a nada: se deshace para poder reintentar.
      await this.db.auth.admin.deleteUser(id);
      throw new InternalServerErrorException(f.error.message);
    }
    return { id, nombre: dto.nombre, rol: dto.rol, activo: true, correo: dto.correo };
  }

  async actualizar(id: string, dto: { nombre?: string; rol?: string; activo?: boolean }, actualId: string) {
    if (id === actualId && (dto.activo === false || (dto.rol && dto.rol !== 'admin'))) {
      throw new ForbiddenException('No puedes quitarte tu propio acceso de administrador');
    }
    if (!Object.keys(dto).length) throw new BadRequestException('Nada que cambiar');
    const r = await this.db.from('staff').update(dto).eq('id', id).select('id, nombre, rol, activo').maybeSingle();
    if (r.error) throw new InternalServerErrorException(r.error.message);
    if (!r.data) throw new NotFoundException();
    // Una mesa no puede quedar asignada a quien ya no es mesero activo.
    if (r.data.rol !== 'mesero' || !r.data.activo) {
      const t = await this.db.from('tables').update({ mesero_id: null }).eq('mesero_id', id);
      if (t.error) throw new InternalServerErrorException(t.error.message);
    }
    return r.data;
  }
}
