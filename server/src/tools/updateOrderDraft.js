import { orderDrafts } from '../db/index.js';
import { resolveItem } from './catalog.js';

// Mutates this store's server-side draft cart. Every item is resolved and quantity-checked
// immediately (even though nothing is placed yet), so the model only ever reads back items
// that are actually real and within the per-order limit.
export async function updateOrderDraft({ add = [], remove = [], set = [] } = {}, context) {
  const { storeId } = context;
  let draft = await orderDrafts.get(storeId);
  const issues = [];

  const findIndex = (sku) => draft.findIndex((d) => d.sku === sku);

  for (const { item, qty } of add) {
    const resolved = resolveItem(item);
    if (!resolved.item) {
      issues.push({ item, reason: 'unknown_item', suggestions: resolved.suggestions });
      continue;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      issues.push({ item, reason: 'invalid_qty', message: `Invalid quantity for ${resolved.item.name}` });
      continue;
    }
    const idx = findIndex(resolved.item.sku);
    const newQty = (idx >= 0 ? draft[idx].qty : 0) + qty;
    if (newQty > resolved.item.maxQtyPerOrder) {
      issues.push({
        item,
        reason: 'over_limit',
        message: `${resolved.item.name}: max ${resolved.item.maxQtyPerOrder} ${resolved.item.unit} per order, requested ${newQty}`,
      });
      continue;
    }
    if (idx >= 0) draft[idx] = { ...draft[idx], qty: newQty };
    else draft = [...draft, { sku: resolved.item.sku, name: resolved.item.name, unit: resolved.item.unit, qty: newQty }];
  }

  for (const itemQuery of remove) {
    const resolved = resolveItem(itemQuery);
    if (!resolved.item) {
      issues.push({ item: itemQuery, reason: 'unknown_item', suggestions: resolved.suggestions });
      continue;
    }
    draft = draft.filter((d) => d.sku !== resolved.item.sku);
  }

  for (const { item, qty } of set) {
    const resolved = resolveItem(item);
    if (!resolved.item) {
      issues.push({ item, reason: 'unknown_item', suggestions: resolved.suggestions });
      continue;
    }
    if (!Number.isFinite(qty) || qty < 0) {
      issues.push({ item, reason: 'invalid_qty', message: `Invalid quantity for ${resolved.item.name}` });
      continue;
    }
    if (qty > resolved.item.maxQtyPerOrder) {
      issues.push({
        item,
        reason: 'over_limit',
        message: `${resolved.item.name}: max ${resolved.item.maxQtyPerOrder} ${resolved.item.unit} per order, requested ${qty}`,
      });
      continue;
    }
    const idx = findIndex(resolved.item.sku);
    if (qty === 0) {
      if (idx >= 0) draft = draft.filter((_, i) => i !== idx);
    } else if (idx >= 0) {
      draft[idx] = { ...draft[idx], qty };
    } else {
      draft = [...draft, { sku: resolved.item.sku, name: resolved.item.name, unit: resolved.item.unit, qty }];
    }
  }

  await orderDrafts.set(storeId, draft);

  return { status: issues.length ? 'needs_clarification' : 'ok', draft, issues };
}
