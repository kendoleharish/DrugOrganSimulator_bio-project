import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DrugResearch } from './components/ui/DrugResearch';
import { FabricaAtlas } from './components/ui/FabricaAtlas';
import { PlasmaChart } from './components/ui/PlasmaChart';
import { ReportModal } from './components/ui/ReportModal';
import { ResearchMethods } from './components/ui/ResearchMethods';
import { ConditionReview } from './components/ui/ConditionReview';
import { conditions, populationProfiles, type Condition } from './engine/population';
import { SpeciesComparisonModal } from './components/ui/SpeciesComparisonModal';
import { anatomyMetric } from './engine/anatomyMetrics';
import { BENCHMARK_DRUGS } from './engine/drugs_dataset';
import type { SavedCompound } from './engine/compoundIdentity';
import { exposureAuc } from './engine/exposure';
import { compareRuns } from './engine/comparison';
import { organEvidence, organGroups, organSignals, readOrganEvidence, simulationDrug, type AtlasSignals, type OrganEvidence } from './engine/organEvidence';
import { runPharmacokineticSimulation, supportedRoutes } from './engine/pharmacokinetics';
import { readScenario, referenceScenario, runHumanScenario, type Scenario } from './engine/scenario';
import type { SimulationDrug } from './engine/types';
import { ANATOMICAL_CAMERA_PRESETS, ORGAN_INFO_MAP, type AnatomySex, type PhysiologicalSystem } from './types/ui';

const Scene = React.lazy(() => import('./components/3d/Scene').then(module => ({ default: module.Scene })));
const initialScenario = referenceScenario();
const defaultLayers: Record<PhysiologicalSystem, boolean> = {
  skin: false, muscles: true, skeleton: true, nervous: false, cardiovascular: true,
  respiratory: true, digestive: true, urinary: true, endocrine: false, reproductive: false
};
const organs = [
  ['liver', 'Liver'], ['kidney_l', 'Left kidney'], ['kidney_r', 'Right kidney'],
  ['stomach', 'Stomach'], ['small_intestine', 'Small intestine'], ['heart', 'Heart'],
  ['brain', 'Brain'], ['lung_l', 'Left lung'], ['pancreas', 'Pancreas']
];
const storageKey = 'insilico.scenarios.v1';
const evidenceKey = 'insilico.cautions.v1';
const sourcedDrugs = organEvidence.flatMap(simulationDrug);
const builtInDrugs = [...BENCHMARK_DRUGS, ...sourcedDrugs];
function readEvidenceLibrary(): OrganEvidence[] {
  try {
    const stored = JSON.parse(localStorage.getItem(evidenceKey) || '[]');
    return Array.isArray(stored) ? stored.flatMap(entry => {
      try { return [readOrganEvidence({ ...entry, schemaVersion: 1 })]; }
      catch { return []; }
    }) : [];
  } catch { return []; }
}
type Fields = Omit<Scenario, 'doseMg' | 'intervalHours' | 'durationHours'> & {
  doseMg: string; intervalHours: string; durationHours: string;
};
function fieldsOf(scenario: Scenario): Fields {
  return { ...scenario, doseMg: String(scenario.doseMg), intervalHours: String(scenario.intervalHours), durationHours: String(scenario.durationHours) };
}
function valuesOf(fields: Fields): Scenario {
  return { ...fields, doseMg: fields.doseMg.trim() ? Number(fields.doseMg) : NaN,
    intervalHours: fields.intervalHours.trim() ? Number(fields.intervalHours) : NaN,
    durationHours: fields.durationHours.trim() ? Number(fields.durationHours) : NaN };
}
function download(name: string, data: string, type: string) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([data], { type }));
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function readLibrary(): Record<string, Scenario> {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '{}');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
    return Object.fromEntries(Object.entries(stored).flatMap(([name, scenario]) => {
      try { return [[name, readScenario({ schemaVersion: 1, scenario })]]; }
      catch { return []; }
    }));
  }
  catch { return {}; }
}

function exportProfileTemplate(identity?: SavedCompound) {
  download('insilico-simulation-profile-template.json', JSON.stringify({
    schemaVersion: 1,
    id: identity?.cid ? 'pubchem-' + identity.cid : 'new-compound',
    name: identity?.name ?? 'Compound name',
    formula: identity?.formula ?? '',
    source: '',
    cautions: [],
    supportedOrgans: Object.keys(organGroups),
    pk: { parameterSource: '', supportedRoutes: ['oral', 'iv'], volumeOfDistributionVd: null, baseHepaticClearance: null,
      baseRenalClearance: null, absorptionRateKa: null, oralBioavailability: null },
  }, null, 2), 'application/json');
}

export function App() {
  const [active, setActive] = useState(() => ({ scenario: initialScenario, result: runHumanScenario(initialScenario) }));
  const [fields, setFields] = useState(() => fieldsOf(initialScenario));
  const [pinned, setPinned] = useState<typeof active | null>(null);
  const comparison = React.useMemo(() => pinned && compareRuns(active.result, pinned.result), [active, pinned]);
  const [library, setLibrary] = useState(readLibrary);
  const [scenarioName, setScenarioName] = useState('');
  const [savedName, setSavedName] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [tab, setTab] = useState<'simulation' | 'atlas'>('simulation');
  const [section, setSection] = useState('setup');
  useEffect(() => { window.scrollTo(0, 0); }, [section, tab]);
  const [atlasOpened, setAtlasOpened] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [isolated, setIsolated] = useState<string | null>(null);
  const [sex, setSex] = useState<AnatomySex>('male');
  const [depth, setDepth] = useState(25);
  const [layers, setLayers] = useState(defaultLayers);
  const [overlay, setOverlay] = useState(true);
  const [view, setView] = useState<{ id: string; trigger: number } | null>(null);
  const [focus, setFocus] = useState(0);
  const [report, setReport] = useState(false);
  const [showSpecies, setShowSpecies] = useState(false);
  const [evidenceLibrary, setEvidenceLibrary] = useState(readEvidenceLibrary);
  const [labelOnlyId, setLabelOnlyId] = useState('');
  const [evidenceStatus, setEvidenceStatus] = useState('');
  const importInput = useRef<HTMLInputElement>(null);
  const evidenceInput = useRef<HTMLInputElement>(null);
  const step = active.result.timeline[stepIndex];
  const allEvidence = [...organEvidence.filter(profile => !evidenceLibrary.some(entry => entry.id === profile.id)), ...evidenceLibrary];
  const importedDrugs = evidenceLibrary.flatMap(simulationDrug);
  const builtInOptions = builtInDrugs.filter(drug => !importedDrugs.some(entry => entry.id === drug.id));
  const catalog: SimulationDrug[] = [...builtInOptions, ...importedDrugs];
  const evidence = allEvidence.find(profile => profile.id === (labelOnlyId || active.scenario.drugId));
  const signals = organSignals(labelOnlyId ? null : step, evidence);
  const snapshot: AtlasSignals = {
    selectedKey: selected,
    name: evidence?.name ?? active.result.drug.name,
    source: evidence?.cautions.length ? evidence.source : undefined,
    timeHours: labelOnlyId ? null : step.timeHours,
    route: labelOnlyId ? null : active.result.route,
    organs: signals,
  };
  const selectedCaution = signals.find(signal => organGroups[signal.organ].keys.includes(selected ?? ''))?.caution;
  const metric = selected ? anatomyMetric(selected, step) : undefined;
  const displayed = fieldsOf(active.scenario);
  const dirty = (Object.keys(fields) as (keyof Fields)[]).some(key => {
    if (key === 'conditions') {
      const selected = fields.conditions ?? [];
      const saved = displayed.conditions ?? [];
      return selected.length !== saved.length || selected.some(item => !saved.includes(item));
    }
    if (key === 'phenotype') return (fields.phenotype ?? 'healthy_adult') !== active.result.phenotype;
    return fields[key] !== displayed[key];
  });
  const draftDrug: SimulationDrug = catalog.find(drug => drug.id === fields.drugId) ?? BENCHMARK_DRUGS[0];
  const draftEvidence = allEvidence.find(profile => profile.id === draftDrug.id);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (stepIndex >= active.result.timeline.length - 1) setPlaying(false);
      else setStepIndex(stepIndex + 1);
    }, 105 / speed);
    return () => window.clearTimeout(timer);
  }, [active, playing, speed, stepIndex]);

  function run(scenario: Scenario, success = 'Simulation updated.') {
    setError('');
    setFeedback('');
    try {
      const result = runHumanScenario(scenario, catalog);
      setActive({ scenario, result });
      setFields(fieldsOf(scenario));
      setStepIndex(0);
      setPlaying(false);
      setLabelOnlyId('');
      setFeedback(success);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The scenario could not run.');
      return false;
    }
  }
  function saveScenario() {
    setError('');
    const base = scenarioName.trim() || active.result.drug.name + ' · ' + active.scenario.doseMg + ' mg · ' + populationProfiles[active.result.phenotype];
    let name = base;
    for (let suffix = 2; Object.prototype.hasOwnProperty.call(library, name); suffix++) {
      name = base + ' (' + suffix + ')';
    }
    const next = { ...library, [name]: active.scenario };
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setLibrary(next);
      setSavedName(name);
      setFeedback('Saved as ' + name + '.');
    } catch { setError('Browser storage is unavailable for saving scenarios.'); }
  }
  async function importScenario(file: File) {
    try {
      if (file.size > 10_000_000) throw new Error('Choose a scenario JSON file smaller than 10 MB.');
      run(readScenario(JSON.parse(await file.text())), 'Scenario loaded and simulated.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The scenario file could not be opened.');
    } finally { if (importInput.current) importInput.current.value = ''; }
  }
  function addProfile(value: unknown) {
      const profile = readOrganEvidence(value);
      if (organEvidence.some(entry => entry.id === profile.id) ||
          evidenceLibrary.some(entry => entry.id === profile.id && entry.pk)) {
        throw new Error('Use a new ID for a new or revised simulation profile.');
      }
      const [drug] = simulationDrug(profile);
      if (drug) runHumanScenario(referenceScenario(drug), [drug]);
      const next = [...evidenceLibrary.filter(entry => entry.id !== profile.id), profile];
      localStorage.setItem(evidenceKey, JSON.stringify(next));
      setEvidenceLibrary(next);
      setPlaying(false);
      if (drug) {
        setFields(previous => ({ ...fieldsOf(referenceScenario(drug)), phenotype: previous.phenotype, conditions: previous.conditions }));
        setLabelOnlyId('');
        setEvidenceStatus('Simulation profile added. Enter a virtual dose and run the scenario.');
      } else {
        setLabelOnlyId(profile.id);
        setSection('results');
        setEvidenceStatus('Caution profile saved in this browser.');
      }
  }
  async function importEvidence(file: File) {
    try {
      if (file.size > 100_000) throw new Error('Choose a caution profile smaller than 100 KB.');
      addProfile(JSON.parse(await file.text()));
    } catch (cause) {
      setEvidenceStatus(cause instanceof Error ? cause.message : 'Unable to import the profile.');
    } finally {
      if (evidenceInput.current) evidenceInput.current.value = '';
    }
  }
  function exportCsv() {
    const header = 'model,drug_id,route,dose_mg,interval_h,window_h,physiology_profile,condition_context,time_h,plasma_mg_L,central_mg,oral_depot_mg,hepatic_eliminated_mg,renal_eliminated_mg,presystemic_loss_mg,administered_mg';
    const scenario = active.scenario;
    const run = ['first-order-pk-v1', scenario.drugId, scenario.route, scenario.doseMg, scenario.intervalHours, scenario.durationHours, active.result.phenotype, scenario.conditions?.join('|') ?? ''];
    const rows = active.result.timeline.map(point => [...run, point.timeHours, point.plasmaConcentrationMgL, point.centralAmountMg,
      point.gutAmountMg, point.hepaticEliminatedMg, point.renalEliminatedMg, point.presystemicLossMg, point.administeredMg].join(','));
    download('insilico-' + active.scenario.drugId + '-timeline.csv', [header, ...rows].join('\n'), 'text/csv');
  }
  const select = useCallback((key: string | null) => {
    setSelected(key);
    setIsolated(previous => previous === key ? previous : null);
    setView(null);
    setFocus(value => value + 1);
    if (key) document.querySelector('.lab-right')?.scrollTo({ top: 0 });
  }, []);
  const onAtlasSelect = useCallback((key: string) => select(key), [select]);
  function camera(id: string) {
    setView(previous => ({ id, trigger: (previous?.trigger ?? 0) + 1 }));
  }
  function openProfile(cid: number, requireSimulation = false) {
    const profile = allEvidence.find(entry => entry.id === 'pubchem-' + cid) ?? allEvidence.find(entry => entry.cid === cid);
    if (!profile) return false;
    const drug = catalog.find(entry => entry.id === profile.id);
    if (!drug && requireSimulation) return false;
    setPlaying(false);
    if (drug) {
      setLabelOnlyId('');
      setFields(previous => ({ ...fieldsOf(referenceScenario(drug)), phenotype: previous.phenotype, conditions: previous.conditions }));
      setFeedback('');
      setError('');
    } else {
      setLabelOnlyId(profile.id);
      setPlaying(false);
    }
    setTab('simulation');
    setSection(drug ? 'setup' : 'results');
    return true;
  }
  function togglePlayback() {
    if (!playing && stepIndex === active.result.timeline.length - 1) setStepIndex(0);
    setPlaying(!playing);
  }
  function administer() {
    const scenario = valuesOf(fields);
    if (!scenario.doseMg) {
      setError('Enter a positive virtual dose to start playback. Run simulation supports zero-dose controls.');
      return;
    }
    if (!run(scenario, scenario.route === 'iv' ? 'Virtual IV dose entered the central compartment.' : 'Virtual oral dose entered the digestive compartment.')) return;
    setOverlay(true);
    setSelected(null);
    setIsolated(null);
    camera('full');
    setPlaying(true);
    setSection('anatomy');
  }
  return (
    <div className="insilico-workspace">
      {tab === 'simulation' && <a className="workspace-skip" href="#simulator-content">Skip to simulator content</a>}
      <header className="lab-header">
        <a className="lab-brand" href={import.meta.env.BASE_URL} aria-label="InSilico home"><span className="brand-emblem" aria-hidden="true">I</span><div><strong>InSilico</strong><span>Drug Organ Simulator</span></div></a>
        <nav aria-label="Workspace">
          <button type="button" aria-current={tab === 'simulation' ? 'page' : undefined} onClick={() => setTab('simulation')}>Simulation</button>
          <button type="button" aria-current={tab === 'atlas' ? 'page' : undefined} onClick={() => { setAtlasOpened(true); setTab('atlas'); setPlaying(false); }}>Fabrica Atlas</button>
        </nav>
        <div className="lab-actions"><DrugResearch onOpenProfile={openProfile} onExportTemplate={exportProfileTemplate}
          onAddProfile={value => { addProfile(value); setTab('simulation'); setSection('setup'); setFeedback('Profile ready. Enter a virtual dose to start.'); setError(''); }} />
          <ResearchMethods /></div>
      </header>

      {tab === 'simulation' && <nav className="lab-sections" aria-label="Simulator sections">
        {Object.entries({ setup: 'Setup', anatomy: '3D Anatomy', results: 'Results', compare: 'Compare', reports: 'Reports' }).map(([id, title]) =>
          <button type="button" key={id} aria-current={section === id ? 'page' : undefined}
            disabled={!!labelOnlyId && (id === 'compare' || id === 'reports')}
            onClick={() => { setSection(id); if (id !== 'anatomy') setPlaying(false); }}>{title}</button>
        )}
      </nav>}
      <main id="simulator-content" tabIndex={-1} className="lab-grid lab-section-layout" data-section={section} hidden={tab !== 'simulation'}>
        <aside id="scenario-controls" tabIndex={-1} className="lab-left" aria-label="Scenario controls" hidden={section !== 'setup'}>
          <div className="panel-heading"><h2>Simulation setup</h2><span>Choose a compound and set the virtual dose.</span></div>
          <form id="dose-form" onSubmit={event => {
            event.preventDefault();
            if ((event.nativeEvent as SubmitEvent).submitter?.id === 'administer') administer();
            else if (run(valuesOf(fields))) setSection('results');
          }} className="scenario-form">
            <label>Compound<select aria-label="Compound" value={fields.drugId} onChange={event => {
              const drug = catalog.find(candidate => candidate.id === event.target.value);
              if (drug) setFields({ ...fieldsOf(referenceScenario(drug)), phenotype: fields.phenotype, conditions: fields.conditions });
            }}>
              <optgroup label="Reference profiles">{builtInOptions.map(drug => <option value={drug.id} key={drug.id}>{drug.name}</option>)}</optgroup>
              {importedDrugs.length > 0 && <optgroup label="Imported profiles">{importedDrugs.map(drug => <option value={drug.id} key={drug.id}>{drug.name}</option>)}</optgroup>}
            </select></label>
            <small>For other compounds, use Research a drug to look up a name or formula.</small>
            <label>Physiology profile<select value={fields.phenotype ?? 'healthy_adult'} onChange={event =>
              setFields({ ...fields, phenotype: event.target.value as keyof typeof populationProfiles })}>
              {Object.entries(populationProfiles).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select></label>
            <small>Profiles vary modeled clearance or distribution volume. The anatomy view is a separate visual reference.</small>
            <details className="lab-details"><summary>Health conditions{fields.conditions?.length ? ' (' + fields.conditions.length + ')' : ''}</summary>
              <fieldset className="condition-fields"><legend>Conditions for label review</legend>
                {Object.entries(conditions).map(([id, name]) => {
                  const condition = id as Condition;
                  const selected = fields.conditions ?? [];
                  return <label key={id}><input type="checkbox" checked={selected.includes(condition)} onChange={event =>
                    setFields({ ...fields, conditions: event.target.checked ? [...selected, condition] : selected.filter(value => value !== condition) })} />{name}</label>;
                })}
              </fieldset>
              <small>Condition selections add evidence context. Use the physiology profile to vary the model.</small>
              <ConditionReview drugId={fields.drugId} selected={fields.conditions ?? []} />
            </details>
            <label>Route<select aria-label="Route" value={fields.route} onChange={event => setFields({ ...fields, route: event.target.value === 'iv' ? 'iv' : 'oral' })}>
              {supportedRoutes(draftDrug).map(route => <option key={route} value={route}>{route === 'oral' ? 'Oral' : 'IV bolus'}</option>)}
            </select></label>
            {draftDrug.parameterSource && <small>Exploratory human PK · <a href={draftDrug.parameterSource} target="_blank" rel="noreferrer">Parameter source</a></small>}
            {draftEvidence?.formula && <small>Formula · {draftEvidence.formula}</small>}
            {draftDrug.modelNote && <details className="profile-note"><summary>Model assumptions</summary><p>{draftDrug.modelNote}</p></details>}
            <label>Virtual dose (mg)<input type="number" min="0" step="any" required value={fields.doseMg} onChange={event => setFields({ ...fields, doseMg: event.target.value })} /></label>
            <div className="field-pair">
              <label>Interval (h)<input type="number" min="0" step="any" required value={fields.intervalHours} onChange={event => setFields({ ...fields, intervalHours: event.target.value })} /></label>
              <label>Window (h)<input type="number" min="0.1" max="168" step="any" required value={fields.durationHours} onChange={event => setFields({ ...fields, durationHours: event.target.value })} /></label>
            </div>
            <small>Use 0 for a single administration.</small>
            <div className="lab-row lab-run-actions">
              <button type="submit" id="administer" className="lab-primary">{fields.route === 'iv' ? 'Inject virtual dose' : 'Give virtual oral dose'}</button>
              <button type="submit">Run simulation</button>
            </div>
            <button type="button" className="lab-reset" onClick={() => run(referenceScenario(), 'Reference scenario restored.')}>Reset reference case</button>
          </form>
          {!dirty && !error && !feedback && <p className="lab-status">Give a virtual dose to start playback, or run a paused simulation for comparison.</p>}
          {dirty && <p className="lab-status">Inputs changed. Results still show the last run.</p>}
          {error && <p className="lab-status lab-error" role="alert">{error}</p>}
          {feedback && !error && <p className="lab-status" role="status">{feedback}</p>}
          <details className="lab-details"><summary>Saved scenarios</summary>
            <label>Scenario name<input value={scenarioName} maxLength={80} onChange={event => setScenarioName(event.target.value)} /></label>
            <button type="button" disabled={!!labelOnlyId} onClick={saveScenario}>Save displayed run</button>
            <label>Saved runs<select value={savedName} onChange={event => setSavedName(event.target.value)}>
              <option value="">Select a saved run</option>{Object.keys(library).map(name => <option key={name}>{name}</option>)}
            </select></label>
            <button type="button" disabled={!savedName || !Object.prototype.hasOwnProperty.call(library, savedName)} onClick={() => run(library[savedName], 'Saved run opened.')}>Open saved run</button>
            <button type="button" onClick={() => importInput.current?.click()}>Import scenario JSON</button>
            <input hidden ref={importInput} type="file" accept=".json,application/json" onChange={event => {
              const file = event.target.files?.[0];
              if (file) void importScenario(file);
            }} />
          </details>
          <details className="lab-details"><summary>Drug caution library</summary>
            <label>Label reference
              <select aria-label="Label reference" value={labelOnlyId} onChange={event => {
                setLabelOnlyId(event.target.value);
                setPlaying(false);
                if (event.target.value) setSection('results');
              }}>
                <option value="">Use the active compound</option>
                {allEvidence.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <small>Import a label mapping. To enable runs for a new compound, supply a sourced human PK profile.</small>
            <div className="lab-row">
              <button type="button" onClick={() => evidenceInput.current?.click()}>Import caution profile</button>
              <button type="button" onClick={() => download('insilico-caution-template.json', JSON.stringify({
                schemaVersion: 1, id: 'new-compound', name: 'Compound name', source: '',
                cautions: [{ organ: 'liver', summary: '' }],
                  supportedOrgans: Object.keys(organGroups), pk: null,
              }, null, 2), 'application/json')}>Get template</button>
              <button type="button" onClick={() => exportProfileTemplate()}>Get PK template</button>
            </div>
            <input ref={evidenceInput} hidden type="file" accept=".json,application/json" onChange={event => {
              const file = event.target.files?.[0];
              if (file) void importEvidence(file);
            }} />
            {evidenceStatus && <p className="lab-status" role="status">{evidenceStatus}</p>}
          </details>
        </aside>

        <section className="lab-center" aria-labelledby="lab-title" hidden={section !== 'anatomy'}>
          <div className="lab-stage-heading"><div><h1 id="lab-title" tabIndex={-1}>{labelOnlyId ? 'Label review' : 'Drug disposition'}</h1>
            {labelOnlyId ? <p>{snapshot.name} · Reference only</p> :
              <p>{active.result.drug.name} · {active.result.route === 'oral' ? 'Oral' : 'IV bolus'} · {active.scenario.doseMg} mg · {active.scenario.intervalHours ? 'Every ' + active.scenario.intervalHours + ' h' : 'Single dose'}</p>}</div>
            <div className="lab-stage-actions">
              {(['full', 'anterior', 'posterior'] as const).map((id, index) => <button type="button" key={id}
                title={ANATOMICAL_CAMERA_PRESETS[id].name} onClick={() => camera(id)}>{['Full body', 'Front', 'Back'][index]}</button>)}
              <button type="button" aria-pressed={overlay} onClick={() => setOverlay(value => !value)}>Organ markers</button>
            </div>
          </div>
          <div className="lab-viewport">
            {!labelOnlyId && <div className="dose-readout">
              <strong>{step.timeHours.toFixed(1)} h · {step.plasmaConcentrationMgL.toFixed(2)} mg/L plasma</strong>
              <span>{step.administeredMg.toLocaleString()} mg administered</span>
              <button type="button" onClick={togglePlayback}>{playing ? 'Pause playback' : stepIndex === active.result.timeline.length - 1 ? 'Replay dose' : 'Start playback'}</button>
            </div>}
            {section === 'anatomy' && tab === 'simulation' && <React.Suspense fallback={<p className="scene-loading">Preparing the anatomy viewer…</p>}>
              <Scene currentStep={step} sex={sex} dissectionDepth={depth} systemVisibility={layers}
                selectedKey={selected} hoveredKey={hovered} isolatedKey={isolated} viewPreset={view} focusTrigger={focus}
                stressHeatmapVisible={overlay && !labelOnlyId} organSignals={overlay ? signals : []}
                onSelectKey={select} onHoverKey={setHovered} background="#ebe2d4" />
            </React.Suspense>}
          </div>
          <section className="lab-organ-signals" aria-label="Organ markers">
            <p><strong>{labelOnlyId ? snapshot.name + ' · label only' : 'Organ markers'}</strong>
              <span><i /> Modeled disposition</span><span><i className="caution-dot" /> Published caution</span></p>
            {labelOnlyId && <button type="button" onClick={() => setLabelOnlyId('')}>Return to simulation markers</button>}
            {!signals.length && <p className="lab-scope">No organ markers at this time.</p>}
            <div className="lab-row">{signals.map(signal => <button type="button" key={signal.organ}
              className={signal.caution ? 'has-caution' : 'has-disposition'} onClick={() => select(organGroups[signal.organ].keys[0])}
              aria-label={organGroups[signal.organ].name + (signal.caution ? ' · Published caution' : ' · Modeled disposition')}>
              {signal.caution ? '!' : '●'} {organGroups[signal.organ].name}
            </button>)}</div>
            <small>{labelOnlyId ? 'Select a marker to read its caution.' : 'Cautions are independent of dose and time.'}</small>
          </section>
          <div className="lab-timeline" hidden={!!labelOnlyId}>
            <div><button type="button" onClick={togglePlayback}>{playing ? 'Pause' : 'Play'}</button>
            <button type="button" onClick={() => { setPlaying(false); setStepIndex(0); }}>Reset time</button>
            <output>{step.timeHours.toFixed(1)} / {active.result.totalDurationHours} h</output></div>
            <label className="time-slider">Time <input aria-label="Simulation time" type="range" min="0" max={active.result.timeline.length - 1} value={stepIndex}
              onChange={event => { setPlaying(false); setStepIndex(Number(event.target.value)); }}
              aria-valuetext={step.timeHours.toFixed(2) + ' hours'} /></label>
            <label>Speed <select value={speed} onChange={event => setSpeed(Number(event.target.value))}>
              {[0.5, 1, 2, 4].map(rate => <option key={rate} value={rate}>{rate}×</option>)}
            </select></label>
          </div>
        </section>

        <aside id="simulation-results" tabIndex={-1} className="lab-right" aria-label="Simulation results" hidden={section === 'setup'}>
          {labelOnlyId ? <section className="label-review" hidden={section !== 'results'}>
            <div className="panel-heading"><h2>{snapshot.name}</h2><span>Selected label cautions</span></div>
            {signals.map(signal => <div key={signal.organ}>
              <button type="button" className="has-caution" onClick={() => { select(organGroups[signal.organ].keys[0]); setSection('anatomy'); }}>{organGroups[signal.organ].name}</button>
              <p>{signal.caution}</p>
            </div>)}
            {snapshot.source && <a href={snapshot.source} target="_blank" rel="noreferrer">Read source</a>}
            <button type="button" onClick={() => setLabelOnlyId('')}>Return to simulation results</button>
          </section> : <>
          <div className="lab-results-overview" hidden={section !== 'results'}>
          <div className="panel-heading"><h2>Results</h2><span>{active.result.drug.name} · {step.timeHours.toFixed(1)} h</span></div>
          {dirty && <p className="lab-status">Showing the last run. Run the edited scenario to update these results and exports.</p>}
          {!!active.scenario.conditions?.length && <details className="lab-details">
            <summary>Condition evidence for this run</summary>
            <ConditionReview drugId={active.result.drug.id} selected={active.scenario.conditions} />
          </details>}
          <section className="dose-analysis" aria-label="Dose distribution">
            <strong>Where the dose went</strong>
            {[
              { label: 'Digestive compartment', amount: step.gutAmountMg, key: 'stomach' },
              { label: 'Central compartment', amount: step.centralAmountMg },
              { label: 'Cleared by liver', amount: step.hepaticEliminatedMg, key: 'liver' },
              { label: 'Cleared by kidneys', amount: step.renalEliminatedMg, key: 'kidney_r' },
              { label: 'Presystemic loss', amount: step.presystemicLossMg },
            ].map(({ label, amount, key }) => {
              if (active.result.route === 'iv' && (key === 'stomach' || label === 'Presystemic loss')) return null;
              const share = step.administeredMg ? amount / step.administeredMg : 0;
              return <div key={label}>
                {key ? <button type="button" onClick={() => { select(key); setSection('anatomy'); }}>{label}</button> : <span>{label}</span>}
                <span>{amount.toFixed(2)} mg</span>
                <progress aria-label={label} value={share} max={1} />
              </div>;
            })}
            <small>Bars show the share of all doses given so far. Clearance totals accumulate over time.</small>
          </section>
          <section className="lab-result-group" aria-labelledby="exposure-heading">
          <h3 id="exposure-heading">Plasma exposure</h3>
          <dl className="lab-metrics">
            <div><dt>Plasma now</dt><dd>{step.plasmaConcentrationMgL.toFixed(2)} <small>mg/L</small></dd></div>
            <div><dt>Peak plasma</dt><dd>{active.result.cMax.toFixed(2)} <small>mg/L</small></dd></div>
            <div><dt>Time to peak</dt><dd>{active.result.tMax.toFixed(1)} <small>h</small></dd></div>
            <div><dt>AUC · 0–{active.scenario.durationHours} h</dt><dd>{exposureAuc(active.result).toFixed(2)} <small>mg·h/L</small></dd></div>
          </dl>
          <PlasmaChart result={active.result} comparison={pinned?.result} timeHours={step.timeHours}
            label={active.scenario.doseMg + ' mg · ' + populationProfiles[active.result.phenotype]}
            comparisonLabel={pinned ? pinned.result.drug.name + ' · ' + pinned.scenario.doseMg + ' mg reference · ' + populationProfiles[pinned.result.phenotype] : undefined} />
          </section>
          </div>
          <section className="lab-result-group" aria-labelledby="comparison-heading" hidden={section !== 'compare'}>
          <h3 id="comparison-heading">Run comparison</h3>
          {dirty && <p>Comparison uses the last completed run.</p>}
          {!pinned && <p>Pin this run, then change a setting in Setup and run another simulation.</p>}
          <div className="lab-row">
            <button type="button" onClick={() => setPinned(active)}>Pin for comparison</button>
            {pinned && <button type="button" onClick={() => setPinned(null)}>Clear comparison</button>}
            <button type="button" disabled={Boolean(active.result.drug.parameterSource)} onClick={() => setShowSpecies(true)}>Species comparison</button>
          </div>
          {pinned && <p className="lab-status">Reference · {pinned.result.drug.name} · {pinned.scenario.doseMg} mg · {pinned.scenario.route.toUpperCase()} · {pinned.scenario.intervalHours ? 'every ' + pinned.scenario.intervalHours + ' h' : 'single administration'} · {pinned.scenario.durationHours} h</p>}
          {pinned && <button type="button" onClick={() => setSection('results')}>View overlaid chart</button>}
          {comparison && pinned && <section className="run-comparison">
            <table>
              <caption>Shared window · 0–{comparison.hours} h</caption>
              <thead><tr><th>Measure</th><th>Run</th><th>Pinned</th><th>Change</th></tr></thead>
              <tbody>{comparison.rows.map(row => <tr key={row.label}>
                <th scope="row">{row.label}</th><td>{row.current.toFixed(2)}</td><td>{row.baseline.toFixed(2)}</td>
                <td>{row.difference >= 0.005 ? '+' : ''}{row.difference.toFixed(2)}</td>
              </tr>)}</tbody>
            </table>
            <button type="button" onClick={() => {
              const rows = comparison.rows.map(row => [row.label, row.current, row.baseline, row.difference]);
              const metadata = [active, pinned].map(({ scenario, result }) =>
                [scenario.drugId, scenario.route, scenario.doseMg, scenario.intervalHours, scenario.durationHours, result.phenotype, scenario.conditions?.join('|') ?? '']);
              const csv = [['shared_window_h', comparison.hours], ['role', 'drug_id', 'route', 'dose_mg', 'interval_h', 'window_h', 'physiology_profile', 'condition_context'],
                ['run', ...metadata[0]], ['pinned', ...metadata[1]], ['measure', 'run', 'pinned', 'change'], ...rows];
              download('insilico-comparison.csv', csv.map(row => row.join(',')).join('\n'), 'text/csv');
            }}>Export comparison CSV</button>
          </section>}
          </section>
          </>}
          <div className="lab-organ" data-selected={!!selected} hidden={section !== 'anatomy'}>
            <h2>Organ inspector</h2>
            <label>Structure<select aria-label="Inspect organ" value={selected || ''} onChange={event => select(event.target.value || null)}>
              <option value="">Choose a structure</option>
              {selected && !organs.some(([id]) => id === selected) && <option value={selected}>{ORGAN_INFO_MAP[selected]?.name || selected.replaceAll('_', ' ')}</option>}
              {organs.map(([id, label]) => <option value={id} key={id}>{label}</option>)}
            </select></label>
            {selected ? <>{!labelOnlyId && <div className="organ-result"><span>{metric?.label ?? 'Anatomy only'}</span>{metric && <strong>{metric.amountMg.toFixed(2)} mg</strong>}
              <p>{metric?.detail ?? 'This model has no organ exposure or response endpoint for this structure.'}</p></div>}
              {selectedCaution && <div className="organ-result organ-caution"><span>Published caution · {snapshot.name}</span><p>{selectedCaution}</p>{snapshot.source && <a href={snapshot.source} target="_blank" rel="noreferrer">Open source</a>}</div>}
              {labelOnlyId && !selectedCaution && <p>This profile has no mapped caution for this structure.</p>}
              <div className="lab-row"><button type="button" onClick={() => { setView(null); setFocus(value => value + 1); }}>Focus</button>
              <button type="button" aria-pressed={isolated === selected} onClick={() => setIsolated(isolated === selected ? null : selected)}>{isolated ? 'Show body' : 'Isolate'}</button></div>
            </> : <p>Select a structure in the body or choose one above.</p>}
            <details className="lab-details"><summary>Anatomy layers</summary>
              <label>Atlas body<select value={sex} onChange={event => setSex(event.target.value === 'female' ? 'female' : 'male')}>
                <option value="male">Male anatomy</option><option value="female">Female anatomy</option>
              </select></label>
              <label>Dissection depth<input type="range" min="0" max="100" value={depth} onChange={event => setDepth(Number(event.target.value))} /></label>
              {Object.entries(layers).filter(([key]) => key !== 'reproductive').map(([key, visible]) => (
                <label className="layer-check" key={key}><input type="checkbox" checked={visible} onChange={event => setLayers({ ...layers, [key]: event.target.checked })} />{key}</label>
              ))}
            </details>
          </div>
          <section className="lab-result-group lab-bottom-actions" aria-labelledby="export-heading" hidden={!!labelOnlyId || section !== 'reports'}>
            <h3 id="export-heading">Reports and data</h3>
            <p>{active.result.drug.name} · {active.scenario.doseMg} mg · {populationProfiles[active.result.phenotype]}</p>
            {dirty && <p>Exports use the last completed run.</p>}
            <div className="lab-row">
            <button type="button" onClick={exportCsv}>Download CSV</button>
            <button type="button" onClick={() => setReport(true)}>PDF or JSON report</button>
            </div>
          </section>
          <p className="lab-scope">Educational reference model. Organ colors represent modeled disposition. Tissue effects are outside this model’s scope.</p>
        </aside>
      </main>
      {atlasOpened && <div hidden={tab !== 'atlas'} className="lab-atlas">
        <div className="atlas-simulation-bar"><strong>{snapshot.name}</strong>{labelOnlyId ? <span>Label reference</span> :
          <label>Simulation time <input aria-label="Atlas simulation time" type="range" min="0" max={active.result.timeline.length - 1}
            value={stepIndex} onChange={event => setStepIndex(Number(event.target.value))} />
            <output>{step.timeHours.toFixed(1)} h</output></label>}
          {snapshot.source && <a href={snapshot.source} target="_blank" rel="noreferrer">Published caution source</a>}
        </div>
        <FabricaAtlas onSelect={onAtlasSelect} snapshot={snapshot} visible={tab === 'atlas'} />
      </div>}
      <ReportModal isOpen={report} onClose={() => setReport(false)} result={active.result} drug={active.result.drug} scenario={active.scenario}
        labelEvidence={allEvidence.find(profile => profile.id === active.scenario.drugId)} />
      {showSpecies && <SpeciesComparisonModal isOpen onClose={() => setShowSpecies(false)} drug={active.result.drug} humanResult={active.result}
        mouseResult={runPharmacokineticSimulation(active.result.drug, active.scenario.doseMg, 'rodent', 'healthy_adult', active.scenario.intervalHours, active.scenario.durationHours, active.scenario.route)} />}
    </div>
  );
}
export default App;
