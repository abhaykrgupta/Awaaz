import { usePolledFetch } from '../lib/usePolledFetch';
import Panel from './Panel';
import OutcomeBadge from './OutcomeBadge';

export default function LiveFeed() {
  const { data: interactions, error, loading } = usePolledFetch('/api/interactions');
  const sorted = [...(interactions ?? [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 15);

  return (
    <Panel
      title="Live Feed"
      loading={loading}
      error={error}
      isEmpty={!loading && !error && sorted.length === 0}
      emptyText="No interactions yet."
    >
      <ul className="feed-list">
        {sorted.map((i) => (
          <li key={i.interactionId} className="feed-row">
            <OutcomeBadge outcome={i.outcome} />
            <span className="feed-query">{i.query || '(no summary)'}</span>
            {i.language && <span className="feed-lang">{i.language}</span>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
