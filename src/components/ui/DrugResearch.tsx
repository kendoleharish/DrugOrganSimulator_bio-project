import React, { useEffect, useRef, useState } from 'react';
import { HalfLifeModel, predictHalfLife } from '../../engine/ml';
import { normalizeFormula, readSavedCompounds, type SavedCompound } from '../../engine/compoundIdentity';

interface Compound {
  CID: number;
  Title?: string;
  IUPACName: string;
  MolecularFormula: string;
  MolecularWeight: string;
  HBondAcceptorCount: number;
  HBondDonorCount: number;
  TPSA: number;
}

const pubchem = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/';
const properties = 'Title,IUPACName,MolecularFormula,MolecularWeight,HBondAcceptorCount,HBondDonorCount,TPSA';
const savedKey = 'insilico.compound-identities.v1';
const maxResults = 12;

async function pubchemJson(path: string, signal: AbortSignal) {
  const response = await fetch(pubchem + path, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(response.status === 429 || response.status === 503
    ? 'PubChem is busy. Try again in a moment.'
    : 'PubChem lookup is unavailable. You can still save a formula locally.');
  return response.json();
}

function loadSaved() {
  try { return readSavedCompounds(JSON.parse(localStorage.getItem(savedKey) ?? '[]')); }
  catch { return []; }
}

export function DrugResearch({ onOpenProfile, onExportTemplate, onAddProfile }: {
  onAddProfile?: (value: unknown) => void;
  onOpenProfile?: (cid: number, requireSimulation?: boolean) => boolean;
  onExportTemplate?: (identity: SavedCompound) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'name' | 'formula'>('name');
  const [records, setRecords] = useState<Compound[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [status, setStatus] = useState('Search for a chemical identity.');
  const [busy, setBusy] = useState(false);
  const [model, setModel] = useState<HalfLifeModel | null>(null);
  const [modelError, setModelError] = useState('');
  const [saved, setSaved] = useState(loadSaved);
  const [localName, setLocalName] = useState('');
  const [candidate, setCandidate] = useState<SavedCompound | null>(null);
  const [route, setRoute] = useState('iv');
  const [profileError, setProfileError] = useState('');
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    fetch(import.meta.env.BASE_URL + 'research/half-life-model.json', { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error('Model unavailable'); return response.json(); })
      .then(setModel)
      .catch(() => { if (!controller.signal.aborted) setModelError('The ML model could not load. Reopen this page to retry.'); });
    return () => controller.abort();
  }, []);

  async function search(event: React.FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => {
      controller.abort();
      if (request.current === controller) {
        setBusy(false);
        setStatus('The lookup timed out. Please retry.');
      }
    }, 15000);
    setBusy(true);
    setRecords([]);
    setSelected(null);
    setStatus('Retrieving PubChem records…');
    try {
      const value = encodeURIComponent(mode === 'formula' ? normalizeFormula(query) : query.trim());
      let namespace = 'name/' + value;
      let truncated = false;
      if (mode === 'formula') {
        const matches = await pubchemJson(`fastformula/${value}/cids/JSON?MaxRecords=${maxResults + 1}&MaxSeconds=8`, controller.signal);
        if (controller.signal.aborted) return;
        const ids = matches?.IdentifierList?.CID;
        if (!Array.isArray(ids) || !ids.length || !ids.every(id => Number.isSafeInteger(id) && id > 0)) {
          setStatus('No PubChem matches. You can save this formula as an unverified entry.');
          return;
        }
        truncated = ids.length > maxResults;
        namespace = 'cid/' + ids.slice(0, maxResults).join(',');
      }
      const data = await pubchemJson(`${namespace}/property/${properties}/JSON`, controller.signal);
      if (controller.signal.aborted) return;
      const table: Compound[] = Array.isArray(data?.PropertyTable?.Properties) ? data.PropertyTable.Properties : [];
      const matches = table.filter(item => Number.isSafeInteger(item?.CID) && item.CID > 0 && typeof item.MolecularFormula === 'string');
      setRecords(matches.slice(0, maxResults));
      setStatus(matches.length ? (truncated || matches.length > maxResults
        ? `Showing the first ${maxResults} matches. Search by name to narrow the list.`
        : 'Review the matches and select the intended PubChem compound.')
        : 'No compound found. Try the generic name or search by formula.');
    } catch (error) {
      if (!controller.signal.aborted) setStatus(error instanceof Error ? error.message : 'Lookup failed. Please retry.');
    } finally {
      window.clearTimeout(timeout);
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function resetLookup() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setRecords([]);
    setSelected(null);
    setStatus('Search for a chemical identity.');
  }

  function updateLibrary(next: SavedCompound[], message: string) {
    try {
      localStorage.setItem(savedKey, JSON.stringify(next));
      setSaved(next);
      setStatus(message);
    } catch { setStatus('Browser storage is unavailable.'); }
  }

  function saveCompound(record?: Compound) {
    try {
      const formula = normalizeFormula(record?.MolecularFormula ?? query);
      const name = record?.Title || record?.IUPACName || localName.trim() || formula;
      const entry = { name: name.slice(0, 160), formula, cid: record?.CID };
      const remaining = saved.filter(item => record ? item.cid !== record.CID : item.cid || item.formula !== formula);
      if (remaining.length >= 100) { setStatus('Remove a saved entry before adding another.'); return; }
      updateLibrary([entry, ...remaining], record ? 'PubChem identity saved.' : 'Unverified formula saved.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Unable to save this formula.'); }
  }

  return <>
    <button type="button" className="ui-button ui-button-primary" onClick={() => dialog.current?.showModal()}>Research a drug</button>
    <dialog ref={dialog} className="research-dialog compound-research" aria-labelledby="drug-research-title"
      onClose={() => {
        if (busy) resetLookup();
        setCandidate(null);
        setProfileError('');
      }}>
      <header><h2 id="drug-research-title">Drug evidence</h2><button onClick={() => dialog.current?.close()}>Close</button></header>
      <p>Find a compound in PubChem or save a formula to research later. A molecular formula can match several different compounds.</p>
      <form onSubmit={search}>
        <label>Search by <select aria-label="Search by" value={mode} onChange={event => {
          setMode(event.target.value === 'formula' ? 'formula' : 'name'); resetLookup(); setQuery('');
        }}><option value="name">Name</option><option value="formula">Molecular formula</option></select></label>
        <label htmlFor="drug-query">{mode === 'name' ? 'Drug or chemical name' : 'Molecular formula'}</label>
        <input id="drug-query" value={query} onChange={event => { setQuery(event.target.value); resetLookup(); }}
          required maxLength={mode === 'formula' ? 120 : 160} spellCheck={false}
          placeholder={mode === 'formula' ? 'C8H9NO2' : 'Acetaminophen'} />
        <button disabled={busy}>{busy ? 'Searching…' : 'Find identity'}</button>
        {mode === 'formula' && <div className="lab-row compound-save">
          <label>Working name <input value={localName} onChange={event => setLocalName(event.target.value)} maxLength={160} placeholder="Optional" /></label>
          <button type="button" disabled={!query.trim()} onClick={() => saveCompound()}>Save unverified formula</button>
        </div>}
      </form>
      <p role="status" aria-live="polite">{status}</p>
      {records.map(record => <section key={record.CID} className="compound-record">
        <h3>{record.Title || record.IUPACName || 'PubChem compound ' + record.CID}</h3>
        <p>{record.MolecularFormula} · {[record.MolecularWeight && record.MolecularWeight + ' g/mol', 'CID ' + record.CID].filter(Boolean).join(' · ')}</p>
        <div className="lab-row">
          <button aria-pressed={selected === record.CID} onClick={() => setSelected(record.CID)}>{selected === record.CID ? 'Identity selected' : 'Select identity'}</button>
          {selected === record.CID && <button onClick={() => saveCompound(record)}>Save identity</button>}
          {selected === record.CID && onExportTemplate && <button onClick={() => onExportTemplate({
            name: record.Title || record.IUPACName || record.MolecularFormula, formula: record.MolecularFormula, cid: record.CID,
          })}>Get PK template</button>}
          {selected === record.CID && onOpenProfile && <button onClick={() => {
            if (onOpenProfile(record.CID)) dialog.current?.close();
            else setStatus('No built-in profile matches this PubChem ID. Use Drug profiles to add sourced data.');
          }}>Find simulator profile</button>}
          <a href={`https://pubchem.ncbi.nlm.nih.gov/compound/${record.CID}`} target="_blank" rel="noreferrer">PubChem source</a>
        </div>
      </section>)}
      {saved.length > 0 && <details className="compound-record">
        <summary>Saved compounds ({saved.length})</summary>
        <ul className="compound-library">{saved.map((item, index) => <li key={item.cid ?? item.formula}>
          <span><strong>{item.name}</strong> · {item.formula} · {item.cid ? 'PubChem CID ' + item.cid : 'Unverified'}</span>
          {onAddProfile && <button type="button" onClick={() => {
            if (item.cid && onOpenProfile?.(item.cid, true)) { dialog.current?.close(); return; }
            setCandidate(item);
            setProfileError('');
            requestAnimationFrame(() => document.getElementById('profile-editor')?.scrollIntoView({ block: 'nearest' }));
          }}>Use in simulator</button>}
          {onExportTemplate && <button type="button" onClick={() => onExportTemplate(item)}>Get PK template</button>}
          <button type="button" aria-label={'Remove ' + item.name} onClick={() =>
            {
              if (item === candidate) setCandidate(null);
              updateLibrary(saved.filter((_, position) => position !== index), 'Saved compound removed.');
            }}>Remove</button>
        </li>)}</ul>
      </details>}
      {candidate && onAddProfile && <form id="profile-editor" className="compound-record" key={candidate.cid ?? candidate.formula} onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        try {
          onAddProfile({
            schemaVersion: 1, id: candidate.cid ? 'pubchem-' + candidate.cid : 'study-' + crypto.randomUUID(),
            name: candidate.name, formula: candidate.formula, source: data.get('source'), cautions: [],
            pk: {
              supportedRoutes: [route], volumeOfDistributionVd: Number(data.get('volume')),
              baseHepaticClearance: Number(data.get('hepatic')), baseRenalClearance: Number(data.get('renal')),
              absorptionRateKa: Number(data.get('ka')), oralBioavailability: Number(data.get('availability')),
            },
          });
          dialog.current?.close();
        } catch (error) { setProfileError(error instanceof Error ? error.message : 'Unable to add profile.'); }
      }}>
        <h3>{candidate.name} · {candidate.formula}</h3>
        <p>Enter published human parameters for this compound and formulation. The formula alone cannot establish drug clearance or organ effects.</p>
        <label>Parameter source URL<input required type="url" name="source" placeholder="DailyMed, FDA, DOI, PubMed, PMC or ClinicalTrials.gov" /></label>
        <label>Model route<select value={route} onChange={event => setRoute(event.target.value)}>
          <option value="iv">Virtual IV bolus</option><option value="oral">Oral</option>
        </select></label>
        <label>Distribution volume (L/kg)<input required name="volume" type="number" min="0" step="any" /></label>
        <label>Hepatic clearance (L/h)<input required name="hepatic" type="number" min="0" step="any" /></label>
        <label>Renal clearance (L/h)<input required name="renal" type="number" min="0" step="any" /></label>
        {route === 'oral' && <>
          <label>Absorption rate (1/h)<input required name="ka" type="number" min="0" step="any" /></label>
          <label>Bioavailability fraction<input required name="availability" type="number" min="0" max="1" step="any" /></label>
        </>}
        {profileError && <p role="alert">{profileError}</p>}
        <button className="lab-primary">Add to simulator</button>
      </form>}
      {selected !== null && <p>Organ simulation requires measured or documented pharmacokinetic parameters. Import a completed template under Drug caution library.</p>}
      {modelError && <p role="alert">{modelError}</p>}
      {selected !== null && model && records.filter(record => record.CID === selected).map(record => {
        const features = [Number(record.MolecularWeight), record.HBondAcceptorCount, record.HBondDonorCount, record.TPSA];
        if (features.some(value => !Number.isFinite(value))) return <p key={record.CID}>Required molecular descriptors are missing.</p>;
        const prediction = predictHalfLife(model, features);
        return <section key={record.CID} className="data-section">
          <h3>Experimental ML estimate · human IV half-life</h3>
          <strong>{prediction.withinRange ? `${prediction.hours.toFixed(2)} h` : 'Outside descriptor range'}</strong>
          {prediction.withinRange && <details><summary>Explore the estimated elimination curve</summary>
            <p>Equation-derived fraction remaining = 2⁻⁽ᵗ⁄ᵗ½⁾. This illustration assumes a single, well-mixed compartment with first-order elimination and uses the ML half-life estimate. Tissue distribution and absorption require additional parameters.</p>
            <table><thead><tr><th>Elapsed time (h)</th><th>Calculated fraction remaining (%)</th></tr></thead><tbody>{[0, 1, 2, 4, 8, 12, 24].map(hours => <tr key={hours}><td>{hours}</td><td>{(100 * 2 ** (-hours / prediction.hours)).toFixed(2)}</td></tr>)}</tbody></table>
          </details>}
          <p>{model.trainingCount} training groups · {model.testCount} held-out groups. Median held-out fold error {model.metrics.medianFoldError.toFixed(2)}×.</p>
          <p>Log₁₀ MAE {model.metrics.log10MAE.toFixed(3)}. Median baseline MAE {model.metrics.baselineLog10MAE.toFixed(3)}. Descriptor range checks provide limited applicability screening.</p>
          <p>This compound may be represented in the training records. Held-out scores describe the fixed evaluation partition.</p>
          {model.limitations.map(limit => <p key={limit}>{limit}</p>)}
          <a href="https://github.com/srijitseal/PKSmart" target="_blank" rel="noreferrer">Training data and research source</a>
        </section>;
      })}
    </dialog>
  </>;
}
