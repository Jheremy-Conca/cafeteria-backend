import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { ZodPipe } from '../common/zod.pipe';
import { bajaSchema, Campana, campanaActualizarSchema, campanaSchema, canjearSchema } from '../shared';
import { ClubService } from './club.service';

@Controller()
export class ClubController {
  constructor(private readonly club: ClubService) {}

  @Roles('admin')
  @Get('campanas')
  campanas() {
    return this.club.campanas();
  }

  @Roles('admin')
  @Post('campanas')
  crear(@Body(new ZodPipe(campanaSchema)) dto: Campana) {
    return this.club.crear(dto);
  }

  /** Antes que ':id/...' para que "canjear" no se confunda con un id. */
  @Roles('admin', 'mesero')
  @Post('campanas/canjear')
  @HttpCode(200)
  canjear(@Body(new ZodPipe(canjearSchema)) dto: { codigo: string }) {
    return this.club.canjear(dto.codigo);
  }

  @Roles('admin')
  @Patch('campanas/:id')
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(campanaActualizarSchema)) dto: Partial<Campana>) {
    return this.club.actualizar(id, dto);
  }

  @Roles('admin')
  @Get('campanas/:id/destinatarios')
  destinatarios(@Param('id', ParseUUIDPipe) id: string) {
    return this.club.destinatarios(id);
  }

  @Roles('admin')
  @Post('campanas/:id/enviar')
  @HttpCode(200)
  enviar(@Param('id', ParseUUIDPipe) id: string) {
    return this.club.enviar(id);
  }

  @Roles('admin')
  @Get('club/clientes')
  clientes() {
    return this.club.clientes();
  }

  /** Pública: la usa el enlace "Darme de baja" del correo. */
  @Post('club/baja')
  @HttpCode(200)
  baja(@Body(new ZodPipe(bajaSchema)) dto: { clienteId: string; firma: string }) {
    return this.club.darDeBaja(dto.clienteId, dto.firma);
  }
}
