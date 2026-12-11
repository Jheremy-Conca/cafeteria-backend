import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { UsuarioActual } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { ZodPipe } from '../common/zod.pipe';
import { cambiarEstadoSchema, CrearPedido, crearPedidoSchema, EstadoPedido } from '../shared';
import { PedidosService } from './pedidos.service';

@Controller('pedidos')
export class PedidosController {
  constructor(private readonly pedidos: PedidosService) {}

  /** Pública: lo crea el cliente desde el QR. */
  @Post()
  crear(@Body(new ZodPipe(crearPedidoSchema)) dto: CrearPedido) {
    return this.pedidos.crear(dto);
  }

  @Roles('admin', 'mesero', 'barra')
  @Get()
  listar(@Req() req: { usuario: UsuarioActual }) {
    return this.pedidos.listar(req.usuario);
  }

  @Get(':id')
  ver(@Param('id', ParseUUIDPipe) id: string) {
    return this.pedidos.publico(id);
  }

  @Post(':id/cancelar')
  cancelar(@Param('id', ParseUUIDPipe) id: string) {
    return this.pedidos.cancelarCliente(id);
  }

  @Roles('admin', 'mesero', 'barra')
  @Patch(':id/estado')
  estado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(cambiarEstadoSchema)) dto: { estado: EstadoPedido },
    @Req() req: { usuario: UsuarioActual },
  ) {
    return this.pedidos.cambiarEstado(id, dto.estado, req.usuario);
  }

  @Roles('admin', 'mesero')
  @Post(':id/pago-caja')
  pagoCaja(@Param('id', ParseUUIDPipe) id: string, @Req() req: { usuario: UsuarioActual }) {
    return this.pedidos.pagarEnCaja(id, req.usuario);
  }
}
