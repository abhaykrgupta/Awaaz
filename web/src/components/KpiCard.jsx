export default function KpiCard({ label, value }) {
  return (
    <div className="kpi-card">
      <div className="kpi-value">{value == null ? <span className="empty-state">No data yet</span> : value}</div>
      <div className="kpi-label">{label}</div>
    </div>
  );
}
