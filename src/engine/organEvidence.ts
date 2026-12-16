import { anatomyMetric, dispositionBand } from './anatomyMetrics';
import { normalizeFormula } from './compoundIdentity';
import type { AdministrationRoute, SimulationDrug, SimulationTimeStep } from './types';

export const organGroups = {
  heart: { name: 'Heart', keys: ['heart'] },
  brain: { name: 'Brain', keys: ['brain'] },
  lungs: { name: 'Lungs', keys: ['lung_l', 'lung_r'] },
  liver: { name: 'Liver', keys: ['liver'] },
  kidney: { name: 'Kidneys', keys: ['kidney_r', 'kidney_l'] },
  eye: { name: 'Eyes', keys: ['eye_l', 'eye_r'] },
  intestine: { name: 'Intestine', keys: ['small_intestine'] },
  pancreas: { name: 'Pancreas', keys: ['pancreas'] },
  stomach: { name: 'Stomach', keys: ['stomach'] },
};

export type OrganGroup = keyof typeof organGroups;
type Caution = { organ: OrganGroup; summary: string };
export type OrganEvidence = {
  id: string; name: string; source: string; cautions: Caution[];
  cid?: number;
  formula?: string;
  pk?: Omit<SimulationDrug, 'id' | 'name' | 'standardDoseMg' | 'properties'>;
};
export type OrganSignal = { organ: OrganGroup; metric?: { label: string; amountMg: number }; caution?: string };
export type AtlasSignals = {
  selectedKey?: string | null;
  name: string; source?: string; timeHours: number | null; route: AdministrationRoute | null;
  organs: OrganSignal[];
};

const dailyMed = (id: string) => 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=' + id;
const labelHosts = ['dailymed.nlm.nih.gov', 'www.dailymed.nlm.nih.gov', 'www.accessdata.fda.gov', 'www.fda.gov'];
const researchHosts = [...labelHosts, 'doi.org', 'pubmed.ncbi.nlm.nih.gov', 'pmc.ncbi.nlm.nih.gov', 'clinicaltrials.gov'];

function readSource(input: unknown, hosts: string[], message: string) {
  if (typeof input !== 'string' || input.length > 1000) throw new Error(message);
  let source: URL;
  try { source = new URL(input); }
  catch { throw new Error(message); }
  if (source.protocol !== 'https:' || source.username || source.password || source.port || !hosts.includes(source.hostname)) {
    throw new Error(message);
  }
  return source.href;
}

export const organEvidence: OrganEvidence[] = [
  { id: 'paracetamol', name: 'Acetaminophen', cid: 1983, source: dailyMed('1622f694-4d63-4c56-8737-fae31f0ecfb7'),
    cautions: [{ organ: 'liver', summary: 'The product label warns of severe liver damage.' }] },
  { id: 'ibuprofen', name: 'Ibuprofen', cid: 3672, source: dailyMed('b1e75287-b78b-48ec-bae2-92190a47ce13'),
    cautions: [{ organ: 'stomach', summary: 'The label warns of gastrointestinal bleeding, ulceration and perforation.' },
      { organ: 'kidney', summary: 'The label describes renal toxicity and risk with impaired renal function.' },
      { organ: 'heart', summary: 'The boxed warning includes serious cardiovascular thrombotic events.' }] },
  { id: 'caffeine', name: 'Caffeine', cid: 2519, source: 'https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much',
    cautions: [{ organ: 'heart', summary: 'FDA lists increased heart rate and palpitations among effects of excess caffeine.' },
      { organ: 'brain', summary: 'FDA lists insomnia and anxiety among effects of excess caffeine.' }] },
  { id: 'doxorubicin', name: 'Doxorubicin', cid: 31703, source: dailyMed('1fd148fb-0fbc-4b6f-b790-23546fb46a71'),
    cautions: [{ organ: 'heart', summary: 'The boxed warning describes cardiomyopathy and heart failure.' }] },
  { id: 'naproxen', name: 'Naproxen', cid: 156391, source: dailyMed('e64b3b36-f96e-463e-aca8-8f6e86724bcf'),
    cautions: [{ organ: 'stomach', summary: 'The boxed warning includes gastrointestinal bleeding, ulceration and perforation.' },
      { organ: 'heart', summary: 'The boxed warning includes serious cardiovascular thrombotic events.' },
      { organ: 'kidney', summary: 'The label includes warnings for renal toxicity.' }] },
  { id: 'diclofenac', name: 'Diclofenac sodium', source: dailyMed('7e940ce5-0f82-4d07-b507-c644481879c1'),
    cautions: [{ organ: 'liver', summary: 'The label warns of liver enzyme elevations and serious hepatic reactions.' },
      { organ: 'stomach', summary: 'The boxed warning includes gastrointestinal bleeding, ulceration and perforation.' },
      { organ: 'heart', summary: 'The boxed warning includes serious cardiovascular thrombotic events.' }] },
  { id: 'nitrofurantoin', name: 'Nitrofurantoin', source: dailyMed('04af8b73-7e15-7da8-e063-6294a90af284'),
    cautions: [{ organ: 'lungs', summary: 'The label describes acute, subacute and chronic pulmonary reactions.' },
      { organ: 'liver', summary: 'The label warns about hepatic reactions, including hepatitis.' }] },
  { id: 'amiodarone', name: 'Amiodarone hydrochloride', source: dailyMed('f49d011f-5ca6-4f75-ba16-2099fe42f5aa'),
    cautions: [{ organ: 'lungs', summary: 'The boxed warning includes pulmonary toxicity.' },
      { organ: 'liver', summary: 'The boxed warning includes hepatic toxicity.' },
      { organ: 'heart', summary: 'The boxed warning describes the potential to worsen arrhythmias.' }] },
  { id: 'atorvastatin', name: 'Atorvastatin calcium', cid: 60823, source: dailyMed('5327cf20-81e0-4b46-8c86-88c0ddd19c5f'),
    cautions: [{ organ: 'liver', summary: 'The label includes a warning about hepatic dysfunction.' }] },
  { id: 'metformin', name: 'Metformin (immediate release)', cid: 4091, formula: 'C4H11N5',
    source: dailyMed('5f2023d2-05ae-489d-9e18-fb75057496bc'),
    cautions: [{ organ: 'kidney', summary: 'Reduced kidney function can increase metformin accumulation and the risk of lactic acidosis.' }],
    pk: { supportedRoutes: ['oral'], oralBioavailability: 0.55, absorptionRateKa: 0.95,
      volumeOfDistributionVd: 654 * 0.55 / 70, baseHepaticClearance: 0, baseRenalClearance: 552 * 0.06,
      modelNote: 'Uses the midpoint of labeled bioavailability, volume adjusted from V/F, observed mean renal clearance, and an absorption rate chosen to approximate the reported time to peak. The formula identifies the active moiety. The source describes its hydrochloride formulation.' } },
  { id: 'amikacin', name: 'Amikacin (IV reference)', cid: 37768, formula: 'C22H43N5O13',
    source: dailyMed('840ba25a-d60c-4f0d-a084-71b0c68237df'),
    cautions: [{ organ: 'kidney', summary: 'The boxed warning includes kidney toxicity.' }],
    pk: { supportedRoutes: ['iv'], absorptionRateKa: 1, volumeOfDistributionVd: 0.28, baseHepaticClearance: 0,
      baseRenalClearance: 94 * 0.06,
      modelNote: 'Uses the labeled weight-normalized volume and renal clearance. The model uses an instantaneous IV input and omits minor nonrenal clearance. The product label also describes infusion and hearing-related cautions.' } },
  { id: 'azithromycin', name: 'Azithromycin', cid: 447043, source: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/050670s039lbl.pdf',
    cautions: [{ organ: 'heart', summary: 'The label warns of QT prolongation and serious rhythm disturbances.' },
      { organ: 'liver', summary: 'The label warns of serious hepatic reactions.' }] },
  { id: 'fluconazole', name: 'Fluconazole', cid: 3365, source: dailyMed('737e0fac-a2d2-4053-a0d7-edbfb6248f69'),
    cautions: [{ organ: 'liver', summary: 'The label describes rare serious hepatic reactions.' },
      { organ: 'heart', summary: 'The label includes precautions for QT prolongation.' }] },
];

export function organSignals(step: SimulationTimeStep | null, evidence?: OrganEvidence): OrganSignal[] {
  return (Object.keys(organGroups) as OrganGroup[]).flatMap<OrganSignal>(organ => {
    const metric = step && anatomyMetric(organGroups[organ].keys[0], step);
    const caution = evidence?.cautions.find(item => item.organ === organ)?.summary;
    if (step && metric && dispositionBand(metric.amountMg, step.administeredMg) >= 0) {
      return [{ organ, metric: { label: metric.label, amountMg: metric.amountMg }, caution }];
    }
    return caution ? [{ organ, caution }] : [];
  });
}

export function readOrganEvidence(value: unknown): OrganEvidence {
  const file = value as { schemaVersion?: unknown; id?: unknown; name?: unknown; source?: unknown; cautions?: unknown; pk?: unknown; formula?: unknown };
  if (!file || file.schemaVersion !== 1 || typeof file.id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(file.id) ||
      typeof file.name !== 'string' || !file.name.trim() || file.name.length > 120 ||
      typeof file.source !== 'string' || !Array.isArray(file.cautions) || (!file.cautions.length && file.pk == null)) {
    throw new Error('Provide a sourced simulation profile or at least one mapped organ caution.');
  }
  const source = file.cautions.length
    ? readSource(file.source, labelHosts, 'Use a DailyMed or FDA label URL for organ cautions.')
    : readSource(file.source, researchHosts, 'Use a DailyMed, FDA, DOI, PubMed, PMC, or ClinicalTrials.gov source URL for the parameters.');
  const cautions: Caution[] = [];
  for (const item of file.cautions) {
    if (!item || typeof item.organ !== 'string' || !Object.prototype.hasOwnProperty.call(organGroups, item.organ) || typeof item.summary !== 'string' ||
        !item.summary.trim() || item.summary.length > 500 || cautions.some(caution => caution.organ === item.organ)) {
      throw new Error('Use one short caution per supported organ.');
    }
    cautions.push({ organ: item.organ, summary: item.summary.trim() });
  }
  const evidence: OrganEvidence = { id: file.id, name: file.name.trim(), source, cautions };
  if (typeof file.formula === 'string' && file.formula.trim()) evidence.formula = normalizeFormula(file.formula);
  if (file.pk == null) return evidence;
  const pk = file.pk as Record<string, unknown>;
  const parameterSource = pk.parameterSource == null || pk.parameterSource === '' ? source
    : readSource(pk.parameterSource, researchHosts, 'Enter a supported public research URL for the separate PK source.');
  const routes = pk.supportedRoutes;
  const { volumeOfDistributionVd, baseHepaticClearance, baseRenalClearance, absorptionRateKa, oralBioavailability } = pk;
  if (!Array.isArray(routes) || !routes.length || routes.length > 2 || new Set(routes).size !== routes.length ||
      routes.some(route => route !== 'oral' && route !== 'iv') ||
      typeof volumeOfDistributionVd !== 'number' || !Number.isFinite(volumeOfDistributionVd) || volumeOfDistributionVd <= 0 ||
      typeof baseHepaticClearance !== 'number' || !Number.isFinite(baseHepaticClearance) || baseHepaticClearance < 0 ||
      typeof baseRenalClearance !== 'number' || !Number.isFinite(baseRenalClearance) || baseRenalClearance < 0 ||
      !Number.isFinite(baseHepaticClearance + baseRenalClearance) || baseHepaticClearance + baseRenalClearance <= 0) {
    throw new Error('For simulation, enter supported routes, positive volume and finite human clearance values.');
  }
  if (routes.includes('oral')) {
    if (typeof absorptionRateKa !== 'number' || !Number.isFinite(absorptionRateKa) || absorptionRateKa <= 0 ||
        typeof oralBioavailability !== 'number' || !Number.isFinite(oralBioavailability) || oralBioavailability <= 0 || oralBioavailability > 1) {
      throw new Error('Oral modeling requires a positive absorption rate and a bioavailability fraction above 0 and up to 1.');
    }
    evidence.pk = { supportedRoutes: routes, volumeOfDistributionVd, baseHepaticClearance, baseRenalClearance, absorptionRateKa, oralBioavailability, parameterSource };
  } else {
    evidence.pk = { supportedRoutes: routes, volumeOfDistributionVd, baseHepaticClearance, baseRenalClearance, absorptionRateKa: 1, parameterSource };
  }
  return evidence;
}

export function simulationDrug(evidence: OrganEvidence): SimulationDrug[] {
  if (!evidence.pk) return [];
  return [{ ...evidence.pk, id: evidence.id, name: evidence.name, standardDoseMg: 0, parameterSource: evidence.pk.parameterSource ?? evidence.source }];
}
