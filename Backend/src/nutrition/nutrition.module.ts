import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RoutineModule } from '../routine/routine.module';
import { NutritionController } from './nutrition.controller';
import { NutritionService } from './nutrition.service';
import { HealthProfile, HealthProfileSchema } from './schemas/health-profile.schema';
import { NutritionRecipe, NutritionRecipeSchema } from './schemas/nutrition-recipe.schema';
import { WeeklyMealPlan, WeeklyMealPlanSchema } from './schemas/weekly-meal-plan.schema';

const nutritionFeature = MongooseModule.forFeature([
  { name: HealthProfile.name, schema: HealthProfileSchema },
  { name: NutritionRecipe.name, schema: NutritionRecipeSchema },
  { name: WeeklyMealPlan.name, schema: WeeklyMealPlanSchema },
]);

@Module({
  imports: [nutritionFeature, RoutineModule],
  controllers: [NutritionController],
  providers: [NutritionService],
  exports: [NutritionService, nutritionFeature],
})
export class NutritionModule {}
