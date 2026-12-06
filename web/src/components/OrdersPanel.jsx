import { usePolledFetch } from '../lib/usePolledFetch';
import Panel from './Panel';

export default function OrdersPanel({ stores }) {
  const { data: orders, error, loading } = usePolledFetch('/api/orders');
  const sorted = [...(orders ?? [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 10);
  const storeName = (storeId) => stores.find((s) => s.storeId === storeId)?.name;

  return (
    <Panel
      title="Orders"
      loading={loading}
      error={error}
      isEmpty={!loading && !error && sorted.length === 0}
      emptyText="No orders yet."
    >
      <ul className="order-list">
        {sorted.map((o) => (
          <li key={o.orderId} className="order-row">
            <div className="order-header">
              <strong>{o.orderId}</strong>
              <span className="store-name" title={storeName(o.storeId) ?? o.storeId}>
                {storeName(o.storeId) ?? o.storeId}
              </span>
              <span className={`status-badge status-${o.status}`}>{o.status}</span>
            </div>
            <div className="order-items">{o.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}</div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
