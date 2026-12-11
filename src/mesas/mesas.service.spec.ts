import { BadRequestException } from '@nestjs/common';
import { MesasService } from './mesas.service';

function servicio(staff: unknown) {
  const b: any = {
    select: () => b,
    update: () => b,
    eq: () => b,
    maybeSingle: () => Promise.resolve({ data: staff, error: null }),
  };
  return new MesasService({ db: { from: () => b } } as any);
}

describe('MesasService.actualizar', () => {
  it('rechaza asignar a alguien que no es mesero activo', async () => {
    await expect(servicio(null).actualizar('m1', { meseroId: '3f6c0f0e-1d5e-4a41-9a5b-2f6f2d1c8a11' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('permite asignar a un mesero activo y quitar la asignación', async () => {
    await expect(servicio({ id: 'x' }).actualizar('m1', { meseroId: '3f6c0f0e-1d5e-4a41-9a5b-2f6f2d1c8a11' })).resolves.toBeTruthy();
    await expect(servicio({ id: 'x' }).actualizar('m1', { meseroId: null })).resolves.toBeTruthy();
  });
});
