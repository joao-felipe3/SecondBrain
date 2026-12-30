import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RoutineModule } from '../routine/routine.module';
import { MarketPrepController } from './market-prep.controller';
import { MarketPrepService } from './market-prep.service';
import { NutritionController } from './nutrition.controller';
import { NutritionService } from './nutrition.service';
import { BatchPrepPlan, BatchPrepPlanSchema } from './schemas/batch-prep-plan.schema';
import { HealthProfile, HealthProfileSchema } from './schemas/health-profile.schema';
import { NutritionRecipe, NutritionRecipeSchema } from './schemas/nutrition-recipe.schema';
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
]);

@Module({
  imports: [nutritionFeature, RoutineModule],
  controllers: [NutritionController, MarketPrepController],
  providers: [NutritionService, MarketPrepService],
  exports: [NutritionService, MarketPrepService, nutritionFeature],
})
export class NutritionModule {}
