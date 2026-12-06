import { Firestore } from '@google-cloud/firestore';

const firestore = new Firestore({ projectId: process.env.GCP_PROJECT_ID });

function nowIso() {
  return new Date().toISOString();
}

async function nextId(counterName, prefix) {
  const counterRef = firestore.collection('counters').doc(counterName);
  const value = await firestore.runTransaction(async (tx) => {
    const snap = await tx.get(counterRef);
    const current = snap.exists ? snap.data().value : 1000;
    const next = current + 1;
    tx.set(counterRef, { value: next });
    return next;
  });
  return `${prefix}-${value}`;
}

export const stores = {
  async list() {
    const snap = await firestore.collection('stores').get();
    return snap.docs.map((d) => d.data());
  },
  async get(storeId) {
    const doc = await firestore.collection('stores').doc(storeId).get();
    return doc.exists ? doc.data() : null;
  },
  async create(data) {
    const store = { ...data };
    await firestore.collection('stores').doc(store.storeId).set(store);
    return store;
  },
};

export const tickets = {
  async create(data) {
    const ticketId = await nextId('tickets', 'T');
    const ticket = {
      status: 'open',
      handoff: false,
      resolvedAt: null,
      ...data,
      ticketId,
      createdAt: data.createdAt ?? nowIso(),
    };
    await firestore.collection('tickets').doc(ticketId).set(ticket);
    return ticket;
  },
  async list(filters = {}) {
    let query = firestore.collection('tickets');
    if (filters.storeId) query = query.where('storeId', '==', filters.storeId);
    if (filters.team) query = query.where('team', '==', filters.team);
    if (filters.status) query = query.where('status', '==', filters.status);

    const snap = await query.get();
    return snap.docs.map((d) => d.data());
  },
  async update(ticketId, patch) {
    const ref = firestore.collection('tickets').doc(ticketId);
    const doc = await ref.get();
    if (!doc.exists) return null;

    const applied = { ...patch };
    if (patch.status === 'resolved' && !applied.resolvedAt) applied.resolvedAt = nowIso();

    await ref.set(applied, { merge: true });
    const updated = await ref.get();
    return updated.data();
  },
};

export const orders = {
  async create(data) {
    const orderId = await nextId('orders', 'O');
    const order = { status: 'placed', ...data, orderId, createdAt: data.createdAt ?? nowIso() };
    await firestore.collection('orders').doc(orderId).set(order);
    return order;
  },
  async list() {
    const snap = await firestore.collection('orders').get();
    return snap.docs.map((d) => d.data());
  },
};

export const interactions = {
  async log(data) {
    const interactionId = await nextId('interactions', 'INT');
    const interaction = { ...data, interactionId, createdAt: data.createdAt ?? nowIso() };
    await firestore.collection('interactions').doc(interactionId).set(interaction);
    return interaction;
  },
  async list() {
    const snap = await firestore.collection('interactions').get();
    return snap.docs.map((d) => d.data());
  },
};

export const orderDrafts = {
  async get(storeId) {
    const doc = await firestore.collection('orderDrafts').doc(storeId).get();
    return doc.exists ? (doc.data().items ?? []) : [];
  },
  async set(storeId, items) {
    await firestore.collection('orderDrafts').doc(storeId).set({ items });
    return items;
  },
  async clear(storeId) {
    await firestore.collection('orderDrafts').doc(storeId).delete();
  },
};

export async function init() {
  // Firestore persists across restarts; seeding is explicit via `npm run seed`.
}
