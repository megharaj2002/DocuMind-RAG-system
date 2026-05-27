import React, { useState, useRef } from 'react';
import { UploadCloud, FileText, Trash2, Loader2, Sparkles, BookOpen, AlertCircle } from 'lucide-react';

export default function Sidebar({ documents, isLoadingDocs, isUploading, onUpload, onDelete, uploadError }) {
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      onUpload(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      onUpload(Array.from(e.target.files));
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current.click();
  };

  return (
    <aside className="w-80 border-r border-[rgba(255,255,255,0.06)] bg-[rgba(10,14,23,0.5)] flex flex-col h-full overflow-hidden" style={{ minWidth: '320px', borderRight: '1px solid rgba(255,255,255,0.06)' }}>
      {/* Header Brand */}
      <div className="p-6 border-b border-[rgba(255,255,255,0.06)] flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center shadow-lg shadow-purple-500/20" style={{ background: 'var(--gradient-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '12px', width: '40px', height: '40px' }}>
          <Sparkles className="w-5 h-5 text-white" size={20} />
        </div>
        <div>
          <h1 className="font-display font-bold text-lg leading-tight tracking-wide text-white">DocuMind RAG</h1>
          <p className="text-[10px] text-cyan-400 font-semibold uppercase tracking-widest">Enterprise Q&A</p>
        </div>
      </div>

      {/* Upload Zone */}
      <div className="p-6 border-b border-[rgba(255,255,255,0.06)] flex flex-col gap-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400 font-display">Ingest Documents</h2>
        
        <div 
          className={`dropzone p-6 ${dragActive ? 'active' : ''}`}
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          onClick={triggerFileInput}
          style={{
            border: '2px dashed rgba(255, 255, 255, 0.1)',
            borderRadius: '12px',
            padding: '24px',
            textAlign: 'center',
            cursor: 'pointer',
            background: dragActive ? 'rgba(124, 58, 237, 0.05)' : 'rgba(255,255,255,0.01)',
            borderColor: dragActive ? 'var(--accent-purple)' : 'rgba(255,255,255,0.1)',
            transition: 'all 0.3s ease'
          }}
        >
          <input 
            ref={fileInputRef}
            type="file" 
            multiple 
            accept=".pdf,.docx,.txt,.md"
            className="hidden" 
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />
          {isUploading ? (
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 text-purple-500 animate-spin" size={32} style={{ animation: 'spin 1s linear infinite' }} />
              <p className="text-sm font-medium text-purple-300">Processing & Vectorizing...</p>
              <p className="text-[10px] text-gray-400">Parsing structure, chunks & embeddings</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <UploadCloud className="w-8 h-8 text-gray-400 hover:text-purple-400 transition-colors" size={32} />
              <p className="text-sm font-medium text-gray-200">Drag & Drop Files</p>
              <p className="text-xs text-gray-500">Supports PDF, DOCX, TXT, MD</p>
            </div>
          )}
        </div>

        {uploadError && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex gap-2 items-start" style={{ background: 'rgba(244, 63, 94, 0.1)', border: '1px solid rgba(244, 63, 94, 0.2)', color: '#fda4af', borderRadius: '8px', padding: '12px', fontSize: '12px', display: 'flex', gap: '8px' }}>
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{uploadError}</span>
          </div>
        )}
      </div>

      {/* Ingested Documents List */}
      <div className="flex-1 flex flex-col p-6 min-h-0">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400 font-display flex items-center gap-1.5">
            <BookOpen size={14} className="text-cyan-400" />
            Knowledge Base ({documents.length})
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {isLoadingDocs ? (
            <div className="flex flex-col items-center justify-center h-32 gap-2 text-gray-500">
              <Loader2 className="w-5 h-5 animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
              <span className="text-xs">Loading index...</span>
            </div>
          ) : documents.length === 0 ? (
            <div className="h-32 rounded-xl border border-dashed border-[rgba(255,255,255,0.04)] flex flex-col items-center justify-center text-center p-4 text-gray-500" style={{ border: '1px dashed rgba(255, 255, 255, 0.04)', borderRadius: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
              <FileText size={24} className="mb-2 opacity-30" />
              <span className="text-xs font-medium">No documents ingested</span>
              <span className="text-[10px] opacity-65 mt-1">Upload reference files above to start semantic RAG Q&A.</span>
            </div>
          ) : (
            documents.map((doc) => (
              <div 
                key={doc.filename} 
                className="glass-card p-3 flex items-center justify-between group"
                style={{
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid rgba(255,255,255,0.04)',
                  borderRadius: '10px',
                  padding: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  transition: 'all 0.2s ease'
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-gray-800 flex items-center justify-center shrink-0" style={{ background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', borderRadius: '8px' }}>
                    <FileText className="w-4 h-4 text-cyan-400" size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-gray-200 truncate pr-2" title={doc.filename}>{doc.filename}</p>
                    <div className="flex gap-2 mt-0.5">
                      <span className="text-[9px] text-gray-500">{doc.chunk_count} Chunks</span>
                      {doc.page_count > 0 && (
                        <span className="text-[9px] text-gray-500">• {doc.page_count} Pages</span>
                      )}
                    </div>
                  </div>
                </div>
                
                <button 
                  onClick={() => onDelete(doc.filename)}
                  className="p-1.5 rounded-md hover:bg-rose-500/20 text-gray-500 hover:text-rose-400 transition-all cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100"
                  title="Remove from knowledge base"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '6px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}
