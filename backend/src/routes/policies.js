const express = require('express');
const { PrismaClient } = require('@prisma/client');
const PDFDocument = require('pdfkit');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Shared ownership check: CUSTOMER can only touch their own policy; AGENT can
// only touch policies belonging to customers assigned to them; ADMIN can touch any.
async function canAccessPolicy(req, policy) {
  if (req.user.role === 'CUSTOMER') {
    return policy.customerId === req.customer.id;
  }
  if (req.user.role === 'AGENT') {
    const customer = await prisma.customer.findUnique({ where: { id: policy.customerId } });
    return !!customer && customer.agentId === req.user.id;
  }
  return true; // ADMIN
}

// List policies:
//  - CUSTOMER: only their own
//  - AGENT: only policies belonging to customers assigned to them (req.user.id === Customer.agentId)
//  - ADMIN: everything
router.get('/', authenticateToken, async (req, res) => {
  try {
    const claimableOnly = req.query.claimable === 'true';
    const now = new Date();
    const claimableFilter = claimableOnly
      ? { status: 'Active', endDate: { gte: now } }
      : {};

    let policies;
    if (req.user.role === 'CUSTOMER') {
      if (!req.customer) {
        return res.status(403).json({ error: 'Customer profile not found. Contact support.' });
      }
      policies = await prisma.policy.findMany({
        where: { customerId: req.customer.id, ...claimableFilter },
        include: { payments: true, claims: true },
        orderBy: { createdAt: 'desc' }
      });
    } else if (req.user.role === 'AGENT') {
      policies = await prisma.policy.findMany({
        where: { customer: { agentId: req.user.id }, ...claimableFilter },
        include: { customer: true, payments: true, claims: true },
        orderBy: { createdAt: 'desc' }
      });
    } else {
      policies = await prisma.policy.findMany({
        where: claimableFilter,
        include: { customer: true, payments: true, claims: true },
        orderBy: { createdAt: 'desc' }
      });
    }
    res.json(policies);
  } catch (error) {
    console.error('List policies error:', error);
    res.status(500).json({ error: 'Failed to retrieve policies' });
  }
});

// Create a new policy (Admin and Agent only)
router.post('/', authenticateToken, authorizeRoles('ADMIN', 'AGENT'), async (req, res) => {
  const { customerId, type, coverageLimit, premiumAmount, startDate, durationMonths } = req.body;

  if (!customerId || !type || !coverageLimit || !premiumAmount) {
    return res.status(400).json({ error: 'Missing required policy parameters' });
  }

  try {
    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const start = startDate ? new Date(startDate) : new Date();
    const duration = durationMonths ? parseInt(durationMonths) : 12;
    const end = new Date(start);
    end.setMonth(end.getMonth() + duration);

    // Generate unique Policy Number (e.g. POL-HEALTH-99182)
    const randomSuffix = Math.floor(10000 + Math.random() * 90000);
    const policyNumber = `POL-${type.toUpperCase()}-${randomSuffix}`;

    const policy = await prisma.$transaction(async (tx) => {
      // 1. Create Policy
      const newPolicy = await tx.policy.create({
        data: {
          customerId,
          policyNumber,
          type,
          coverageLimit: parseFloat(coverageLimit),
          premiumAmount: parseFloat(premiumAmount),
          startDate: start,
          endDate: end,
          status: 'Active'
        }
      });

      // 2. Schedule Initial Premium Payments (First month paid, next month pending)
      const nextMonth = new Date(start);
      nextMonth.setMonth(nextMonth.getMonth() + 1);

      await tx.premiumPayment.createMany({
        data: [
          {
            policyId: newPolicy.id,
            amountPaid: parseFloat(premiumAmount),
            paymentDate: start,
            dueDate: start,
            status: 'Paid'
          },
          {
            policyId: newPolicy.id,
            amountPaid: 0.0,
            paymentDate: null,
            dueDate: nextMonth,
            status: 'Pending'
          }
        ]
      });

      return newPolicy;
    });

    res.status(201).json({
      message: 'Policy created successfully',
      policy
    });

  } catch (error) {
    console.error('Create policy error:', error);
    res.status(500).json({ error: 'Failed to create policy record' });
  }
});

// Renew policy
router.put('/:id/renew', authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const policy = await prisma.policy.findUnique({
      where: { id }
    });

    if (!policy) {
      return res.status(404).json({ error: 'Policy not found' });
    }

    if (!(await canAccessPolicy(req, policy))) {
      return res.status(403).json({ error: 'Access Denied: Cannot renew this policy' });
    }

    // Extend by 12 months from current end date (or from today if already expired)
    const baseDate = new Date(policy.endDate) > new Date() ? new Date(policy.endDate) : new Date();
    const newEndDate = new Date(baseDate);
    newEndDate.setFullYear(newEndDate.getFullYear() + 1);

    const renewed = await prisma.$transaction(async (tx) => {
      const updatedPolicy = await tx.policy.update({
        where: { id },
        data: {
          status: 'Active',
          endDate: newEndDate
        }
      });

      // Only schedule a new premium due date if there isn't already an
      // unpaid one waiting — otherwise renewing creates a second payment
      // just a day or two after the existing one instead of a proper
      // month-apart cycle.
      const existingUnpaid = await tx.premiumPayment.findFirst({
        where: { policyId: id, status: { in: ['Pending', 'Overdue'] } },
        orderBy: { dueDate: 'desc' }
      });

      if (!existingUnpaid) {
        // Base the next due date off the most recent payment on record
        // (falling back to today) so it stays a full month apart from
        // the existing schedule, rather than "today + 1 month".
        const lastPayment = await tx.premiumPayment.findFirst({
          where: { policyId: id },
          orderBy: { dueDate: 'desc' }
        });
        const base = lastPayment ? new Date(lastPayment.dueDate) : new Date();
        const nextDue = new Date(base);
        nextDue.setMonth(nextDue.getMonth() + 1);

        await tx.premiumPayment.create({
          data: {
            policyId: id,
            amountPaid: 0.0,
            paymentDate: null,
            dueDate: nextDue,
            status: 'Pending'
          }
        });
      }

      return updatedPolicy;
    });

    res.json({
      message: 'Policy renewed successfully for 1 year',
      policy: renewed
    });

  } catch (error) {
    console.error('Renew policy error:', error);
    res.status(500).json({ error: 'Failed to renew policy' });
  }
});

// Cancel policy
router.put('/:id/cancel', authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const policy = await prisma.policy.findUnique({ where: { id } });
    if (!policy) {
      return res.status(404).json({ error: 'Policy not found' });
    }

    if (!(await canAccessPolicy(req, policy))) {
      return res.status(403).json({ error: 'Access Denied: Cannot cancel this policy' });
    }

    const cancelled = await prisma.policy.update({
      where: { id },
      data: { status: 'Cancelled' }
    });

    // Mark any future pending payments as cancelled/removed
    await prisma.premiumPayment.deleteMany({
      where: {
        policyId: id,
        status: 'Pending'
      }
    });

    res.json({
      message: 'Policy cancelled successfully',
      policy: cancelled
    });

  } catch (error) {
    console.error('Cancel policy error:', error);
    res.status(500).json({ error: 'Failed to cancel policy' });
  }
});

// Expose policy certificate PDF endpoint
router.get('/:id/pdf', authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const policy = await prisma.policy.findUnique({
      where: { id },
      include: { customer: { include: { user: true } } }
    });

    if (!policy) {
      return res.status(404).json({ error: 'Policy not found' });
    }

    if (!(await canAccessPolicy(req, policy))) {
      return res.status(403).json({ error: 'Access Denied' });
    }

    const doc = new PDFDocument({ margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Policy_${policy.policyNumber}.pdf`);

    doc.pipe(res);

    // Decorative frame
    doc.rect(30, 30, 535, 730).strokeColor('#0ea5e9').lineWidth(3).stroke();
    doc.rect(35, 35, 525, 720).strokeColor('#e0f2fe').lineWidth(1).stroke();

    // Logo & Header
    doc.fillColor('#0369a1').fontSize(26).font('Helvetica-Bold').text('INSURANCE MANAGEMENT CERTIFICATE', 60, 60, { align: 'center' });
    doc.fillColor('#475569').fontSize(10).font('Helvetica-Oblique').text('Official Coverage Enrollment Declaration', 60, 95, { align: 'center' });

    doc.moveTo(60, 120).lineTo(530, 120).strokeColor('#bae6fd').lineWidth(1.5).stroke();

    // Policy Information Table
    let y = 150;
    doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text('Policy Specifications', 60, y);
    y += 25;

    const row = (label, val) => {
      doc.fillColor('#475569').fontSize(10).font('Helvetica-Bold').text(label, 70, y);
      doc.fillColor('#0f172a').font('Helvetica').text(val, 230, y);
      y += 22;
    };

    row('Policy Holder:', policy.customer.name);
    row('Holder Email:', policy.customer.user.email);
    row('Policy Number:', policy.policyNumber.toUpperCase());
    row('Insurance Type:', `${policy.type} Insurance`);
    row('Coverage Limit:', `Rs. ${policy.coverageLimit.toLocaleString('en-IN', {minimumFractionDigits: 2})}`);
    row('Premium Rate:', `Rs. ${policy.premiumAmount.toLocaleString('en-IN', {minimumFractionDigits: 2})} / Month`);
    row('Commencement Date:', new Date(policy.startDate).toLocaleDateString());
    row('Expiration Date:', new Date(policy.endDate).toLocaleDateString());
    row('Coverage Status:', policy.status.toUpperCase());

    doc.moveTo(60, y + 10).lineTo(530, y + 10).strokeColor('#e0f2fe').lineWidth(1).stroke();
    y += 30;

    // Terms
    doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text('Terms & Declarations', 60, y);
    y += 20;
    doc.fillColor('#64748b').fontSize(8).font('Helvetica').text(
      'This document serves as confirmation of active coverage under the terms described above. Coverage is subject to monthly premium verification. Claims must be submitted via the Insurance Management operational portal, accompanied by verifiable supporting receipts and invoice declarations. The embedded AI system will audit all claims for risk scoring prior to disbursal approval.',
      60, y, { width: 470, align: 'justify', lineGap: 3 }
    );

    y += 90;

    // Signatures
    doc.fillColor('#334155').fontSize(10).font('Helvetica-Bold').text('Insurance Management Compliance Officer', 70, y);
    doc.text('Policy Holder Signature', 350, y);
    
    doc.moveTo(70, y + 35).lineTo(230, y + 35).strokeColor('#cbd5e1').lineWidth(1).stroke();
    doc.moveTo(350, y + 35).lineTo(500, y + 35).strokeColor('#cbd5e1').lineWidth(1).stroke();

    // Footer info
    doc.fillColor('#94a3b8').fontSize(7).text(`Verification ID: ${policy.id}`, 60, 715, { align: 'center' });

    doc.end();

  } catch (error) {
    console.error('Policy certificate PDF generation error:', error);
    res.status(500).json({ error: 'Failed to generate Policy PDF Certificate' });
  }
});

module.exports = router;