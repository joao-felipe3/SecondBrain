import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RoutineBlock, RoutineBlockSchema } from './routine-block.schema';
import { RoutineService } from './routine.service';
import { RoutineController } from './routine.controller';

/** Rotina Invisível (Fase 9): dona da coleção `routine_blocks`; o plano do dia a importa para descontar a rotina. */
const routineFeature = MongooseModule.forFeature([
  { name: RoutineBlock.name, schema: RoutineBlockSchema },
]);

@Module({
  imports: [routineFeature],
  controllers: [RoutineController],
  providers: [RoutineService],
  exports: [RoutineService, routineFeature],
})
export class RoutineModule {}
