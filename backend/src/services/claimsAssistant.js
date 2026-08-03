const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

/**
 * Handles RAG-based context lookup and query parsing for the customer's chatbot.
 * @param {string} customerId - The authenticated customer's ID
 * @param {string} message - Customer's query text
 * @returns {Promise<string>} - Contextual response from chatbot
 */
async function generateChatbotResponse(customerId, message) {
  const query = message.toLowerCase();

  try {
    // 1. Retrieve all user context from the database (RAG Retrieval Step)
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        policies: {
          include: {
            payments: true,
            claims: true,
            documents: true
          }
        },
        claims: {
          include: {
            documents: true
          }
        }
      }
    });

    if (!customer) {
      return "I'm sorry, I couldn't find your customer profile. Please contact customer support.";
    }

    // 2. Synthesize Context / Search for matches
    const policies = customer.policies || [];
    const claims = customer.claims || [];

    // Helper functions for matching specific requests
    
    // Policy inquiry: "what is my policy", "how many policies", "my coverage"
    if (query.includes('policy') || query.includes('policies') || query.includes('coverage') || query.includes('limit')) {
      if (policies.length === 0) {
        return `Hello ${customer.name}, you do not currently have any active policies registered with us. Would you like to check our policy packages?`;
      }
      
      let reply = `Here are your registered policies, ${customer.name}:\n\n`;
      policies.forEach(p => {
        reply += `• **${p.type} Insurance** (${p.policyNumber}): Coverage up to ₹${p.coverageLimit.toLocaleString('en-IN')} with a monthly premium of ₹${p.premiumAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}. Status: **${p.status}** (Active until ${new Date(p.endDate).toLocaleDateString()}).\n`;
      });
      return reply + "\nLet me know if you want details about payments or claims associated with these.";
    }

    // Claims status inquiry: "claim status", "what is my claim", "clm-"
    if (query.includes('claim') || query.includes('clm-') || query.includes('accident') || query.includes('incident')) {
      if (claims.length === 0) {
        return `Hi ${customer.name}, we don't have any claims registered in our database for your account. If you recently had an incident, you can file a new claim via the "Claims" portal.`;
      }

      // Check if they are asking for a specific claim number e.g. CLM-89218
      const clmMatch = query.match(/clm-\d+/i);
      if (clmMatch) {
        const targetNumber = clmMatch[0].toUpperCase();
        const matchedClaim = claims.find(c => c.claimNumber === targetNumber);
        if (matchedClaim) {
          return `Here is the status for Claim **${matchedClaim.claimNumber}**:\n\n` +
                 `• **Description**: ${matchedClaim.description}\n` +
                 `• **Amount Requested**: ₹${matchedClaim.amountRequested.toLocaleString('en-IN')}\n` +
                 `• **Incident Date**: ${new Date(matchedClaim.incidentDate).toLocaleDateString()}\n` +
                 `• **Status**: **${matchedClaim.status}**\n` +
                 `• **Risk Review**: Evaluated as **${matchedClaim.riskScore < 35 ? 'Low Risk' : matchedClaim.riskScore < 70 ? 'Medium Risk' : 'High Risk'}** (Score: ${matchedClaim.riskScore}/100).\n\n` +
                 `If you need to submit additional invoices or details, please upload them directly on the claim detail page.`;
        }
      }

      // General claims summary
      let reply = `You have **${claims.length}** claim(s) filed on your account:\n\n`;
      claims.forEach(c => {
        reply += `• **Claim ${c.claimNumber}** (${c.description.substring(0, 40)}...): Requested ₹${c.amountRequested.toLocaleString('en-IN')} on ${new Date(c.incidentDate).toLocaleDateString()}. Status: **${c.status}**.\n`;
      });
      return reply + "\nTo get specific details, you can ask me: *'What is the status of claim CLM-XXXXX?'*";
    }

    // Premium payment / billing inquiry: "premium", "due", "pay", "owe", "billing"
if (
  query.includes('premium') ||
  query.includes('due') ||
  query.includes('pay') ||
  query.includes('owe') ||
  query.includes('money') ||
  query.includes('billing')
) {
  const allPayments = [];

  policies.forEach(policy => {
    (policy.payments || []).forEach(payment => {
      allPayments.push({
        policyNumber: policy.policyNumber,
        type: policy.type,
        amount:
          payment.amountPaid > 0
            ? payment.amountPaid
            : policy.premiumAmount,
        dueDate: payment.dueDate,
        status: payment.status
      });
    });
  });

  if (allPayments.length === 0) {
    return `We have no premium payment schedules registered for your active policies, ${customer.name}. Please contact support to set up your billing.`;
  }

  // Pending & Overdue only
  let unpaid = allPayments.filter(
    p => p.status === 'Pending' || p.status === 'Overdue'
  );

  if (unpaid.length === 0) {
    return `Great news, ${customer.name}! All your premium payments are fully up-to-date.`;
  }

  // Sort by date
  unpaid.sort(
    (a, b) => new Date(a.dueDate) - new Date(b.dueDate)
  );

  // Remove duplicates (compare by calendar day, not exact timestamp, so
  // near-identical rows created by a duplicate write still collapse into one)
  unpaid = unpaid.filter(
    (payment, index, self) =>
      index ===
      self.findIndex(
        p =>
          p.policyNumber === payment.policyNumber &&
          p.status === payment.status &&
          new Date(p.dueDate).toDateString() ===
            new Date(payment.dueDate).toDateString()
      )
  );

  let reply = `Here are your pending/overdue premium payments:\n\n`;

  unpaid.forEach((payment, index) => {
    reply += `${index + 1}. **${payment.type} Policy** (${payment.policyNumber})
   • Amount: ₹${payment.amount.toLocaleString('en-IN', {
     minimumFractionDigits: 2
   })}
   • Due Date: ${new Date(payment.dueDate).toLocaleDateString('en-GB')}
   • Status: ${
     payment.status === 'Overdue'
       ? '⚠️ OVERDUE'
       : '⏳ Pending'
   }

`;
  });

  reply +=
    "You can pay online using the billing panel on your dashboard.";

  return reply;
}

    // Documents upload/missing: "document", "upload", "file", "invoice", "receipt", "pdf", "photo"
    if (query.includes('document') || query.includes('file') || query.includes('upload') || query.includes('invoice') || query.includes('receipt') || query.includes('pdf')) {
      // Find what documents exist
      const documents = [];
      policies.forEach(p => {
        p.documents.forEach(d => documents.push({ name: d.fileName, type: 'Policy Doc' }));
      });
      claims.forEach(c => {
        c.documents.forEach(d => documents.push({ name: d.fileName, type: `Claim Doc (${c.claimNumber})` }));
      });

      let reply = ``;
      if (documents.length === 0) {
        reply += `You haven't uploaded any documents to your account yet.\n\n`;
      } else {
        reply += `Here are the documents we have on file for you:\n`;
        documents.forEach(d => {
          reply += `• **${d.name}** [Category: ${d.type}]\n`;
        });
        reply += `\n`;
      }

      // Add RAG advice on missing files for pending claims
      const pendingClaims = claims.filter(c => c.status === 'Pending' || c.status === 'UnderReview');
      if (pendingClaims.length > 0) {
        reply += `💡 **RAG Warning**: You have claims under review (${pendingClaims.map(c => c.claimNumber).join(', ')}). Please ensure you have uploaded the incident reports, receipts, or medical bills to avoid review delays.`;
      } else {
        reply += `You can upload new files directly when submitting a claim or renewing a policy.`;
      }
      return reply;
    }

    // Default Greeting / Help
    return `Hello ${customer.name}! I am your AI Claims Assistant. I have secure access to your policies, billing dates, and claims records.\n\n` +
           `Here are some examples of what you can ask me:\n` +
           `• *"What is the status of my active claims?"*\n` +
           `• *"When is my next premium due?"*\n` +
           `• *"What documents do I have uploaded?"*\n` +
           `• *"Show me my policy coverage details."*`;

  } catch (err) {
    console.error('[Chatbot Service Error]', err);
    return "I apologize, but I encountered an error while scanning your files. Please try again shortly or contact support.";
  }
}

module.exports = {
  generateChatbotResponse
};