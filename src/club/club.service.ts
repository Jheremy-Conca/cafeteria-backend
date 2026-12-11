import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Campana } from '../shared';
import { SupabaseService } from '../supabase/supabase.service';
import { CorreoService } from './correo.service';
import {
  ClienteClub,
  correoReactivacion,
  elegibles,
  firmaBaja,
  firmaBajaValida,
  generarCodigo,
  MAXIMO_POR_ENVIO,
} from './club.reglas';

const VIGENCIA_DIAS = 7;

@Injectable()
export class ClubService {
  /** Evita que un doble clic envíe dos veces la misma campaña. */
  private readonly enCurso = new Set<string>();

  constructor(
    private readonly supabase: SupabaseService,
    private readonly correo: CorreoService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.supabase.db;
  }

  private ok<T>(r: { data: T | null; error: { message: string } | null }): T {
    if (r.error) throw new InternalServerErrorException(r.error.message);
    return r.data as T;
  }

  private secreto() {
    const s = this.config.get<string>('CLUB_SECRET');
    if (!s) throw new ServiceUnavailableException('Falta CLUB_SECRET');
    return s;
  }

  async campanas() {
    return this.ok(await this.db.from('campaigns').select('*').order('nombre'));
  }

  async crear(dto: Campana) {
    return this.ok(
      await this.db
        .from('campaigns')
        .insert({ nombre: dto.nombre, dias_inactivo: dto.diasInactivo, asunto: dto.asunto, oferta: dto.oferta, activa: dto.activa })
        .select()
        .single(),
    );
  }

  async actualizar(id: string, dto: Partial<Campana>) {
    const cambios: Record<string, unknown> = {};
    if (dto.nombre !== undefined) cambios.nombre = dto.nombre;
    if (dto.diasInactivo !== undefined) cambios.dias_inactivo = dto.diasInactivo;
    if (dto.asunto !== undefined) cambios.asunto = dto.asunto;
    if (dto.oferta !== undefined) cambios.oferta = dto.oferta;
    if (dto.activa !== undefined) cambios.activa = dto.activa;
    if (!Object.keys(cambios).length) throw new BadRequestException('Nada que cambiar');
    const r = await this.db.from('campaigns').update(cambios).eq('id', id).select().maybeSingle();
    const fila = this.ok(r);
    if (!fila) throw new NotFoundException();
    return fila;
  }

  private async campana(id: string) {
    const c = this.ok(await this.db.from('campaigns').select('*').eq('id', id).maybeSingle()) as any;
    if (!c) throw new NotFoundException('Campaña no encontrada');
    return c;
  }

  private async destinatariosDe(c: { dias_inactivo: number }) {
    const clientes = this.ok(
      await this.db
        .from('customers')
        .select('id, nombre, correo, acepta_ofertas, baja, ultimo_pedido')
        .eq('acepta_ofertas', true)
        .eq('baja', false)
        .not('correo', 'is', null),
    ) as ClienteClub[];
    const desde = new Date(Date.now() - 30 * 86400000).toISOString();
    const envios = this.ok(await this.db.from('campaign_sends').select('cliente_id, enviado').gte('enviado', desde)) as any[];
    return elegibles(clientes ?? [], envios ?? [], c.dias_inactivo);
  }

  /** Vista previa: a quién se enviaría hoy. */
  async destinatarios(id: string) {
    const c = await this.campana(id);
    const lista = await this.destinatariosDe(c);
    return {
      total: lista.length,
      limite: MAXIMO_POR_ENVIO,
      clientes: lista.slice(0, 50).map((x) => ({ id: x.id, nombre: x.nombre, correo: x.correo, ultimoPedido: x.ultimo_pedido })),
    };
  }

  async enviar(id: string) {
    const c = await this.campana(id);
    if (!c.activa) throw new ConflictException('La campaña está desactivada');
    if (!this.correo.configurado) throw new ServiceUnavailableException('El correo no está configurado');
    if (this.enCurso.has(id)) throw new ConflictException('Esta campaña ya se está enviando');
    this.enCurso.add(id);
    try {
      const lista = (await this.destinatariosDe(c)).slice(0, MAXIMO_POR_ENVIO);
      const web = this.config.get<string>('WEB_URL') ?? '';
      const local = this.config.get<string>('NOMBRE_LOCAL') ?? 'Cafetería';
      const secreto = this.secreto();
      let enviados = 0;
      let fallidos = 0;

      for (const cli of lista) {
        const vence = new Date(Date.now() + VIGENCIA_DIAS * 86400000);
        let codigo = '';
        let guardado = false;
        for (let i = 0; i < 3 && !guardado; i++) {
          codigo = generarCodigo();
          const r = await this.db
            .from('campaign_sends')
            .insert({ campana_id: id, cliente_id: cli.id, codigo, vence: vence.toISOString() });
          if (!r.error) guardado = true;
        }
        if (!guardado) {
          fallidos++;
          continue;
        }
        const urlBaja = `${web}/baja?c=${cli.id}&f=${firmaBaja(cli.id, secreto)}`;
        const cuerpo = correoReactivacion({ local, nombre: cli.nombre, oferta: c.oferta, codigo, vence, urlBaja });
        try {
          await this.correo.enviar({ para: cli.correo!, asunto: c.asunto, urlBaja, ...cuerpo });
          enviados++;
        } catch {
          // Sin correo enviado no debe quedar código ni espera: así se puede reintentar.
          await this.db.from('campaign_sends').delete().eq('codigo', codigo);
          fallidos++;
        }
      }
      return { enviados, fallidos, pendientes: Math.max(0, (await this.destinatariosDe(c)).length) };
    } finally {
      this.enCurso.delete(id);
    }
  }

  /** Se canjea en caja: una sola vez y antes de que venza. */
  async canjear(codigo: string) {
    const envio = this.ok(
      await this.db
        .from('campaign_sends')
        .select('id, vence, canjeado, campaigns(oferta), customers(nombre)')
        .eq('codigo', codigo)
        .maybeSingle(),
    ) as any;
    if (!envio) throw new NotFoundException('Código no encontrado');
    if (envio.canjeado) throw new ConflictException('Este código ya se canjeó');
    if (new Date(envio.vence).getTime() < Date.now()) throw new ConflictException('Este código venció');
    const r = this.ok(
      await this.db
        .from('campaign_sends')
        .update({ canjeado: new Date().toISOString() })
        .eq('id', envio.id)
        .is('canjeado', null)
        .select('id'),
    ) as any[];
    if (!r?.length) throw new ConflictException('Este código ya se canjeó');
    return { oferta: envio.campaigns?.oferta, cliente: envio.customers?.nombre };
  }

  async clientes() {
    const filas = this.ok(
      await this.db
        .from('customers')
        .select('id, nombre, correo, acepta_ofertas, baja, ultimo_pedido, orders(count)')
        .order('ultimo_pedido', { ascending: false, nullsFirst: false }),
    ) as any[];
    return (filas ?? []).map((f) => ({
      id: f.id,
      nombre: f.nombre,
      correo: f.correo,
      aceptaOfertas: f.acepta_ofertas,
      baja: f.baja,
      ultimoPedido: f.ultimo_pedido,
      visitas: f.orders?.[0]?.count ?? 0,
    }));
  }

  /** Baja desde el enlace del correo: pública, protegida por firma. */
  async darDeBaja(clienteId: string, firma: string) {
    if (!firmaBajaValida(clienteId, firma, this.secreto())) throw new ForbiddenException('Enlace no válido');
    this.ok(await this.db.from('customers').update({ baja: true, acepta_ofertas: false }).eq('id', clienteId).select('id'));
    return { ok: true };
  }
}
