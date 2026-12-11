import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface Correo {
  para: string;
  asunto: string;
  html: string;
  text: string;
  urlBaja: string;
}

/** Envío por Resend. Sin clave configurada no se envía nada. */
@Injectable()
export class CorreoService {
  constructor(private readonly config: ConfigService) {}

  get configurado() {
    return !!this.config.get('RESEND_API_KEY') && !!this.config.get('EMAIL_FROM');
  }

  async enviar(c: Correo): Promise<void> {
    if (!this.configurado) throw new ServiceUnavailableException('El correo no está configurado');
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
