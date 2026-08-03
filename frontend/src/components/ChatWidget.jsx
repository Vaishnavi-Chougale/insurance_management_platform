import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { MessageSquareCode, X, Send, Sparkles, AlertCircle, Bot } from 'lucide-react';

export default function ChatWidget() {
  const { user, token } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  // Load chat logs on open
  useEffect(() => {
    if (isOpen && user && user.role === 'CUSTOMER') {
      fetchChatLogs();
    }
  }, [isOpen, user]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  const fetchChatLogs = async () => {
    try {
      const response = await fetch('/api/chat', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        setMessages(data);
      }
    } catch (err) {
      console.error('Error fetching chat logs', err);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSend = async (textToSend) => {
    const query = textToSend || input;
    if (!query.trim()) return;

    if (!textToSend) setInput('');
    setIsLoading(true);

    // Optimistically add user message to list
    const tempUserMsg = {
      id: `temp-${Date.now()}`,
      message: query,
      response: '',
      createdAt: new Date().toISOString()
    };
    setMessages(prev => [...prev, tempUserMsg]);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ message: query })
      });

      if (response.ok) {
        const data = await response.json();
        // Replace temp msg with real saved log containing bot response
        setMessages(prev => prev.map(m => m.id === tempUserMsg.id ? data : m));
      } else {
        const errData = await response.json();
        setMessages(prev => prev.map(m => m.id === tempUserMsg.id ? {
          ...m,
          response: `⚠️ Error: ${errData.error || 'Failed to generate response'}`
        } : m));
      }
    } catch (err) {
      console.error('Chat error', err);
      setMessages(prev => prev.map(m => m.id === tempUserMsg.id ? {
        ...m,
        response: '⚠️ Network error: Could not reach the chatbot service.'
      } : m));
    } finally {
      setIsLoading(false);
    }
  };

  const quickPrompts = [
    "What is my claim status?",
    "When is my next premium due?",
    "What documents do I have uploaded?"
  ];

  // Only display chatbot widget for CUSTOMER roles
  if (!user || user.role !== 'CUSTOMER') {
    return null;
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {/* Chat Window */}
      {isOpen && (
        <div className="w-[380px] h-[500px] mb-4 glass-panel rounded-2xl flex flex-col shadow-2xl border border-slate-800 animate-in fade-in slide-in-from-bottom-5 duration-300">
          {/* Header */}
          <div className="p-4 bg-gradient-to-r from-blue-600/30 via-purple-600/30 to-slate-900 border-b border-slate-800 flex items-center justify-between rounded-t-2xl">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded-lg">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100 font-outfit flex items-center gap-1.5">
                  Claims Assistant <Sparkles className="w-3.5 h-3.5 text-blue-400 fill-blue-400" />
                </h3>
                <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  RAG Knowledge Base Connected
                </span>
              </div>
            </div>
            <button 
              onClick={() => setIsOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Messages Container */}
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
            <div className="text-xs text-slate-500 bg-slate-950/40 border border-slate-900 p-3 rounded-xl flex items-start gap-2 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
              <span>
                Hello! I am index-synced to your policy rules and active claims to answer contextually.
              </span>
            </div>

            {messages.map((msg, index) => (
              <div key={msg.id || index} className="flex flex-col gap-2.5">
                {/* Customer Message */}
                <div className="flex justify-end">
                  <div className="bg-blue-600/80 text-white text-xs px-3.5 py-2.5 rounded-2xl max-w-[85%] border border-blue-500/30 shadow-md">
                    {msg.message}
                  </div>
                </div>

                {/* Bot Response */}
                {msg.response && (
                  <div className="flex justify-start">
                    <div className="bg-slate-900/90 text-slate-100 text-xs px-3.5 py-2.5 rounded-2xl max-w-[85%] border border-slate-800/80 shadow-inner whitespace-pre-line leading-relaxed">
                      {msg.response}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-slate-900/90 text-slate-400 text-xs px-4 py-3 rounded-2xl border border-slate-800 flex items-center gap-2">
                  <span className="flex gap-1">
                    <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce"></span>
                    <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce [animation-delay:0.2s]"></span>
                    <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce [animation-delay:0.4s]"></span>
                  </span>
                  Scanning policy databases...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Actions */}
          {messages.length < 3 && !isLoading && (
            <div className="px-4 py-2 border-t border-slate-900/60 bg-slate-950/20 flex flex-wrap gap-1.5">
              {quickPrompts.map((p, i) => (
                <button
                  key={i}
                  onClick={() => handleSend(p)}
                  className="text-[10px] text-blue-400 bg-blue-500/5 hover:bg-blue-500/10 border border-blue-500/10 hover:border-blue-500/20 px-2 py-1 rounded-lg text-left transition-colors cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          )}

          {/* Input Form */}
          <form 
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-3 border-t border-slate-800/80 bg-slate-950/60 rounded-b-2xl flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about claims, premiums..."
              className="flex-1 glass-input text-xs px-3.5 py-2.5 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="p-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-colors disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="p-4 bg-gradient-to-tr from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white rounded-full shadow-2xl hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer border border-white/10 flex items-center justify-center glow-blue"
      >
        {isOpen ? <X className="w-6 h-6" /> : <MessageSquareCode className="w-6 h-6 animate-pulse" />}
      </button>
    </div>
  );
}