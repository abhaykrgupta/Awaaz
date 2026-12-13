import { useEffect, useState } from 'react';
import { usePolledFetch } from '../lib/usePolledFetch';
import { formatSeconds, formatPercent } from '../lib/format';
import KpiCard from '../components/KpiCard';
import TicketsPanel from '../components/TicketsPanel';
import OrdersPanel from '../components/OrdersPanel';
import OnboardingPanel from '../components/OnboardingPanel';
import LiveFeed from '../components/LiveFeed';

export default function Dashboard() {
  const { data: metrics, error: metricsError, loading: metricsLoading, updatedAt } = usePolledFetch('/api/metrics');
  const [stores, setStores] = useState([]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    fetch('/api/stores')
      .then((res) => res.json())
      .then(setStores)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const updatedSecondsAgo = updatedAt ? Math.max(0, Math.round((now - updatedAt) / 1000)) : null;

  return (
    <main className="dashboard">
      <div className="dashboard-header">
        <h1 className="section-heading">HQ dashboard</h1>
        <span className="live-indicator">
          <span className="live-dot" />
          {updatedSecondsAgo == null ? 'Connecting…' : `Live · updated ${updatedSecondsAgo}s ago`}
        </span>
      </div>

      <section className="kpi-row">
        {metricsError && <p className="panel-state panel-error">Couldn't load metrics: {metricsError}</p>}
        {!metricsError && metricsLoading && !metrics && <p className="panel-state">Loading metrics…</p>}
        {!metricsError && metrics && (
          <>
            <KpiCard label="Self-serve rate" value={formatPercent(metrics.selfServeRate)} />
            <KpiCard
              label="Avg latency"
              value={metrics.avgLatencyMs != null ? formatSeconds(metrics.avgLatencyMs) : null}
              title="Detected end of speech to first audio chunk, averaged across logged interactions — a browser-side estimate, not a server round-trip time."
            />
            <KpiCard
              label="p90 latency"
              value={metrics.p90LatencyMs != null ? formatSeconds(metrics.p90LatencyMs) : null}
              title="Detected end of speech to first audio chunk, 90th percentile across logged interactions."
            />
            <KpiCard label="Open tickets" value={metrics.openTickets} />
            <KpiCard label="Orders today" value={metrics.ordersToday} />
            <KpiCard label="Callbacks" value={metrics.handoffCount} />
          </>
        )}
      </section>

      <TicketsPanel stores={stores} />

      <div className="dashboard-columns">
        <OrdersPanel stores={stores} />
        <OnboardingPanel />
        <LiveFeed />
      </div>
    </main>
  );
}
