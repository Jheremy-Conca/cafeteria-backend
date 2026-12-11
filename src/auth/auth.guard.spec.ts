import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SignJWT } from 'jose';
import { AuthGuard } from './auth.guard';

const SECRETO = 'secreto-de-prueba-de-al-menos-32-caracteres';

function contexto(auth?: string, roles?: string[]) {
  const req: any = { headers: auth ? { authorization: auth } : {} };
  const ctx = {
    getHandler: () => 'h',
    getClass: () => 'c',
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  const reflector = { getAllAndOverride: () => roles } as unknown as Reflector;
  return { ctx, reflector, req };
}

const config: any = { get: () => SECRETO };
const supabaseCon = (fila: any): any => ({
  db: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: fila }) }) }) }) },
});
const token = () =>
  new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject('u1').sign(new TextEncoder().encode(SECRETO));

describe('AuthGuard', () => {
  it('deja pasar rutas sin @Roles', async () => {
    const { ctx, reflector } = contexto();
    expect(await new AuthGuard(reflector, config, supabaseCon(null)).canActivate(ctx)).toBe(true);
  });
  it('rechaza sin token', async () => {
    const { ctx, reflector } = contexto(undefined, ['admin']);
    await expect(new AuthGuard(reflector, config, supabaseCon(null)).canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });
  it('rechaza un rol distinto', async () => {
    const { ctx, reflector } = contexto(`Bearer ${await token()}`, ['admin']);
    const g = new AuthGuard(reflector, config, supabaseCon({ rol: 'mesero', activo: true }));
    await expect(g.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });
  it('acepta el rol correcto', async () => {
    const { ctx, reflector, req } = contexto(`Bearer ${await token()}`, ['admin']);
    const g = new AuthGuard(reflector, config, supabaseCon({ rol: 'admin', activo: true }));
    expect(await g.canActivate(ctx)).toBe(true);
    expect(req.usuario).toEqual({ id: 'u1', rol: 'admin' });
  });
});
