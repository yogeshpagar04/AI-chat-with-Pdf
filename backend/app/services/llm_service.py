import json
from typing import Dict, List, Optional

from google import genai
from google.genai import types
from pydantic import BaseModel

from app.core.config import Settings


class GeminiConfigurationError(RuntimeError):
    """Raised when Gemini API key is missing or invalid."""


class GeminiGenerationError(RuntimeError):
    """Raised when Gemini API fails to generate a response."""


class StructuredRAGAnswer(BaseModel):
    answer: str
    suggested_questions: List[str]


class SuggestedQuestionsPayload(BaseModel):
    questions: List[str]


class LLMService:
    """Handles grounded RAG answer generation and suggested question creation via Gemini API."""

    def __init__(self, settings: Settings):
        self.settings = settings
        self._client: Optional[genai.Client] = None
        self._configured_key: str = ""

    def _get_client(self) -> genai.Client:
        api_key = (self.settings.gemini_api_key or "").strip()
        if not api_key or api_key == "your_gemini_api_key_here":
            raise GeminiConfigurationError(
                "Gemini API key is not configured. Set GEMINI_API_KEY in backend/.env and restart the backend server."
            )
        if self._client is None or self._configured_key != api_key:
            self._client = genai.Client(api_key=api_key)
            self._configured_key = api_key
        return self._client

    def generate_rag_answer(
        self,
        question: str,
        context_chunks: List[Dict[str, object]],
        chat_history: List[Dict[str, str]],
    ) -> StructuredRAGAnswer:
        client = self._get_client()

        formatted_context_blocks = []
        for idx, chunk in enumerate(context_chunks, start=1):
            formatted_context_blocks.append(
                f"[Excerpt {idx} | Document: {chunk['document_name']} | Page: {chunk['page']}]\n"
                f"{chunk['content']}"
            )
        context_text = "\n\n".join(formatted_context_blocks)

        recent_history = chat_history[-6:]
        history_lines = []
        for msg in recent_history:
            role_label = "User" if msg.get("role") == "user" else "Assistant"
            history_lines.append(f"{role_label}: {msg.get('content', '')}")
        history_text = "\n".join(history_lines) if history_lines else "No previous messages."

        system_instruction = (
            "You are an accurate, helpful AI document assistant for 'AI Chat With PDF'.\n"
            "Rules you MUST follow strictly:\n"
            "1. Answer ONLY using facts explicitly supported by the provided PDF excerpts below.\n"
            "2. Use the conversation history only to resolve follow-up references (like 'it', 'that section', 'summarize that').\n"
            "3. Never fabricate facts or rely on outside knowledge not present in the excerpts.\n"
            "4. If the provided PDF excerpts do not contain enough information to answer the question, "
            "clearly state: 'This information is not available in the uploaded documents.'\n"
            "5. Format your answer cleanly in Markdown (headings, bullet points, bold key terms when helpful).\n"
            "6. Reference the relevant document name and page number inline (e.g., *(report.pdf, Page 3)*).\n"
            "7. Also propose 3 concise, relevant follow-up questions grounded in the uploaded document excerpts."
        )

        prompt = (
            f"### Conversation History\n{history_text}\n\n"
            f"### Retrieved PDF Context\n{context_text}\n\n"
            f"### User Question\n{question}\n\n"
            "Respond strictly as JSON with keys:\n"
            '- "answer": string (Markdown-formatted grounded answer)\n'
            '- "suggested_questions": array of up to 3 short follow-up questions'
        )

        try:
            response = client.models.generate_content(
                model=self.settings.gemini_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=0.2,
                    response_mime_type="application/json",
                    response_schema=StructuredRAGAnswer,
                ),
            )
            raw_text = (response.text or "").strip()
            if raw_text:
                parsed = json.loads(raw_text)
                answer_text = str(parsed.get("answer", "")).strip()
                suggestions = [
                    str(q).strip()
                    for q in (parsed.get("suggested_questions") or [])
                    if str(q).strip()
                ][:3]
                if answer_text:
                    return StructuredRAGAnswer(
                        answer=answer_text,
                        suggested_questions=suggestions,
                    )
        except GeminiConfigurationError:
            raise
        except Exception as structured_exc:
            # Fallback to plain text generation if structured JSON schema is rejected by a model variant
            try:
                fallback_resp = client.models.generate_content(
                    model=self.settings.gemini_model,
                    contents=(
                        f"### Conversation History\n{history_text}\n\n"
                        f"### Retrieved PDF Context\n{context_text}\n\n"
                        f"### User Question\n{question}\n"
                    ),
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        temperature=0.2,
                    ),
                )
                text = (fallback_resp.text or "").strip()
                if text:
                    return StructuredRAGAnswer(answer=text, suggested_questions=[])
            except Exception as fallback_exc:
                raise GeminiGenerationError(
                    f"Gemini API error: {fallback_exc}"
                ) from fallback_exc

            raise GeminiGenerationError(
                f"Gemini API failed to produce a valid response: {structured_exc}"
            ) from structured_exc

        raise GeminiGenerationError("Gemini returned an empty response.")

    def generate_initial_questions(self, document_name: str, sample_text: str) -> List[str]:
        """Generate up to 3 starter questions for an uploaded PDF, falling back safely if Gemini is unavailable."""
        default_questions = [
            f"What are the main topics covered in {document_name}?",
            f"Summarize the key findings or takeaways from {document_name}.",
            f"What important details or recommendations are mentioned in {document_name}?",
        ]
        if not self.settings.is_gemini_configured:
            return default_questions

        try:
            client = self._get_client()
            snippet = sample_text[:3000]
            response = client.models.generate_content(
                model=self.settings.gemini_model,
                contents=(
                    f"Document: {document_name}\n\n"
                    f"Excerpt:\n{snippet}\n\n"
                    "Generate 3 concise, insightful questions a reader would ask about this PDF."
                ),
                config=types.GenerateContentConfig(
                    temperature=0.3,
                    response_mime_type="application/json",
                    response_schema=SuggestedQuestionsPayload,
                ),
            )
            parsed = json.loads((response.text or "{}").strip())
            questions = [
                str(q).strip()
                for q in (parsed.get("questions") or [])
                if str(q).strip()
            ][:3]
            return questions or default_questions
        except Exception:
            return default_questions
