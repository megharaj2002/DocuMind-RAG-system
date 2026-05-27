import React from 'react';
import { X, ShieldAlert, Sparkles, FileText, CheckCircle } from 'lucide-react';

export default function CitationPanel({ activeCitation, onClose }) {
  if (!activeCitation) {
    return (
      <aside className="w-80 border-l border-[rgba(255,255,255,0.06)] bg-[rgba(10,14,23,0.3)] flex flex-col h-full items-center justify-center p-6 text-center text-gray-500" style={{ borderLeft: '1px solid rgba(255,255,255,0.06)', minWidth: '320px' }}>
        <div className="w-12 h-12 rounded-full bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.06)] flex items-center justify-center mb-3" style={{ borderRadius: '50%', width: '48px', height: '48px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ShieldAlert className="w-5 h-5 opacity-40 text-gray-400" size={20} />
        </div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 font-display mb-1">Evidence Inspector</h3>
        <p className="text-[11px] leading-relaxed max-w-[220px]">
          Click any citation badge in a response bubble to verify verbatim source text snippets and similarity scores.
        </p>
      </aside>
    );
  }

  // Similarity percentage presentation
  const scorePercent = Math.round(activeCitation.score * 100);
  
  return (
    <aside className="w-80 border-l border-[rgba(255,255,255,0.06)] bg-[rgba(10,14,23,0.55)] flex flex-col h-full overflow-hidden animate-fade-in" style={{ borderLeft: '1px solid rgba(255,255,255,0.06)', minWidth: '320px', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div className="p-6 border-b border-[rgba(255,255,255,0.06)] flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-200 font-display flex items-center gap-1.5">
          <Sparkles size={14} className="text-purple-400" />
          Evidence Inspector
        </h3>
        <button 
          onClick={onClose}
          className="p-1 rounded-md hover:bg-gray-800 text-gray-500 hover:text-gray-300 transition-colors cursor-pointer"
          style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <X size={16} />
        </button>
      </div>

      {/* Info Content */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Source metadata card */}
        <div className="glass-card p-4 space-y-3" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)', borderRadius: '12px', padding: '16px' }}>
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-purple-500/10 flex items-center justify-center shrink-0" style={{ background: 'rgba(124, 58, 237, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', borderRadius: '8px' }}>
              <FileText className="w-4.5 h-4.5 text-purple-400" size={18} />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-semibold text-gray-500 tracking-wider">Source Document</span>
              <h4 className="text-xs font-medium text-gray-200 truncate pr-2 mt-0.5" title={activeCitation.document_name}>
                {activeCitation.document_name}
              </h4>
            </div>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid rgba(255,255,255,0.04)', margin: '12px 0' }} />

          <div className="flex justify-between text-xs">
            <div>
              <span className="text-[10px] text-gray-500 block">Page Reference</span>
              <span className="font-semibold text-gray-300 mt-0.5 block">Page {activeCitation.page_number}</span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-gray-500 block">Cosine Match</span>
              <span className="font-semibold text-cyan-400 mt-0.5 block">{scorePercent}% Similarity</span>
            </div>
          </div>
        </div>

        {/* Verbatim Highlight snippet */}
        <div className="space-y-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 font-display flex items-center gap-1">
            <CheckCircle size={12} className="text-emerald-400" />
            Verbatim Evidence Snippet
          </span>
          <div 
            className="p-4 rounded-xl border border-purple-500/20 bg-purple-500/5 text-purple-200 leading-relaxed font-sans text-[12.5px] italic shadow-lg shadow-purple-500/5"
            style={{
              background: 'rgba(124, 58, 237, 0.03)',
              border: '1px solid rgba(124, 58, 237, 0.15)',
              borderRadius: '12px',
              padding: '16px',
              boxShadow: 'inset 0 1px 0 0 rgba(255,255,255,0.01)'
            }}
          >
            "{activeCitation.exact_snippet}"
          </div>
        </div>

        {/* Audit status badge */}
        <div className="p-3.5 rounded-lg bg-[rgba(6,182,212,0.05)] border border-[rgba(6,182,212,0.15)] text-[11px] text-cyan-400 leading-normal" style={{ borderRadius: '8px', border: '1px solid rgba(6, 182, 212, 0.15)', background: 'rgba(6, 182, 212, 0.02)' }}>
          <strong>Vector Audit:</strong> This block of text was extracted verbatim from the loaded file and verified against vector cosine similarity metrics.
        </div>
      </div>
    </aside>
  );
}
