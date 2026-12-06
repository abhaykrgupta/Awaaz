import { usePolledFetch } from '../lib/usePolledFetch';
import Panel from './Panel';
import { capitalize } from '../lib/format';

export default function OnboardingPanel() {
  const { data: stores, error, loading } = usePolledFetch('/api/onboarding');
  const list = stores ?? [];

  return (
    <Panel
      title="New-Store Onboarding"
      loading={loading}
      error={error}
      isEmpty={!loading && !error && list.length === 0}
      emptyText="No stores with a pending step."
    >
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Store</th>
              <th>Blocking step</th>
              <th>Owner team</th>
              <th>Days pending</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.storeId} className={s.daysPending > 3 ? 'overdue' : ''}>
                <td>
                  {s.storeName} ({s.storeId})
                </td>
                <td>{s.blockingStep}</td>
                <td>{capitalize(s.ownerTeam)}</td>
                <td>{s.daysPending}d</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
