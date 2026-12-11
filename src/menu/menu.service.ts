import { Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import { Categoria, Producto } from '../shared';

const aProducto = (p: Partial<Producto>) => ({
  ...(p.categoriaId !== undefined && { categoria_id: p.categoriaId }),
  ...(p.nombre !== undefined && { nombre: p.nombre }),
  ...(p.descripcion !== undefined && { descripcion: p.descripcion }),
  ...(p.fotoUrl !== undefined && { foto_url: p.fotoUrl }),
  ...(p.precio !== undefined && { precio: p.precio }),
  ...(p.agotado !== undefined && { agotado: p.agotado }),
  ...(p.destino !== undefined && { destino: p.destino }),
});

@Injectable()
export class MenuService {
  constructor(private readonly supabase: SupabaseService) {}

  private ok<T>(r: { data: T | null; error: { message: string } | null }): T {
    if (r.error) throw new InternalServerErrorException(r.error.message);
    if (r.data === null) throw new NotFoundException();
    return r.data;
  }

  private async leer(soloVisibles: boolean) {
    let q = this.supabase.db
      .from('categories')
      .select('*, products(*, product_options(*))')
      .order('orden');
    if (soloVisibles) q = q.eq('visible', true);
    const categorias = this.ok(await q);
    for (const c of categorias) {
      c.products?.sort((a: any, b: any) => a.precio - b.precio || a.nombre.localeCompare(b.nombre));
      for (const p of c.products ?? []) {
        p.product_options?.sort((a: any, b: any) => a.precio_extra - b.precio_extra);
      }
    }
    return categorias;
  }

  carta() {
    return this.leer(true);
  }

  cartaCompleta() {
    return this.leer(false);
  }

  async crearCategoria(dto: Categoria) {
    return this.ok(await this.supabase.db.from('categories').insert(dto).select().single());
  }

  async editarCategoria(id: string, dto: Partial<Categoria>) {
    return this.ok(
      await this.supabase.db.from('categories').update(dto).eq('id', id).select().single(),
    );
  }

  async borrarCategoria(id: string) {
    const r = await this.supabase.db.from('categories').delete().eq('id', id);
    if (r.error) throw new InternalServerErrorException(r.error.message);
    return { ok: true };
  }

  async crearProducto(dto: Producto) {
    return this.ok(
      await this.supabase.db.from('products').insert(aProducto(dto)).select().single(),
    );
  }

  async editarProducto(id: string, dto: Partial<Producto>) {
    return this.ok(
      await this.supabase.db.from('products').update(aProducto(dto)).eq('id', id).select().single(),
    );
  }

  async borrarProducto(id: string) {
    const r = await this.supabase.db.from('products').delete().eq('id', id);
    if (r.error) throw new InternalServerErrorException(r.error.message);
    return { ok: true };
  }
}
