import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { ZodPipe } from '../common/zod.pipe';
import { mesaActualizarSchema } from '../shared';
import { z } from 'zod';
import { MesasService } from './mesas.service';

@Controller('mesas')
export class MesasController {
  constructor(private readonly mesas: MesasService) {}

  @Roles('admin', 'mesero')
  @Get()
  listar() {
    return this.mesas.listar();
  }

  /** Pública: la usa el cliente al abrir /m/<token>. */
  @Get('token/:token')
  porToken(@Param('token') token: string) {
    return this.mesas.porToken(token);
  }

  @Roles('admin')
  @Patch(':id')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(mesaActualizarSchema)) dto: z.infer<typeof mesaActualizarSchema>,
  ) {
    return this.mesas.actualizar(id, dto);
  }

  @Roles('admin')
  @Post(':id/rotar-token')
  rotar(@Param('id', ParseUUIDPipe) id: string) {
    return this.mesas.rotarToken(id);
  }
}
