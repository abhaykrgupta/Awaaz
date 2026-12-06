import { seedStores, buildSeedTickets, buildSeedOrders } from './seedData.js';

const storesById = new Map();
const ticketsList = [];
const ordersList = [];
const interactionsList = [];
const orderDraftsByStore = new Map();

let ticketSeq = 1000;
let orderSeq = 1000;
let interactionSeq = 1000;

function nowIso() {
  return new Date().toISOString();
}

export const stores = {
  async list() {
    return [...storesById.values()];
  },
  async get(storeId) {
    return storesById.get(storeId) ?? null;
  },
  async create(data) {
    const store = { ...data };
    storesById.set(store.storeId, store);
    return store;
  },
};

export const tickets = {
  async create(data) {
    const ticketId = `T-${++ticketSeq}`;
    const ticket = {
      status: 'open',
      handoff: false,
      resolvedAt: null,
      ...data,
      ticketId,
      createdAt: data.createdAt ?? nowIso(),
    };
    ticketsList.push(ticket);
    return ticket;
  },
  async list(filters = {}) {
    return ticketsList.filter(
      (t) =>
        (!filters.storeId || t.storeId === filters.storeId) &&
        (!filters.team || t.team === filters.team) &&
        (!filters.status || t.status === filters.status),
    );
  },
  async update(ticketId, patch) {
    const index = ticketsList.findIndex((t) => t.ticketId === ticketId);
    if (index === -1) return null;

    const applied = { ...patch };
    if (patch.status === 'resolved' && !applied.resolvedAt) applied.resolvedAt = nowIso();

    ticketsList[index] = { ...ticketsList[index], ...applied };
    return ticketsList[index];
  },
};

export const orders = {
  async create(data) {
    const orderId = `O-${++orderSeq}`;
    const order = { status: 'placed', ...data, orderId, createdAt: data.createdAt ?? nowIso() };
    ordersList.push(order);
    return order;
  },
  async list() {
    return [...ordersList];
  },
};

export const interactions = {
  async log(data) {
    const interactionId = `INT-${++interactionSeq}`;
    const interaction = { ...data, interactionId, createdAt: data.createdAt ?? nowIso() };
    interactionsList.push(interaction);
    return interaction;
  },
  async list() {
    return [...interactionsList];
  },
};

export const orderDrafts = {
  async get(storeId) {
    return orderDraftsByStore.get(storeId) ?? [];
  },
  async set(storeId, items) {
    orderDraftsByStore.set(storeId, items);
    return items;
  },
  async clear(storeId) {
    orderDraftsByStore.delete(storeId);
  },
};

export async function init() {
  if (storesById.size > 0) return;

  for (const store of seedStores) await stores.create(store);
  for (const ticketData of buildSeedTickets()) await tickets.create(ticketData);
  for (const orderData of buildSeedOrders()) await orders.create(orderData);
}
