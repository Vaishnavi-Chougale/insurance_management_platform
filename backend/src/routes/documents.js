const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Configure Multer storage
const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ storage });

// 1. List all documents (filtered by customer id for CUSTOMER role)
router.get('/', authenticateToken, async (req, res) => {
  try {
    let docs;
    if (req.user.role === 'CUSTOMER') {
      docs = await prisma.document.findMany({
        where: { customerId: req.customer.id },
        include: { policy: true, claim: true },
        orderBy: { uploadedAt: 'desc' }
      });
    } else {
      docs = await prisma.document.findMany({
        include: { customer: true, policy: true, claim: true },
        orderBy: { uploadedAt: 'desc' }
      });
    }
    res.json(docs);
  } catch (error) {
    console.error('List documents error:', error);
    res.status(500).json({ error: 'Failed to retrieve documents' });
  }
});

// 2. Upload general identity or policy document
router.post('/upload', authenticateToken, upload.single('document'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const { customerId, policyId, fileType } = req.body; 

  try {
    let targetCustomerId = req.user.role === 'CUSTOMER' ? req.customer.id : customerId;

    if (!targetCustomerId) {
      return res.status(400).json({ error: 'Target customer ID is required' });
    }

    // Double check target customer exists
    const customerExists = await prisma.customer.findUnique({
      where: { id: targetCustomerId }
    });
    if (!customerExists) {
      return res.status(404).json({ error: 'Associated customer profile not found' });
    }

    if (policyId) {
      const policyExists = await prisma.policy.findUnique({
        where: { id: policyId }
      });
      if (!policyExists) {
        return res.status(404).json({ error: 'Associated policy not found' });
      }
    }

    const relativePath = path.relative(path.join(__dirname, '../../'), req.file.path).replace(/\\/g, '/');

    const newDoc = await prisma.document.create({
      data: {
        customerId: targetCustomerId,
        policyId: policyId || null,
        fileName: req.file.originalname,
        filePath: relativePath,
        fileType: fileType || req.file.mimetype
      }
    });

    res.status(201).json({
      message: 'Document uploaded and registered successfully',
      document: newDoc
    });
  } catch (error) {
    console.error('Upload document metadata error:', error);
    res.status(500).json({ error: 'Failed to save document metadata' });
  }
});

// 3. Download a document by id — sets proper headers so the browser downloads
// it with its original filename, and enforces the same ownership rule as the
// list endpoint (customers can only download their own documents).
router.get('/:id/download', authenticateToken, async (req, res) => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    if (req.user.role === 'CUSTOMER' && (!req.customer || doc.customerId !== req.customer.id)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const absolutePath = path.join(__dirname, '../../', doc.filePath);
    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ error: 'File missing from storage' });
    }

    res.download(absolutePath, doc.fileName, (err) => {
      if (err) {
        console.error('Document download stream error:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to download document' });
        }
      }
    });
  } catch (error) {
    console.error('Download document error:', error);
    res.status(500).json({ error: 'Failed to retrieve document' });
  }
});

module.exports = router;