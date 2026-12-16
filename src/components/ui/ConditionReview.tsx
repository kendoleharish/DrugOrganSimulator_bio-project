import { conditionEvidence, conditions, evidenceLimit, type Condition } from '../../engine/population';

export function ConditionReview({ drugId, selected }: { drugId: string; selected: Condition[] }) {
  return <section className="condition-review">
    <h3>Condition-specific evidence</h3>
    {selected.length > 0 ? <ul>{selected.map(condition => {
      const match = conditionEvidence(drugId, condition);
      return <li key={condition}><strong>{conditions[condition]}</strong>
        <p>{match?.[0] ?? 'No condition-specific entry in the curated library.'}</p>
        {match && <a href={match[1]} target="_blank" rel="noreferrer">Read source</a>}
      </li>;
    })}</ul> : <p>No conditions selected for this hypothetical case.</p>}
    <small>{evidenceLimit}</small>
  </section>;
}
