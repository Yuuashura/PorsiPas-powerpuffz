import { estimateRecipeCostIdr, type CatalogProduct, type PlanningProductInput, type ProductInput, type RecipeLine } from "../../../../shared/catalog";
import type { PricedMaterial } from "../../../../shared/inventory";
import { processedStockUnit } from "../../../../shared/processed-stock";
import { costPerBreadIdr } from "../../../../shared/production";

type RecipeDraft = { trayYield: string; recipe: RecipeLine[] };

export function initialRecipe(product?: CatalogProduct): RecipeDraft {
  return { trayYield: String(product?.unitsPerTray ?? 12), recipe: product?.recipe ?? [] };
}

export function assessRecipe({ trayYield, recipe }: RecipeDraft, materials: PricedMaterial[]) {
  const costPerTrayIdr = estimateRecipeCostIdr(recipe, materials);
  return {
    costPerTrayIdr,
    costPerBreadIdr: costPerTrayIdr === null ? null : costPerBreadIdr(costPerTrayIdr, Number(trayYield)),
    missingIngredient: recipe.some(line => !line.materialCode),
  };
}

export function planningProductInput(
  identity: ProductInput, draft: RecipeDraft, fields: FormData, creating: boolean,
): PlanningProductInput {
  if (identity.kind === "Olahan") {
    return { ...identity, unitsPerTray: 1, recipe: [], openingUnits: 0, openingCostIdr: null,
      stockUnit: processedStockUnit(fields.get("stockUnit")) };
  }
  const openingUnits = creating ? Number(fields.get("openingUnits")) : 0;
  const cost = fields.get("openingCost");
  const hasCost = openingUnits > 0 && typeof cost === "string" && cost !== "";
  return {
    ...identity, recipe: draft.recipe, unitsPerTray: Number(draft.trayYield), stockUnit: null,
    openingUnits, openingCostIdr: hasCost ? Number(cost) : null,
  };
}
