import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { UsuarioActual } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { ZodPipe } from '../common/zod.pipe';
import { Personal, personalActualizarSchema, personalSchema } from '../shared';
import { PersonalService } from './personal.service';

@Roles('admin')
@Controller('personal')
export class PersonalController {
  constructor(private readonly personal: PersonalService) {}

  @Get()
  listar() {
    return this.personal.listar();
  }

  @Post()
  crear(@Body(new ZodPipe(personalSchema)) dto: Personal) {
    return this.personal.crear(dto);
  }

  @Patch(':id')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(personalActualizarSchema)) dto: { nombre?: string; rol?: string; activo?: boolean },
    @Req() req: { usuario: UsuarioActual },
  ) {
    return this.personal.actualizar(id, dto, req.usuario.id);
  }
}
