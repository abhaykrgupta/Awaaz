export const CATALOG = [
  { sku: 'DET-20L', name: 'Standard Detergent 20L', unit: 'drum', maxQtyPerOrder: 5 },
  { sku: 'BLC-10L', name: 'Bleach 10L', unit: 'drum', maxQtyPerOrder: 3 },
  { sku: 'SFT-20L', name: 'Fabric Softener 20L', unit: 'drum', maxQtyPerOrder: 5 },
  { sku: 'CHM-110', name: 'Grease Solvent Spray', unit: 'bottle', maxQtyPerOrder: 10 },
  { sku: 'CHM-120', name: 'Enzyme Pre-Wash Spray', unit: 'bottle', maxQtyPerOrder: 10 },
  { sku: 'CHM-131', name: 'Ink Remover', unit: 'bottle', maxQtyPerOrder: 10 },
  { sku: 'CHM-145', name: 'Rust Remover', unit: 'bottle', maxQtyPerOrder: 5 },
];

export function findSku(sku) {
  return CATALOG.find((item) => item.sku === sku);
}
