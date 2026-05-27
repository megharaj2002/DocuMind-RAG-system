import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import ChatWindow from './components/ChatWindow';
import CitationPanel from './components/CitationPanel';

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  
  const [chatHistory, setChatHistory] = useState([]);
  const [isPending, setIsPending] = useState(false);
  const [activeCitation, setActiveCitation] = useState(null);

  // 1. Fetch indexed documents on mount
  const fetchDocuments = async () => {
    setIsLoadingDocs(true);
    try {
      const response = await fetch('/api/documents');
      if (response.ok) {
        const data = await response.json();
        setDocuments(data);
      } else {
        console.error("Failed to fetch documents", response.statusText);
      }
    } catch (error) {
      console.error("Error fetching documents:", error);
    } finally {
      setIsLoadingDocs(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  // 2. Handle document upload
  const handleUpload = async (files) => {
    if (!files || files.length === 0) return;
    
    setIsUploading(true);
    setUploadError(null);
    
    const formData = new FormData();
    files.forEach(file => {
      formData.append('files', file);
    });

    try {
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Upload server responded with status: ${response.status}`);
      }

      const result = await response.json();
      
      // Analyze upload success of files
      const failures = result.uploads.filter(u => u.status === 'failed');
      if (failures.length > 0) {
        const errMsg = failures.map(f => `${f.filename}: ${f.error}`).join('; ');
        setUploadError(errMsg);
      }
      
      // Refresh documents
      await fetchDocuments();
    } catch (error) {
      console.error("Upload error:", error);
      setUploadError("Network error. Failed to complete file ingestion pipeline.");
    } finally {
      setIsUploading(false);
    }
  };

  // 3. Handle document deletion
  const handleDelete = async (filename) => {
    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        // Clear active citation if it belongs to deleted doc
        if (activeCitation && activeCitation.document_name === filename) {
          setActiveCitation(null);
        }
        await fetchDocuments();
      } else {
        const errData = await response.json();
        console.error("Failed to delete document:", errData.detail);
      }
    } catch (error) {
      console.error("Error deleting document:", error);
    }
  };

  // 4. Handle sending queries
  const handleSendQuery = async (queryText) => {
    if (!queryText.trim()) return;

    // Append User Question to History
    const userMsg = { role: 'user', content: queryText };
    setChatHistory(prev => [...prev, userMsg]);
    setIsPending(true);
    
    try {
      const response = await fetch('/api/query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: queryText }),
      });

      if (!response.ok) {
        throw new Error(`Server responded with status: ${response.status}`);
      }

      const data = await response.json();
      
      // Append Assistant Cited Response to History
      const assistantMsg = {
        role: 'assistant',
        content: data.answer,
        confidence_score: data.confidence_score,
        citations: data.citations,
        has_sufficient_information: data.has_sufficient_information
      };
      
      setChatHistory(prev => [...prev, assistantMsg]);
      
    } catch (error) {
      console.error("Query generation error:", error);
      
      const errorMsg = {
        role: 'assistant',
        content: "I encountered a communication error with the backend RAG pipeline. Please verify your connection or configurations.",
        confidence_score: 0,
        citations: [],
        has_sufficient_information: false
      };
      setChatHistory(prev => [...prev, errorMsg]);
    } finally {
      setIsPending(false);
    }
  };

  const handleCitationClick = (citation) => {
    setActiveCitation(citation);
  };

  const handleCloseCitation = () => {
    setActiveCitation(null);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-gradient-to-br from-[#0a0e17] via-[#0f1626] to-[#0a0e17] text-white">
      {/* 1. Left Sidebar (Upload & Knowledge Base) */}
      <Sidebar 
        documents={documents}
        isLoadingDocs={isLoadingDocs}
        isUploading={isUploading}
        onUpload={handleUpload}
        onDelete={handleDelete}
        uploadError={uploadError}
      />

      {/* 2. Center Panel (Chat & Q&A Stream) */}
      <ChatWindow 
        chatHistory={chatHistory}
        onSendQuery={handleSendQuery}
        isPending={isPending}
        onCitationClick={handleCitationClick}
      />

      {/* 3. Right Panel (Evidence / Citation Inspector) */}
      <CitationPanel 
        activeCitation={activeCitation}
        onClose={handleCloseCitation}
      />
    </div>
  );
}
