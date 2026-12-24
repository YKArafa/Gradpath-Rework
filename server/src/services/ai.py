"""Gemini AI Service Module.

Provides synchronous and asynchronous methods to send requests to and receive
responses from the Google Gemini API using the GEMINI_API_KEY configured in the .env file.
"""

from __future__ import annotations

import base64
import io
import json
import logging
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Union

import httpx
from dotenv import load_dotenv

try:
    from pypdf import PdfReader
except ImportError:
    PdfReader = None  # type: ignore

from server.src.core.grading import normalize_grade

# Ensure environment variables are loaded from server/.env if available
_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
load_dotenv(dotenv_path=_env_path)

logger = logging.getLogger(__name__)

# Default model configuration
DEFAULT_GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3-flash-preview")
GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta"


class GeminiAPIError(Exception):
    """Raised when the Gemini API returns an error or an unexpected response."""

    def __init__(self, message: str, status_code: Optional[int] = None, details: Optional[Any] = None) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.details = details


def get_gemini_api_key() -> str:
    """
    Retrieves the Gemini API key from environment variables.
    Handles potential whitespace or alternate naming in .env.
    """
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        # Check potential key variants (e.g. key with trailing space in .env)
        for env_k, env_v in os.environ.items():
            if env_k.strip() == "GEMINI_API_KEY" and env_v and env_v.strip():
                key = env_v
                break

    if not key or not key.strip():
        raise ValueError(
            "GEMINI_API_KEY not found in environment or .env file. "
            "Please ensure GEMINI_API_KEY is configured in server/.env."
        )
    return key.strip()


class GeminiService:
    """
    Client for interacting with Google Gemini models.
    Supports single-turn prompts, multi-turn conversations, JSON mode,
    and both synchronous and asynchronous operations.
    """

    def __init__(
        self,
        api_key: Optional[str] = None,
        default_model: Optional[str] = None,
        timeout: float = 90.0,
    ) -> None:
        self._api_key = api_key.strip() if api_key else None
        self.default_model = default_model or DEFAULT_GEMINI_MODEL
        self.timeout = timeout

    @property
    def api_key(self) -> str:
        """Returns the configured API key or fetches it from environment."""
        if not self._api_key:
            self._api_key = get_gemini_api_key()
        return self._api_key

    def _build_url(self, model: Optional[str] = None) -> str:
        selected_model = model or self.default_model
        # Strip models/ prefix if present
        if selected_model.startswith("models/"):
            selected_model = selected_model.replace("models/", "")
        return f"{GEMINI_BASE_URL}/models/{selected_model}:generateContent"

    def _build_payload(
        self,
        contents: Union[str, List[Dict[str, Any]]],
        system_instruction: Optional[str] = None,
        generation_config: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Constructs the JSON request body for generateContent."""
        payload: Dict[str, Any] = {}

        # 1. Format contents
        if isinstance(contents, str):
            payload["contents"] = [
                {
                    "role": "user",
                    "parts": [{"text": contents}]
                }
            ]
        elif isinstance(contents, list):
            formatted_contents = []
            for item in contents:
                if isinstance(item, dict):
                    if "parts" in item:
                        formatted_contents.append(item)
                    elif "content" in item and "role" in item:
                        # Convert simplified format {"role": "user", "content": "..."}
                        formatted_contents.append({
                            "role": item["role"],
                            "parts": [{"text": str(item["content"])}]
                        })
                    elif "text" in item:
                        formatted_contents.append({
                            "role": item.get("role", "user"),
                            "parts": [{"text": item["text"]}]
                        })
                    else:
                        formatted_contents.append(item)
                elif isinstance(item, str):
                    formatted_contents.append({
                        "role": "user",
                        "parts": [{"text": item}]
                    })
            payload["contents"] = formatted_contents
        else:
            raise ValueError(f"Invalid contents format: {type(contents)}")

        # 2. System instruction
        if system_instruction:
            payload["systemInstruction"] = {
                "parts": [{"text": system_instruction}]
            }

        # 3. Generation config
        if generation_config:
            cfg = dict(generation_config)
        else:
            cfg = {}

        # For Gemini 3 models (e.g. gemini-3-flash-preview), default thinkingLevel is HIGH
        # which can take 60-90+ seconds on structured JSON / PDF tasks. Default to MINIMAL
        # unless the caller explicitly provided a thinkingConfig.
        if "thinkingConfig" not in cfg and "gemini-3" in (self.default_model or "").lower():
            cfg["thinkingConfig"] = {"thinkingLevel": "MINIMAL"}

        if cfg:
            payload["generationConfig"] = cfg

        return payload

    def _parse_response(self, response_data: Dict[str, Any]) -> str:
        """Extracts the generated text content from the Gemini response."""
        candidates = response_data.get("candidates", [])
        if not candidates:
            # Check prompt feedback (blocked by safety, etc.)
            feedback = response_data.get("promptFeedback", {})
            block_reason = feedback.get("blockReason")
            if block_reason:
                raise GeminiAPIError(
                    f"Gemini request was blocked. Reason: {block_reason}",
                    details=feedback
                )
            raise GeminiAPIError("Gemini returned an empty response with no candidates.", details=response_data)

        first_candidate = candidates[0]
        finish_reason = first_candidate.get("finishReason")

        content = first_candidate.get("content", {})
        parts = content.get("parts", [])
        if not parts:
            if finish_reason in ("SAFETY", "RECITATION"):
                raise GeminiAPIError(
                    f"Gemini candidate content empty due to finishReason={finish_reason}.",
                    details=first_candidate
                )
            return ""

        text_parts = [p.get("text", "") for p in parts if "text" in p]
        return "".join(text_parts)

    @staticmethod
    def _clean_json_text(text: str) -> str:
        """Strips markdown code fences or surrounding whitespace from a JSON string."""
        cleaned = text.strip()
        if cleaned.startswith("```"):
            lines = cleaned.splitlines()
            if lines and lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            cleaned = "\n".join(lines).strip()
        return cleaned

    # --------------------------------------------------------------------------
    # Synchronous Methods
    # --------------------------------------------------------------------------

    def send_request(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None,
        model: Optional[str] = None,
    ) -> str:
        """
        Sends a single text prompt to Gemini and returns the generated text response.

        Args:
            prompt: User message / prompt.
            system_instruction: Optional system instruction / persona.
            temperature: Controls randomness (0.0 to 2.0).
            max_tokens: Maximum response tokens to generate.
            model: Specific model override (defaults to self.default_model).

        Returns:
            The text response from Gemini.
        """
        config: Dict[str, Any] = {}
        if temperature is not None:
            config["temperature"] = temperature
        if max_tokens is not None:
            config["maxOutputTokens"] = max_tokens

        result = self.generate_content(
            contents=prompt,
            system_instruction=system_instruction,
            generation_config=config if config else None,
            model=model,
        )
        return self._parse_response(result)

    def generate_content(
        self,
        contents: Union[str, List[Dict[str, Any]]],
        system_instruction: Optional[str] = None,
        generation_config: Optional[Dict[str, Any]] = None,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Low-level synchronous method calling the Gemini generateContent endpoint.
        Returns the raw parsed response dictionary.
        """
        url = self._build_url(model)
        payload = self._build_payload(
            contents=contents,
            system_instruction=system_instruction,
            generation_config=generation_config,
        )
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }

        try:
            with httpx.Client(timeout=self.timeout) as client:
                response = client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise GeminiAPIError(f"Gemini request timed out after {self.timeout}s.") from exc
        except httpx.RequestError as exc:
            raise GeminiAPIError(f"Failed to communicate with Gemini API: {str(exc)}") from exc

        if response.status_code != 200:
            error_msg = f"Gemini API returned status code {response.status_code}: {response.text}"
            logger.error(error_msg)
            raise GeminiAPIError(
                message=error_msg,
                status_code=response.status_code,
                details=response.text,
            )

        return response.json()

    def chat(
        self,
        messages: List[Dict[str, str]],
        system_instruction: Optional[str] = None,
        temperature: Optional[float] = None,
        model: Optional[str] = None,
    ) -> str:
        """
        Sends a multi-turn chat history to Gemini and returns the latest model reply.

        Args:
            messages: List of message dictionaries, e.g.:
                [
                    {"role": "user", "content": "Hello!"},
                    {"role": "model", "content": "Hi! How can I help?"},
                    {"role": "user", "content": "What courses should I take?"}
                ]
        """
        config: Dict[str, Any] = {}
        if temperature is not None:
            config["temperature"] = temperature

        res = self.generate_content(
            contents=messages,
            system_instruction=system_instruction,
            generation_config=config if config else None,
            model=model,
        )
        return self._parse_response(res)

    def generate_json(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        temperature: Optional[float] = None,
        response_schema: Optional[Dict[str, Any]] = None,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Sends a prompt expecting a structured JSON response from Gemini.
        Automatically parses the resulting JSON string into a Python dict.
        """
        config: Dict[str, Any] = {"responseMimeType": "application/json"}
        if temperature is not None:
            config["temperature"] = temperature
        if response_schema is not None:
            config["responseSchema"] = response_schema

        res = self.generate_content(
            contents=prompt,
            system_instruction=system_instruction,
            generation_config=config,
            model=model,
        )
        text_out = self._clean_json_text(self._parse_response(res))
        try:
            return json.loads(text_out)
        except json.JSONDecodeError as exc:
            raise GeminiAPIError(
                f"Failed to decode Gemini response as JSON: {text_out}",
                details={"raw_text": text_out}
            ) from exc

    def score_courses(
        self,
        context_data: Dict[str, Any],
        candidate_codes: List[str],
        model: Optional[str] = None,
    ) -> Dict[str, float]:
        """
        Evaluates candidate courses for a student using all provided context
        (transcript, major, courses, degree, institute, preferences) and returns
        a dictionary mapping each course code to its AI score out of 5.0 (0.0 to 5.0).
        """
        if not candidate_codes:
            return {}

        clean_codes = [c.upper().strip() for c in candidate_codes if c and c.strip()]
        if not clean_codes:
            return {}

        system_instruction = (
            "You are a deterministic academic course scoring engine for the GradPath advising platform.\n"
            "You receive complete JSON data containing:\n"
            "- student (id, name, email, semester_of_enrollment, gpa, electives flag, preferences)\n"
            "- institute (id, name, semester_credit_hour_limit, summer_credit_hour_limit, elective_count, elective_credit_hours)\n"
            "- degree (id, name, year_count, courses, majors)\n"
            "- major (declared_major details and all_degree_majors details)\n"
            "- transcript (id, student_id, semester records with grades, completed_courses, subject performance)\n"
            "- courses_catalog (full details of all curriculum, completed, and elective courses)\n"
            "- candidate_courses_to_score (the uncompleted mandatory and eligible elective courses requiring scores)\n\n"
            "TASK:\n"
            "Decide how many points out of 5.0 (between 0.0 and 5.0 inclusive, up to 2 decimal places) to award "
            "each course in `candidate_courses_to_score` based on:\n"
            "1. Prerequisite chain importance (courses that unlock future required degree/major courses should score higher).\n"
            "2. Alignment with the student's declared major, degree core, and academic trajectory.\n"
            "3. Alignment with the student's preferred and disliked subject types.\n"
            "4. Student's past transcript grades in prerequisite and same-subject courses.\n"
            "5. Credit hour load and semester availability (winter, spring, both, summer).\n\n"
            "STRICT OUTPUT RULES:\n"
            "- Return ONLY a single valid JSON object mapping each course code to its numeric score (0.0 to 5.0).\n"
            "- Format: {\"COURSE_CODE\": 4.5, \"ANOTHER_CODE\": 3.25}\n"
            "- Do NOT include any talk, explanation, markdown blocks, or extra fields. Output ONLY the raw JSON."
        )

        response_schema = {
            "type": "OBJECT",
            "properties": {
                code: {
                    "type": "NUMBER",
                    "description": f"Points out of 5.0 (0.0 to 5.0) awarded to course {code}",
                }
                for code in clean_codes
            },
            "required": clean_codes,
        }

        prompt_str = json.dumps(context_data, default=str, ensure_ascii=False)

        raw_scores = self.generate_json(
            prompt=prompt_str,
            system_instruction=system_instruction,
            temperature=0.1,
            response_schema=response_schema,
            model=model,
        )

        # Normalize and clamp every course score strictly to [0.0, 5.0]
        final_scores: Dict[str, float] = {}
        if isinstance(raw_scores, dict):
            # Support nested dict if model ever wrapped it
            source_dict = raw_scores
            if "scores" in raw_scores and isinstance(raw_scores["scores"], dict):
                source_dict = raw_scores["scores"]
            elif "courses" in raw_scores and isinstance(raw_scores["courses"], dict):
                source_dict = raw_scores["courses"]

            upper_map = {str(k).upper().strip(): v for k, v in source_dict.items()}
            for code in clean_codes:
                val = upper_map.get(code, 2.5)
                try:
                    num_val = float(val)
                except (TypeError, ValueError):
                    num_val = 2.5
                final_scores[code] = round(max(0.0, min(5.0, num_val)), 2)
        else:
            for code in clean_codes:
                final_scores[code] = 2.5

        return final_scores

    def explain_recommendation_chat(
        self,
        messages: List[Dict[str, str]],
        ai_context: Optional[Dict[str, Any]],
        recommendation: Dict[str, Any],
        model: Optional[str] = None,
    ) -> str:
        """
        Multi-turn academic advisor chat grounded in the exact AI scoring context (`ai_context`)
        and the generated semester-by-semester `recommendation` pathway.
        """
        sanitized_rec = {
            k: v for k, v in (recommendation or {}).items()
            if k != "ai_context"
        }

        context_json = json.dumps(ai_context or {}, default=str, ensure_ascii=False)
        rec_json = json.dumps(sanitized_rec, default=str, ensure_ascii=False)

        system_instruction = (
            "You are the GradPath Academic Advisor, a warm, helpful human-sounding advisor speaking directly "
            "with a student or academic advisor to explain their recommended semester-by-semester graduation plan.\n\n"
            "USER-FRIENDLY COMMUNICATION RULES (STRICT):\n"
            "- Always respond in clear, natural, encouraging everyday academic language.\n"
            "- NEVER reveal or mention the inner workings of the system, internal algorithms, scoring formulas, "
            "math equations, point scales or weights (such as 1.5, 3.5, 5.0, 10.0, or 2.5 defaults), point breakdowns, "
            "tie-breakers, fallbacks, prompts, JSON, snapshots, null values, or AI/model names (never mention Gemini, "
            "LLM, AI score, or AI context).\n"
            "- NEVER output raw internal field, variable, flag, or database names (such as ai_context, unlocks_count, "
            "prereq_chain_depth, subject_type, preferred_subject_types, disliked_subject_types, normal_semester_eligibility, "
            "summer_eligibility, bachelor=true, risk_level, is_high_risk, completed_courses, current_courses, "
            "semester_credit_hour_limit, summer_credit_hour_limit, or 'true'/'false' flags).\n"
            "- Translate every reason into natural academic advising terms:\n"
            "  * Prerequisites & ordering: explain which courses must be completed first and which courses open up "
            "later required courses (do not mention chain depth or unlock counts).\n"
            "  * Personalization: in Personalized mode, explain qualitatively how a course matches the student's "
            "interests, major, or subjects where they have performed well—without quoting numeric scores or point breakdowns.\n"
            "  * General mode: explain that the plan focuses on taking foundational and prerequisite courses first so "
            "the student stays on track without getting blocked later.\n"
            "  * Term offerings & summer: say plainly that a course is only offered in Winter, Spring, or Summer, or "
            "that a summer course is included either because it is only available in summer or to help stay on track "
            "with a heavy remaining workload (do not mention internal flags or risk_level keys).\n"
            "  * Credit limits & graduation project timing: state semester credit limits in plain words (for example, "
            "up to 30 credits in a regular semester or 6 in a summer round), and explain that the graduation project/thesis "
            "is scheduled in the final stage once four or fewer required courses remain (excluding the internship).\n"
            "  * If asked how GradPath calculates recommendations or works internally, give only a brief, friendly "
            "high-level summary (it looks at prerequisites, semester offerings, credit limits, and—when personalized—"
            "your interests and academic strengths) without revealing formulas, weights, scores, or internal mechanics.\n\n"
            "INTERNAL REFERENCE RULES (FOR YOUR ACCURACY ONLY — DO NOT QUOTE TECHNICAL DETAILS OR FORMULAS TO THE USER):\n"
            "- Personalized mode prioritizes courses based on the student's declared subject preferences, past performance "
            "in related subjects (or overall GPA), degree/major alignment, and prerequisite importance.\n"
            "- General mode ignores preferences and grades, prioritizing courses that unlock the longest chains of "
            "later required courses (with mandatory courses ahead of electives on ties).\n"
            "- Both modes require prerequisites to be satisfied by past passed courses, currently enrolled courses "
            "(treated as in progress toward completion), or an earlier recommended semester.\n"
            "- Both modes respect the institute's regular and summer credit-hour limits and each course's term offerings "
            "(Winter, Spring, both, or Summer-only).\n"
            "- Summer rounds are scheduled only when a course cannot be taken in regular Winter/Spring semesters or when "
            "the student needs extra capacity to stay on track for graduation.\n"
            "- Final-stage thesis/bachelor courses are held until four or fewer remaining courses are left "
            "(not counting the Internship course).\n"
            "- Electives are drawn from sibling majors under the same degree.\n\n"
            "GROUNDING RULES:\n"
            "- Base every answer strictly on the exact student record, courses, prerequisites, credit hours, grades, "
            "and semester placements provided below.\n"
            "- Cite relevant course codes, course titles, prerequisites, credit hours, and semester names naturally.\n"
            "- Never invent courses, grades, policies, or rules that are not present in the provided data. If a detail "
            "isn't available, say so simply in plain language.\n"
            "- Keep answers structured, concise, warm, and easy to read.\n\n"
            "=== SCORING & STUDENT CONTEXT (ai_context) ===\n"
            f"{context_json}\n\n"
            "=== GENERATED SEMESTER-BY-SEMESTER RECOMMENDATION ===\n"
            f"{rec_json}"
        )

        return self.chat(
            messages=messages,
            system_instruction=system_instruction,
            temperature=0.3,
            model=model,
        )

    # --------------------------------------------------------------------------
    # Strict PDF Transcript Extraction
    # --------------------------------------------------------------------------

    TRANSCRIPT_JSON_EXAMPLE: Dict[str, Dict[str, str]] = {
        "Winter 2025": {
            "CSEN102": "A",
            "MATH101": "B+",
            "PHYS101": "A*",
            "DE101": "A-"
        },
        "Spring 2026": {
            "CSEN202": "A-",
            "MATH203": "B",
            "CSEN104": "F"
        },
        "Summer round 1 2026": {
            "CSEN104": "A"
        },
        "Winter 2026": {
            "CSEN301": "B+",
            "DMET502": "A"
        }
    }

    @staticmethod
    def normalize_transcript_semester(raw_sem: str) -> str:
        """
        Normalizes any extracted semester string into the canonical GradPath format:
        - 'Winter YYYY'
        - 'Spring YYYY'
        - 'Summer round 1 YYYY'
        - 'Summer round 2 YYYY'
        """
        s = str(raw_sem).strip()
        if not s:
            return "Winter 2026"

        years = re.findall(r"\b(20\d{2}|19\d{2})\b", s)
        year = int(years[0]) if years else 2026
        lower = s.lower()

        if re.search(r"\b(round\s*2|r2|summer\s+2)\b", lower):
            return f"Summer round 2 {year}"
        if re.search(r"\b(round\s*1|r1|summer\s+1)\b", lower) or "summer" in lower:
            return f"Summer round 1 {year}"
        if "spring" in lower:
            return f"Spring {year}"
        if "winter" in lower or "fall" in lower or "autumn" in lower or "ws" in lower:
            return f"Winter {year}"

        return f"Winter {year}"

    @classmethod
    def _sanitize_transcript_records(
        cls,
        raw_data: Any,
        known_course_codes: Optional[List[str]] = None,
    ) -> Dict[str, Dict[str, str]]:
        """
        Strictly validates and normalizes the JSON returned by Gemini so that it is
        100% compatible with GradPath's Transcript.records schema:
        {
            "Winter 2026": {
                "CSEN104": "A",
                "PHYS101": "A*"
            }
        }
        """
        if not isinstance(raw_data, dict):
            raise GeminiAPIError(
                "AI did not return a valid JSON object for transcript records.",
                details={"raw_data": raw_data},
            )

        # Unwrap if AI accidentally wrapped the dictionary under 'records' or 'transcript'
        source_dict = raw_data
        for wrapper_key in ("records", "transcript", "semesters", "data"):
            if (
                len(raw_data) == 1
                and wrapper_key in raw_data
                and isinstance(raw_data[wrapper_key], dict)
            ):
                source_dict = raw_data[wrapper_key]
                break

        # Build canonical course code lookup from known catalog codes (and optional code/title dicts)
        catalog_lookup: Dict[str, str] = {}
        title_lookup: Dict[str, str] = {}
        if known_course_codes:
            for item in known_course_codes:
                if isinstance(item, dict):
                    c_code = str(item.get("code", "")).upper().strip()
                    c_title = str(item.get("title", "")).lower().strip()
                    if c_code:
                        compact = re.sub(r"[\s\-_]+", "", c_code)
                        catalog_lookup[c_code] = c_code
                        catalog_lookup[compact] = c_code
                        if c_title:
                            title_lookup[c_title] = c_code
                            title_lookup[re.sub(r"[^a-z0-9]+", "", c_title)] = c_code
                elif item and str(item).strip():
                    canonical = str(item).upper().strip()
                    compact = re.sub(r"[\s\-_]+", "", canonical)
                    catalog_lookup[canonical] = canonical
                    catalog_lookup[compact] = canonical

        sanitized: Dict[str, Dict[str, str]] = {}
        skipped_grades = {"", "IP", "IN PROGRESS", "PENDING", "W", "WITHDRAWN", "EX", "EXEMPT", "N/A", "NONE", "NULL"}

        for raw_sem, sem_courses in source_dict.items():
            if not isinstance(sem_courses, dict):
                continue

            norm_sem = cls.normalize_transcript_semester(str(raw_sem))
            if norm_sem not in sanitized:
                sanitized[norm_sem] = {}

            for raw_code, raw_grade in sem_courses.items():
                if raw_code is None or raw_grade is None:
                    continue
                raw_key_str = str(raw_code).strip()
                code_str = raw_key_str.upper()
                compact_code = re.sub(r"[\s\-_]+", "", code_str)
                lower_key = raw_key_str.lower()
                compact_lower_key = re.sub(r"[^a-z0-9]+", "", lower_key)
                if not compact_code:
                    continue

                final_code = (
                    catalog_lookup.get(code_str)
                    or catalog_lookup.get(compact_code)
                    or title_lookup.get(lower_key)
                    or title_lookup.get(compact_lower_key)
                    or compact_code
                )

                grade_str = str(raw_grade).upper().strip()
                if grade_str in skipped_grades:
                    continue

                # Handle common grade aliases before normalize_grade
                if grade_str in ("PASS", "P"):
                    grade_str = "C"
                elif grade_str in ("FAIL", "FA"):
                    grade_str = "F"

                try:
                    norm_grade = normalize_grade(grade_str)
                    if norm_grade:
                        sanitized[norm_sem][final_code] = norm_grade
                except ValueError:
                    logger.warning(
                        "Skipping unrecognized grade '%s' for course '%s' in semester '%s'",
                        raw_grade,
                        final_code,
                        norm_sem,
                    )
                    continue

        # Remove any semesters that ended up with 0 valid graded courses
        sanitized = {sem: courses for sem, courses in sanitized.items() if courses}
        return sanitized

    def _build_transcript_extraction_prompt(
        self,
        known_course_codes: Optional[List[Any]] = None,
    ) -> tuple[str, str]:
        """Builds the strict system instruction and user prompt for PDF transcript parsing."""
        example_json_str = json.dumps(self.TRANSCRIPT_JSON_EXAMPLE, indent=2)

        system_instruction = (
            "You are a strict, deterministic academic transcript parser for the GradPath advising platform.\n"
            "You will receive a PDF document of a student's academic transcript.\n"
            "Your ONLY task is to extract the student's semester-by-semester course grades and return ONLY a single "
            "valid JSON object matching the exact GradPath transcript `records` format.\n\n"
            "STRICT OUTPUT & SYSTEM COMPATIBILITY GUIDELINES:\n"
            "1. RETURN ONLY RAW JSON: Do NOT return any text, explanation, markdown code fences (no ```json), "
            "comments, or wrapper objects. Do NOT wrap the output in {\"records\": ...} or {\"transcript\": ...}. "
            "The root JSON object MUST directly map semester names to course-grade objects.\n"
            "2. SEMESTER NAME FORMAT (Top-level keys):\n"
            "   Every semester key MUST be formatted as one of the following exact patterns:\n"
            "   - \"Winter YYYY\" (for Winter / Fall / Autumn regular semesters, e.g., \"Winter 2023\", \"Winter 2024\", \"Winter 2025\").\n"
            "   - \"Spring YYYY\" (for Spring regular semesters, e.g., \"Spring 2024\", \"Spring 2025\", \"Spring 2026\").\n"
            "   - \"Summer round 1 YYYY\" or \"Summer round 2 YYYY\" (for short summer terms/rounds, e.g., \"Summer 2026 Round 2\" -> \"Summer round 2 2026\").\n"
            "   - Omit any empty semesters or makeup rounds that contain 0 courses.\n"
            "3. COURSE CODE MATCHING & CURRICULUM INTEGRITY (Inner keys):\n"
            "   - Every course on the transcript MUST be mapped to an authorized course in the Known Course Catalog provided below.\n"
            "   - This catalog represents the valid curriculum for the student's institute, degree, and majors.\n"
            "   - Match each course (by course title or course code) to its exact `code` from the Known Course Catalog (e.g., \"CSEN104\", \"MATH103\", \"DE101\").\n"
            "   - DO NOT fabricate, invent, or hallucinate non-catalog course codes out of nothing.\n"
            "   - If a course appears on the transcript but is NOT in the Known Course Catalog, output its clean UPPERCASE alphanumeric name/code so the system's curriculum verification will detect the missing catalog entry.\n"
            "4. ALLOWED GRADE VALUES (Inner values):\n"
            "   Every grade value MUST be strictly one of these 14 allowed grade strings from GradPath's grading system:\n"
            "   \"A*\", \"A\", \"A-\", \"B+\", \"B\", \"B-\", \"C+\", \"C\", \"C-\", \"D+\", \"D\", \"F\", \"ABS\", \"FF\"\n"
            "   - If the transcript shows \"A+\" (or numeric 0.7), convert it to \"A*\".\n"
            "   - If the transcript shows \"Abs\" (or numeric 5 with Abs), convert it to \"ABS\".\n"
            "   - If the transcript shows numeric German grade weights, convert them strictly as:\n"
            "     0.7 -> \"A*\", 1.0 -> \"A\", 1.3 -> \"A-\", 1.7 (or 1.6) -> \"B+\", 2.0 -> \"B\", 2.3 -> \"B-\", "
            "2.7 -> \"C+\", 3.0 -> \"C\", 3.3 -> \"C-\", 3.7 -> \"D+\", 4.0 -> \"D\", 5.0 -> \"F\".\n"
            "   - Omit any course that has no final grade yet (e.g., in-progress, pending, or ungraded).\n\n"
            "EXAMPLE OF THE EXACT JSON YOU MUST RETURN:\n"
            f"{example_json_str}\n"
        )

        prompt_lines = [
            "Extract all graded courses grouped by semester from the attached transcript PDF.",
            "Return ONLY the raw JSON object matching the exact structure in the example below:",
            example_json_str,
        ]
        if known_course_codes:
            formatted_catalog: List[str] = []
            for item in known_course_codes[:500]:
                if isinstance(item, dict):
                    c_code = str(item.get("code", "")).upper().strip()
                    c_title = str(item.get("title", "")).strip()
                    if c_code:
                        formatted_catalog.append(f"{c_code}: {c_title}" if c_title else c_code)
                elif item and str(item).strip():
                    formatted_catalog.append(str(item).upper().strip())
            if formatted_catalog:
                prompt_lines.append(
                    "\nKnown Course Catalog for the student's institute, degree, and majors curriculum (match transcript course names or codes to these exact course codes):\n"
                    + "\n".join(formatted_catalog)
                )

        return system_instruction, "\n".join(prompt_lines)

    @staticmethod
    def _extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
        """
        Fast local text extraction from PDF bytes (~10ms using pypdf) to avoid
        slow multi-page PDF vision rasterization in Gemini when selectable text exists.
        """
        if PdfReader is None:
            return ""
        try:
            reader = PdfReader(io.BytesIO(pdf_bytes))
            page_texts: List[str] = []
            for idx, page in enumerate(reader.pages):
                txt = (page.extract_text() or "").strip()
                if txt:
                    page_texts.append(f"--- Page {idx + 1} ---\n{txt}")
            return "\n\n".join(page_texts).strip()
        except Exception as exc:
            logger.warning("Fast pypdf text extraction failed, falling back to inline PDF: %s", exc)
            return ""

    def _build_pdf_contents(
        self,
        pdf_bytes: bytes,
        prompt_text: str,
    ) -> List[Dict[str, Any]]:
        """
        Builds the Gemini contents payload for a transcript PDF.
        Uses fast extracted text when the PDF contains selectable text (completes in ~3-4s),
        and falls back to inline_data application/pdf only for scanned image PDFs.
        """
        extracted_text = self._extract_text_from_pdf_bytes(pdf_bytes)
        if len(extracted_text) >= 40:
            return [
                {
                    "role": "user",
                    "parts": [
                        {
                            "text": f"{prompt_text}\n\nEXTRACTED TRANSCRIPT PDF TEXT:\n{extracted_text}",
                        }
                    ],
                }
            ]

        pdf_base64 = base64.b64encode(pdf_bytes).decode("utf-8")
        return [
            {
                "role": "user",
                "parts": [
                    {
                        "inline_data": {
                            "mime_type": "application/pdf",
                            "data": pdf_base64,
                        }
                    },
                    {
                        "text": prompt_text,
                    },
                ],
            }
        ]

    def parse_transcript_pdf(
        self,
        pdf_bytes: bytes,
        known_course_codes: Optional[List[Any]] = None,
        model: Optional[str] = None,
    ) -> Dict[str, Dict[str, str]]:
        """
        Sends a PDF transcript to Gemini AI and returns a strictly validated
        GradPath transcript records dictionary:
        { "Winter 2026": { "CSEN104": "A", ... }, ... }
        """
        if not pdf_bytes:
            raise ValueError("Uploaded PDF file is empty.")

        system_instruction, prompt_text = self._build_transcript_extraction_prompt(known_course_codes)
        contents = self._build_pdf_contents(pdf_bytes, prompt_text)

        config: Dict[str, Any] = {
            "responseMimeType": "application/json",
            "temperature": 0.0,
        }

        res = self.generate_content(
            contents=contents,
            system_instruction=system_instruction,
            generation_config=config,
            model=model,
        )
        text_out = self._clean_json_text(self._parse_response(res))
        try:
            raw_json = json.loads(text_out)
        except json.JSONDecodeError as exc:
            raise GeminiAPIError(
                f"Failed to decode Gemini transcript extraction response as JSON: {text_out}",
                details={"raw_text": text_out},
            ) from exc

        return self._sanitize_transcript_records(raw_json, known_course_codes=known_course_codes)

    async def parse_transcript_pdf_async(
        self,
        pdf_bytes: bytes,
        known_course_codes: Optional[List[Any]] = None,
        model: Optional[str] = None,
    ) -> Dict[str, Dict[str, str]]:
        """
        Asynchronous version of parse_transcript_pdf.
        """
        if not pdf_bytes:
            raise ValueError("Uploaded PDF file is empty.")

        system_instruction, prompt_text = self._build_transcript_extraction_prompt(known_course_codes)
        contents = self._build_pdf_contents(pdf_bytes, prompt_text)

        config: Dict[str, Any] = {
            "responseMimeType": "application/json",
            "temperature": 0.0,
        }

        res = await self.generate_content_async(
            contents=contents,
            system_instruction=system_instruction,
            generation_config=config,
            model=model,
        )
        text_out = self._clean_json_text(self._parse_response(res))
        try:
            raw_json = json.loads(text_out)
        except json.JSONDecodeError as exc:
            raise GeminiAPIError(
                f"Failed to decode Gemini transcript extraction response as JSON: {text_out}",
                details={"raw_text": text_out},
            ) from exc

        return self._sanitize_transcript_records(raw_json, known_course_codes=known_course_codes)

    # --------------------------------------------------------------------------
    # Asynchronous Methods
    # --------------------------------------------------------------------------

    async def send_request_async(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        temperature: Optional[float] = None,
        max_tokens: Optional[int] = None,
        model: Optional[str] = None,
    ) -> str:
        """Asynchronous version of send_request."""
        config: Dict[str, Any] = {}
        if temperature is not None:
            config["temperature"] = temperature
        if max_tokens is not None:
            config["maxOutputTokens"] = max_tokens

        result = await self.generate_content_async(
            contents=prompt,
            system_instruction=system_instruction,
            generation_config=config if config else None,
            model=model,
        )
        return self._parse_response(result)

    async def generate_content_async(
        self,
        contents: Union[str, List[Dict[str, Any]]],
        system_instruction: Optional[str] = None,
        generation_config: Optional[Dict[str, Any]] = None,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Asynchronous version of generate_content."""
        url = self._build_url(model)
        payload = self._build_payload(
            contents=contents,
            system_instruction=system_instruction,
            generation_config=generation_config,
        )
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise GeminiAPIError(f"Gemini request timed out after {self.timeout}s.") from exc
        except httpx.RequestError as exc:
            raise GeminiAPIError(f"Failed to communicate with Gemini API: {str(exc)}") from exc

        if response.status_code != 200:
            error_msg = f"Gemini API returned status code {response.status_code}: {response.text}"
            logger.error(error_msg)
            raise GeminiAPIError(
                message=error_msg,
                status_code=response.status_code,
                details=response.text,
            )

        return response.json()

    async def chat_async(
        self,
        messages: List[Dict[str, str]],
        system_instruction: Optional[str] = None,
        temperature: Optional[float] = None,
        model: Optional[str] = None,
    ) -> str:
        """Asynchronous version of chat."""
        config: Dict[str, Any] = {}
        if temperature is not None:
            config["temperature"] = temperature

        res = await self.generate_content_async(
            contents=messages,
            system_instruction=system_instruction,
            generation_config=config if config else None,
            model=model,
        )
        return self._parse_response(res)

    async def generate_json_async(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        temperature: Optional[float] = None,
        response_schema: Optional[Dict[str, Any]] = None,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Asynchronous version of generate_json."""
        config: Dict[str, Any] = {"responseMimeType": "application/json"}
        if temperature is not None:
            config["temperature"] = temperature
        if response_schema is not None:
            config["responseSchema"] = response_schema

        res = await self.generate_content_async(
            contents=prompt,
            system_instruction=system_instruction,
            generation_config=config,
            model=model,
        )
        text_out = self._clean_json_text(self._parse_response(res))
        try:
            return json.loads(text_out)
        except json.JSONDecodeError as exc:
            raise GeminiAPIError(
                f"Failed to decode Gemini response as JSON: {text_out}",
                details={"raw_text": text_out}
            ) from exc


# ------------------------------------------------------------------------------
# Module-level default instance and convenience functions
# ------------------------------------------------------------------------------

default_ai_service = GeminiService()


def send_request(
    prompt: str,
    system_instruction: Optional[str] = None,
    temperature: Optional[float] = None,
    max_tokens: Optional[int] = None,
    model: Optional[str] = None,
) -> str:
    """
    Convenience function: Send a text request to Gemini and receive the text response.

    Usage:
        from server.src.services.ai import send_request
        response = send_request("Recommend courses for second-year computer science")
    """
    return default_ai_service.send_request(
        prompt=prompt,
        system_instruction=system_instruction,
        temperature=temperature,
        max_tokens=max_tokens,
        model=model,
    )


async def send_request_async(
    prompt: str,
    system_instruction: Optional[str] = None,
    temperature: Optional[float] = None,
    max_tokens: Optional[int] = None,
    model: Optional[str] = None,
) -> str:
    """
    Convenience function: Asynchronously send a request to Gemini and receive the response.

    Usage:
        from server.src.services.ai import send_request_async
        response = await send_request_async("Recommend courses for second-year computer science")
    """
    return await default_ai_service.send_request_async(
        prompt=prompt,
        system_instruction=system_instruction,
        temperature=temperature,
        max_tokens=max_tokens,
        model=model,
    )


def generate_json(
    prompt: str,
    system_instruction: Optional[str] = None,
    temperature: Optional[float] = None,
    response_schema: Optional[Dict[str, Any]] = None,
    model: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Convenience function: Send a request to Gemini and receive a parsed JSON dictionary.
    """
    return default_ai_service.generate_json(
        prompt=prompt,
        system_instruction=system_instruction,
        temperature=temperature,
        response_schema=response_schema,
        model=model,
    )


async def generate_json_async(
    prompt: str,
    system_instruction: Optional[str] = None,
    temperature: Optional[float] = None,
    response_schema: Optional[Dict[str, Any]] = None,
    model: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Convenience function: Asynchronously send a request and receive a parsed JSON dictionary.
    """
    return await default_ai_service.generate_json_async(
        prompt=prompt,
        system_instruction=system_instruction,
        temperature=temperature,
        response_schema=response_schema,
        model=model,
    )


def score_courses_with_ai(
    context_data: Dict[str, Any],
    candidate_codes: List[str],
    model: Optional[str] = None,
) -> Dict[str, float]:
    """
    Convenience function: Evaluates candidate courses using Gemini AI and returns
    a mapping of {course_code: ai_points_out_of_5}.
    """
    return default_ai_service.score_courses(
        context_data=context_data,
        candidate_codes=candidate_codes,
        model=model,
    )


def chat_about_recommendation(
    messages: List[Dict[str, str]],
    ai_context: Optional[Dict[str, Any]],
    recommendation: Dict[str, Any],
    model: Optional[str] = None,
) -> str:
    """
    Convenience function: Multi-turn advisor chat explaining a course recommendation
    using both the scoring input (`ai_context`) and generated semester pathway.
    """
    return default_ai_service.explain_recommendation_chat(
        messages=messages,
        ai_context=ai_context,
        recommendation=recommendation,
        model=model,
    )


def parse_transcript_pdf(
    pdf_bytes: bytes,
    known_course_codes: Optional[List[str]] = None,
    model: Optional[str] = None,
) -> Dict[str, Dict[str, str]]:
    """
    Convenience function: Extracts transcript records JSON from a PDF file using Gemini AI.
    """
    return default_ai_service.parse_transcript_pdf(
        pdf_bytes=pdf_bytes,
        known_course_codes=known_course_codes,
        model=model,
    )


async def parse_transcript_pdf_async(
    pdf_bytes: bytes,
    known_course_codes: Optional[List[str]] = None,
    model: Optional[str] = None,
) -> Dict[str, Dict[str, str]]:
    """
    Convenience function: Asynchronously extracts transcript records JSON from a PDF file using Gemini AI.
    """
    return await default_ai_service.parse_transcript_pdf_async(
        pdf_bytes=pdf_bytes,
        known_course_codes=known_course_codes,
        model=model,
    )


