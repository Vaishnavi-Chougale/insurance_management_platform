const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// List/search customers:
//  - ADMIN: the full directory
//  - AGENT: only their own assigned clients (used to power the Agent
//    dashboard's "Active Customers" count and, in future, an Agent-facing
//    client list — the sidebar link itself stays ADMIN-only for now)
//  - CUSTOMER: blocked (403 via authorizeRoles below)
router.get('/', authenticateToken, authorizeRoles('ADMIN', 'AGENT'), async (req, res) => {
  const { search } = req.query;

  const searchFilter = search ? {
    OR: [
      { name: { contains: search } },
      { phone: { contains: search } },
      { address: { contains: search } }
    ]
  } : {};

  const where = req.user.role === 'AGENT'
    ? { AND: [{ agentId: req.user.id }, searchFilter] }
    : searchFilter;

  try {
    const customers = await prisma.customer.findMany({
      where,
      include: {
        user: {
          select: { email: true, role: true }
        },
        policies: true,
        claims: true
      },
      orderBy: { name: 'asc' }
    });
    res.json(customers);
  } catch (error) {
    console.error('List customers error:', error);
    res.status(500).json({ error: 'Failed to fetch customers list' });
  }
});

// View specific customer details
router.get('/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;

  // Authorization check: Customer can only view their own profile; Agent can
  // only view customers assigned to them; Admin can view any.
  if (req.user.role === 'CUSTOMER' && req.customer.id !== id) {
    return res.status(403).json({ error: 'Access Denied: Cannot view other profiles' });
  }

  try {
    const customer = await prisma.customer.findUnique({
      where: { id },
      include: {
        user: { select: { email: true, role: true } },
        policies: {
          include: {
            payments: true,
            claims: true
          }
        },
        claims: true,
        documents: true
      }
    });

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    if (req.user.role === 'AGENT' && customer.agentId !== req.user.id) {
      return res.status(403).json({ error: 'Access Denied: Not one of your assigned clients' });
    }

    res.json(customer);
  } catch (error) {
    console.error('Get customer profile error:', error);
    res.status(500).json({ error: 'Failed to fetch customer profile details' });
  }
});

// Update customer details
router.put('/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { name, phone, address, profileImage } = req.body;

  // Authorization check: Customer can only update their own profile; Agent can
  // only edit customers assigned to them; Admin can edit any.
  if (req.user.role === 'CUSTOMER' && req.customer.id !== id) {
    return res.status(403).json({ error: 'Access Denied: Cannot edit other profiles' });
  }

  if (req.user.role === 'AGENT') {
    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing || existing.agentId !== req.user.id) {
      return res.status(403).json({ error: 'Access Denied: Not one of your assigned clients' });
    }
  }

  try {
    const updatedCustomer = await prisma.customer.update({
      where: { id },
      data: {
        name: name !== undefined ? name : undefined,
        phone: phone !== undefined ? phone : undefined,
        address: address !== undefined ? address : undefined,
        profileImage: profileImage !== undefined ? profileImage : undefined
      }
    });

    res.json({
      message: 'Profile updated successfully',
      customer: updatedCustomer
    });
  } catch (error) {
    console.error('Update customer error:', error);
    res.status(500).json({ error: 'Failed to update customer profile' });
  }
});

// Delete a customer — ADMIN only. Blocked if the customer has any Active
// policy, to avoid silently destroying an in-force insurance relationship;
// the policy must be cancelled/lapsed first. Cascades to their claims,
// payments, documents, and notifications via the schema's onDelete rules.
router.delete('/:id', authenticateToken, authorizeRoles('ADMIN'), async (req, res) => {
  const { id } = req.params;

  try {
    const customer = await prisma.customer.findUnique({
      where: { id },
      include: { policies: true }
    });

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const hasActivePolicy = customer.policies.some(p => p.status === 'Active');
    if (hasActivePolicy) {
      return res.status(400).json({
        error: 'Cannot delete a customer with an active policy. Cancel or lapse their policies first.'
      });
    }

    await prisma.customer.delete({ where: { id } });

    res.json({ message: 'Customer deleted successfully' });
  } catch (error) {
    console.error('Delete customer error:', error);
    res.status(500).json({ error: 'Failed to delete customer' });
  }
});

module.exports = router;