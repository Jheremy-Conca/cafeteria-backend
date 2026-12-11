import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from './auth/auth.guard';
import { HealthController } from './health/health.controller';
import { MetricasModule } from './metricas/metricas.module';
import { ClubModule } from './club/club.module';
import { PersonalModule } from './personal/personal.module';
import { MenuModule } from './menu/menu.module';
import { PagosModule } from './pagos/pagos.module';
import { PedidosModule } from './pedidos/pedidos.module';
import { MesasModule } from './mesas/mesas.module';
import { LlamadosModule } from './llamados/llamados.module';
import { SupabaseModule } from './supabase/supabase.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), SupabaseModule, MenuModule, MesasModule, PedidosModule, PagosModule, MetricasModule, ClubModule, PersonalModule, LlamadosModule],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
