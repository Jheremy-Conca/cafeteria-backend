import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { jwtVerify } from 'jose';
import { SupabaseService } from '../supabase/supabase.service';
import { RolStaff } from '../shared';
import { ROLES_KEY } from './roles.decorator';

export interface UsuarioActual {
  id: string;
  rol: RolStaff;
}

/** Valida el token de Supabase y toma el rol de la tabla staff. Sin @Roles la ruta es pública. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
    private readonly supabase: SupabaseService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride<RolStaff[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!roles) return true;

    const req = ctx.switchToHttp().getRequest();
    const cabecera: string = req.headers['authorization'] ?? '';
    if (!cabecera.startsWith('Bearer ')) throw new UnauthorizedException();

    let id: string;
    try {
      const secreto = new TextEncoder().encode(this.config.get<string>('SUPABASE_JWT_SECRET') ?? '');
      const { payload } = await jwtVerify(cabecera.slice(7), secreto);
      if (!payload.sub) throw new Error('sin sub');
      id = payload.sub;
    } catch {
      throw new UnauthorizedException();
    }

    const { data } = await this.supabase.db
      .from('staff')
      .select('rol, activo')
      .eq('id', id)
      .maybeSingle();
    if (!data || !data.activo) throw new ForbiddenException();
    if (roles.length && !roles.includes(data.rol)) throw new ForbiddenException();

    req.usuario = { id, rol: data.rol } satisfies UsuarioActual;
    return true;
  }
}
