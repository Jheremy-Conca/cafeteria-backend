import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { ZodPipe } from '../common/zod.pipe';
import {
  Categoria,
  categoriaActualizarSchema,
  categoriaSchema,
  Producto,
  productoActualizarSchema,
  productoSchema,
} from '../shared';
import { MenuService } from './menu.service';

@Controller()
export class MenuController {
  constructor(private readonly menu: MenuService) {}

  /** Carta pública: categorías visibles con sus productos. */
  @Get('menu')
  carta() {
    return this.menu.carta();
  }

  @Roles('admin')
  @Get('admin/menu')
  cartaCompleta() {
    return this.menu.cartaCompleta();
  }

  @Roles('admin')
  @Post('categorias')
  crearCategoria(@Body(new ZodPipe(categoriaSchema)) dto: Categoria) {
    return this.menu.crearCategoria(dto);
  }

  @Roles('admin')
  @Patch('categorias/:id')
  editarCategoria(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(categoriaActualizarSchema)) dto: Partial<Categoria>,
  ) {
    return this.menu.editarCategoria(id, dto);
  }

  @Roles('admin')
  @Delete('categorias/:id')
  borrarCategoria(@Param('id', ParseUUIDPipe) id: string) {
    return this.menu.borrarCategoria(id);
  }

  @Roles('admin')
  @Post('productos')
  crearProducto(@Body(new ZodPipe(productoSchema)) dto: Producto) {
    return this.menu.crearProducto(dto);
  }

  @Roles('admin', 'mesero', 'barra')
  @Patch('productos/:id/agotado')
  agotado(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('agotado') agotado: boolean,
  ) {
    return this.menu.editarProducto(id, { agotado: agotado === true });
  }

  @Roles('admin')
  @Patch('productos/:id')
  editarProducto(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(productoActualizarSchema)) dto: Partial<Producto>,
  ) {
    return this.menu.editarProducto(id, dto);
  }

  @Roles('admin')
  @Delete('productos/:id')
  borrarProducto(@Param('id', ParseUUIDPipe) id: string) {
    return this.menu.borrarProducto(id);
  }
}
