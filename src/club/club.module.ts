import { Module } from '@nestjs/common';
import { ClubController } from './club.controller';
import { ClubService } from './club.service';
import { CorreoService } from './correo.service';

@Module({ controllers: [ClubController], providers: [ClubService, CorreoService] })
export class ClubModule {}
