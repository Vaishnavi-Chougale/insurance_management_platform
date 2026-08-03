// One-time cleanup script: deletes every non-ADMIN user account.
// Thanks to onDelete: Cascade in the schema, deleting a non-admin User also
// removes their Customer profile, and that in turn removes all of that
// customer's Policies, Claims, PremiumPayments, Documents, ChatLogs, and
// Notifications automatically. ADMIN accounts (and anything not tied to a
// deleted customer) are left untouched.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Clearing all non-admin data...');

  const result = await prisma.user.deleteMany({
    where: { role: { not: 'ADMIN' } }
  });

  console.log(`Deleted ${result.count} non-admin user(s) and all their linked data.`);
  console.log('Cleanup complete. Only ADMIN account(s) remain.');
}

main()
  .catch((e) => {
    console.error('Cleanup failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });