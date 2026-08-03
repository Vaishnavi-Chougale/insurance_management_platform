const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// No hardcoded fallback: a guessable default secret checked into source
// control means anyone who has ever seen this repo can forge valid tokens for
// ANY user (including ADMIN), even after you change the real secret in .env
// on your machine. If it's missing, the server should refuse to boot.
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is not set. Add it to your .env file before starting the server.');
}

async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, email: true, role: true }
    });

    if (!user) {
      return res.status(403).json({ error: 'User not found or deleted' });
    }

    req.user = user;

    // If the user is a CUSTOMER, fetch and append customer information
    if (user.role === 'CUSTOMER') {
      const customer = await prisma.customer.findUnique({
        where: { userId: user.id }
      });
      if (customer) {
        req.customer = customer;
      }
    }

    next();
  } catch (error) {
    console.error('JWT Verification Error:', error);
    return res.status(403).json({ error: 'Invalid or expired token' });
  }
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: `Forbidden: Requires role: ${allowedRoles.join(' or ')}` });
    }
    next();
  };
}

module.exports = {
  authenticateToken,
  authorizeRoles
};
