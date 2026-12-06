import { orderDrafts } from '../db/index.js';

export async function getOrderDraft(_args, context) {
  const draft = await orderDrafts.get(context.storeId);
  return { status: 'ok', draft };
}
