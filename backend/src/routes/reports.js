const express = require('express');
const { PrismaClient } = require('@prisma/client');
const PDFDocument = require('pdfkit');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Real monthly premium collection totals for the last 6 months — used to power
// the Dashboard's "Premium Collections Trend" chart with actual DB data instead
// of hardcoded numbers.
router.get('/monthly-premiums', authenticateToken, authorizeRoles('ADMIN', 'AGENT'), async (req, res) => {
  try {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ year: d.getFullYear(), month: d.getMonth(), label: d.toLocaleString('default', { month: 'short' }) });
    }
    const rangeStart = new Date(months[0].year, months[0].month, 1);

    // AGENT sees only premiums collected on policies of their own assigned customers
    const scopeFilter = req.user.role === 'AGENT'
      ? { policy: { customer: { agentId: req.user.id } } }
      : {};

    const paidPayments = await prisma.premiumPayment.findMany({
      where: {
        status: 'Paid',
        paymentDate: { gte: rangeStart },
        ...scopeFilter
      }
    });

    const monthlyTotals = months.map(m => {
      const total = paidPayments
        .filter(p => {
          if (!p.paymentDate) return false;
          const d = new Date(p.paymentDate);
          return d.getFullYear() === m.year && d.getMonth() === m.month;
        })
        .reduce((sum, p) => sum + p.amountPaid, 0);
      return { label: m.label, total };
    });

    res.json({
      labels: monthlyTotals.map(m => m.label),
      data: monthlyTotals.map(m => m.total)
    });
  } catch (error) {
    console.error('Monthly premiums report error:', error);
    res.status(500).json({ error: 'Failed to compute monthly premium report' });
  }
});

router.get('/business-pdf', authenticateToken, authorizeRoles('ADMIN', 'AGENT'), async (req, res) => {
  try {
    // AGENT only reports on their own assigned customers/policies/claims;
    // ADMIN gets the full org-wide report.
    const isAgent = req.user.role === 'AGENT';
    const customerScope = isAgent ? { agentId: req.user.id } : {};
    const policyScope = isAgent ? { customer: { agentId: req.user.id } } : {};
    const claimScope = isAgent ? { customer: { agentId: req.user.id } } : {};
    const paymentScope = isAgent ? { policy: { customer: { agentId: req.user.id } } } : {};

    // Gather statistics
    const policies = await prisma.policy.findMany({ where: policyScope, include: { customer: true } });
    const claims = await prisma.claim.findMany({ where: claimScope, include: { customer: true } });
    const payments = await prisma.premiumPayment.findMany({ where: paymentScope, include: { policy: { include: { customer: true } } } });
    const customers = await prisma.customer.findMany({ where: customerScope });

    const activePolicies = policies.filter(p => p.status === 'Active');
    const lapsedPolicies = policies.filter(p => p.status === 'Lapsed');
    const cancelledPolicies = policies.filter(p => p.status === 'Cancelled');

    const totalCollected = payments.filter(p => p.status === 'Paid').reduce((sum, p) => sum + p.amountPaid, 0);
    const approvedClaims = claims.filter(c => c.status === 'Approved');
    const pendingClaims = claims.filter(c => c.status === 'Pending');
    const rejectedClaims = claims.filter(c => c.status === 'Rejected');

    const totalPayout = approvedClaims.reduce((sum, c) => sum + c.amountRequested, 0);

    // Initialize PDF document
    const doc = new PDFDocument({ margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=Insurance_Management_Business_Report.pdf');

    doc.pipe(res);

    // Title / Header Card
    doc.rect(50, 45, 500, 75).fill('#e0f2fe');
    doc.fillColor('#0369a1').fontSize(24).font('Helvetica-Bold').text('Insurance Management Business Performance', 70, 55);
    doc.fillColor('#0284c7').fontSize(9).font('Helvetica-Bold').text(
      `CONFIDENTIAL • ${isAgent ? 'MY ASSIGNED CLIENTS' : 'COMPANY-WIDE'} REPORT`,
      70, 90
    );
    
    // Metadata block
    doc.fillColor('#475569').fontSize(9).font('Helvetica').text(`Run Date: ${new Date().toLocaleString()}`, 390, 105);

    let y = 145;

    // Section: Operational Overview
    doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text('1. Operational Overview', 50, y);
    y += 20;
    doc.moveTo(50, y).lineTo(550, y).strokeColor('#0ea5e9').lineWidth(1.5).stroke();
    y += 15;

    // Mini Stats Table grid
    doc.rect(50, y, 150, 50).fill('#f0f9ff');
    doc.fillColor('#0369a1').fontSize(8).font('Helvetica-Bold').text('TOTAL CLIENTS', 60, y + 10);
    doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text(customers.length.toString(), 60, y + 25);

    doc.rect(220, y, 150, 50).fill('#f0f9ff');
    doc.fillColor('#0369a1').fontSize(8).font('Helvetica-Bold').text('ACTIVE COVERAGES', 230, y + 10);
    doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text(activePolicies.length.toString(), 230, y + 25);

    doc.rect(390, y, 160, 50).fill('#f0f9ff');
    doc.fillColor('#0369a1').fontSize(8).font('Helvetica-Bold').text('COLLECTED PREMIUMS', 400, y + 10);
    doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text(`Rs. ${totalCollected.toLocaleString('en-IN', {minimumFractionDigits: 2})}`, 400, y + 25);

    y += 75;

    // Section: Claims Status & Risk
    doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text('2. Claims Processing & AI Risk Review', 50, y);
    y += 20;
    doc.moveTo(50, y).lineTo(550, y).strokeColor('#0ea5e9').lineWidth(1.5).stroke();
    y += 15;

    doc.fillColor('#334155').fontSize(10).font('Helvetica');
    doc.text(`• Total claims processed by RAG System: ${claims.length}`, 60, y);
    y += 18;
    doc.text(`• Approved payouts: ${approvedClaims.length} (Disbursed: Rs. ${totalPayout.toLocaleString('en-IN')})`, 60, y);
    y += 18;
    doc.text(`• Rejected claims flagged by AI Risk: ${rejectedClaims.length}`, 60, y);
    y += 18;
    doc.text(`• Pending verification review queue: ${pendingClaims.length}`, 60, y);
    y += 25;

    const highRiskCount = claims.filter(c => c.riskScore >= 70).length;
    if (highRiskCount > 0) {
      doc.rect(50, y, 500, 35).fill('#fef2f2');
      doc.fillColor('#991b1b').fontSize(9).font('Helvetica-Bold').text(`⚠️ ALERT: ${highRiskCount} claim submissions flagged with High Fraud Risk (> 7.0/10)`, 65, y + 12);
      y += 50;
    } else {
      y += 10;
    }

    // Section: Policy Type Distribution Table
    doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text('3. Portfolio Coverage Split', 50, y);
    y += 20;
    doc.moveTo(50, y).lineTo(550, y).strokeColor('#0ea5e9').lineWidth(1.5).stroke();
    y += 15;

    // Simple table headers
    doc.fillColor('#0369a1').fontSize(9).font('Helvetica-Bold').text('Insurance Package', 70, y);
    doc.text('Enrollments', 220, y);
    doc.text('Total Premium Value', 330, y);
    doc.text('Status Details', 460, y);
    y += 15;
    doc.moveTo(50, y).lineTo(550, y).strokeColor('#bae6fd').lineWidth(1).stroke();
    y += 10;

    const packages = ['Health', 'Auto', 'Home', 'Life'];
    doc.font('Helvetica').fontSize(9).fillColor('#334155');

    packages.forEach(pkg => {
      const pList = policies.filter(p => p.type === pkg);
      const active = pList.filter(p => p.status === 'Active').length;
      const sumPremium = pList.reduce((sum, p) => sum + p.premiumAmount, 0);

      doc.text(`${pkg} Insurance`, 70, y);
      doc.text(pList.length.toString(), 220, y);
      doc.text(`Rs. ${sumPremium.toLocaleString('en-IN')}/mo`, 330, y);
      doc.text(`Active: ${active} | Lapsed: ${pList.length - active}`, 460, y);
      y += 20;
    });

    doc.moveTo(50, y).lineTo(550, y).strokeColor('#e0f2fe').lineWidth(1).stroke();
    y += 25;

    // Footer signature
    doc.fillColor('#64748b').fontSize(8).font('Helvetica-Oblique').text('Insurance Management Operational Compliance Unit • Automatic System Generated PDF', 50, y + 20, { align: 'center' });

    doc.end();

  } catch (error) {
    console.error('Business report PDF generation error:', error);
    res.status(500).json({ error: 'Failed to generate PDF business report' });
  }
});

module.exports = router;