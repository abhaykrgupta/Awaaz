const OUTCOME_CLASS = {
  self_served: 'badge-green',
  ticket: 'badge-blue',
  order: 'badge-purple',
  handoff: 'badge-red',
  unresolved: 'badge-grey',
  nudge: 'badge-amber',
};

export default function OutcomeBadge({ outcome }) {
  return <span className={`badge ${OUTCOME_CLASS[outcome] ?? 'badge-grey'}`}>{outcome}</span>;
}
