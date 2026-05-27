import shutil
from pathlib import Path
from fastapi import FastAPI, UploadFile, File, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.config import UPLOAD_DIR, allowed_file
from app.document_parser import parse_document
from app.vector_store import VectorStoreManager
from app.rag_engine import RAGEngine, RAGResponse

# Initialize FastAPI
app = FastAPI(
    title="Document Q&A RAG Engine API",
    description="Production-ready FastAPI backend for document parsing, similarity indexing, and cited LLM responses.",
    version="1.0.0"
)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify the exact frontend origin
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize singletons
vector_store = VectorStoreManager()
rag_engine = RAGEngine(vector_store)

class QueryRequest(BaseModel):
    query: str

class FileDeleteResponse(BaseModel):
    success: bool
    message: str

@app.get("/")
def read_root():
    return {
        "status": "online",
        "service": "Document Q&A RAG Engine",
        "version": "1.0.0"
    }

@app.get("/api/documents")
def get_documents():
    """List all indexed documents and their chunk stats."""
    try:
        docs = vector_store.list_documents()
        return docs
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch indexed documents: {str(e)}")

@app.post("/api/upload")
async def upload_documents(files: list[UploadFile] = File(...)):
    """Upload multiple files, parse them, generate chunks & embeddings, and index them in ChromaDB."""
    uploaded_files_summary = []
    
    for file in files:
        if not allowed_file(file.filename):
            uploaded_files_summary.append({
                "filename": file.filename,
                "status": "failed",
                "error": "File type not supported. Allowed formats: PDF, DOCX, TXT, MD"
            })
            continue
            
        temp_path = UPLOAD_DIR / file.filename
        try:
            # Save uploaded file temporarily
            with temp_path.open("wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
                
            # Parse document chunks
            chunks = parse_document(temp_path)
            
            if not chunks:
                # Clean up if empty
                temp_path.unlink(missing_ok=True)
                uploaded_files_summary.append({
                    "filename": file.filename,
                    "status": "failed",
                    "error": "The document contains no extractable text."
                })
                continue
                
            # Add chunks and embeddings to ChromaDB
            vector_store.add_documents(chunks)
            
            # Record success stats
            page_count = len(set(chunk["metadata"].get("page", 1) for chunk in chunks))
            uploaded_files_summary.append({
                "filename": file.filename,
                "status": "success",
                "chunks_indexed": len(chunks),
                "pages_detected": page_count
            })
            
        except Exception as e:
            # Clean up on failure
            temp_path.unlink(missing_ok=True)
            # Remove any chunks that might have been partially indexed
            vector_store.delete_document(file.filename)
            uploaded_files_summary.append({
                "filename": file.filename,
                "status": "failed",
                "error": str(e)
            })
            
    return {"uploads": uploaded_files_summary}

@app.post("/api/query", response_model=RAGResponse)
def query_rag_system(request: QueryRequest):
    """Retrieve relevant chunks and generate structured cited LLM response."""
    if not request.query.strip():
        raise HTTPException(status_code=400, detail="Query cannot be empty")
        
    try:
        response = rag_engine.generate_answer(request.query)
        return response
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"RAG processing failure: {str(e)}")

@app.delete("/api/documents/{filename}", response_model=FileDeleteResponse)
def delete_document(filename: str):
    """Delete a document's embeddings from ChromaDB and remove its file from upload storage."""
    try:
        # Delete from ChromaDB
        db_success = vector_store.delete_document(filename)
        
        # Delete from physical storage
        file_path = UPLOAD_DIR / filename
        file_success = False
        if file_path.exists():
            file_path.unlink()
            file_success = True
            
        if db_success or file_success:
            return FileDeleteResponse(
                success=True,
                message=f"Successfully deleted document '{filename}' from system."
            )
        else:
            raise HTTPException(status_code=404, detail=f"Document '{filename}' not found.")
            
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete document: {str(e)}")
