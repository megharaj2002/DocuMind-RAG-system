import re
from pathlib import Path
from pypdf import PdfReader
from docx import Document
from app.config import CHUNK_SIZE, CHUNK_OVERLAP

def clean_text(text: str) -> str:
    """Normalize whitespace and remove non-printable characters."""
    if not text:
        return ""
    # Replace multiple consecutive spaces/newlines with a single one
    text = re.sub(r'\s+', ' ', text)
    # Remove control characters
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\xff]', '', text)
    return text.strip()

def recursive_split_text(text: str, chunk_size: int = CHUNK_SIZE, chunk_overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Recursively splits a text into chunks based on semantic boundaries."""
    if len(text) <= chunk_size:
        return [text]

    # Delimiters in order of preference: paragraph, sentence, word, character
    delimiters = ["\n\n", "\n", ". ", " ", ""]
    
    # Select the best delimiter that splits the text nicely
    for delimiter in delimiters:
        if delimiter == "":
            # Hard boundary split if no other delimiters found
            return [text[i:i + chunk_size] for i in range(0, len(text), chunk_size - chunk_overlap)]
            
        parts = text.split(delimiter)
        if len(parts) > 1:
            chunks = []
            current_chunk = []
            current_length = 0
            
            for part in parts:
                part_with_delim = part + delimiter if part != parts[-1] else part
                part_len = len(part_with_delim)
                
                # If a single part exceeds chunk size, split it recursively
                if part_len > chunk_size:
                    if current_chunk:
                        chunks.append("".join(current_chunk).strip())
                        current_chunk = []
                        current_length = 0
                    chunks.extend(recursive_split_text(part_with_delim, chunk_size, chunk_overlap))
                    continue
                
                if current_length + part_len > chunk_size:
                    chunks.append("".join(current_chunk).strip())
                    # Keep overlap elements
                    overlap_chunk = []
                    overlap_len = 0
                    for p in reversed(current_chunk):
                        if overlap_len + len(p) <= chunk_overlap:
                            overlap_chunk.insert(0, p)
                            overlap_len += len(p)
                        else:
                            break
                    current_chunk = overlap_chunk
                    current_length = overlap_len
                
                current_chunk.append(part_with_delim)
                current_length += part_len
                
            if current_chunk:
                chunks.append("".join(current_chunk).strip())
            
            # Remove empty chunks and return
            return [c for c in chunks if c]
            
    return [text]

def parse_pdf(file_path: Path) -> list[dict]:
    """Parse PDF file and return chunks with page number metadata."""
    chunks = []
    reader = PdfReader(file_path)
    
    for page_idx, page in enumerate(reader.pages):
        page_num = page_idx + 1
        raw_text = page.extract_text() or ""
        text = clean_text(raw_text)
        
        if not text:
            continue
            
        # Split text on this specific page
        page_chunks = recursive_split_text(text, CHUNK_SIZE, CHUNK_OVERLAP)
        
        for chunk_idx, chunk_text in enumerate(page_chunks):
            chunks.append({
                "text": chunk_text,
                "metadata": {
                    "source": file_path.name,
                    "page": page_num,
                    "chunk_id": f"{file_path.name}_p{page_num}_c{chunk_idx}"
                }
            })
            
    return chunks

def parse_docx(file_path: Path) -> list[dict]:
    """Parse Word (.docx) file and return chunks with section/paragraph metadata."""
    chunks = []
    doc = Document(file_path)
    
    # Word doc doesn't have native fixed "pages", so we aggregate text by sections/paragraphs
    full_text = []
    for para in doc.paragraphs:
        if para.text.strip():
            full_text.append(para.text)
            
    # Add tables as text representation
    for table in doc.tables:
        for row in table.rows:
            row_text = " | ".join([cell.text.strip() for cell in row.cells if cell.text.strip()])
            if row_text:
                full_text.append(row_text)
                
    combined_text = "\n\n".join(full_text)
    cleaned = clean_text(combined_text)
    
    if cleaned:
        doc_chunks = recursive_split_text(cleaned, CHUNK_SIZE, CHUNK_OVERLAP)
        for chunk_idx, chunk_text in enumerate(doc_chunks):
            chunks.append({
                "text": chunk_text,
                "metadata": {
                    "source": file_path.name,
                    "page": 1,  # Default to 1 for DOCX files
                    "chunk_id": f"{file_path.name}_c{chunk_idx}"
                }
            })
            
    return chunks

def parse_txt_md(file_path: Path) -> list[dict]:
    """Parse Markdown or Plain Text file and return chunks with metadata."""
    chunks = []
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        content = f.read()
        
    cleaned = clean_text(content)
    if cleaned:
        file_chunks = recursive_split_text(cleaned, CHUNK_SIZE, CHUNK_OVERLAP)
        for chunk_idx, chunk_text in enumerate(file_chunks):
            chunks.append({
                "text": chunk_text,
                "metadata": {
                    "source": file_path.name,
                    "page": 1,
                    "chunk_id": f"{file_path.name}_c{chunk_idx}"
                }
            })
            
    return chunks

def parse_document(file_path: Path) -> list[dict]:
    """Route document to correct parser based on extension."""
    ext = file_path.suffix.lower()
    if ext == ".pdf":
        return parse_pdf(file_path)
    elif ext == ".docx":
        return parse_docx(file_path)
    elif ext in {".txt", ".md"}:
        return parse_txt_md(file_path)
    else:
        # Fallback to general text parsing if readable
        try:
            return parse_txt_md(file_path)
        except Exception:
            raise ValueError(f"Unsupported file format: {ext}")
