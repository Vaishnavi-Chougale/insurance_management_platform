require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const authRoutes = require('./routes/auth');
const customerRoutes = require('./routes/customers');
const policyRoutes = require('./routes/policies');
const premiumRoutes = require('./routes/premiums');
const claimRoutes = require('./routes/claims');
const chatRoutes = require('./routes/chat');
const documentRoutes = require('./routes/documents');
const reportRoutes = require('./routes/reports');
const notificationRoutes = require('./routes/notifications');

const app = express();
const prisma = new PrismaClient();
const PORT = process.env.PORT || 5000;

// Enable CORS and parsing middleware
app.use(cors());
app.use(express.json());

// Serve static uploaded documents
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/policies', policyRoutes);
app.use('/api/premiums', premiumRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date() });
});

// Root route
app.get('/', (req, res) => {
  res.send('Insurance Management Platform API (AI-Augmented) is running...');
});

// Cron-like background worker to evaluate due premium payments and lapsed policies
async function runBillingCycleChecks() {
  console.log('[Billing Worker] Running payment and policy status checks...');
  try {
    const now = new Date();

    // 1. Find 'Pending' payments now past due, mark them 'Overdue', and notify the customer.
    const nowOverdue = await prisma.premiumPayment.findMany({
      where: { status: 'Pending', dueDate: { lt: now } },
      include: { policy: true }
    });

    if (nowOverdue.length > 0) {
      await prisma.premiumPayment.updateMany({
        where: { id: { in: nowOverdue.map(p => p.id) } },
        data: { status: 'Overdue' }
      });
      console.log(`[Billing Worker] Marked ${nowOverdue.length} premium payments as OVERDUE.`);

      for (const payment of nowOverdue) {
        await createNotificationIfNotExists({
          customerId: payment.policy.customerId,
          policyId: payment.policyId,
          type: 'PremiumOverdue',
          message: `Your premium payment of $${payment.amountPaid.toFixed(2)} for policy ${payment.policy.policyNumber} is now overdue.`
        });
      }
    }

    // 2. Identify policies with payments overdue by > 30 days and mark policy status as 'Lapsed'
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const overdueAccounts = await prisma.premiumPayment.findMany({
      where: {
        status: 'Overdue',
        dueDate: { lt: thirtyDaysAgo },
        policy: { status: 'Active' }
      },
      select: { policyId: true, policy: { select: { policyNumber: true, customerId: true } } }
    });

    if (overdueAccounts.length > 0) {
      const uniqueLapsed = [...new Map(overdueAccounts.map(a => [a.policyId, a])).values()];
      const policyIdsToLapse = uniqueLapsed.map(a => a.policyId);

      const lapsedPolicies = await prisma.policy.updateMany({
        where: { id: { in: policyIdsToLapse }, status: 'Active' },
        data: { status: 'Lapsed' }
      });
      console.log(`[Billing Worker] Marked ${lapsedPolicies.count} policies as LAPSED due to long outstanding premiums.`);

      for (const acc of uniqueLapsed) {
        await createNotificationIfNotExists({
          customerId: acc.policy.customerId,
          policyId: acc.policyId,
          type: 'PolicyLapsed',
          message: `Policy ${acc.policy.policyNumber} has lapsed due to premiums overdue by more than 30 days.`
        });
      }
    }

    // 3. Mark policies where endDate has passed as Lapsed
    const toExpire = await prisma.policy.findMany({
      where: { status: 'Active', endDate: { lt: now } }
    });

    if (toExpire.length > 0) {
      await prisma.policy.updateMany({
        where: { id: { in: toExpire.map(p => p.id) } },
        data: { status: 'Lapsed' }
      });
      console.log(`[Billing Worker] Marked ${toExpire.length} expired policies as LAPSED.`);

      for (const policy of toExpire) {
        await createNotificationIfNotExists({
          customerId: policy.customerId,
          policyId: policy.id,
          type: 'PolicyLapsed',
          message: `Policy ${policy.policyNumber} has expired and is now lapsed.`
        });
      }
    }

    // 4. Warn about policies expiring within the next 15 days (only Active ones)
    const fifteenDaysOut = new Date();
    fifteenDaysOut.setDate(fifteenDaysOut.getDate() + 15);

    const expiringSoon = await prisma.policy.findMany({
      where: { status: 'Active', endDate: { gte: now, lte: fifteenDaysOut } }
    });

    for (const policy of expiringSoon) {
      const daysLeft = Math.ceil((new Date(policy.endDate) - now) / (1000 * 60 * 60 * 24));
      await createNotificationIfNotExists({
        customerId: policy.customerId,
        policyId: policy.id,
        type: 'PolicyExpiring',
        message: `Policy ${policy.policyNumber} will expire in ${daysLeft} day${daysLeft === 1 ? '' : 's'}. Renew soon to stay covered.`
      });
    }

  } catch (error) {
    console.error('[Billing Worker Error]', error);
  }
}

// Avoids spamming the same alert every hour: skips creation if a notification of
// the same type for the same policy was already raised in the last 24 hours.
async function createNotificationIfNotExists({ customerId, policyId, type, message }) {
  const oneDayAgo = new Date(Date.now() - 1000 * 60 * 60 * 24);
  const existing = await prisma.notification.findFirst({
    where: { policyId, type, createdAt: { gte: oneDayAgo } }
  });
  if (existing) return;

  await prisma.notification.create({
    data: { customerId, policyId, type, message }
  });
}

// Run billing check immediately on startup, and then every 1 hour
runBillingCycleChecks();
setInterval(runBillingCycleChecks, 1000 * 60 * 60);

// Error Handling Middleware
app.use((err, req, res, next) => {
  console.error('[Express Global Error]', err.stack);
  res.status(500).json({ error: 'Internal Server Error' });
});

// Start Server
app.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Serving static upload assets from '/uploads'`);
  console.log(`===================================================`);
});