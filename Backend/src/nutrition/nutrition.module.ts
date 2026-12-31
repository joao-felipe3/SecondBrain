import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GamificationModule } from '../gamification/gamification.module';
import { RoutineModule } from '../routine/routine.module';
import { TrainingModule } from '../training/training.module';
import { MarketPrepController } from './market-prep.controller';
import { MarketPrepService } from './market-prep.service';
import { NutritionIntakeController } from './nutrition-intake.controller';
import { NutritionIntakeService } from './nutrition-intake.service';
import { NutritionReviewController } from './nutrition-review.controller';
import { NutritionReviewService } from './nutrition-review.service';
import { NutritionController } from './nutrition.controller';
import { NutritionService } from './nutrition.service';
import { BatchPrepPlan, BatchPrepPlanSchema } from './schemas/batch-prep-plan.schema';
import { BodyMeasurement, BodyMeasurementSchema } from './schemas/body-measurement.schema';
import { HealthProfile, HealthProfileSchema } from './schemas/health-profile.schema';
import { NutritionFood, NutritionFoodSchema } from './schemas/nutrition-food.schema';
import { NutritionMealLog, NutritionMealLogSchema } from './schemas/nutrition-meal-log.schema';
import { NutritionRecipe, NutritionRecipeSchema } from './schemas/nutrition-recipe.schema';
import {
  NutritionWeeklyReview,
  NutritionWeeklyReviewSchema,
} from './schemas/nutrition-weekly-review.schema';
import { PantryItem, PantryItemSchema } from './schemas/pantry-item.schema';
import { ShoppingList, ShoppingListSchema } from './schemas/shopping-list.schema';
import { WeeklyMealPlan, WeeklyMealPlanSchema } from './schemas/weekly-meal-plan.schema';

const nutritionFeature = MongooseModule.forFeature([
  { name: HealthProfile.name, schema: HealthProfileSchema },
  { name: NutritionRecipe.name, schema: NutritionRecipeSchema },
  { name: WeeklyMealPlan.name, schema: WeeklyMealPlanSchema },
  { name: PantryItem.name, schema: PantryItemSchema },
  { name: ShoppingList.name, schema: ShoppingListSchema },
  { name: BatchPrepPlan.name, schema: BatchPrepPlanSchema },
  { name: NutritionFood.name, schema: NutritionFoodSchema },
  { name: NutritionMealLog.name, schema: NutritionMealLogSchema },
  { name: NutritionWeeklyReview.name, schema: NutritionWeeklyReviewSchema },
  { name: BodyMeasurement.name, schema: BodyMeasurementSchema },
]);

@Module({
  imports: [nutritionFeature, RoutineModule, GamificationModule, TrainingModule],
  controllers: [
    NutritionController,
    MarketPrepController,
    NutritionIntakeController,
    NutritionReviewController,
  ],
  providers: [NutritionService, MarketPrepService, NutritionIntakeService, NutritionReviewService],
  exports: [
    NutritionService,
    MarketPrepService,
    NutritionIntakeService,
    NutritionReviewService,
    nutritionFeature,
  ],
})
export class NutritionModule {}
