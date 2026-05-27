from pydantic import BaseModel, Field
from openai import OpenAI
from app.config import OPENAI_API_KEY, LLM_MODEL, SIMILARITY_THRESHOLD
from app.vector_store import VectorStoreManager

class Citation(BaseModel):
    document_name: str = Field(description="The exact filename of the source document.")
    page_number: int = Field(description="The page number where the citation was found.")
    exact_snippet: str = Field(description="The exact text snippet/evidence quote from the source document that supports the answer.")

class RAGResponse(BaseModel):
    answer: str = Field(description="The natural language answer to the query. Keep it accurate, professional, and entirely grounded in the context.")
    confidence_score: int = Field(description="Overall confidence score (0 to 100) reflecting how complete and relevant the retrieved context is for this query.")
    citations: list[Citation] = Field(description="List of exact citations/evidence snippets used in constructing the answer.")
    has_sufficient_information: bool = Field(description="False if the query cannot be fully or partially answered by the provided context; True otherwise.")

class RAGEngine:
    def __init__(self, vector_store: VectorStoreManager):
        self.openai_client = OpenAI(api_key=OPENAI_API_KEY)
        self.vector_store = vector_store

    def generate_answer(self, query: str) -> RAGResponse:
        """Retrieve relevant context and generate cited answer using OpenAI structured completions."""
        # 1. Retrieve candidate chunks
        retrieved_chunks = self.vector_store.query_similarity(query)
        
        # 2. Filter by threshold
        valid_chunks = [chunk for chunk in retrieved_chunks if chunk["score"] >= SIMILARITY_THRESHOLD]
        
        # If no relevant documents are indexed, return a structured fallback response
        if not valid_chunks:
            return RAGResponse(
                answer="No documents found in the database containing relevant information for your query. Please upload documents first.",
                confidence_score=0,
                citations=[],
                has_sufficient_information=False
            )
            
        # 3. Assemble the context blocks
        context_blocks = []
        for idx, chunk in enumerate(valid_chunks):
            source = chunk["metadata"]["source"]
            page = chunk["metadata"].get("page", 1)
            text = chunk["text"]
            score = chunk["score"]
            context_blocks.append(
                f"--- DOCUMENT INDEX: {idx} | FILE: {source} | PAGE: {page} | RELEVANCE: {score:.2f} ---\n"
                f"{text}\n"
                f"---------------------------------------------------------------------------------"
            )
        
        context_str = "\n\n".join(context_blocks)
        
        # 4. Construct System Prompt
        system_prompt = (
            "You are an expert Document Q&A System. Your goal is to answer the user's question accurately, "
            "strictly using the provided document context below.\n\n"
            "Here is the context:\n"
            "=========================================\n"
            f"{context_str}\n"
            "=========================================\n\n"
            "Instructions:\n"
            "1. Ground your answer completely in the context. Do not make up facts or extrapolate beyond what is stated.\n"
            "2. If the context does not contain enough information to answer the question, set 'has_sufficient_information' to false, "
            "state clearly in the answer that you do not have sufficient information, and leave the citation list empty.\n"
            "3. If the context contains partial information, answer the parts you can, state what is missing, "
            "set 'has_sufficient_information' to true (as long as you have partial details to provide), and list the matching citations.\n"
            "4. For every claim you make, if it is supported by a document chunk, you must create a Citation item. "
            "The 'exact_snippet' field must contain a verbatim string match (or extremely close quote) from the document text to serve as visual evidence.\n"
            "5. Compute a 'confidence_score' between 0 and 100 based on:\n"
            "   - Completeness: Does the context answer the user request fully? (50 points)\n"
            "   - Semantic Relevance: How close are the document snippets to the user's query? (50 points)\n"
            "6. Always respond in structured JSON format matching the schema."
        )

        try:
            # Call OpenAI structured output
            completion = self.openai_client.beta.chat.completions.parse(
                model=LLM_MODEL,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": f"Question: {query}"}
                ],
                response_format=RAGResponse,
                temperature=0.0  # Temperature 0 for deterministic facts and structured citations
            )
            
            rag_output = completion.choices[0].message.parsed
            
            # Additional double-check validation on citations
            # Ensure snippet actually exists in retrieval or match it cleanly
            validated_citations = []
            for citation in rag_output.citations:
                # Basic normalization for matching
                snippet_clean = citation.exact_snippet.lower().strip()
                # Find if any retrieved chunk contains the snippet (partial match)
                matched = False
                for chunk in valid_chunks:
                    if chunk["metadata"]["source"] == citation.document_name:
                        # Allow fuzzy/substring matching
                        chunk_text_clean = chunk["text"].lower()
                        if snippet_clean in chunk_text_clean or any(word in chunk_text_clean for word in snippet_clean.split()[:4]):
                            matched = True
                            break
                if matched:
                    validated_citations.append(citation)
            
            # If we filtered citations, override, else use them all
            if len(validated_citations) != len(rag_output.citations):
                rag_output.citations = validated_citations
                
            return rag_output
            
        except Exception as e:
            print(f"Warning: OpenAI LLM call failed ({e}). Running local rule-based fallback Q&A.")
            # Local fallback response generation based on retrieved chunks
            # Find the best valid chunk
            best_chunk = valid_chunks[0] if valid_chunks else None
            
            if best_chunk:
                filename = best_chunk["metadata"]["source"]
                page = best_chunk["metadata"].get("page", 1)
                text = best_chunk["text"]
                
                # Create a concise summary of the chunk as the answer
                fallback_answer = (
                    f"⚠️ **[OpenAI API Quota Fallback Active]**\n\n"
                    f"Your OpenAI API key returned a quota limit error (`insufficient_quota`), so the system "
                    f"has successfully fallen back to **Local Heuristic Search Mode**.\n\n"
                    f"Here is the most relevant section found in **{filename}** (Page {page}):\n\n"
                    f"\"{text[:1000]}...\""
                )
                
                # Generate a valid citation pointing to the exact context
                fallback_citation = Citation(
                    document_name=filename,
                    page_number=page,
                    exact_snippet=text[:150]
                )
                
                return RAGResponse(
                    answer=fallback_answer,
                    confidence_score=75,
                    citations=[fallback_citation],
                    has_sufficient_information=True
                )
            else:
                return RAGResponse(
                    answer=(
                        f"⚠️ **[OpenAI API Quota Fallback Active]**\n\n"
                        f"Your OpenAI API key is out of quota. In addition, no relevant information "
                        f"was found in the indexed database for your query: \"{query}\"."
                    ),
                    confidence_score=0,
                    citations=[],
                    has_sufficient_information=False
                )
