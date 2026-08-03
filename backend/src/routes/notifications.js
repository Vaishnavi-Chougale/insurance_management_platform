const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// List notifications.
// CUSTOMER: only their own. ADMIN/AGENT: across all customers (recent 100),
// so staff can see which accounts need attention (expiring policies, overdue premiums).
router.get('/', authenticateToken, async (req, res) => {
  try {
    let notifications;
    if (req.user.role === 'CUSTOMER') {
      if (!req.customer) return res.json([]);
      notifications = await prisma.notification.findMany({
        where: { customerId: req.customer.id },
        orderBy: { createdAt: 'desc' },
        take: 50
      });
    } else {
      notifications = await prisma.notification.findMany({
        include: { customer: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100
      });
    }
    res.json(notifications);
  } catch (error) {
    console.error('List notifications error:', error);
    res.status(500).json({ error: 'Failed to retrieve notifications' });
  }
});

// Unread count — used for the navbar bell badge.
router.get('/unread-count', authenticateToken, async (req, res) => {
  try {
    let count;
    if (req.user.role === 'CUSTOMER') {
      if (!req.customer) return res.json({ count: 0 });
      count = await prisma.notification.count({
        where: { customerId: req.customer.id, isRead: false }
      });
    } else {
      count = await prisma.notification.count({ where: { isRead: false } });
    }
    res.json({ count });
  } catch (error) {
    console.error('Unread notification count error:', error);
    res.status(500).json({ error: 'Failed to retrieve unread count' });
  }
});

// Mark a single notification as read.
router.patch('/:id/read', authenticateToken, async (req, res) => {
  try {
    const notification = await prisma.notification.findUnique({ where: { id: req.params.id } });
    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    // Customers may only mark their own notifications as read.
    if (req.user.role === 'CUSTOMER' && (!req.customer || notification.customerId !== req.customer.id)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const updated = await prisma.notification.update({
      where: { id: req.params.id },
      data: { isRead: true }
    });
    res.json(updated);
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Failed to update notification' });
  }
});

// Mark all (visible-to-this-user) notifications as read.
router.patch('/read-all', authenticateToken, async (req, res) => {
  try {
    if (req.user.role === 'CUSTOMER') {
      if (!req.customer) return res.json({ updated: 0 });
      const result = await prisma.notification.updateMany({
        where: { customerId: req.customer.id, isRead: false },
        data: { isRead: true }
      });
      return res.json({ updated: result.count });
    }
    const result = await prisma.notification.updateMany({
      where: { isRead: false },
      data: { isRead: true }
    });
    res.json({ updated: result.count });
  } catch (error) {
    console.error('Mark all notifications read error:', error);
    res.status(500).json({ error: 'Failed to update notifications' });
  }
});

module.exports = router;