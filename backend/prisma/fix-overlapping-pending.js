// One-time cleanup: a policy should only ever have ONE outstanding
// (Pending/Overdue) premium payment waiting at a time. The old "Renew"
// endpoint bug could create a second one misaligned by just a day or two
// instead of a full month. This keeps the earliest-due unpaid payment per
// policy and deletes any extra unpaid ones sitting alongside it.
//
// Run once with:  node prisma/fix-overlapping-pending.js
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const unpaid = await prisma.premiumPayment.findMany({
    where: { status: { in: ['Pending', 'Overdue'] } },
    orderBy: { dueDate: 'asc' }
  });

  const seenPolicy = new Set();
  const toDelete = [];

  for (const p of unpaid) {
    if (seenPolicy.has(p.policyId)) {
      toDelete.push(p.id);
    } else {
      seenPolicy.add(p.policyId);
    }
  }

  if (toDelete.length === 0) {
    console.log('No overlapping pending payments found.');
    return;
  }

  const result = await prisma.premiumPayment.deleteMany({
    where: { id: { in: toDelete } }
  });

  console.log(`Deleted ${result.count} extra overlapping pending payment(s), keeping the earliest per policy.`);
}

main()
  .catch((err) => {
    console.error('Cleanup script failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());