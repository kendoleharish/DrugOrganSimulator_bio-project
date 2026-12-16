import assert from 'node:assert/strict';
import { compareRuns } from './comparison';
import { dispositionParameters } from './allometric_scaling';
import { normalizeFormula, readSavedCompounds } from './compoundIdentity';
import { BENCHMARK_DRUGS } from './drugs_dataset';
import { exposureAuc } from './exposure';
import { organEvidence, readOrganEvidence, simulationDrug } from './organEvidence';
import { runPharmacokineticSimulation as simulate } from './pharmacokinetics';
import { readScenario, referenceScenario, runHumanScenario } from './scenario';
import { referenceApplies, sensitivity, validationMetrics } from './validation';

const drug = BENCHMARK_DRUGS[0];
function close(actual: number, expected: number, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' differs from ' + expected);
}
const baseline = simulate(drug, 500);
const smallVolume = dispositionParameters(drug, 'human', 'smaller_adult');
close(simulate(drug, 500, 'human', 'smaller_adult', 0, 1, 'iv').cMax, 500 / smallVolume.volume);
close(dispositionParameters(drug, 'human', 'renal_impaired').renal, drug.baseRenalClearance * 0.25);
const saved = { schemaVersion: 1, scenario: referenceScenario(drug) };
const restore = (changes: object) => readScenario({ ...saved, scenario: { ...saved.scenario, ...changes } });
assert.equal(runHumanScenario(restore({})).cMax, baseline.cMax);
assert.deepEqual(restore({ conditions: ['diabetes', 'diabetes'] }).conditions, ['diabetes']);
assert.throws(() => restore({ conditions: ['invalid'] }));
assert.throws(() => restore({ phenotype: 'invalid' }));
assert.throws(() => readOrganEvidence({ schemaVersion: 1, id: 'bad', name: 'Invalid',
  source: 'https://www.fda.gov/', cautions: [{ organ: ['heart'], summary: 'Malformed' }] }));
assert.equal(normalizeFormula('NOC₈H₉O'), 'C8H9NO2');
assert.equal(normalizeFormula('NaCl'), 'ClNa');
assert.throws(() => normalizeFormula('H2O2 something'));
assert.throws(() => normalizeFormula('Xx2'));
assert.throws(() => normalizeFormula('C01'));
assert.deepEqual(readSavedCompounds([{ name: 'bad', formula: 'Xx' }, { name: 'water', formula: 'OH2' }]),
  [{ name: 'water', formula: 'H2O', cid: undefined }]);

const repeatedIv = simulate(drug, 100, 'human', 'healthy_adult', 0.17, 0.5, 'iv');
const clearance = drug.baseHepaticClearance + drug.baseRenalClearance;
const ivAuc = [0, 0.17, 0.34].reduce((sum, eventTime) => sum +
  100 / clearance * (1 - Math.exp(-clearance / (70 * drug.volumeOfDistributionVd) * (0.5 - eventTime))), 0);
close(exposureAuc(repeatedIv), ivAuc);
const longerIv = simulate(drug, 200, 'human', 'healthy_adult', 0.17, 3, 'iv');
const paired = compareRuns(longerIv, repeatedIv);
close(paired.hours, 0.5);
close(paired.rows[0].current, 600);
close(paired.rows[3].difference, ivAuc);
close(compareRuns(repeatedIv, longerIv).rows[3].difference, -ivAuc);

const sourced = organEvidence.flatMap(simulationDrug);
assert.ok(sourced.length >= 2);
for (const profile of sourced) {
  const reference = referenceScenario(profile);
  assert.equal(reference.doseMg, 0);
  const result = runHumanScenario({ ...reference, doseMg: 10 }, sourced);
  assert.ok(exposureAuc(result) > 0);
  assert.equal(result.timeline.at(-1)!.hepaticEliminatedMg, 0);
  assert.ok(result.timeline.at(-1)!.renalEliminatedMg > 0);
  assert.throws(() => runHumanScenario({ ...reference, route: reference.route === 'iv' ? 'oral' : 'iv' }, sourced));
}
const newProfile = readOrganEvidence({
  schemaVersion: 1, id: 'profile-test', name: 'Profile fixture', formula: 'OH2',
  source: 'https://pubmed.ncbi.nlm.nih.gov/', cautions: [],
  pk: { supportedRoutes: ['iv'], volumeOfDistributionVd: 0.5, baseHepaticClearance: 0, baseRenalClearance: 5 },
});
assert.equal(newProfile.formula, 'H2O');
assert.equal(simulationDrug(newProfile)[0].parameterSource, 'https://pubmed.ncbi.nlm.nih.gov/');
assert.throws(() => readOrganEvidence({ schemaVersion: 1, ...newProfile, source: 'https://doi.org@example.com/' }));
close(baseline.timeline[0].gutAmountMg, 500);
close(baseline.timeline[0].plasmaConcentrationMgL, 0);
assert.equal(baseline.steadyStateReached, false);
assert.ok(referenceApplies(baseline));
assert.ok(validationMetrics(baseline)!.rmseMgL > 0);
assert.equal(sensitivity().length, 8);

for (const profile of BENCHMARK_DRUGS) {
  for (const species of ['human', 'rodent'] as const) {
    const result = simulate(profile, 500, species, 'healthy_adult', 3.43, 24);
    assert.equal(result.doseCount, 7);
    for (const step of result.timeline) {
      const compartments = [step.gutAmountMg, step.centralAmountMg, step.renalEliminatedMg, step.hepaticEliminatedMg, step.presystemicLossMg];
      assert.ok(compartments.every(n => n >= 0 && Number.isFinite(n)));
      close(compartments.reduce((sum, n) => sum + n, 0), step.administeredMg);
      assert.equal(step.napqiFormationRateUmolH !== undefined, species === 'human' && profile.id === 'paracetamol');
    }
  }
}

const volume = 70 * drug.volumeOfDistributionVd;
const k = (drug.baseHepaticClearance + drug.baseRenalClearance) / volume;
const iv = simulate(drug, 500, 'human', 'healthy_adult', 0, 24, 'iv');
for (const step of iv.timeline) close(step.plasmaConcentrationMgL, 500 / volume * Math.exp(-k * step.timeHours));
const equalRates = simulate({ ...drug, absorptionRateKa: k }, 500);
for (const step of equalRates.timeline) close(step.centralAmountMg, 500 * drug.oralBioavailability! * k * step.timeHours * Math.exp(-k * step.timeHours));
const repeat = simulate(drug, 500, 'human', 'healthy_adult', 8, 48);
assert.equal(repeat.doseCount, 6);
assert.equal(repeat.steadyStateReached, true);
assert.equal(simulate(drug, 500, 'human', 'healthy_adult', 8, 16).steadyStateReached, false);
assert.equal(simulate(drug, 0).cMax, 0);
for (const invalid of [-1, Infinity, NaN]) assert.throws(() => simulate(drug, invalid), RangeError);
assert.throws(() => simulate(BENCHMARK_DRUGS[3], 60, 'human', 'healthy_adult', 0, 24, 'oral'), RangeError);
console.log('Passed mass conservation, positivity, analytic solutions, dosing events, steady state, parameter bounds, mechanism scope and validation checks.');
