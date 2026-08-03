const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken } = require('../middleware/auth');
const { generateChatbotResponse } = require('../services/claimsAssistant');

const router = express.Router();
const prisma = new PrismaClient();

// Send message to chatbot (RAG customer-scoped)
router.post('/', authenticateToken, async (req, res) => {
  const { message } = req.body;

  if (!message) {
    return res.status(400).json({ error: 'Message content is required' });
  }

  try {
    let customerId = '';
    
    if (req.user.role === 'CUSTOMER') {
      customerId = req.customer.id;
    } else {
      // For Admin/Agent testing, lookup their customer profile, or check if they passed customerId query
      const { testCustomerId } = req.body;
      if (testCustomerId) {
        customerId = testCustomerId;
      } else {
        // Fallback to their own profile if they have one
        const userCustomer = await prisma.customer.findUnique({
          where: { userId: req.user.id }
        });
        if (userCustomer) {
          customerId = userCustomer.id;
        } else {
          return res.status(400).json({ error: 'Admins/Agents must specify a "testCustomerId" to query the chatbot.' });
        }
      }
    }

    // Call local RAG chatbot service
    const botResponse = await generateChatbotResponse(customerId, message);

    // Save chat log
    const log = await prisma.chatLog.create({
      data: {
        customerId,
        message,
        response: botResponse
      }
    });

    res.status(201).json(log);

  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ error: 'Claims Assistant encountered an error answering your message' });
  }
});

// Fetch chatbot conversation history for the customer
router.get('/', authenticateToken, async (req, res) => {
  try {
    let customerId = '';
    
    if (req.user.role === 'CUSTOMER') {
      customerId = req.customer.id;
    } else {
      const { testCustomerId } = req.query;
      if (testCustomerId) {
        customerId = testCustomerId;
      } else {
        const userCustomer = await prisma.customer.findUnique({
          where: { userId: req.user.id }
        });
        if (userCustomer) {
          customerId = userCustomer.id;
        } else {
          return res.json([]); // Return empty for admins/agents with no customer profile
        }
      }
    }

    const chatLogs = await prisma.chatLog.findMany({
      where: { customerId },
      orderBy: { createdAt: 'asc' }
    });

    res.json(chatLogs);
  } catch (error) {
    console.error('Fetch chat log error:', error);
    res.status(500).json({ error: 'Failed to retrieve chatbot logs' });
  }
});

module.exports = router;
