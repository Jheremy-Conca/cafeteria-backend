import { Module } from '@nestjs/common';
import { LlamadosController } from './llamados.controller';
import { LlamadosService } from './llamados.service';

@Module({ controllers: [LlamadosController], providers: [LlamadosService] })
export class LlamadosModule {}
