import {
  BadRequestException,
  Controller,
  Headers,
  HttpCode,
  Post,
  RawBodyRequest,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firmaValida } from '../pedidos/pedidos.reglas';
import { webhookPagoSchema } from '../shared';
import { PagosService } from './pagos.service';

@Controller('pagos')
export class PagosController {
  constructor(
    private readonly pagos: PagosService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Webhook de la pasarela. El pedido se confirma aquí y solo aquí para pagos en línea.
   * La firma se calcula sobre el cuerpo crudo; el nombre del encabezado depende de la pasarela.
   */
  @Post('webhook')
  @HttpCode(200)
  async webhook(
    @Req() req: RawBodyRequest<unknown>,
    @Headers('x-signature') firma: string | undefined,
  ) {
    const secreto = this.config.get<string>('PASARELA_WEBHOOK_SECRET') ?? '';
    if (!req.rawBody || !firmaValida(req.rawBody, firma, secreto)) throw new UnauthorizedException();
    let json: unknown;
    try {
      json = JSON.parse(req.rawBody.toString('utf8'));
    } catch {
      throw new BadRequestException();
    }
    const r = webhookPagoSchema.safeParse(json);
    if (!r.success) throw new BadRequestException();
    return this.pagos.registrar(r.data);
  }
}
