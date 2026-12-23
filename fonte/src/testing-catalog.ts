import {foods, plans, recipes} from '../backend/premium-catalog.mjs'
import type {NutritionCatalog, TrainingCatalog} from './premium'

// Non-personal reference content distributed with the public test build.
export const catalog: {training: TrainingCatalog; nutrition: NutritionCatalog} = {
  training: {plans},
  nutrition: {recipes, foods},
}
