import { isRecordedUnitCount } from "../../../../shared/counts";
import { assessStageUsage, type ProductionProduct, type ProductionStage } from "../../../../shared/production";

type StageDraft = { id: string; trays: string; units: string; editedGrams: Record<string, string> };

export function newStage(): StageDraft {
  return { id: crypto.randomUUID(), trays: "1", units: "", editedGrams: {} };
}

/** Neither a missing recipe nor a missing price can be solved in this form, so it links to where they are kept. */
function needsSetup(materialCount: number, { complete, costIdr }: ReturnType<typeof assessStageUsage>) {
  return materialCount === 0 || (complete && costIdr === null);
}

export function assessStage(product: ProductionProduct, remainingTrays: number, draft: StageDraft) {
  const trays = Number(draft.trays);
  const capacity = trays * product.unitsPerTray;
  const units = Number(draft.units);
  const fields = product.materials.map(material => ({
    ...material, value: draft.editedGrams[material.code] ?? String(trays * material.gramsPerTray),
  }));
  const usage = Object.fromEntries(fields.map(({ code, value }) => [code, value === "" ? NaN : Number(value)]));
  const assessment = assessStageUsage(product.materials, usage);
  const validTrays = isRecordedUnitCount(trays) && trays > 0 && trays <= remainingTrays;
  const validUnits = draft.units !== "" && isRecordedUnitCount(units) && units <= capacity;
  const eligible = validTrays && validUnits && assessment.costIdr !== null && !assessment.shortages.length;
  const payload: ProductionStage | null = eligible ? { id: draft.id, productCode: product.code, trays, units, usage } : null;
  return {
    capacity, fields, payload, ...assessment,
    usesNothing: fields.every(({ value }) => Number(value) === 0),
    missingSetup: needsSetup(fields.length, assessment),
  };
}
