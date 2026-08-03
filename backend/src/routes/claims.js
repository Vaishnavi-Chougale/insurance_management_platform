const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { extractDocumentFields } = require('../services/ocrExtraction');
const { calculateClaimRisk } = require('../services/riskScoring');

const router = express.Router();
const prisma = new PrismaClient();

// Shared ownership check: CUSTOMER can only touch their own claim; AGENT can
// only touch claims belonging to customers assigned to them; ADMIN can touch any.
async function canAccessClaim(req, claim) {
  if (req.user.role === 'CUSTOMER') {
    return claim.customerId === req.customer.id;
  }
  if (req.user.role === 'AGENT') {
    const customer = await prisma.customer.findUnique({ where: { id: claim.customerId } });
    return !!customer && customer.agentId === req.user.id;
  }
  return true; // ADMIN
}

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

// 1. OCR Prefill Endpoint: Upload file and run OCR extraction to return fields for form pre-filling
router.post('/ocr-prefill', authenticateToken, upload.single('document'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded for OCR' });
  }

  try {
    const filePath = req.file.path;
    const extractedData = await extractDocumentFields(filePath);

    res.json({
      message: 'OCR document extraction complete',
      tempFilePath: filePath, // Retain file path to link during final claim submission
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      extractedData
    });
  } catch (error) {
    console.error('[Prefill OCR Error]', error);
    res.status(500).json({ error: 'OCR Extraction service failed' });
  }
});

// 2. Submit Claim: Save final claim details, run fraud risk scoring, link files
router.post('/', authenticateToken, upload.single('document'), async (req, res) => {
  const { 
    policyId, 
    description, 
    amountRequested, 
    incidentDate,
    tempFilePath, // Provided if OCR prefill was used first
    ocrDataString // Stringified OCR details from prefill
  } = req.body;

  if (!policyId || !amountRequested || !incidentDate) {
    return res.status(400).json({ error: 'Missing core claim submission fields' });
  }

  try {
    const policy = await prisma.policy.findUnique({
      where: { id: policyId }
    });

    if (!policy) {
      return res.status(404).json({ error: 'Associated policy not found' });
    }

    if (req.user.role === 'CUSTOMER') {
      if (!req.customer) {
        return res.status(403).json({ error: 'Customer profile not found. Contact support.' });
      }
      if (policy.customerId !== req.customer.id) {
        return res.status(403).json({ error: 'You do not have access to this policy.' });
      }
    }

    if (policy.status !== 'Active') {
      return res.status(400).json({
        error: `This policy is not eligible for claims (status: ${policy.status}).`
      });
    }

    if (new Date(policy.endDate) < new Date()) {
      return res.status(400).json({ error: 'This policy has expired and is not eligible for claims.' });
    }

    const customerId = req.user.role === 'CUSTOMER' ? req.customer.id : policy.customerId;

    let finalFilePath = tempFilePath || '';
    let fileName = 'Supporting Document';
    let fileType = 'application/octet-stream';
    let ocrExtracted = {};

    // Check if user uploaded a file in this request, or passed a prefilled temp file
    if (req.file) {
      finalFilePath = req.file.path;
      fileName = req.file.originalname;
      fileType = req.file.mimetype;
      // Perform OCR immediately
      ocrExtracted = await extractDocumentFields(finalFilePath);
    } else if (tempFilePath && fs.existsSync(tempFilePath)) {
      finalFilePath = tempFilePath;
      fileName = path.basename(tempFilePath);
      fileType = fileName.endsWith('.pdf') ? 'application/pdf' : 'image/png';
      
      if (ocrDataString) {
        try {
          ocrExtracted = JSON.parse(ocrDataString);
        } catch (e) {
          ocrExtracted = {};
        }
      }
    }

    // Prepare Claim Details for Risk Scorer
    const claimDetails = {
      amountRequested: parseFloat(amountRequested),
      incidentDate: new Date(incidentDate),
      policyId,
      customerId
    };

    // Calculate AI risk scoring, with fallback fail-safes so a risk assessor crash doesn't block the claim creation flow
    let riskAnalysis;
    try {
      riskAnalysis = await calculateClaimRisk(claimDetails, ocrExtracted || {});
    } catch (err) {
      console.error('[calculateClaimRisk Failed] Using fallback defaults:', err);
      riskAnalysis = {
        score: 5.0,
        badge: 'Medium',
        factors: ['Unable to fully assess risk']
      };
    }

    // Create unique Claim Number
    const randomSuffix = Math.floor(10000 + Math.random() * 90000);
    const claimNumber = `CLM-${randomSuffix}`;

    // Database transaction: Create Claim and Document records
    const claim = await prisma.$transaction(async (tx) => {
      const newClaim = await tx.claim.create({
        data: {
          policyId,
          customerId,
          claimNumber,
          description: description || '',
          amountRequested: parseFloat(amountRequested),
          incidentDate: new Date(incidentDate),
          status: 'Pending',
          riskScore: riskAnalysis.score,
          riskBadge: riskAnalysis.badge,
          riskFactors: JSON.stringify(riskAnalysis.factors),
          ocrExtractedData: JSON.stringify(ocrExtracted)
        }
      });

      if (finalFilePath) {
        // Construct relative URL filepath for client downloads
        const relativePath = path.relative(path.join(__dirname, '../../'), finalFilePath).replace(/\\/g, '/');
        
        await tx.document.create({
          data: {
            claimId: newClaim.id,
            customerId,
            fileName,
            filePath: relativePath,
            fileType
          }
        });
      }

      return newClaim;
    });

    res.status(201).json({
      message: 'Claim submitted successfully',
      claim: {
        ...claim,
        riskFactors: riskAnalysis.factors,
        ocrExtractedData: ocrExtracted
      }
    });

  } catch (error) {
    console.error('[Submit Claim Error]', error);
    res.status(500).json({ error: 'Failed to process claim submission' });
  }
});

// 3. List claims:
//  - CUSTOMER: only their own
//  - AGENT: only claims from customers assigned to them
//  - ADMIN: everything
router.get('/', authenticateToken, async (req, res) => {
  try {
    let claims;
    if (req.user.role === 'CUSTOMER') {
      claims = await prisma.claim.findMany({
        where: { customerId: req.customer.id },
        include: { policy: true, documents: true },
        orderBy: { createdAt: 'desc' }
      });
    } else if (req.user.role === 'AGENT') {
      claims = await prisma.claim.findMany({
        where: { customer: { agentId: req.user.id } },
        include: { policy: true, customer: true, documents: true },
        orderBy: { createdAt: 'desc' }
      });
    } else {
      claims = await prisma.claim.findMany({
        include: { policy: true, customer: true, documents: true },
        orderBy: { createdAt: 'desc' }
      });
    }

    // Parse riskFactors and ocrExtractedData JSON strings
    const parsedClaims = claims.map(c => ({
      ...c,
      riskFactors: JSON.parse(c.riskFactors || '[]'),
      ocrExtractedData: JSON.parse(c.ocrExtractedData || '{}')
    }));

    res.json(parsedClaims);
  } catch (error) {
    console.error('List claims error:', error);
    res.status(500).json({ error: 'Failed to fetch claims' });
  }
});

// 4. View claim details
router.get('/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const claim = await prisma.claim.findUnique({
      where: { id },
      include: { policy: true, customer: true, documents: true }
    });

    if (!claim) {
      return res.status(404).json({ error: 'Claim not found' });
    }

    if (!(await canAccessClaim(req, claim))) {
      return res.status(403).json({ error: 'Access Denied: Cannot view other claims' });
    }

    const response = {
      ...claim,
      riskFactors: JSON.parse(claim.riskFactors || '[]'),
      ocrExtractedData: JSON.parse(claim.ocrExtractedData || '{}')
    };

    res.json(response);
  } catch (error) {
    console.error('Get claim details error:', error);
    res.status(500).json({ error: 'Failed to fetch claim details' });
  }
});

// 5. Update claim status (Approve/Reject)
router.put('/:id/status', authenticateToken, authorizeRoles('ADMIN', 'AGENT'), async (req, res) => {
  const { id } = req.params;
  const { status } = req.body; // "Approved" or "Rejected" or "UnderReview"

  if (!status || !['Approved', 'Rejected', 'UnderReview'].includes(status)) {
    return res.status(400).json({ error: 'Invalid claim status' });
  }

  try {
    const claim = await prisma.claim.findUnique({ where: { id } });
    if (!claim) {
      return res.status(404).json({ error: 'Claim not found' });
    }

    if (!(await canAccessClaim(req, claim))) {
      return res.status(403).json({ error: 'Access Denied: Cannot update claims outside your assigned clients' });
    }

    const updated = await prisma.claim.update({
      where: { id },
      data: { status }
    });

    res.json({
      message: `Claim status successfully updated to ${status}`,
      claim: updated
    });
  } catch (error) {
    console.error('Update claim status error:', error);
    res.status(500).json({ error: 'Failed to update claim status' });
  }
});

module.exports = router;
