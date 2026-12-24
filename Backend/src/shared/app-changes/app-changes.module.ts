import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AppChange, AppChangeSchema } from './app-change.schema';
import { AppChangesController } from './app-changes.controller';
import { AppChangesService } from './app-changes.service';

/** O que o app mudou e como desfazer (Fase 16, ADR-033). Global: todo módulo que muda algo registra aqui. */
@Global()
@Module({
  imports: [MongooseModule.forFeature([{ name: AppChange.name, schema: AppChangeSchema }])],
  controllers: [AppChangesController],
  providers: [AppChangesService],
  exports: [AppChangesService],
})
export class AppChangesModule {}
