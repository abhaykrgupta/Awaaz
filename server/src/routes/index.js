import { Router } from 'express';
import { stores, tickets, orders, interactions } from '../db/index.js';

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
  res.json(updated);
});

router.get('/orders', async (req, res) => {
  res.json(await orders.list());
});

router.get('/interactions', async (req, res) => {
  res.json(await interactions.list());
});
