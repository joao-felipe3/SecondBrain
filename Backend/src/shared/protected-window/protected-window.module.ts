import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProtectedWindow, ProtectedWindowSchema } from './protected-window.schema';
import { ProtectedWindowService } from './protected-window.service';

/**
 * Janelas opacas de tempo protegido (Fase 20, Item 26).
 * Global como `AbsenceCalendarModule`: Guardião e Push consultam sem conhecer o módulo de Relacionamentos.
 */
@Global()
@Module({
  imports: [MongooseModule.forFeature([{ name: ProtectedWindow.name, schema: ProtectedWindowSchema }])],
  providers: [ProtectedWindowService],
  exports: [ProtectedWindowService],
})
export class ProtectedWindowModule {}
