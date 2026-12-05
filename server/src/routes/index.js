import { Router } from 'express';
import { stores, tickets, orders, interactions } from '../db/index.js';
import { findSku } from '../tools/catalog.js';
import { notifyTicketStatusChanged } from '../notify/telegram.js';
import { listOnboardingRows } from '../tools/onboarding.js';

const TEAMS = ['tech', 'supply', 'design', 'training', 'software'];
const TICKET_STATUSES = ['open', 'assigned', 'resolved'];
const PRIORITIES = ['low', 'medium', 'high'];

export const router = Router();

router.get('/stores', async (req, res) => {
  res.json(await stores.list());
});

router.get('/tickets', async (req, res) => {
  const { storeId, team, status } = req.query;

  if (team && !TEAMS.includes(team)) {
    return res.status(400).json({ error: `Invalid team: ${team}` });
  }
  if (status && !TICKET_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Invalid status: ${status}` });
  }

  res.json(await tickets.list({ storeId, team, status }));
});

router.patch('/tickets/:id', async (req, res) => {
  const body = req.body ?? {};
  const patch = {};

  if (body.status !== undefined) {
    if (!TICKET_STATUSES.includes(body.status)) {
      return res.status(400).json({ error: `Invalid status: ${body.status}` });
    }
    patch.status = body.status;
  }
  if (body.priority !== undefined) {
    if (!PRIORITIES.includes(body.priority)) {
      return res.status(400).json({ error: `Invalid priority: ${body.priority}` });
    }
    patch.priority = body.priority;
  }
  if (body.team !== undefined) {
    if (!TEAMS.includes(body.team)) {
      return res.status(400).json({ error: `Invalid team: ${body.team}` });
    }
    patch.team = body.team;
  }
  if (body.handoff !== undefined) {
    if (typeof body.handoff !== 'boolean') {
      return res.status(400).json({ error: 'handoff must be a boolean' });
    }
    patch.handoff = body.handoff;
  }
  if (body.summary !== undefined) patch.summary = String(body.summary);
  if (body.category !== undefined) patch.category = String(body.category);

  if (Object.keys(patch).length === 0) {
    return res.status(400).json({ error: 'No valid fields to update' });
  }

  const updated = await tickets.update(req.params.id, patch);
  if (!updated) return res.status(404).json({ error: 'Ticket not found' });

  if (patch.status) notifyTicketStatusChanged(updated, await stores.get(updated.storeId));

  res.json(updated);
});

router.post('/tickets', async (req, res) => {
  const { storeId, team, category, summary, priority } = req.body ?? {};

  if (!storeId || typeof storeId !== 'string') {
    return res.status(400).json({ error: 'storeId is required' });
  }
  if (!(await stores.get(storeId))) {
    return res.status(400).json({ error: `Unknown storeId: ${storeId}` });
  }
  if (!team || !TEAMS.includes(team)) {
    return res.status(400).json({ error: `Invalid team: ${team}` });
  }
  if (!category || typeof category !== 'string') {
    return res.status(400).json({ error: 'category is required' });
  }
  if (!summary || typeof summary !== 'string') {
    return res.status(400).json({ error: 'summary is required' });
  }
  if (!priority || !PRIORITIES.includes(priority)) {
    return res.status(400).json({ error: `Invalid priority: ${priority}` });
  }

  const ticket = await tickets.create({ storeId, team, category, summary, priority });
  res.status(201).json(ticket);
});

router.get('/orders', async (req, res) => {
  res.json(await orders.list());
});

router.post('/orders', async (req, res) => {
  const { storeId, items } = req.body ?? {};

  if (!storeId || typeof storeId !== 'string') {
    return res.status(400).json({ error: 'storeId is required' });
  }
  if (!(await stores.get(storeId))) {
    return res.status(400).json({ error: `Unknown storeId: ${storeId}` });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'items must be a non-empty array' });
  }

  const resolvedItems = [];
  for (const item of items) {
    const product = findSku(item?.sku);
    if (!product) return res.status(400).json({ error: `Unknown SKU: ${item?.sku}` });
    if (!Number.isFinite(item.qty) || item.qty <= 0) {
      return res.status(400).json({ error: `Invalid quantity for ${item.sku}` });
    }
    if (item.qty > product.maxQtyPerOrder) {
      return res.status(400).json({
        error: `${product.name}: max ${product.maxQtyPerOrder} ${product.unit} per order, requested ${item.qty}`,
      });
    }
    resolvedItems.push({ sku: product.sku, name: product.name, qty: item.qty });
  }

  const order = await orders.create({ storeId, items: resolvedItems });
  res.status(201).json(order);
});

router.get('/interactions', async (req, res) => {
  res.json(await interactions.list());
});

router.get('/onboarding', async (req, res) => {
  try {
    res.json(await listOnboardingRows());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/metrics', async (req, res) => {
  let allInteractions;
  let allTickets;
  let allOrders;
  try {
    [allInteractions, allTickets, allOrders] = await Promise.all([
      interactions.list(),
      tickets.list({}),
      orders.list(),
    ]);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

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

  res.json({
    totalInteractions: total,
    selfServeRate: total ? count('self_served') / total : 0,
    ticketRate: total ? count('ticket') / total : 0,
    handoffCount: count('handoff'),
    avgLatencyMs,
    p90LatencyMs,
    ticketsByTeam,
    openTickets,
    ordersToday,
  });
});
