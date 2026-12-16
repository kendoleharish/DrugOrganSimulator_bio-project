import type { PatientPhenotype } from './types';

export const populationProfiles: Record<PatientPhenotype, string> = {
  healthy_adult: 'Reference adult',
  elderly: 'Lower liver and kidney clearance',
  renal_impaired: 'Lower kidney clearance',
  poor_cyp_metabolizer: 'Lower liver clearance',
  smaller_adult: 'Smaller distribution volume',
  larger_adult: 'Larger distribution volume',
};

export const conditions = {
  diabetes: 'Diabetes',
  hypertension: 'High blood pressure',
  kidney_disease: 'Chronic kidney disease',
  liver_disease: 'Liver disease',
  ulcer: 'History of stomach ulcers',
};

export type Condition = keyof typeof conditions;

const ibuprofenLabel = 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=b1e75287-b78b-48ec-bae2-92190a47ce13';
const metforminLabel = 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=5f2023d2-05ae-489d-9e18-fb75057496bc';
const kidneyGuidance = 'https://www.niddk.nih.gov/health-information/kidney-disease/chronic-kidney-disease-ckd/managing';
const entries: Record<string, Partial<Record<Condition, [string, string]>>> = {
  ibuprofen: {
    diabetes: ['NIDDK identifies diabetes as a context in which NSAIDs can increase the risk of kidney injury.', kidneyGuidance],
    hypertension: ['The ibuprofen label warns of new or worsening hypertension.', ibuprofenLabel],
    kidney_disease: ['The ibuprofen label warns of kidney injury in people with impaired renal function.', ibuprofenLabel],
    liver_disease: ['The ibuprofen label lists liver dysfunction among risk factors for NSAID-related kidney injury.', ibuprofenLabel],
    ulcer: ['A history of peptic ulcer disease increases the risk of gastrointestinal bleeding with NSAIDs.', ibuprofenLabel],
  },
  metformin: {
    kidney_disease: ['The label contraindicates metformin in severe renal impairment. This scenario does not establish severity.', metforminLabel],
    liver_disease: ['The label identifies hepatic impairment as a risk factor for metformin-associated lactic acidosis.', metforminLabel],
  },
  naproxen: {
    diabetes: ['NIDDK identifies diabetes as a context in which NSAIDs such as naproxen can increase the risk of kidney injury.', kidneyGuidance],
    hypertension: ['NIDDK identifies high blood pressure as a context in which NSAIDs can increase the risk of kidney injury.', kidneyGuidance],
    kidney_disease: ['NIDDK highlights NSAID-related kidney injury in people with kidney disease.', kidneyGuidance],
  },
};

export function conditionEvidence(drugId: string, condition: Condition) {
  return entries[drugId]?.[condition];
}

export const evidenceLimit = 'Coverage is selective. An evidence gap does not establish safety. Use the current product label and consult a clinician or pharmacist for medication decisions.';
