import { anatomyMetric, dispositionBand } from './anatomyMetrics';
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
  pk?: Omit<SimulationDrug, 'id' | 'name' | 'standardDoseMg' | 'properties' | 'parameterSource'>;
};
export type OrganSignal = { organ: OrganGroup; metric?: { label: string; amountMg: number }; caution?: string };
export type AtlasSignals = {
  name: string; source?: string; timeHours: number | null; route: AdministrationRoute | null;
  organs: OrganSignal[];
};

const dailyMed = (id: string) => 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=' + id;

export const organEvidence: OrganEvidence[] = [
  { id: 'paracetamol', name: 'Acetaminophen', source: dailyMed('1622f694-4d63-4c56-8737-fae31f0ecfb7'),
    cautions: [{ organ: 'liver', summary: 'The product label warns of severe liver damage.' }] },
  { id: 'ibuprofen', name: 'Ibuprofen', source: dailyMed('b1e75287-b78b-48ec-bae2-92190a47ce13'),
    cautions: [{ organ: 'stomach', summary: 'The label warns of gastrointestinal bleeding, ulceration and perforation.' },
      { organ: 'kidney', summary: 'The label describes renal toxicity and risk with impaired renal function.' },
      { organ: 'heart', summary: 'The boxed warning includes serious cardiovascular thrombotic events.' }] },
  { id: 'caffeine', name: 'Caffeine', source: 'https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much',
    cautions: [{ organ: 'heart', summary: 'FDA lists increased heart rate and palpitations among effects of excess caffeine.' },
      { organ: 'brain', summary: 'FDA lists insomnia and anxiety among effects of excess caffeine.' }] },
  { id: 'doxorubicin', name: 'Doxorubicin', source: dailyMed('1fd148fb-0fbc-4b6f-b790-23546fb46a71'),
    cautions: [{ organ: 'heart', summary: 'The boxed warning describes cardiomyopathy and heart failure.' }] },
  { id: 'naproxen', name: 'Naproxen', source: dailyMed('e64b3b36-f96e-463e-aca8-8f6e86724bcf'),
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
  { id: 'atorvastatin', name: 'Atorvastatin calcium', source: dailyMed('5327cf20-81e0-4b46-8c86-88c0ddd19c5f'),
    cautions: [{ organ: 'liver', summary: 'The label includes a warning about hepatic dysfunction.' }] },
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
  const file = value as { schemaVersion?: unknown; id?: unknown; name?: unknown; source?: unknown; cautions?: unknown; pk?: unknown };
  if (!file || file.schemaVersion !== 1 || typeof file.id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(file.id) ||
      typeof file.name !== 'string' || !file.name.trim() || file.name.length > 120 ||
      typeof file.source !== 'string' || !Array.isArray(file.cautions) || !file.cautions.length) {
    throw new Error('Use the caution profile template and include at least one mapped organ.');
  }
  let source: URL;
  try { source = new URL(file.source); }
  catch { throw new Error('Enter a full DailyMed or FDA label URL.'); }
  if (source.protocol !== 'https:' || source.username || source.password ||
      !['dailymed.nlm.nih.gov', 'www.dailymed.nlm.nih.gov', 'www.accessdata.fda.gov', 'www.fda.gov'].includes(source.hostname)) {
    throw new Error('Use an HTTPS source URL from DailyMed or FDA.');
  }
  const cautions: Caution[] = [];
  for (const item of file.cautions) {
    if (!item || !Object.prototype.hasOwnProperty.call(organGroups, item.organ) || typeof item.summary !== 'string' ||
        !item.summary.trim() || item.summary.length > 500 || cautions.some(caution => caution.organ === item.organ)) {
      throw new Error('Use one short caution per supported organ.');
    }
    cautions.push({ organ: item.organ, summary: item.summary.trim() });
  }
  const evidence: OrganEvidence = { id: file.id, name: file.name.trim(), source: source.href, cautions };
  if (file.pk == null) return evidence;
  const pk = file.pk as Record<string, unknown>;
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
    evidence.pk = { supportedRoutes: routes, volumeOfDistributionVd, baseHepaticClearance, baseRenalClearance, absorptionRateKa, oralBioavailability };
  } else {
    evidence.pk = { supportedRoutes: routes, volumeOfDistributionVd, baseHepaticClearance, baseRenalClearance, absorptionRateKa: 1 };
  }
  return evidence;
}

export function simulationDrug(evidence: OrganEvidence): SimulationDrug[] {
  if (!evidence.pk) return [];
  return [{ ...evidence.pk, id: evidence.id, name: evidence.name, standardDoseMg: 0, parameterSource: evidence.source }];
}
