import { orders, interactions, stores } from '../db/index.js';
import { findSku } from './catalog.js';
import { notifyOrderCreated } from '../notify/telegram.js';

export async function placeSupplyOrder({ items, confirmed }, context) {
  const { storeId } = context;
  if (!Array.isArray(items) || items.length === 0) {
    return { status: 'rejected', reason: 'No items provided' };
  }

  const resolvedItems = [];
  for (const { sku, qty } of items) {
    const product = findSku(sku);
    if (!product) return { status: 'rejected', reason: `Unknown SKU: ${sku}` };
    if (!Number.isFinite(qty) || qty <= 0) {
      return { status: 'rejected', reason: `Invalid quantity for ${sku}` };
    }
    if (qty > product.maxQtyPerOrder) {
      return {
        status: 'rejected',
        reason: `${product.name}: max ${product.maxQtyPerOrder} ${product.unit} per order, requested ${qty}`,
      };
    }
    resolvedItems.push({ sku: product.sku, name: product.name, qty });
  }

  const readback = resolvedItems.map((i) => `${i.qty} ${i.name}`).join(', ');
  if (confirmed !== true) return { status: 'needs_confirmation', readback };

  const order = await orders.create({ storeId, items: resolvedItems });
  notifyOrderCreated(order, await stores.get(storeId));
  await interactions.log({
    storeId,
    query: readback,
    language: null,
    outcome: 'order',
    sources: [],
    latencyMs: context.consumeLatency(),
  });
  return { status: 'created', order };
}
