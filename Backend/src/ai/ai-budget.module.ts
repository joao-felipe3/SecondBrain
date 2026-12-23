import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AiBudgetService } from './services/core/ai-budget.service';
import { AiSpendDay, AiSpendDaySchema } from './services/core/ai-spend-day.schema';

/** O teto de gasto é um só para o app, embora vários módulos criem o próprio executor do Gemini. */
@Module({
  imports: [MongooseModule.forFeature([{ name: AiSpendDay.name, schema: AiSpendDaySchema }])],
  providers: [AiBudgetService],
  exports: [AiBudgetService],
})
export class AiBudgetModule {}
