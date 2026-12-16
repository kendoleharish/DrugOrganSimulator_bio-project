import type { SimulationResult } from './types';

/** In the first-order model, cumulative systemic elimination equals clearance × AUC. */
export function exposureAuc(result: SimulationResult): number {
  return result.aucMgHoursPerL ?? result.timeline.slice(1).reduce((total, point, index) => {
    const previous = result.timeline[index];
    return total + (point.timeHours - previous.timeHours) *
      (point.plasmaConcentrationMgL + previous.plasmaConcentrationMgL) / 2;
  }, 0);
}
