import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  estado() {
    return { ok: true, hora: new Date().toISOString() };
  }
}
