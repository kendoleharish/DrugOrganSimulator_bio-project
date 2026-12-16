# Model assumptions

InSilico-3D couples a simplified systemic PK model to a whole-body anatomical atlas. Only the oral depot and central parent-drug compartment have kinetic state. Liver and kidneys are elimination pathways. Every other organ is shown for anatomical context.

## Equations and units

Let G and A denote depot and central amounts in mg, V apparent distribution volume in L, and C = A/V in mg/L. For elapsed time in hours, dG/dt = −ka G and dA/dt = F ka G − (CLh + CLr) C. The engine integrates these linear equations analytically between administration events and display samples. The central volume includes distribution into lumped tissues. It differs from blood volume.

Oral input enters G and instantaneous IV input enters A. The unabsorbed or presystemically removed fraction accumulates separately. Cumulative mass in systemic hepatic and renal elimination is allocated by clearance shares. The sum of both compartments, both elimination pathways and presystemic loss should equal cumulative input. Display colors encode shares of cumulative administered parent-drug mass. A liver or kidney color conveys cumulative elimination. It cannot be interpreted as local concentration or injury. Left and right kidney meshes share one whole-kidney value.

The reported AUC covers the selected observation window. Within this model it equals cumulative systemic elimination divided by total systemic clearance. This calculation handles discontinuities at IV bolus events independently of chart sampling.

## Input register

| Profile | ka (1/h) | V (L/kg) | Hepatic clearance (L/h) | Renal clearance (L/h) | F for oral route |
|---|---:|---:|---:|---:|---:|
| Paracetamol | 1.5 | 0.95 | 18 | 1.2 | 0.68 |
| Ibuprofen | 1.1 | 0.15 | 3.5 | 0.5 | 1, assumed |
| Caffeine | 2.2 | 0.60 | 5.4 | 0.3 | 1, assumed |
| Doxorubicin | unused for IV | 25 | 30 | 4.5 | IV only |
| Metformin, immediate release | 0.95 | 5.14 | 0 | 33.12 | 0.55 |
| Amikacin | unused for IV | 0.28 | 0 | 5.64 | IV only |

The clearances are reference-human values. The first four rows retain the original benchmark coefficients. See REFERENCES.md for their bioavailability and molar mass sources. The one-compartment model uses an apparent distribution volume and first-order rates. The IV option represents an instantaneous mathematical input.

- Metformin uses 0.55 as the midpoint of the reported bioavailability range, 654 × 0.55 L for V at the 70 kg reference mass, and the mean renal clearance of 552 mL/min from the fasting adult study. The absorption coefficient approximates the reported time to peak. The model holds these parameters fixed across virtual doses. [Metformin label, section 12.3](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=5f2023d2-05ae-489d-9e18-fb75057496bc)
- Amikacin uses the labeled weight-normalized volume and mean renal clearance of 94 mL/min. The profile simplifies the model to renal elimination and uses the instantaneous IV input. [Amikacin label, Clinical Pharmacology](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=840ba25a-d60c-4f0d-a084-71b0c68237df)

## Paracetamol pathway

Only human paracetamol simulations compute the illustrative NAPQI pathway. Oxidation rate in µmol/h = 0.08 × CLh × C × 1000 / 151.16. One mole of GSH per mole of NAPQI gives the stoichiometric demand under complete conjugation. Presystemic loss is unpartitioned. The model has no calibrated intracellular GSH pool, synthesis, competing protein adduction or tissue injury kinetics. The fraction is fixed across scenarios. Extending the display to larger model inputs cannot validate an overdose prediction.

## Event timing and scaling

Doses enter at time zero and on interval boundaries strictly before the end of observation. Samples at dose times show post-dose state. Peak concentration is the maximum across 0.1-hour samples and administration events. Steady state requires two successive comparisons between pre-dose state vectors to meet 1% relative tolerance for both amounts (with a small scale floor). This convention can miss convergence in a short experiment.

Human and mouse teaching masses are 70 kg and 0.025 kg. Equal mg/kg doses and mass-proportional apparent volume are used. Absolute clearance is scaled by mass ratio to the 0.75 power. Absorption is held constant. Human scenario modifiers multiply hepatic or renal clearance. The low-hepatic scenario uses 0.35, the low-renal scenario uses 0.25 and the combined scenario uses 0.70 and 0.60 respectively. The multipliers illustrate sensitivity. They have no calibration to age, genotype, GFR or animal data.
