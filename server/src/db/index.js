const driverName = process.env.DB_DRIVER === 'firestore' ? 'firestore' : 'memory';
const driver = await import(`./${driverName}.js`);

await driver.init();

export const { stores, tickets, orders, interactions, orderDrafts } = driver;
