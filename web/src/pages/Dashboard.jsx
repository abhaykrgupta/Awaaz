import { useEffect, useState } from 'react';
import { usePolledFetch } from '../lib/usePolledFetch';
import { formatSeconds, formatPercent } from '../lib/format';
import KpiCard from '../components/KpiCard';
import TicketsPanel from '../components/TicketsPanel';
import OrdersPanel from '../components/OrdersPanel';
import OnboardingPanel from '../components/OnboardingPanel';
import LiveFeed from '../components/LiveFeed';

export default function Dashboard() {
  const { data: metrics, error: metricsError, loading: metricsLoading } = usePolledFetch('/api/metrics');
  const [stores, setStores] = useState([]);

  useEffect(() => {
    fetch('/api/stores')
      .then((res) => res.json())
      .then(setStores)
      .catch(() => {});
  }, []);

  return (
    <main className="dashboard">
      <h1>HQ Dashboard</h1>

      <section className="kpi-row">
        {metricsError && <p className="panel-state panel-error">Couldn't load metrics: {metricsError}</p>}
        {!metricsError && metricsLoading && <p className="panel-state">Loading metrics…</p>}
        {!metricsError && !metricsLoading && metrics && (
          <>
            <KpiCard label="Self-serve rate" value={formatPercent(metrics.selfServeRate)} />
            <KpiCard
              label="Avg latency"
              value={metrics.avgLatencyMs != null ? formatSeconds(metrics.avgLatencyMs) : '–'}
            />
            <KpiCard
              label="p90 latency"
              value={metrics.p90LatencyMs != null ? formatSeconds(metrics.p90LatencyMs) : '–'}
            />
            <KpiCard label="Open tickets" value={metrics.openTickets} />
            <KpiCard label="Orders today" value={metrics.ordersToday} />
            <KpiCard label="Callbacks" value={metrics.handoffCount} />
          </>
        )}
      </section>

      <div className="dashboard-grid">
        <TicketsPanel stores={stores} />
        <OrdersPanel stores={stores} />
        <OnboardingPanel />
        <LiveFeed />
      </div>
    </main>
  );
}
