import { createHmac, randomInt, timingSafeEqual } from 'crypto';

/** Días mínimos entre dos correos de campaña al mismo cliente, sea cual sea la campaña. */
export const ESPERA_ENTRE_CORREOS_DIAS = 14;
/** Máximo de correos por envío, para no pasar los límites del proveedor. */
export const MAXIMO_POR_ENVIO = 200;

const DIA_MS = 86400000;

export interface ClienteClub {
  id: string;
  nombre: string;
  correo: string | null;
  acepta_ofertas: boolean;
  baja: boolean;
  ultimo_pedido: string | null;
}

export interface EnvioPrevio {
  cliente_id: string;
  enviado: string;
}

/** Quién puede recibir la campaña: con consentimiento, sin baja, inactivo y sin correo reciente. */
export function elegibles(
  clientes: ClienteClub[],
  envios: EnvioPrevio[],
  diasInactivo: number,
  ahora: Date = new Date(),
) {
  const limiteInactivo = ahora.getTime() - diasInactivo * DIA_MS;
  const limiteEspera = ahora.getTime() - ESPERA_ENTRE_CORREOS_DIAS * DIA_MS;
  const recientes = new Set(envios.filter((e) => new Date(e.enviado).getTime() > limiteEspera).map((e) => e.cliente_id));
  return clientes.filter(
    (c) =>
      !!c.correo &&
      c.acepta_ofertas &&
      !c.baja &&
      !!c.ultimo_pedido &&
      new Date(c.ultimo_pedido).getTime() <= limiteInactivo &&
      !recientes.has(c.id),
  );
}

/** Sin 0/O, 1/I/L: se dicta en caja. */
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function generarCodigo(largo = 8) {
  return Array.from({ length: largo }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
}

export const firmaBaja = (clienteId: string, secreto: string) =>
  createHmac('sha256', secreto).update(`baja:${clienteId}`).digest('hex');

export function firmaBajaValida(clienteId: string, firma: string, secreto: string) {
  const esperada = Buffer.from(firmaBaja(clienteId, secreto), 'hex');
  const recibida = Buffer.from(firma, 'hex');
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function correoReactivacion(d: {
  local: string;
  nombre: string;
  oferta: string;
  codigo: string;
  vence: Date;
  urlBaja: string;
}) {
  const vence = d.vence.toLocaleDateString('es-PE', { day: 'numeric', month: 'long', timeZone: 'America/Lima' });
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f7f3ea;font-family:Arial,sans-serif;color:#151515">
<div style="max-width:480px;margin:auto;padding:24px">
<h1 style="font-size:28px;margin:0 0 8px">Te extrañamos, ${esc(d.nombre)}</h1>
<p style="font-size:16px">${esc(d.oferta)}</p>
<p style="background:#151515;color:#fff;border-radius:12px;padding:16px;text-align:center;font-size:26px;letter-spacing:4px;font-weight:bold">${esc(d.codigo)}</p>
<p style="font-size:14px">Muestra este código en caja antes del ${esc(vence)}.</p>
<p style="font-size:12px;color:#57534e;margin-top:32px">Recibes este correo porque aceptaste recibir ofertas de ${esc(d.local)}.
<a href="${esc(d.urlBaja)}">Darme de baja</a></p>
</div></body></html>`;
  const text = `Te extrañamos, ${d.nombre}\n\n${d.oferta}\n\nTu código: ${d.codigo}\nMuéstralo en caja antes del ${vence}.\n\nRecibes este correo porque aceptaste recibir ofertas de ${d.local}.\nPara darte de baja: ${d.urlBaja}\n`;
  return { html, text };
}
