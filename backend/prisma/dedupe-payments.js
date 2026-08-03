// One-time cleanup: removes duplicate PremiumPayment rows (same policy +
// status + calendar due date) that got created by the double-click race
// condition on the "Pay Invoice" button, keeping the oldest row of each group.
//
// Run once with:  node prisma/dedupe-payments.js
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const all = await prisma.premiumPayment.findMany({
    orderBy: { createdAt: 'asc' }
  });

  const seen = new Map(); // key -> id to keep
  const toDelete = [];

  for (const p of all) {
    const key = `${p.policyId}|${p.status}|${new Date(p.dueDate).toDateString()}`;
    if (seen.has(key)) {
      toDelete.push(p.id);
    } else {
      seen.set(key, p.id);
    }
  }

  if (toDelete.length === 0) {
    console.log('No duplicate premium payments found.');
    return;
  }

  const result = await prisma.premiumPayment.deleteMany({
    where: { id: { in: toDelete } }
  });

  console.log(`Deleted ${result.count} duplicate premium payment row(s).`);
}

main()
  .catch((err) => {
    console.error('Dedup script failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());