export const CATALOG = [
  {
    sku: 'DET-20L',
    name: 'Standard Detergent 20L',
    category: 'chemical',
    aliases: ['detergent', 'det', 'washing powder', 'saboon'],
    unit: 'drum',
    maxQtyPerOrder: 5,
  },
  {
    sku: 'BLC-10L',
    name: 'Bleach 10L',
    category: 'chemical',
    aliases: ['bleach', 'blc', 'safeda'],
    unit: 'drum',
    maxQtyPerOrder: 3,
  },
  {
    sku: 'SFT-20L',
    name: 'Fabric Softener 20L',
    category: 'chemical',
    aliases: ['softener', 'fabric softener', 'conditioner'],
    unit: 'drum',
    maxQtyPerOrder: 5,
  },
  {
    sku: 'CHM-110',
    name: 'Grease Solvent Spray',
    category: 'chemical',
    aliases: ['grease solvent', 'grease spray', 'oil stain remover'],
    unit: 'bottle',
    maxQtyPerOrder: 10,
  },
  {
    sku: 'CHM-120',
    name: 'Enzyme Pre-Wash Spray',
    category: 'chemical',
    aliases: ['enzyme spray', 'pre-wash spray', 'enzyme pre-wash'],
    unit: 'bottle',
    maxQtyPerOrder: 10,
  },
  {
    sku: 'CHM-131',
    name: 'Ink Remover',
    category: 'chemical',
    aliases: ['ink remover', 'ink stain remover'],
    unit: 'bottle',
    maxQtyPerOrder: 10,
  },
  {
    sku: 'CHM-145',
    name: 'Rust Remover',
    category: 'chemical',
    aliases: ['rust remover', 'rust stain remover'],
    unit: 'bottle',
    maxQtyPerOrder: 5,
  },
  {
    sku: 'CON-HNG',
    name: 'Hangers',
    category: 'consumable',
    aliases: ['hanger', 'hangers', 'clothes hanger'],
    unit: 'pack of 50',
    maxQtyPerOrder: 20,
  },
  {
    sku: 'CON-PGC',
    name: 'Plastic Garment Covers',
    category: 'consumable',
    aliases: ['plastic cover', 'plastic packaging', 'garment cover', 'plastic garment cover'],
    unit: 'pack of 100',
    maxQtyPerOrder: 20,
  },
  {
    sku: 'CON-BTP',
    name: 'Butter Paper',
    category: 'consumable',
    aliases: ['butter paper', 'wrapping paper'],
    unit: 'pack of 200',
    maxQtyPerOrder: 15,
  },
  {
    sku: 'CON-TAG',
    name: 'Tags',
    category: 'consumable',
    aliases: ['tags', 'tag', 'price tags', 'labels'],
    unit: 'pack of 500',
    maxQtyPerOrder: 10,
  },
  {
    sku: 'CON-BAG',
    name: 'Carry Bags',
    category: 'consumable',
    aliases: ['carry bag', 'carry bags', 'bags', 'plastic bags'],
    unit: 'pack of 100',
    maxQtyPerOrder: 20,
  },
];

export function findSku(sku) {
  return CATALOG.find((item) => item.sku === sku);
}

function normalize(s) {
  return (s ?? '').toLowerCase().trim().replace(/\s+/g, ' ');
}

function allTerms(item) {
  return [item.sku, item.name, ...(item.aliases ?? [])].map(normalize);
}

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

function similarity(a, b) {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(a, b) / maxLen;
}

// Resolves a free-text item name/alias/SKU to a catalog item. Tries exact match first, then
// substring match, then falls back to fuzzy (typo-tolerant) similarity for suggestions so the
// agent always has 2-3 real names to read out instead of asking for a SKU code.
export function resolveItem(query) {
  const q = normalize(query);
  if (!q) return { item: null, suggestions: [] };

  for (const item of CATALOG) {
    if (allTerms(item).includes(q)) return { item, suggestions: [] };
  }

  const partial = CATALOG.filter((item) => allTerms(item).some((t) => t.includes(q) || q.includes(t)));
  if (partial.length === 1) return { item: partial[0], suggestions: [] };

  const scored = CATALOG.map((item) => ({
    item,
    score: Math.max(...allTerms(item).map((t) => similarity(q, t))),
  })).sort((a, b) => b.score - a.score);

  const confident = scored.filter((s) => s.score > 0.3);
  if (confident.length === 1 && confident[0].score > 0.6) {
    return { item: confident[0].item, suggestions: [] };
  }

  const candidates = confident.length ? confident : scored;
  return { item: null, suggestions: candidates.slice(0, 3).map((s) => s.item.name) };
}
