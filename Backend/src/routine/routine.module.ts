import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RoutineBlock, RoutineBlockSchema } from './routine-block.schema';
import { RoutineService } from './routine.service';
import { RoutineController } from './routine.controller';
import { AnchorCompletion, AnchorCompletionSchema } from './anchor-completion.schema';
import { AnchorService } from './anchor.service';
import { AnchorController } from './anchor.controller';
import { DayClosing, DayClosingSchema } from './closing/day-closing.schema';
import { ClosingService } from './closing/closing.service';
import { ClosingController } from './closing/closing.controller';
import { Commitment, CommitmentSchema } from './commitments/commitment.schema';
import { CommitmentsController } from './commitments/commitments.controller';
import { CommitmentsService } from './commitments/commitments.service';
import { DayLayout, DayLayoutSchema } from './day-layout/day-layout.schema';
import { DayLayoutService } from './day-layout/day-layout.service';
import { DayLayoutController } from './day-layout/day-layout.controller';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { AiTasksModule } from '../ai/ai-tasks.module';

/** Rotina Invisível (Fase 9): dona da coleção `routine_blocks`; o plano do dia a importa para descontar a rotina. */
const routineFeature = MongooseModule.forFeature([
  { name: RoutineBlock.name, schema: RoutineBlockSchema },
  { name: AnchorCompletion.name, schema: AnchorCompletionSchema },
  { name: DayClosing.name, schema: DayClosingSchema },
  { name: DayLayout.name, schema: DayLayoutSchema },
  { name: Commitment.name, schema: CommitmentSchema },
]);

@Module({
  imports: [routineFeature, TaskStoreModule, AiTasksModule],
  controllers: [
    RoutineController,
    AnchorController,
    ClosingController,
    DayLayoutController,
    CommitmentsController,
  ],
  providers: [RoutineService, AnchorService, ClosingService, DayLayoutService, CommitmentsService],
  exports: [
    RoutineService,
    AnchorService,
    ClosingService,
    DayLayoutService,
    CommitmentsService,
    routineFeature,
  ],
})
export class RoutineModule {}
