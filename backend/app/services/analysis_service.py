"""Runs the matching engine for (resume, job) pairs and persists the result."""
import logging

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.ai.matcher import CandidateProfile, JobProfile, score_candidate
from app.models import Application, Job, Resume, ResumeAnalysis, SkillMatch, SkillType

logger = logging.getLogger(__name__)


def job_profile(job: Job) -> JobProfile:
    return JobProfile(
        title=job.title,
        description=job.description,
        required_skills=list(job.required_skills or []),
        preferred_skills=list(job.preferred_skills or []),
        min_experience=job.min_experience or 0.0,
        max_experience=job.max_experience,
        required_education=job.required_education,
        weights=job.scoring_weights,
    )


def candidate_profile(resume: Resume) -> CandidateProfile:
    cand = resume.candidate
    edu = []
    for e in cand.education or []:
        if isinstance(e, dict):
            edu.extend(str(e.get(k)) for k in ("level", "degree") if e.get(k))
        elif e:
            edu.append(str(e))
    return CandidateProfile(
        resume_text=resume.raw_text or "",
        skills=[s.skill_name for s in cand.skills],
        total_experience_years=cand.total_experience_years,
        education_levels=edu,
    )


def analyze(db: Session, resume: Resume, job: Job, commit: bool = True) -> ResumeAnalysis:
    result = score_candidate(job_profile(job), candidate_profile(resume))
    analysis = db.scalar(select(ResumeAnalysis).where(ResumeAnalysis.resume_id == resume.id, ResumeAnalysis.job_id == job.id))
    if analysis is None:
        analysis = ResumeAnalysis(resume_id=resume.id, job_id=job.id)
        db.add(analysis)
    for attr in ("overall_score", "required_skill_score", "preferred_skill_score", "semantic_score", "tfidf_score",
                 "experience_score", "education_score", "weights", "semantic_method", "explanation",
                 "missing_info", "candidate_experience_years"):
        setattr(analysis, attr, getattr(result, attr))
    analysis.is_stale = False
    analysis.skill_matches.clear()
    for name in result.matched_required:
        analysis.skill_matches.append(SkillMatch(skill_name=name, skill_type=SkillType.required, matched=True))
    for name in result.missing_required:
        analysis.skill_matches.append(SkillMatch(skill_name=name, skill_type=SkillType.required, matched=False))
    for name in result.matched_preferred:
        analysis.skill_matches.append(SkillMatch(skill_name=name, skill_type=SkillType.preferred, matched=True))
    for name in result.missing_preferred:
        analysis.skill_matches.append(SkillMatch(skill_name=name, skill_type=SkillType.preferred, matched=False))
    if commit:
        db.commit()
        db.refresh(analysis)
    else:
        db.flush()
    logger.info("Analysis resume=%s job=%s score=%.1f method=%s", resume.id, job.id, result.overall_score, result.semantic_method)
    return analysis


def get_or_analyze(db: Session, resume: Resume, job: Job) -> ResumeAnalysis:
    analysis = db.scalar(select(ResumeAnalysis).where(ResumeAnalysis.resume_id == resume.id, ResumeAnalysis.job_id == job.id))
    if analysis is None or analysis.is_stale:
        analysis = analyze(db, resume, job)
    return analysis


def mark_job_stale(db: Session, job_id: int) -> None:
    db.execute(update(ResumeAnalysis).where(ResumeAnalysis.job_id == job_id).values(is_stale=True))


def mark_candidate_stale(db: Session, candidate_id: int) -> None:
    resume_ids = select(Resume.id).where(Resume.candidate_id == candidate_id)
    db.execute(update(ResumeAnalysis).where(ResumeAnalysis.resume_id.in_(resume_ids)).values(is_stale=True))


def latest_analysis_for_application(db: Session, app: Application) -> ResumeAnalysis | None:
    if app.resume_id is None:
        return None
    return db.scalar(select(ResumeAnalysis).where(ResumeAnalysis.resume_id == app.resume_id,
                                                  ResumeAnalysis.job_id == app.job_id))
