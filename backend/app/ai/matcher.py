"""Explainable resume ↔ job matching engine.

Pure functions (no database access) so the engine can be unit-tested in isolation.

Components (each normalised to 0–100):
  * required_skills  – share of required skills found in the candidate profile / resume
  * preferred_skills – share of preferred skills found
  * semantic         – Sentence-Transformer cosine similarity (TF-IDF fallback)
  * experience       – fit of inferred years against the job's min/max range
  * education        – highest degree level against the required level
The final score is the weighted average using configurable weights.
"""
from __future__ import annotations

import logging
import re
import threading
from dataclasses import dataclass, field

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.ai.resume_parser import DEGREE_PATTERNS, redact_protected
from app.ai.skills import normalize_skill, text_mentions_skill
from app.config import settings

logger = logging.getLogger(__name__)

EDUCATION_LABELS = {0: "None", 1: "Diploma", 2: "Bachelor's", 3: "Master's", 4: "Doctorate"}
WEIGHT_KEYS = ("required_skills", "semantic", "experience", "education", "preferred_skills")

# Calibration of raw cosine similarity to a 0–100 scale. Sentence-embedding cosine
# similarity between a resume and a JD realistically lies in ~[0.15, 0.75]; TF-IDF in ~[0.02, 0.45].
SEMANTIC_RANGE = (0.15, 0.75)
TFIDF_RANGE = (0.02, 0.45)


# --------------------------------------------------------------------------- semantic backends

class _EmbeddingModel:
    _lock = threading.Lock()
    _model = None
    _failed = False

    @classmethod
    def get(cls):
        if not settings.USE_EMBEDDINGS or cls._failed:
            return None
        if cls._model is None:
            with cls._lock:
                if cls._model is None and not cls._failed:
                    try:
                        from sentence_transformers import SentenceTransformer

                        logger.info("Loading embedding model %s", settings.EMBEDDING_MODEL)
                        cls._model = SentenceTransformer(settings.EMBEDDING_MODEL, device="cpu")
                    except Exception as exc:  # offline / missing model
                        logger.warning("Embedding model unavailable, falling back to TF-IDF: %s", exc)
                        cls._failed = True
        return cls._model


def _chunks(text: str, words_per_chunk: int = 180, overlap: int = 30) -> list[str]:
    words = text.split()
    if not words:
        return []
    step = words_per_chunk - overlap
    return [" ".join(words[i:i + words_per_chunk]) for i in range(0, max(len(words) - overlap, 1), step)]


def _rescale(value: float, lo: float, hi: float) -> float:
    return float(np.clip((value - lo) / (hi - lo), 0.0, 1.0) * 100)


def tfidf_similarity(resume_text: str, job_text: str) -> float:
    """Raw TF-IDF cosine similarity (0–1)."""
    if not resume_text.strip() or not job_text.strip():
        return 0.0
    vec = TfidfVectorizer(stop_words="english", sublinear_tf=True, ngram_range=(1, 2), token_pattern=r"(?u)\b[\w+#.]+\b")
    try:
        m = vec.fit_transform([job_text, resume_text])
    except ValueError:  # empty vocabulary
        return 0.0
    return float(cosine_similarity(m[0:1], m[1:2])[0][0])


def semantic_similarity(resume_text: str, job_text: str) -> tuple[float | None, str]:
    """Return (raw cosine 0–1 or None, method)."""
    model = _EmbeddingModel.get()
    if model is None:
        return None, "tfidf_fallback"
    r_chunks, j_chunks = _chunks(resume_text), _chunks(job_text)
    if not r_chunks or not j_chunks:
        return 0.0, "sentence_transformer"
    emb_r = model.encode(r_chunks, normalize_embeddings=True, show_progress_bar=False)
    emb_j = model.encode(j_chunks, normalize_embeddings=True, show_progress_bar=False)
    job_vec = emb_j.mean(axis=0)
    job_vec = job_vec / (np.linalg.norm(job_vec) or 1.0)
    sims = emb_r @ job_vec
    top = np.sort(sims)[::-1][:3]
    return float(top.mean()), "sentence_transformer"


# --------------------------------------------------------------------------- scoring

@dataclass
class JobProfile:
    title: str
    description: str
    required_skills: list[str]
    preferred_skills: list[str] = field(default_factory=list)
    min_experience: float = 0.0
    max_experience: float | None = None
    required_education: str | None = None
    weights: dict[str, float] | None = None

    def text(self) -> str:
        return "\n".join([
            self.title, self.description,
            "Required skills: " + ", ".join(self.required_skills),
            "Preferred skills: " + ", ".join(self.preferred_skills),
            f"Education: {self.required_education or ''}",
        ])


@dataclass
class CandidateProfile:
    resume_text: str
    skills: list[str]
    total_experience_years: float | None
    education_levels: list[str] = field(default_factory=list)  # degree strings or level labels


@dataclass
class MatchResult:
    overall_score: float
    required_skill_score: float
    preferred_skill_score: float
    semantic_score: float
    tfidf_score: float
    experience_score: float
    education_score: float
    weights: dict[str, float]
    semantic_method: str
    matched_required: list[str]
    missing_required: list[str]
    matched_preferred: list[str]
    missing_preferred: list[str]
    candidate_experience_years: float | None
    candidate_education_level: str | None
    missing_info: list[str]
    explanation: str


def normalise_weights(weights: dict[str, float] | None) -> dict[str, float]:
    base = dict(settings.default_weights)
    if weights:
        for k in WEIGHT_KEYS:
            if k in weights and weights[k] is not None:
                base[k] = max(0.0, float(weights[k]))
    total = sum(base.values())
    if total <= 0:
        raise ValueError("At least one scoring weight must be positive")
    return {k: round(v / total, 4) for k, v in base.items()}


def education_level(text: str | None) -> int | None:
    if not text:
        return None
    for label_level, label in EDUCATION_LABELS.items():
        if text.strip().lower() == label.lower():
            return label_level
    for level, _, pattern in DEGREE_PATTERNS:
        if pattern.search(text):
            return level
    return None


def _skill_match(job_skills: list[str], cand_skills: set[str], resume_text: str) -> tuple[list[str], list[str]]:
    matched, missing = [], []
    for raw in job_skills:
        canon = normalize_skill(raw)
        if canon.lower() in cand_skills or text_mentions_skill(resume_text, canon):
            matched.append(canon)
        else:
            missing.append(canon)
    return matched, missing


def experience_score(years: float | None, min_exp: float, max_exp: float | None) -> float:
    if years is None:
        return 100.0 if (min_exp or 0) <= 0 else 0.0
    if min_exp and years < min_exp:
        return round(100.0 * years / min_exp, 1)
    if max_exp is not None and years > max_exp:
        return max(70.0, round(100.0 - 10.0 * (years - max_exp), 1))
    return 100.0


def score_candidate(job: JobProfile, cand: CandidateProfile) -> MatchResult:
    weights = normalise_weights(job.weights)
    clean_text = redact_protected(cand.resume_text or "")
    cand_skills = {normalize_skill(s).lower() for s in cand.skills}
    missing_info: list[str] = []

    # Skills
    matched_req, missing_req = _skill_match(job.required_skills, cand_skills, clean_text)
    matched_pref, missing_pref = _skill_match(job.preferred_skills, cand_skills, clean_text)
    req_score = 100.0 * len(matched_req) / len(job.required_skills) if job.required_skills else 100.0
    pref_score = 100.0 * len(matched_pref) / len(job.preferred_skills) if job.preferred_skills else 100.0
    if not cand.skills:
        missing_info.append("No skills could be extracted from the resume")

    # Semantic + TF-IDF baseline
    job_text = job.text()
    tfidf_raw = tfidf_similarity(clean_text, job_text)
    tfidf_score = _rescale(tfidf_raw, *TFIDF_RANGE)
    sem_raw, method = semantic_similarity(clean_text, job_text)
    sem_score = tfidf_score if sem_raw is None else _rescale(sem_raw, *SEMANTIC_RANGE)

    # Experience
    years = cand.total_experience_years
    exp_score = experience_score(years, job.min_experience or 0.0, job.max_experience)
    if years is None:
        missing_info.append("Total years of experience could not be determined from the resume")

    # Education
    req_level = education_level(job.required_education)
    cand_level = max((lvl for lvl in (education_level(e) for e in cand.education_levels) if lvl is not None), default=None)
    if req_level is None:
        edu_score = 100.0
    elif cand_level is None:
        edu_score = 0.0
        missing_info.append("Education level could not be determined from the resume")
    elif cand_level >= req_level:
        edu_score = 100.0
    elif cand_level == req_level - 1:
        edu_score = 50.0
    else:
        edu_score = 0.0

    components = {
        "required_skills": req_score, "semantic": sem_score, "experience": exp_score,
        "education": edu_score, "preferred_skills": pref_score,
    }
    overall = round(sum(components[k] * weights[k] for k in WEIGHT_KEYS), 1)

    # Explanation
    lines = [f"Overall match {overall:.1f}% (weighted average of the components below)."]
    if job.required_skills:
        lines.append(f"Required skills: {len(matched_req)}/{len(job.required_skills)} matched "
                     f"({req_score:.0f}%, weight {weights['required_skills']:.0%})"
                     + (f"; missing: {', '.join(missing_req)}." if missing_req else "."))
    if job.preferred_skills:
        lines.append(f"Preferred skills: {len(matched_pref)}/{len(job.preferred_skills)} matched "
                     f"({pref_score:.0f}%, weight {weights['preferred_skills']:.0%}).")
    sem_label = "Sentence-Transformer" if method == "sentence_transformer" else "TF-IDF (embedding model unavailable)"
    lines.append(f"Semantic similarity ({sem_label}): {sem_score:.0f}% (weight {weights['semantic']:.0%}); "
                 f"TF-IDF baseline {tfidf_score:.0f}%.")
    exp_range = f"{job.min_experience:g}–{job.max_experience:g}" if job.max_experience is not None else f"{job.min_experience:g}+"
    lines.append(f"Experience: {'unknown' if years is None else f'{years:g} yrs'} vs required {exp_range} yrs "
                 f"→ {exp_score:.0f}% (weight {weights['experience']:.0%}).")
    if req_level is not None:
        lines.append(f"Education: {EDUCATION_LABELS.get(cand_level, 'unknown') if cand_level is not None else 'unknown'}"
                     f" vs required {EDUCATION_LABELS[req_level]} → {edu_score:.0f}% (weight {weights['education']:.0%}).")
    lines.append("This score supports recruiter review; it is not a hiring decision.")

    return MatchResult(
        overall_score=overall,
        required_skill_score=round(req_score, 1),
        preferred_skill_score=round(pref_score, 1),
        semantic_score=round(sem_score, 1),
        tfidf_score=round(tfidf_score, 1),
        experience_score=round(exp_score, 1),
        education_score=round(edu_score, 1),
        weights=weights,
        semantic_method=method,
        matched_required=matched_req,
        missing_required=missing_req,
        matched_preferred=matched_pref,
        missing_preferred=missing_pref,
        candidate_experience_years=years,
        candidate_education_level=EDUCATION_LABELS.get(cand_level) if cand_level is not None else None,
        missing_info=missing_info,
        explanation="\n".join(lines),
    )


def split_skill_list(value: str) -> list[str]:
    return [s.strip() for s in re.split(r"[,;\n]", value) if s.strip()]
