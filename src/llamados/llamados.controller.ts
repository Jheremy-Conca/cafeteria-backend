import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { UsuarioActual } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { ZodPipe } from '../common/zod.pipe';
import { LlamadosService } from './llamados.service';

const llamarSchema = z.object({ tokenMesa: z.string().min(16).max(100) });

@Controller('llamados')
export class LlamadosController {
  constructor(private readonly llamados: LlamadosService) {}

  /** Pública: la usa el cliente desde la mesa. */
  @Post()
  @HttpCode(200)
  crear(@Body(new ZodPipe(llamarSchema)) dto: z.infer<typeof llamarSchema>) {
    return this.llamados.crear(dto.tokenMesa);
  }

  @Roles('admin', 'mesero', 'barra')
  @Get()
  listar(@Req() req: { usuario: UsuarioActual }) {
    return this.llamados.listar(req.usuario);
  }

  @Roles('admin', 'mesero')
  @Post(':id/atender')
  @HttpCode(200)
  atender(@Param('id', ParseUUIDPipe) id: string, @Req() req: { usuario: UsuarioActual }) {
    return this.llamados.atender(id, req.usuario);
  }
}
