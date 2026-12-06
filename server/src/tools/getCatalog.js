import { CATALOG } from './catalog.js';

export async function getCatalog({ category } = {}) {
  const items = category ? CATALOG.filter((i) => i.category === category) : CATALOG;
  return {
    status: 'ok',
    items: items.map(({ name, unit, maxQtyPerOrder, category: cat }) => ({ name, unit, maxQtyPerOrder, category: cat })),
  };
}
