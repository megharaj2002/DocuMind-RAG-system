import chromadb
from chromadb.config import Settings
from openai import OpenAI
from app.config import CHROMA_DB_PATH, OPENAI_API_KEY, EMBEDDING_MODEL, SIMILARITY_K

class VectorStoreManager:
    def __init__(self):
        # Initialize standard OpenAI client
        self.openai_client = OpenAI(api_key=OPENAI_API_KEY)
        
        # Initialize ChromaDB persistent client
        self.chroma_client = chromadb.PersistentClient(
            path=str(CHROMA_DB_PATH),
            settings=Settings(anonymized_telemetry=False)
        )
        
        # Fetch or create the primary RAG collection
        # We use Cosine similarity: "cosine"
        self.collection = self.chroma_client.get_or_create_collection(
            name="document_qa_rag",
            metadata={"hnsw:space": "cosine"}
        )

    def get_embeddings(self, texts: list[str]) -> list[list[float]]:
        """Generate vector embeddings for a list of texts using OpenAI, with local hashing fallback."""
        if not texts:
            return []
        
        try:
            response = self.openai_client.embeddings.create(
                input=texts,
                model=EMBEDDING_MODEL
            )
            return [data.embedding for data in response.data]
        except Exception as e:
            print(f"Warning: OpenAI embedding generation failed ({e}). Falling back to local pseudo-embeddings.")
            # Generate deterministic 1536-dimensional pseudo-embeddings using hashing
            import hashlib
            import math
            embeddings = []
            for text in texts:
                # Initialize a 1536-dimensional zero vector
                vec = [0.0] * 1536
                
                # Split text into lowercase alphanumeric words
                words = [w.strip(".,!?\"'()[]{}*:;-").lower() for w in text.split()]
                words = [w for w in words if w]
                
                if words:
                    # Accumulate counts in hash-bucket dimensions
                    for word in words:
                        # Use md5 to hash the word into an index from 0 to 1535
                        h = int(hashlib.md5(word.encode('utf-8')).hexdigest(), 16)
                        idx = h % 1536
                        vec[idx] += 1.0
                    
                    # Normalize the vector to unit L2-norm (sum of squares = 1.0)
                    sq_sum = sum(v * v for v in vec)
                    if sq_sum > 0:
                        norm = math.sqrt(sq_sum)
                        vec = [v / norm for v in vec]
                    else:
                        vec[0] = 1.0
                else:
                    vec[0] = 1.0
                    
                embeddings.append(vec)
            return embeddings

    def get_embedding(self, text: str) -> list[float]:
        """Generate a single vector embedding."""
        return self.get_embeddings([text])[0]

    def add_documents(self, parsed_chunks: list[dict]):
        """Add parsed document chunks to ChromaDB."""
        if not parsed_chunks:
            return
            
        texts = [chunk["text"] for chunk in parsed_chunks]
        metadatas = [chunk["metadata"] for chunk in parsed_chunks]
        ids = [chunk["metadata"]["chunk_id"] for chunk in parsed_chunks]
        
        # Generate embeddings
        embeddings = self.get_embeddings(texts)
        
        # Upsert into ChromaDB
        self.collection.upsert(
            ids=ids,
            embeddings=embeddings,
            metadatas=metadatas,
            documents=texts
        )

    def query_similarity(self, query_text: str, k: int = SIMILARITY_K) -> list[dict]:
        """Perform semantic similarity search on the collection."""
        # Check if collection is empty
        if self.collection.count() == 0:
            return []
            
        query_embedding = self.get_embedding(query_text)
        
        results = self.collection.query(
            query_embeddings=[query_embedding],
            n_results=min(k, self.collection.count()),
            include=["documents", "metadatas", "distances"]
        )
        
        formatted_results = []
        if results and "documents" in results and results["documents"]:
            # Process outputs (Chroma returns lists of lists)
            docs = results["documents"][0]
            metas = results["metadatas"][0]
            # Chroma distance for cosine is (1 - CosineSimilarity), so Cosine Similarity = 1 - distance
            distances = results["distances"][0]
            
            for idx in range(len(docs)):
                score = 1.0 - distances[idx]
                formatted_results.append({
                    "text": docs[idx],
                    "metadata": metas[idx],
                    "score": round(max(0.0, score), 4) # Ensure positive similarity score
                })
                
        return formatted_results

    def list_documents(self) -> list[dict]:
        """List all indexed documents with chunk counts."""
        if self.collection.count() == 0:
            return []
            
        all_data = self.collection.get(include=["metadatas"])
        metadatas = all_data.get("metadatas", [])
        
        # Group by document source filename
        doc_stats = {}
        for meta in metadatas:
            source = meta.get("source")
            if not source:
                continue
            if source not in doc_stats:
                doc_stats[source] = {
                    "filename": source,
                    "chunks": 0,
                    "pages": set()
                }
            doc_stats[source]["chunks"] += 1
            if "page" in meta:
                doc_stats[source]["pages"].add(meta["page"])
                
        # Format response
        result_list = []
        for filename, stats in doc_stats.items():
            result_list.append({
                "filename": filename,
                "chunk_count": stats["chunks"],
                "page_count": len(stats["pages"])
            })
            
        return result_list

    def delete_document(self, filename: str) -> bool:
        """Delete all chunks belonging to a document from ChromaDB."""
        if self.collection.count() == 0:
            return False
            
        # Get ids where metadata source matches filename
        matches = self.collection.get(
            where={"source": filename},
            include=[]
        )
        
        ids_to_delete = matches.get("ids", [])
        if ids_to_delete:
            self.collection.delete(ids=ids_to_delete)
            return True
        return False
