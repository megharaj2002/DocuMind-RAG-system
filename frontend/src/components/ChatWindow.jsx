import React, { useState, useEffect, useRef } from 'react';
import { Send, Cpu, User, CheckCircle2, ShieldAlert, Sparkles } from 'lucide-react';

const SUGGESTED_PROMPTS = [
  "What is the overall goal of the Software Services Agreement?",
  "What are the payment terms and schedule of deliverables?",
  "Is there a limitation of liability clause? Explain it.",
  "Are there specific rules about intellectual property rights?"
];

export default function ChatWindow({ chatHistory, onSendQuery, isPending, onCitationClick }) {
  const [query, setQuery] = useState('');
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isPending]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (query.trim() && !isPending) {
      onSendQuery(query.trim());
      setQuery('');
    }
  };

  const handlePromptClick = (promptText) => {
    if (!isPending) {
      onSendQuery(promptText);
    }
  };

  // Helper to color confidence scores dynamically
  const getConfidenceStyle = (score) => {
    if (score >= 80) return { color: '#10b981', border: 'rgba(16, 185, 129, 0.25)', bg: 'rgba(16, 185, 129, 0.08)' };
    if (score >= 50) return { color: '#f59e0b', border: 'rgba(245, 158, 11, 0.25)', bg: 'rgba(245, 158, 11, 0.08)' };
    return { color: '#f43f5e', border: 'rgba(244, 63, 94, 0.25)', bg: 'rgba(244, 63, 94, 0.08)' };
  };

  return (
    <main className="flex-1 flex flex-col bg-[rgba(10,14,23,0.2)] h-full overflow-hidden">
      {/* Scrollable Message History Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {chatHistory.length === 0 ? (
          /* Empty Chat Splash */
          <div className="h-full flex flex-col items-center justify-center max-w-xl mx-auto text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500/10 to-blue-500/10 border border-purple-500/20 flex items-center justify-center animate-pulse shadow-xl shadow-purple-500/5" style={{ borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '64px', height: '64px' }}>
              <Cpu className="w-8 h-8 text-purple-400" size={32} />
            </div>
            
            <div className="space-y-2">
              <h2 className="font-display font-bold text-2xl text-white tracking-wide">
                Ask your Knowledge Base
              </h2>
              <p className="text-sm text-gray-400 max-w-md mx-auto leading-relaxed">
                Provide document references in the sidebar, then ask questions. DocuMind will parse the semantic context, fetch vector records, and draft cited answers.
              </p>
            </div>

            {/* Quick Prompts */}
            <div className="w-full space-y-2.5 pt-4">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-gray-500 block font-display">Suggested Prompts</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SUGGESTED_PROMPTS.map((promptText) => (
                  <button
                    key={promptText}
                    onClick={() => handlePromptClick(promptText)}
                    className="glass-card text-left p-3.5 text-xs text-gray-300 hover:text-white transition-all cursor-pointer"
                    style={{
                      background: 'rgba(255,255,255,0.01)',
                      border: '1px solid rgba(255,255,255,0.04)',
                      borderRadius: '10px',
                      padding: '14px',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    {promptText}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Chat Stream */
          <div className="max-w-3xl mx-auto space-y-6">
            {chatHistory.map((chat, idx) => (
              <div 
                key={idx} 
                className={`flex gap-4 animate-fade-in ${chat.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {/* Assistant Avatar */}
                {chat.role === 'assistant' && (
                  <div className="w-9 h-9 rounded-xl bg-purple-600/10 border border-purple-500/20 flex items-center justify-center shrink-0 shadow-md shadow-purple-500/5" style={{ borderRadius: '10px', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Cpu className="w-4.5 h-4.5 text-purple-400" size={18} />
                  </div>
                )}

                {/* Message Bubble Container */}
                <div 
                  className={`max-w-2xl p-4.5 rounded-2xl ${
                    chat.role === 'user' 
                      ? 'bg-purple-600 border border-purple-500 text-white rounded-tr-none' 
                      : 'glass-panel text-gray-200 rounded-tl-none'
                  }`}
                  style={{
                    borderRadius: '16px',
                    borderTopRightRadius: chat.role === 'user' ? '0' : '16px',
                    borderTopLeftRadius: chat.role === 'assistant' ? '0' : '16px',
                    background: chat.role === 'user' ? 'var(--gradient-accent)' : 'var(--card-bg)',
                    border: chat.role === 'user' ? 'none' : '1px solid var(--card-border)',
                    padding: '18px',
                    boxShadow: '0 4px 15px rgba(0,0,0,0.15)'
                  }}
                >
                  <p className="text-xs.5 leading-relaxed font-sans whitespace-pre-wrap">{chat.content}</p>

                  {/* Citation Drawer & Score for Assistant */}
                  {chat.role === 'assistant' && chat.citations && chat.citations.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-[rgba(255,255,255,0.06)] space-y-3" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                      
                      {/* Metric & Status Block */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5">
                          {chat.has_sufficient_information ? (
                            <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 flex items-center gap-1">
                              <CheckCircle2 size={10} /> Grounded Answer
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20 flex items-center gap-1">
                              <ShieldAlert size={10} /> Missing Information
                            </span>
                          )}
                          
                          {/* Radial-like visual score meter */}
                          {chat.confidence_score !== undefined && (
                            <div 
                              className="text-[10px] font-semibold px-2 py-0.5 rounded border"
                              style={{
                                color: getConfidenceStyle(chat.confidence_score).color,
                                borderColor: getConfidenceStyle(chat.confidence_score).border,
                                backgroundColor: getConfidenceStyle(chat.confidence_score).bg
                              }}
                            >
                              Confidence: {chat.confidence_score}%
                            </div>
                          )}
                        </div>

                        {/* Clickable Citations */}
                        <div className="flex flex-wrap gap-1.5">
                          <span className="text-[10px] text-gray-500 mr-1 mt-0.5 uppercase tracking-wider font-semibold font-display">Citations:</span>
                          {chat.citations.map((cite, cIdx) => (
                            <button
                              key={cIdx}
                              onClick={() => onCitationClick(cite)}
                              className="citation-badge"
                            >
                              {cite.document_name} [p.{cite.page_number}]
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* User Avatar */}
                {chat.role === 'user' && (
                  <div className="w-9 h-9 rounded-xl bg-purple-600/10 border border-purple-500/20 flex items-center justify-center shrink-0 shadow-md shadow-purple-500/5" style={{ borderRadius: '10px', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <User className="w-4.5 h-4.5 text-purple-400" size={18} />
                  </div>
                )}
              </div>
            ))}

            {/* Typing Loader */}
            {isPending && (
              <div className="flex gap-4 items-start justify-start animate-fade-in">
                <div className="w-9 h-9 rounded-xl bg-purple-600/10 border border-purple-500/20 flex items-center justify-center shrink-0 shadow-md shadow-purple-500/5" style={{ borderRadius: '10px', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Cpu className="w-4.5 h-4.5 text-purple-400 animate-pulse" size={18} />
                </div>
                <div 
                  className="glass-panel p-4 rounded-2xl rounded-tl-none text-gray-400 flex items-center gap-2"
                  style={{
                    borderRadius: '16px',
                    borderTopLeftRadius: '0',
                    background: 'var(--card-bg)',
                    border: '1px solid var(--card-border)',
                    padding: '14px 20px'
                  }}
                >
                  <span className="text-xs">DocuMind is thinking</span>
                  <div className="typing-dots">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input Message Area */}
      <div className="p-6 border-t border-[rgba(255,255,255,0.06)] bg-[rgba(10,14,23,0.4)]" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="max-w-3xl mx-auto">
          <form onSubmit={handleSubmit} className="relative flex items-center">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask anything about your ingested files..."
              disabled={isPending}
              className="w-full bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.08)] rounded-xl py-4 pl-4 pr-16 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500/30 transition-all font-sans"
              style={{
                background: 'rgba(255,255,255,0.015)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '12px',
                padding: '16px 64px 16px 18px',
                color: 'white',
                outline: 'none',
                transition: 'all 0.3s ease'
              }}
            />
            <button
              type="submit"
              disabled={!query.trim() || isPending}
              className="absolute right-3.5 p-2 rounded-lg btn-glow disabled:opacity-30 disabled:pointer-events-none cursor-pointer flex items-center justify-center"
              style={{
                width: '38px',
                height: '38px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0',
                cursor: 'pointer',
                borderRadius: '8px'
              }}
            >
              <Send size={15} />
            </button>
          </form>
          <div className="text-[10px] text-gray-500 text-center mt-2.5 font-display uppercase tracking-wide">
            Powered by vector embeddings (text-embedding-3-small) & GPT-4o-Mini
          </div>
        </div>
      </div>
    </main>
  );
}
