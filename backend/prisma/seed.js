const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Clear existing data
  await prisma.chatLog.deleteMany({});
  await prisma.document.deleteMany({});
  await prisma.premiumPayment.deleteMany({});
  await prisma.claim.deleteMany({});
  await prisma.policy.deleteMany({});
  await prisma.customer.deleteMany({});
  await prisma.user.deleteMany({});

  // Hash passwords
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash('password123', salt);

  // 1. Create Users
  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@insurance.com',
      passwordHash,
      role: 'ADMIN',
    },
  });

  const agentUser = await prisma.user.create({
    data: {
      email: 'agent@insurance.com',
      passwordHash,
      role: 'AGENT',
    },
  });

  const customerUser = await prisma.user.create({
    data: {
      email: 'customer@insurance.com',
      passwordHash,
      role: 'CUSTOMER',
    },
  });

  const customerUser2 = await prisma.user.create({
    data: {
      email: 'jane.doe@example.com',
      passwordHash,
      role: 'CUSTOMER',
    },
  });

  console.log('Users created.');

  // 2. Create Customers
  // Both assigned to `agentUser` so the AGENT login has real scoped data to show.
  // Leave a customer with agentId: null if you want to test the "unassigned,
  // admin-only" case too.
  const customer1 = await prisma.customer.create({
    data: {
      userId: customerUser.id,
      agentId: agentUser.id,
      name: 'John Doe',
      phone: '+1 (555) 019-2834',
      address: '123 Pine St, San Francisco, CA 94102',
    },
  });

  const customer2 = await prisma.customer.create({
    data: {
      userId: customerUser2.id,
      agentId: agentUser.id,
      name: 'Jane Doe',
      phone: '+1 (555) 021-3948',
      address: '456 Oak Ave, Seattle, WA 98101',
    },
  });

  console.log('Customers created.');

  // 3. Create Policies
  // Policy for John Doe (Active)
  const policy1 = await prisma.policy.create({
    data: {
      customerId: customer1.id,
      policyNumber: 'POL-AUTO-1001',
      type: 'Auto',
      coverageLimit: 4000000.0,
      premiumAmount: 12000.0,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2027-01-01'),
      status: 'Active',
    },
  });

  // Policy for John Doe (Active)
  const policy2 = await prisma.policy.create({
    data: {
      customerId: customer1.id,
      policyNumber: 'POL-HEALTH-1002',
      type: 'Health',
      coverageLimit: 12000000.0,
      premiumAmount: 25000.0,
      startDate: new Date('2026-02-15'),
      endDate: new Date('2027-02-15'),
      status: 'Active',
    },
  });

  // Policy for Jane Doe (Lapsed)
  const policy3 = await prisma.policy.create({
    data: {
      customerId: customer2.id,
      policyNumber: 'POL-HOME-2001',
      type: 'Home',
      coverageLimit: 24000000.0,
      premiumAmount: 36000.0,
      startDate: new Date('2025-05-01'),
      endDate: new Date('2026-05-01'),
      status: 'Lapsed',
    },
  });

  console.log('Policies created.');

  // 4. Create Premium Payments
  // John's Auto payments
  await prisma.premiumPayment.createMany({
    data: [
      {
        policyId: policy1.id,
        amountPaid: 12000.0,
        paymentDate: new Date('2026-01-01'),
        dueDate: new Date('2026-01-01'),
        status: 'Paid',
      },
      {
        policyId: policy1.id,
        amountPaid: 12000.0,
        paymentDate: new Date('2026-02-01'),
        dueDate: new Date('2026-02-01'),
        status: 'Paid',
      },
      {
        policyId: policy1.id,
        amountPaid: 0.0,
        paymentDate: null,
        dueDate: new Date('2026-08-01'),
        status: 'Pending',
      },
    ],
  });

  // John's Health payments (One overdue payment)
  await prisma.premiumPayment.createMany({
    data: [
      {
        policyId: policy2.id,
        amountPaid: 25000.0,
        paymentDate: new Date('2026-02-15'),
        dueDate: new Date('2026-02-15'),
        status: 'Paid',
      },
      {
        policyId: policy2.id,
        amountPaid: 0.0,
        paymentDate: null,
        dueDate: new Date('2026-06-15'), // Lapsed/Overdue
        status: 'Overdue',
      },
    ],
  });

  console.log('Payments created.');

  // 5. Create Claims
  // A clean claim for John Doe
  const claim1 = await prisma.claim.create({
    data: {
      policyId: policy1.id,
      customerId: customer1.id,
      claimNumber: 'CLM-89218',
      description: 'Minor bumper scratch during parking.',
      amountRequested: 68000.00,
      incidentDate: new Date('2026-03-10'),
      status: 'Approved',
      riskScore: 12.5,
      riskFactors: JSON.stringify(['No major history', 'Claim amount is low relative to limit']),
      ocrExtractedData: JSON.stringify({
        policyNumber: 'POL-AUTO-1001',
        amount: '68000.00',
        date: '2026-03-10',
        name: 'John Doe',
      }),
    },
  });

  // A risky claim for John Doe (very high amount submitted immediately after starting the health policy)
  const claim2 = await prisma.claim.create({
    data: {
      policyId: policy2.id,
      customerId: customer1.id,
      claimNumber: 'CLM-90124',
      description: 'Major emergency surgery for critical condition.',
      amountRequested: 11600000.00,
      incidentDate: new Date('2026-02-20'), // just 5 days after policy start!
      status: 'Pending',
      riskScore: 88.0,
      riskFactors: JSON.stringify([
        'Claim requested amount (Rs. 1,16,00,000.00) is close to the coverage limit (Rs. 1,20,00,000.00)',
        'Claim filed within 30 days of policy start date (5 days)',
        'High claim amount value threshold flag triggered'
      ]),
      ocrExtractedData: JSON.stringify({
        policyNumber: 'POL-HEALTH-1002',
        amount: '11600000.00',
        date: '2026-02-20',
        name: 'Johnathan Doe',
      }),
    },
  });

  console.log('Claims created.');

  // 6. Documents
  await prisma.document.create({
    data: {
      claimId: claim1.id,
      customerId: customer1.id,
      fileName: 'bumper_repair_receipt.pdf',
      filePath: 'uploads/bumper_repair_receipt.pdf',
      fileType: 'application/pdf',
    },
  });

  await prisma.document.create({
    data: {
      claimId: claim2.id,
      customerId: customer1.id,
      fileName: 'medical_invoice.png',
      filePath: 'uploads/medical_invoice.png',
      fileType: 'image/png',
    },
  });

  console.log('Documents created.');

  // 7. ChatLogs
  await prisma.chatLog.createMany({
    data: [
      {
        customerId: customer1.id,
        message: "What is my Auto claim CLM-89218 status?",
        response: "Your claim CLM-89218 is currently Approved. A payment of Rs. 68,000.00 has been processed.",
      },
      {
        customerId: customer1.id,
        message: "Do I have any overdue payments?",
        response: "Yes. Your Health policy (POL-HEALTH-1002) has one overdue premium payment of Rs. 25,000.00 which was due on June 15, 2026.",
      }
    ]
  });

  console.log('Chat logs seeded.');
  console.log('Database successfully seeded!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
