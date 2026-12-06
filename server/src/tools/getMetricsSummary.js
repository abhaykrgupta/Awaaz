import { interactions, tickets, orders } from '../db/index.js';

// Shared by the REST /api/metrics route and the get_metrics_summary voice tool, so the two
// can never drift apart.
export async function computeMetrics() {
  const [allInteractions, allTickets, allOrders] = await Promise.all([
    interactions.list(),
    tickets.list({}),
    orders.list(),
  ]);

  const total = allInteractions.length;
  const count = (outcome) => allInteractions.filter((i) => i.outcome === outcome).length;

  const latencies = allInteractions.map((i) => i.latencyMs).filter((v) => v != null).sort((a, b) => a - b);
  const avgLatencyMs = latencies.length
    ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
    : null;
  const p90LatencyMs = latencies.length
    ? latencies[Math.min(latencies.length - 1, Math.ceil(latencies.length * 0.9) - 1)]
    : null;

  const ticketsByTeam = {};
  for (const t of allTickets) ticketsByTeam[t.team] = (ticketsByTeam[t.team] ?? 0) + 1;

  const openTickets = allTickets.filter((t) => t.status === 'open' || t.status === 'assigned').length;

  const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const ordersToday = allOrders.filter(
    (o) => new Date(o.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === todayIst,
  ).length;

  return {
    totalInteractions: total,
    selfServeRate: total ? count('self_served') / total : 0,
    ticketRate: total ? count('ticket') / total : 0,
    handoffCount: count('handoff'),
    avgLatencyMs,
    p90LatencyMs,
    ticketsByTeam,
    openTickets,
    ordersToday,
  };
}

export async function getMetricsSummary() {
  try {
    return { status: 'ok', ...(await computeMetrics()) };
  } catch (err) {
    return { status: 'error', reason: err.message };
  }
}
