import { ConflictException, ForbiddenException } from '@nestjs/common';
import { PersonalService } from './personal.service';

function servicio(o: { crear?: any; insert?: any; actualizado?: any }) {
  const llamadas: string[] = [];
  const tabla = (nombre: string) => {
    const b: any = {
      insert: () => Promise.resolve(o.insert ?? { error: null }),
      update: () => {
        llamadas.push(`update:${nombre}`);
        return b;
      },
      eq: () => b,
      then: (res: (v: unknown) => unknown) => res({ error: null }),
      select: () => b,
      maybeSingle: () => Promise.resolve(o.actualizado ?? { data: null, error: null }),
    };
    return b;
  };
  const db = {
    from: (n: string) => tabla(n),
    auth: {
      admin: {
        createUser: () => Promise.resolve(o.crear ?? { data: { user: { id: 'u1' } }, error: null }),
        deleteUser: (id: string) => {
          llamadas.push(`deleteUser:${id}`);
          return Promise.resolve({});
        },
      },
    },
  };
  return { s: new PersonalService({ db } as any), llamadas };
}

const dto = { nombre: 'Rosa', correo: 'rosa@example.com', password: 'clave-larga-1', rol: 'mesero' as const };

describe('PersonalService', () => {
  it('crea el usuario y su ficha', async () => {
    await expect(servicio({}).s.crear(dto)).resolves.toMatchObject({ id: 'u1', rol: 'mesero', activo: true });
  });

  it('si el correo ya existe, avisa', async () => {
    const { s } = servicio({ crear: { data: { user: null }, error: { message: 'ya registrado' } } });
    await expect(s.crear(dto)).rejects.toBeInstanceOf(ConflictException);
  });

  it('si falla la ficha, deshace el usuario para poder reintentar', async () => {
    const { s, llamadas } = servicio({ insert: { error: { message: 'x' } } });
    await expect(s.crear(dto)).rejects.toThrow();
    expect(llamadas).toContain('deleteUser:u1');
  });

  it('un administrador no puede quitarse su propio acceso', async () => {
    const { s } = servicio({});
    await expect(s.actualizar('a1', { activo: false }, 'a1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(s.actualizar('a1', { rol: 'mesero' }, 'a1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('al desactivar a un mesero, libera sus mesas', async () => {
    const { s, llamadas } = servicio({ actualizado: { data: { id: 'm1', nombre: 'Rosa', rol: 'mesero', activo: false }, error: null } });
    await s.actualizar('m1', { activo: false }, 'a1');
    expect(llamadas).toContain('update:tables');
  });
});
