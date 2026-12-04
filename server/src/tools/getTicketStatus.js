import { tickets } from '../db/index.js';

export async function getTicketStatus(_args, { storeId }) {
  const open = await tickets.list({ storeId, status: 'open' });
  const assigned = await tickets.list({ storeId, status: 'assigned' });
  return { status: 'ok', tickets: [...open, ...assigned] };
}
