const express = require('express');
const { PrismaClient } = require('@prisma/client');
const PDFDocument = require('pdfkit');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// List all premium payments
router.get('/', authenticateToken, async (req, res) => {
  try {
    let payments;
    if (req.user.role === 'CUSTOMER') {
      payments = await prisma.premiumPayment.findMany({
        where: {
          policy: { customerId: req.customer.id }
        },
        include: { policy: true },
        orderBy: { dueDate: 'asc' }
      });
    } else {
      payments = await prisma.premiumPayment.findMany({
        include: {
          policy: {
            include: { customer: true }
          }
        },
        orderBy: { dueDate: 'asc' }
      });
    }
    res.json(payments);
  } catch (error) {
    console.error('List payments error:', error);
    res.status(500).json({ error: 'Failed to retrieve payments history' });
  }
});

// Pay a premium invoice
router.post('/:id/pay', authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const payment = await prisma.premiumPayment.findUnique({
      where: { id },
      include: { policy: true }
    });

    if (!payment) {
      return res.status(404).json({ error: 'Premium invoice not found' });
    }

    if (req.user.role === 'CUSTOMER' && payment.policy.customerId !== req.customer.id) {
      return res.status(403).json({ error: 'Access Denied: Cannot pay for other customers' });
    }

    if (payment.status === 'Paid') {
      return res.status(400).json({ error: 'This invoice has already been paid' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      // 1. Atomically flip Pending -> Paid ONLY if it's still not Paid.
      // If two requests race (double-click), only the first one affects a row;
      // the loser gets count 0 and never creates a duplicate next-month payment.
      const result = await tx.premiumPayment.updateMany({
        where: { id, status: { not: 'Paid' } },
        data: {
          status: 'Paid',
          paymentDate: new Date(),
          amountPaid: payment.policy.premiumAmount
        }
      });

      if (result.count === 0) {
        throw Object.assign(new Error('This invoice has already been paid'), { code: 'ALREADY_PAID' });
      }

      const currentPaid = await tx.premiumPayment.findUnique({ where: { id } });

      // 2. Schedule NEXT monthly premium payment due date (due 1 month after this one's due date)
      const nextDueDate = new Date(payment.dueDate);
      nextDueDate.setMonth(nextDueDate.getMonth() + 1);

      await tx.premiumPayment.create({
        data: {
          policyId: payment.policyId,
          amountPaid: 0.0,
          paymentDate: null,
          dueDate: nextDueDate,
          status: 'Pending'
        }
      });

      return currentPaid;
    });

    res.json({
      message: 'Payment recorded successfully',
      payment: updated
    });

  } catch (error) {
    if (error.code === 'ALREADY_PAID') {
      return res.status(400).json({ error: 'This invoice has already been paid' });
    }
    console.error('Record payment error:', error);
    res.status(500).json({ error: 'Failed to record premium payment' });
  }
});

// Fetch due or overdue premiums summary for dashboard notices
router.get('/due', authenticateToken, async (req, res) => {
  try {
    let duePayments;
    if (req.user.role === 'CUSTOMER') {
      duePayments = await prisma.premiumPayment.findMany({
        where: {
          policy: { customerId: req.customer.id },
          status: { in: ['Pending', 'Overdue'] }
        },
        include: { policy: true },
        orderBy: { dueDate: 'asc' }
      });
    } else {
      duePayments = await prisma.premiumPayment.findMany({
        where: {
          status: { in: ['Pending', 'Overdue'] }
        },
        include: {
          policy: {
            include: { customer: true }
          }
        },
        orderBy: { dueDate: 'asc' }
      });
    }

    res.json(duePayments);
  } catch (error) {
    console.error('Fetch due payments error:', error);
    res.status(500).json({ error: 'Failed to fetch due payments list' });
  }
});

// Expose premium invoice receipt PDF endpoint
router.get('/:id/receipt', authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const payment = await prisma.premiumPayment.findUnique({
      where: { id },
      include: { policy: { include: { customer: { include: { user: true } } } } }
    });

    if (!payment) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    if (req.user.role === 'CUSTOMER' && payment.policy.customerId !== req.customer.id) {
      return res.status(403).json({ error: 'Access Denied' });
    }

    if (payment.status !== 'Paid') {
      return res.status(400).json({ error: 'Cannot download receipt for unpaid premium invoices' });
    }

    const doc = new PDFDocument({ margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Receipt_${payment.id.substring(0,8)}.pdf`);

    doc.pipe(res);

    // Frame
    doc.rect(40, 40, 515, 450).strokeColor('#0ea5e9').lineWidth(2).stroke();

    // Header
    doc.fillColor('#0369a1').fontSize(20).font('Helvetica-Bold').text('INSURANCE MANAGEMENT PAYMENT RECEIPT', 60, 60);
    doc.fillColor('#64748b').fontSize(9).font('Helvetica').text('Insurance Management Automated Billing & Clearing Desk', 60, 85);
    
    doc.moveTo(60, 105).lineTo(530, 105).strokeColor('#e0f2fe').lineWidth(1.5).stroke();

    let y = 130;
    const row = (label, val) => {
      doc.fillColor('#475569').fontSize(10).font('Helvetica-Bold').text(label, 70, y);
      doc.fillColor('#0f172a').font('Helvetica').text(val, 230, y);
      y += 24;
    };

    row('Receipt Number:', `REC-${payment.id.substring(0,8).toUpperCase()}`);
    row('Policy Number:', payment.policy.policyNumber.toUpperCase());
    row('Customer Name:', payment.policy.customer.name);
    row('Customer Email:', payment.policy.customer.user.email);
    row('Premium Amount Due:', `Rs. ${payment.policy.premiumAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
    row('Amount Settled:', `Rs. ${payment.amountPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
    row('Due Date:', new Date(payment.dueDate).toLocaleDateString());
    row('Payment Date:', new Date(payment.paymentDate).toLocaleDateString());
    row('Transaction Status:', 'CLEARED / SETTLED');

    doc.moveTo(60, y + 10).lineTo(530, y + 10).strokeColor('#e0f2fe').lineWidth(1).stroke();
    y += 30;

    doc.fillColor('#0ea5e9').fontSize(11).font('Helvetica-Bold').text('Thank you for your business!', 60, y, { align: 'center' });
    y += 18;
    doc.fillColor('#64748b').fontSize(8).font('Helvetica').text('Insurance Management operations are backed by end-to-end automated claims processing.', 60, y, { align: 'center' });

    doc.end();

  } catch (error) {
    console.error('Receipt PDF generation error:', error);
    res.status(500).json({ error: 'Failed to generate PDF invoice receipt' });
  }
});

module.exports = router;