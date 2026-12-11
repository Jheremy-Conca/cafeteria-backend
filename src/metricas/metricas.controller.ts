import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { MetricasService } from './metricas.service';

@Controller('metricas')
export class MetricasController {
  constructor(private readonly metricas: MetricasService) {}

  @Roles('admin')
  @Get()
  dashboard(@Query('dias') dias?: string) {
    const n = Math.min(90, Math.max(1, Number.parseInt(dias ?? '7', 10) || 7));
    return this.metricas.dashboard(n);
  }
}
