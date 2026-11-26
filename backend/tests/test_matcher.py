import pytest

from app.ai.matcher import CandidateProfile, JobProfile, experience_score, normalise_weights, score_candidate
from app.ai.resume_parser import parse_resume
from tests.conftest import JOB_PAYLOAD, SAMPLE_RESUME, WEAK_RESUME


def _job(**kw):
    base = {k: JOB_PAYLOAD[k] for k in ("title", "description", "required_skills", "preferred_skills",
                                        "min_experience", "max_experience", "required_education")}
    base.update(kw)
    return JobProfile(**base)


def _cand(text):
    p = parse_resume(text)
    return CandidateProfile(resume_text=text, skills=list(p.skills), total_experience_years=p.total_experience_years,
                            education_levels=[e["level"] for e in p.education])


def test_strong_candidate_scores_high_and_explains():
    r = score_candidate(_job(), _cand(SAMPLE_RESUME))
    assert r.required_skill_score == 100.0
    assert r.missing_required == []
    assert r.experience_score == 100.0
    assert r.education_score == 100.0
    assert "Docker" in r.matched_preferred and "AWS" in r.missing_preferred
    assert r.overall_score >= 75
    assert "not a hiring decision" in r.explanation
    assert 0 <= r.semantic_score <= 100 and 0 <= r.tfidf_score <= 100


def test_weak_candidate_scores_lower_with_missing_skills():
    strong = score_candidate(_job(), _cand(SAMPLE_RESUME))
    weak = score_candidate(_job(), _cand(WEAK_RESUME))
    assert weak.overall_score < strong.overall_score
    assert "Spring Boot" in weak.missing_required
    assert weak.experience_score < 100


def test_weights_are_configurable_and_normalised():
    w = normalise_weights({"required_skills": 2, "semantic": 0, "experience": 0, "education": 0, "preferred_skills": 0})
    assert w["required_skills"] == 1.0 and sum(w.values()) == pytest.approx(1.0)
    r = score_candidate(_job(weights={"required_skills": 1, "semantic": 0, "experience": 0, "education": 0}),
                        _cand(SAMPLE_RESUME))
    assert r.overall_score == 100.0
    with pytest.raises(ValueError):
        normalise_weights({k: 0 for k in ("required_skills", "semantic", "experience", "education", "preferred_skills")})


def test_experience_scoring_rules():
    assert experience_score(3, 2, 4) == 100
    assert experience_score(1, 2, 4) == 50
    assert experience_score(6, 2, 4) == 80
    assert experience_score(20, 2, 4) == 70
    assert experience_score(None, 2, 4) == 0  # unknown is flagged, never guessed
    assert experience_score(None, 0, None) == 100


def test_unknown_information_is_flagged_not_fabricated():
    r = score_candidate(_job(), CandidateProfile(resume_text="Java developer", skills=["Java"],
                                                 total_experience_years=None, education_levels=[]))
    assert r.candidate_experience_years is None
    assert any("experience" in m.lower() for m in r.missing_info)
    assert any("education" in m.lower() for m in r.missing_info)
    assert r.education_score == 0


def test_tfidf_fallback_used_when_embeddings_disabled():
    r = score_candidate(_job(), _cand(SAMPLE_RESUME))
    assert r.semantic_method == "tfidf_fallback"
    assert r.semantic_score == r.tfidf_score
