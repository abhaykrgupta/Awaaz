import { orders, interactions, stores, orderDrafts } from '../db/index.js';
import { notifyOrderCreated } from '../notify/telegram.js';
import { webhookOrderPlaced } from '../notify/webhook.js';

// Places whatever is currently in this store's order draft (built up via update_order_draft),
// then clears the draft. Takes no items directly — the draft is the single source of truth.
export async function placeSupplyOrder({ confirmed } = {}, context) {
  const { storeId } = context;
  const draft = await orderDrafts.get(storeId);

  if (!draft || draft.length === 0) {
    return { status: 'rejected', reason: 'There are no items in the order yet' };
  }

  const readback = draft.map((i) => `${i.qty} ${i.name}`).join(', ');
  if (confirmed !== true) return { status: 'needs_confirmation', readback };

  const order = await orders.create({ storeId, items: draft.map(({ sku, name, qty }) => ({ sku, name, qty })) });
  const store = await stores.get(storeId);
  notifyOrderCreated(order, store);
  webhookOrderPlaced(order, store);
  await interactions.log({
    storeId,
    query: readback,
    language: null,
    outcome: 'order',
    sources: [],
    latencyMs: context.consumeLatency(),
  });
  await orderDrafts.clear(storeId);

  return { status: 'created', order };
}
