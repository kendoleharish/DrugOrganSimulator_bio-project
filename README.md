# InSilico-3D

An educational React and TypeScript workstation for exploring simulated drug disposition with an interactive 3D human body and the Fabrica Anatomy Atlas. The workspace opens with a reference human scenario. Change the benchmark compound, virtual dose, route, or schedule, then select **Run simulation**. Scrub the timeline and select an organ to inspect the available model output. Use **Fabrica Atlas** to explore the separate specimen models and carry the selected organ back to the simulation.

## Run locally

Use a recent Node.js LTS installation with npm.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. Use a WebGL-capable browser for the 3D viewport.

## Verification

```sh
npm test
npm run validate
npm run build
```

## Scientific scope

The oral depot and apparent central distribution volume describe systemic pharmacokinetics. Liver and kidney overlays track elimination. A human paracetamol example illustrates NAPQI formation and glutathione demand. The atlas includes many additional structures for anatomical exploration. The simulator supports teaching and model comparison. It cannot determine a safe dose, predict injury or guide care.

- [Model assumptions and parameter register](docs/MODEL_ASSUMPTIONS.md)
- [Validation experiment and limitations](docs/VALIDATION.md)
- [Scientific references](docs/REFERENCES.md)

## Research tools

Teal organ markers display the current modeled compartment or cumulative elimination value. Amber exclamation marks flag selected published cautions independently of the dose and timeline. Select a marker to inspect its source. The Fabrica tab shows the same organ annotations, and its timeline controls the active simulation time. Oral and IV bolus scenarios share the same evidence but have different disposition paths.

The **Drug caution library** includes nine built-in references. Use **Get template** to add a sourced label mapping. The accepted organ IDs are `heart`, `brain`, `lungs`, `liver`, `kidney`, `eye`, `intestine`, `pancreas`, and `stomach`. Open the label itself for full context. These annotations cover selected cautions.

Use **Get PK template** to add a compound to the simulation catalog when you have a sourced human parameter set. Provide apparent volume in L/kg, parent-drug hepatic and renal clearance in L/h, and the supported routes. Oral profiles also require a first-order absorption constant in h⁻¹ and bioavailability as a fraction. Imported profiles are exploratory and start at zero virtual dose. Import the same profile first when opening its scenario JSON in another browser.

Research a drug retrieves a confirmed PubChem identity and molecular descriptors. Its experimental model estimates human IV half-life using a fixed 15-neighbor regressor trained on PKSmart data. The interface shows held-out error and applicability limits. The model has limited accuracy, with median held-out fold error of 2.46. This estimate has its own equation-derived elimination illustration. The benchmark simulator continues to use its explicit parameter profiles.

**Methods & evidence** contains equations, the parameter register, published comparison data, ML evaluation, and anatomy credits. Pin a run to compare plasma curves after changing the inputs. The optional human/mouse view compares equal mg/kg scenarios. Download the timeline as CSV or use **Export report** for PDF and scenario JSON. Saved scenarios are stored in the browser, and exported scenario JSON can be imported into the simulator.

To reproduce ML training with Python, install scripts/requirements-ml.txt and run python scripts/train_pk.py from this directory. The frozen CSV, repository license, evaluation metadata, and source digest are in data/research. The browser model is public/research/half-life-model.json.

The body assets are educational anatomical atlas models. Attribution and licensing are in `public/models` and visible in **Methods & evidence**. The bundled Fabrica Atlas and its Three.js license are in `public/fabrica`. Inter typography and its license are in `public/fonts`.
