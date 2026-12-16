import { BENCHMARK_DRUGS } from './drugs_dataset';
import { defaultRoute, runPharmacokineticSimulation } from './pharmacokinetics';
import type { AdministrationRoute, PatientPhenotype, SimulationDrug, SimulationResult } from './types';
import { conditions, populationProfiles, type Condition } from './population';

export interface Scenario {
  drugId: string;
  route: AdministrationRoute;
  doseMg: number;
  intervalHours: number;
  durationHours: number;
  phenotype?: PatientPhenotype;
  conditions?: Condition[];
}

export function referenceScenario(drug: SimulationDrug = BENCHMARK_DRUGS[0]): Scenario {
  return { drugId: drug.id, route: defaultRoute(drug), doseMg: drug.standardDoseMg, intervalHours: 0, durationHours: 24 };
}

export function runHumanScenario(scenario: Scenario, catalog: readonly SimulationDrug[] = BENCHMARK_DRUGS): SimulationResult {
  const drug = catalog.find(item => item.id === scenario.drugId);
  if (!drug) throw new Error('Choose a supported compound or import its simulation profile first.');
  if (!Number.isFinite(scenario.doseMg) || scenario.doseMg < 0) throw new Error('Enter a virtual dose of zero or greater in mg.');
  if (!Number.isFinite(scenario.durationHours) || scenario.durationHours <= 0 || scenario.durationHours > 168)
    throw new Error('Enter a simulation window greater than 0 and up to 168 hours.');
  if (!Number.isFinite(scenario.intervalHours) || scenario.intervalHours < 0 ||
      (scenario.intervalHours > 0 && scenario.intervalHours < 0.1))
    throw new Error('Enter 0 for a single administration or an interval of at least 0.1 hours.');
  const result = runPharmacokineticSimulation(drug, scenario.doseMg, 'human', scenario.phenotype ?? 'healthy_adult',
    scenario.intervalHours, scenario.durationHours, scenario.route);
  if (!Number.isFinite(result.aucMgHoursPerL) ||
      !result.timeline.every(step => Object.values(step).every(value => value === undefined || Number.isFinite(value))))
    throw new Error('The solver returned a value outside its numeric range. Reduce the virtual input or window.');
  return result;
}

export function readScenario(value: unknown): Scenario {
  if (!value || typeof value !== 'object') throw new Error('The scenario file is invalid.');
  const record = value as Record<string, unknown>;
  if (record.schemaVersion !== 1) throw new Error('This scenario file uses an unsupported schema version.');
  const saved = record.scenario ?? record.result;
  if (!saved || typeof saved !== 'object') throw new Error('The file does not contain a scenario.');
  const data = saved as Record<string, unknown>;
  if (data.species && data.species !== 'human') throw new Error('This workspace opens human reference scenarios.');
  const drugId = data.drugId ?? (data.drug as { id?: unknown } | undefined)?.id;
  const doseMg = data.doseMg ?? data.dosageMg;
  const durationHours = data.durationHours ?? data.totalDurationHours;
  const intervalHours = data.intervalHours ?? data.dosingIntervalHours;
  if (typeof drugId !== 'string' || typeof doseMg !== 'number' || typeof durationHours !== 'number' ||
      typeof intervalHours !== 'number' || (data.route !== 'oral' && data.route !== 'iv')) {
    throw new Error('The scenario file is missing a compound, route, or numeric input.');
  }
  const phenotype = data.phenotype;
  const selectedConditions = data.conditions;
  if (phenotype !== undefined && (typeof phenotype !== 'string' || !Object.prototype.hasOwnProperty.call(populationProfiles, phenotype)))
    throw new Error('The file contains an unsupported physiology profile.');
  if (selectedConditions !== undefined && (!Array.isArray(selectedConditions) ||
      selectedConditions.some(condition => typeof condition !== 'string' || !Object.prototype.hasOwnProperty.call(conditions, condition))))
    throw new Error('The file contains an unsupported condition.');
  return { drugId, route: data.route, doseMg, intervalHours, durationHours,
    phenotype: phenotype as PatientPhenotype | undefined,
    conditions: selectedConditions && [...new Set(selectedConditions as Condition[])] };
}
