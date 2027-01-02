import { forecastDemand } from "../../../shared/forecast";
import { batchChoices, productionNeed } from "../../../shared/planning";

const soldPerDay = [71, 74, 77, 80, 83, 86, 89];

// The page shows results from the real planning rules, so its numbers cannot drift from the app.
// The board in toko.glb and dapur.webp shows WMA 83, SMA 80 and stock 4. Draw both again when this example changes.
const { estimateUnits: forecastUnits, sma } = forecastDemand(soldPerDay.map((soldUnits, index) => ({
  businessDate: `2026-01-0${index + 1}`, soldUnits, stockout: false, unmetUnits: null,
})), null);
const product = { forecastUnits, soldUnits: 0, availableUnits: 4, unitsPerTray: 12 };

export const productionExample = { ...product, soldPerDay, sma, neededUnits: productionNeed(product), choices: batchChoices(product) };
