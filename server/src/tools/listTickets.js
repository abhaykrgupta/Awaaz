import { tickets } from '../db/index.js';

const TEAMS = ['tech', 'supply', 'design', 'training', 'software'];
const STATUSES = ['open', 'assigned', 'resolved'];

export async function listTickets({ status, team, storeId } = {}) {
  if (status && !STATUSES.includes(status)) return { status: 'rejected', reason: `Unknown status: ${status}` };
  if (team && !TEAMS.includes(team)) return { status: 'rejected', reason: `Unknown team: ${team}` };

  const results = await tickets.list({ storeId, team, status });
  return { status: 'ok', tickets: results };
}
