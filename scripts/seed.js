import 'dotenv/config';
import { stores, tickets, orders } from '../server/src/db/index.js';
import { seedStores, buildSeedTickets, buildSeedOrders } from '../server/src/db/seed-data.js';

async function main() {
  if (process.env.DB_DRIVER !== 'firestore') {
    console.log('DB_DRIVER is not "firestore" — in-memory mode already seeds itself when the server starts.');
    console.log('Set DB_DRIVER=firestore and GCP_PROJECT_ID in .env to seed a real Firestore database.');
    return;
  }

  for (const store of seedStores) {
    await stores.create(store);
    console.log(`Seeded store ${store.storeId} - ${store.name}`);
  }

  for (const ticketData of buildSeedTickets()) {
    const ticket = await tickets.create(ticketData);
    console.log(`Seeded ticket ${ticket.ticketId} (${ticket.team}, ${ticket.status})`);
  }

  for (const orderData of buildSeedOrders()) {
    const order = await orders.create(orderData);
    console.log(`Seeded order ${order.orderId} (${order.status})`);
  }

  console.log('Seed complete.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
