import { CorreoService } from './correo.service';

const cfg = (o: Record<string, string>) => ({ get: (k: string) => o[k] }) as any;
const correo = { para: 'a@example.com', asunto: 'Hola', html: '<p>x</p>', text: 'x', urlBaja: 'https://x.test/baja' };

describe('CorreoService', () => {
  const original = global.fetch;
  afterEach(() => {
    global.fetch = original;
  });

  it('no está configurado sin webhook ni Resend', async () => {
    const s = new CorreoService(cfg({}));
    expect(s.configurado).toBe(false);
    await expect(s.enviar(correo)).rejects.toThrow();
  });

  it('envía al webhook con el secreto', async () => {
    const f = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = f as any;
    const s = new CorreoService(cfg({ CORREO_WEBHOOK_URL: 'https://n8n.test/hook', CORREO_WEBHOOK_SECRET: 's3' }));
    await s.enviar(correo);
    expect(f.mock.calls[0][0]).toBe('https://n8n.test/hook');
    expect(f.mock.calls[0][1].headers['x-webhook-secret']).toBe('s3');
    expect(JSON.parse(f.mock.calls[0][1].body)).toMatchObject({ para: 'a@example.com', urlBaja: 'https://x.test/baja' });
  });

  it('falla si el webhook responde error', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500 }) as any;
    await expect(new CorreoService(cfg({ CORREO_WEBHOOK_URL: 'https://n8n.test/hook' })).enviar(correo)).rejects.toThrow('500');
  });

  it('usa Resend si no hay webhook', async () => {
    const f = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = f as any;
    await new CorreoService(cfg({ RESEND_API_KEY: 'k', EMAIL_FROM: 'a@b.pe' })).enviar(correo);
    expect(f.mock.calls[0][0]).toBe('https://api.resend.com/emails');
  });
});
