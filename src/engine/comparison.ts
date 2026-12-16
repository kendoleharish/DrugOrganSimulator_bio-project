import { exposureAuc } from './exposure';
import { runPharmacokineticSimulation } from './pharmacokinetics';
import type { SimulationResult } from './types';

export function compareRuns(active: SimulationResult, reference: SimulationResult) {
  const hours = Math.min(active.totalDurationHours, reference.totalDurationHours);
  function summarize(run: SimulationResult) {
    // Recompute the shorter window so a partial final interval and off-grid doses are included exactly.
    const window = run.totalDurationHours === hours ? run : runPharmacokineticSimulation(
      run.drug, run.dosageMg, run.species, run.phenotype, run.dosingIntervalHours, hours, run.route
    );
    const last = window.timeline[window.timeline.length - 1];
    return [last.administeredMg, window.cMax, window.tMax, exposureAuc(window),
      last.hepaticEliminatedMg, last.renalEliminatedMg];
  }
  const current = summarize(active);
  const baseline = summarize(reference);
  const labels = ['Input (mg)', 'Peak (mg/L)', 'Peak time (h)', 'AUC (mg·h/L)', 'Liver cleared (mg)', 'Kidneys cleared (mg)'];
  const rows = labels.map((label, i) => ({
    label, current: current[i], baseline: baseline[i], difference: current[i] - baseline[i],
  }));
  return { hours, rows };
}
