export default function KpiCard({ label, value, title }) {
  return (
    <div className="kpi-card" title={title}>
      <div className="kpi-value">{value == null ? <span className="empty-state">No data yet</span> : value}</div>
      <div className="kpi-label">{label}</div>
    </div>
  );
}
