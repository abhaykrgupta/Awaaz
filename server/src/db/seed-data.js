export const seedStores = [
  { storeId: '212', name: 'Clean & Press - Indiranagar', city: 'Bangalore', ownerName: 'Arjun Mehta' },
  { storeId: '87', name: 'Fresh Fold Laundromat', city: 'Pune', ownerName: 'Sunita Rao' },
  { storeId: '340', name: 'SparkleWash Express', city: 'Hyderabad', ownerName: 'Kiran Reddy' },
  { storeId: '460', name: 'QuickDry Laundry Hub', city: 'Jaipur', ownerName: 'Vikram Singh' },
  { storeId: '501', name: 'Awaaz Laundromat - Andheri', city: 'Mumbai', ownerName: 'Priya Shah' },
];

function daysAgo(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();
}

export function buildSeedTickets() {
  return [
    {
      storeId: '212',
      team: 'tech',
      category: 'dryer_fault',
      summary: 'Dryer 2 showing E4, not heating',
      priority: 'medium',
      status: 'resolved',
      handoff: false,
      createdAt: daysAgo(12),
      resolvedAt: daysAgo(11),
    },
    {
      storeId: '87',
      team: 'supply',
      category: 'chemical_reorder',
      summary: 'Bleach drum down to last unit, needs reorder',
      priority: 'high',
      status: 'assigned',
      handoff: false,
      createdAt: daysAgo(2),
    },
    {
      storeId: '340',
      team: 'software',
      category: 'pos_issue',
      summary: 'Receipt printer offline since morning',
      priority: 'medium',
      status: 'open',
      handoff: false,
      createdAt: daysAgo(1),
    },
    {
      storeId: '460',
      team: 'training',
      category: 'staff_onboarding',
      summary: 'New counter staff needs POS and SOP training',
      priority: 'low',
      status: 'open',
      handoff: false,
      createdAt: daysAgo(3),
    },
    {
      storeId: '501',
      team: 'design',
      category: 'new_store_signage',
      summary: 'Storefront signage not yet installed before launch',
      priority: 'high',
      status: 'assigned',
      handoff: true,
      createdAt: daysAgo(5),
    },
    {
      storeId: '212',
      team: 'tech',
      category: 'washer_fault',
      summary: 'Washer 1 leaking from door seal',
      priority: 'medium',
      status: 'resolved',
      handoff: false,
      createdAt: daysAgo(20),
      resolvedAt: daysAgo(19),
    },
    {
      storeId: '87',
      team: 'tech',
      category: 'ironing_boiler',
      summary: 'Boiler pressure gauge reading low, steam weak',
      priority: 'medium',
      status: 'open',
      handoff: false,
      createdAt: daysAgo(1),
    },
  ];
}

export function buildSeedOrders() {
  return [
    {
      storeId: '212',
      status: 'delivered',
      createdAt: daysAgo(10),
      items: [{ sku: 'DET-20L', name: 'Standard Detergent 20L', qty: 2 }],
    },
    {
      storeId: '87',
      status: 'dispatched',
      createdAt: daysAgo(2),
      items: [{ sku: 'BLC-10L', name: 'Bleach 10L', qty: 1 }],
    },
    {
      storeId: '340',
      status: 'placed',
      createdAt: daysAgo(1),
      items: [
        { sku: 'SFT-20L', name: 'Fabric Softener 20L', qty: 2 },
        { sku: 'CHM-131', name: 'Ink Remover', qty: 3 },
      ],
    },
    {
      storeId: '501',
      status: 'placed',
      createdAt: daysAgo(0.5),
      items: [{ sku: 'CHM-110', name: 'Grease Solvent Spray', qty: 4 }],
    },
  ];
}
