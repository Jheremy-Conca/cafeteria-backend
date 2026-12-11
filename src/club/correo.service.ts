import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface Correo {
  para: string;
  asunto: string;
  html: string;
  text: string;
  urlBaja: string;
}

/**
 * Envío de correos. Dos formas, la primera que esté configurada:
 * - Webhook (n8n u otro): `CORREO_WEBHOOK_URL`; el flujo recibe el correo ya armado y lo envía.
 * - Resend: `RESEND_API_KEY` y `EMAIL_FROM`.
 * Sin ninguna, no se envía nada.
 */
@Injectable()
export class CorreoService {
  constructor(private readonly config: ConfigService) {}

  private get webhook() {
    return this.config.get<string>('CORREO_WEBHOOK_URL');
  }

  get configurado() {
    return !!this.webhook || (!!this.config.get('RESEND_API_KEY') && !!this.config.get('EMAIL_FROM'));
  }

  async enviar(c: Correo): Promise<void> {
    if (!this.configurado) throw new ServiceUnavailableException('El correo no está configurado');
    if (this.webhook) return this.porWebhook(this.webhook, c);
    return this.porResend(c);
  }

  private async porWebhook(url: string, c: Correo) {
    const secreto = this.config.get<string>('CORREO_WEBHOOK_SECRET');
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(secreto ? { 'x-webhook-secret': secreto } : {}) },
      body: JSON.stringify({ para: c.para, asunto: c.asunto, html: c.html, text: c.text, urlBaja: c.urlBaja }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new Error(`El webhook de correo respondió ${r.status}`);
  }

  private async porResend(c: Correo) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.get('RESEND_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.config.get('EMAIL_FROM'),
        to: [c.para],
        subject: c.asunto,
        html: c.html,
        text: c.text,
        headers: { 'List-Unsubscribe': `<${c.urlBaja}>` },
      }),
    });
    if (!r.ok) throw new Error(`Resend respondió ${r.status}`);
  }
}
