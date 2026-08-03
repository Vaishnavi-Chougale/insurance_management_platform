const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

/**
 * Calculates a claim's fraud and risk score based on policy rules, history, and OCR data.
 * @param {Object} claimData - Input claim data (amount, incidentDate, policyId, customerId)
 * @param {Object} ocrData - Data extracted from the document (policyNumber, amount, name)
 * @returns {Promise<{score: number, badge: string, factors: string[]}>}
 */
async function calculateClaimRisk(claimData, ocrData) {
  try {
    const { amountRequested, incidentDate, policyId, customerId } = claimData;
    const factors = [];

    // 1. Fetch Policy details
    const policy = await prisma.policy.findUnique({
      where: { id: policyId }
    });

    if (!policy) {
      throw new Error('Policy not found');
    }

    // Fetch the customer's claim history (count of previous claims for this customerId, and how many were flagged high-risk before)
    const totalClaims = await prisma.claim.count({
      where: { customerId }
    });

    const highRiskClaimsCount = await prisma.claim.count({
      where: {
        customerId,
        riskScore: { lt: 4.0 } // under the new system, score < 4 represents High risk
      }
    });

    // 2. Add risk factors to the factors array based on rules:

    // Rule A: If amountRequested > 80% of policy's coverage limit
    const limitThreshold = policy.coverageLimit * 0.8;
    if (amountRequested > limitThreshold) {
      factors.push("High claim amount relative to policy coverage");
    }

    // Rule B: If incidentDate is within 30 days of policy start_date
    const policyStart = new Date(policy.startDate);
    const incident = new Date(incidentDate);
    const diffTime = Math.abs(incident - policyStart);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays <= 30) {
      factors.push("Claim filed soon after policy start date");
    }

    // Rule C: If this customer has more than 2 prior claims in the last 12 months
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    const pastClaimsCount = await prisma.claim.count({
      where: {
        customerId,
        createdAt: {
          gte: oneYearAgo
        }
      }
    });
    if (pastClaimsCount > 2) {
      factors.push("Frequent claims from this customer");
    }

    // Rule D: If ocrData.amount doesn't match claimData.amountRequested (mismatch)
    if (ocrData && ocrData.amount) {
      const ocrAmt = parseFloat(ocrData.amount);
      const claimAmt = parseFloat(amountRequested);
      if (!isNaN(ocrAmt) && Math.abs(ocrAmt - claimAmt) > 1.0) {
        factors.push("OCR-extracted amount does not match submitted claim amount");
      }
    }

    // 3. Adjust score based on how many factors are triggered (start at 10, subtract points per factor, keep between 0-10)
    // We subtract 2.5 points per triggered factor (scaling 4 factors to a minimum score of 0)
    let score = 10.0 - (factors.length * 2.5);
    score = Math.max(0, Math.min(10, score));

    // 4. Determine badge: score >= 7 = "Low", 4-6.9 = "Medium", below 4 = "High"
    let badge = "High";
    if (score >= 7.0) {
      badge = "Low";
    } else if (score >= 4.0) {
      badge = "Medium";
    }

    return {
      score: parseFloat(score.toFixed(1)),
      badge,
      factors: factors.length > 0 ? factors : ["No anomalous indicators identified. Standard risk profile."]
    };

  } catch (err) {
    console.error('[Risk Scoring Error]', err);
    return {
      score: 5,
      badge: "Medium",
      factors: ["Unable to fully assess risk"]
    };
  }
}

module.exports = {
  calculateClaimRisk
};
