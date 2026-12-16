import type { PatientPhenotype, SimulationDrug, Species } from './types';

export function dispositionParameters(drug: SimulationDrug, species: Species, phenotype: PatientPhenotype) {
  const phys = getPhysiologicalParameters(species, phenotype);
  const volumeScale = phenotype === 'smaller_adult' ? 0.75 : phenotype === 'larger_adult' ? 1.25 : 1;
  const volume = drug.volumeOfDistributionVd * phys.bodyWeightKg * (species === 'human' ? volumeScale : 1);
  const hepatic = drug.baseHepaticClearance * phys.hepaticMetabolicFactor;
  const renal = drug.baseRenalClearance * phys.renalFiltrationFactor;
  return { bodyWeightKg: phys.bodyWeightKg, volume, hepatic, renal, clearance: hepatic + renal };
}

export function getPhysiologicalParameters(species: Species, phenotype: PatientPhenotype) {
  if (species === 'rodent') {
    const clearanceScale = (0.025 / 70) ** 0.75;
    return { bodyWeightKg: 0.025, hepaticMetabolicFactor: clearanceScale, renalFiltrationFactor: clearanceScale };
  }

  return {
    bodyWeightKg: 70,
    hepaticMetabolicFactor: phenotype === 'poor_cyp_metabolizer' ? 0.35 : phenotype === 'elderly' ? 0.7 : 1,
    renalFiltrationFactor: phenotype === 'renal_impaired' ? 0.25 : phenotype === 'elderly' ? 0.6 : 1
  };
}
