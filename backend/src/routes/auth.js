const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is not set. Add it to your .env file before starting the server.');
}

// Public register endpoint — CUSTOMER accounts only.
// SECURITY: role is never taken from the request body here. Previously a caller
// could POST { role: "ADMIN" } and grant themselves admin/agent access. Staff
// accounts (ADMIN/AGENT) can now only be created by an existing admin via
// POST /api/auth/create-staff below.
router.post('/register', async (req, res) => {
  const { email, password, name, phone, address } = req.body;

  if (!email || !password || !name) {
    return res.status(400).json({ error: 'Email, password, and name are required' });
  }

  const assignedRole = 'CUSTOMER';

  try {
    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email }
    });

    if (existingUser) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create User and Customer profile (if CUSTOMER)
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          role: assignedRole,
        }
      });

      let customer = null;
      // All CUSTOMER roles, and by default all users can have a Customer profile for convenience
      if (assignedRole === 'CUSTOMER' || assignedRole === 'AGENT' || assignedRole === 'ADMIN') {
        customer = await tx.customer.create({
          data: {
            userId: user.id,
            name,
            phone: phone || '',
            address: address || '',
            profileImage: ''
          }
        });
      }

      return { user, customer };
    });

    // Generate JWT
    const token = jwt.sign(
      { userId: result.user.id, email: result.user.email, role: result.user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: result.user.id,
        email: result.user.email,
        role: result.user.role,
        customer: result.customer
      }
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server registration failure' });
  }
});

// Create a staff account (ADMIN or AGENT) — ADMIN only.
// This is the sole way to create non-CUSTOMER accounts after the register
// endpoint was locked down above.
router.post('/create-staff', authenticateToken, authorizeRoles('ADMIN'), async (req, res) => {
  const { email, password, role, name, phone, address } = req.body;

  if (!email || !password || !name) {
    return res.status(400).json({ error: 'Email, password, and name are required' });
  }

  const requestedRole = (role || '').toUpperCase();
  if (!['ADMIN', 'AGENT'].includes(requestedRole)) {
    return res.status(400).json({ error: "Role must be 'ADMIN' or 'AGENT'" });
  }

  try {
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'User with this email already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email, passwordHash, role: requestedRole }
      });

      const customer = await tx.customer.create({
        data: {
          userId: user.id,
          name,
          phone: phone || '',
          address: address || '',
          profileImage: ''
        }
      });

      return { user, customer };
    });

    res.status(201).json({
      message: `${requestedRole} account created successfully`,
      user: {
        id: result.user.id,
        email: result.user.email,
        role: result.user.role,
        customer: result.customer
      }
    });

  } catch (error) {
    console.error('Staff creation error:', error);
    res.status(500).json({ error: 'Internal server staff creation failure' });
  }
});

// Login endpoint
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      include: { customer: true }
    });

    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        customer: user.customer
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server login failure' });
  }
});

// Get current user details
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        role: true,
        customer: true
      }
    });
    res.json({ user });
  } catch (error) {
    console.error('Get me error:', error);
    res.status(500).json({ error: 'Internal server details retrieval failure' });
  }
});

module.exports = router;