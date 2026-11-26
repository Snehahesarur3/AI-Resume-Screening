from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db, utcnow
from app.models import (Application, ApplicationStatus, Candidate, CandidateSkill, Interview, InterviewStatus, Job,
                        JobStatus, Resume, ResumeAnalysis, SkillMatch, SkillType, User)
from app.services.serializers import application_out
from app.utils.deps import require_recruiter

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])

_ANALYSIS_JOIN = (ResumeAnalysis.resume_id == Application.resume_id) & (ResumeAnalysis.job_id == Application.job_id)


@router.get("/summary")
def summary(_: User = Depends(require_recruiter), db: Session = Depends(get_db)):
    status_counts = dict(db.execute(select(Application.status, func.count()).group_by(Application.status)).all())
    total_apps = sum(status_counts.values())
    shortlisted_or_later = sum(status_counts.get(s, 0) for s in (
        ApplicationStatus.shortlisted, ApplicationStatus.interview_scheduled, ApplicationStatus.selected))
    selected = status_counts.get(ApplicationStatus.selected, 0)

    recent = db.scalars(select(Application).options(selectinload(Application.candidate), selectinload(Application.job))
                        .order_by(Application.created_at.desc(), Application.id.desc()).limit(8)).all()
    analyses = {(a.resume_id, a.job_id): a for a in db.scalars(select(ResumeAnalysis).where(
        ResumeAnalysis.resume_id.in_([r.resume_id for r in recent if r.resume_id]))).all()} if recent else {}

    top_rows = db.execute(
        select(Application, ResumeAnalysis.overall_score).join(ResumeAnalysis, _ANALYSIS_JOIN)
        .options(selectinload(Application.candidate), selectinload(Application.job))
        .where(Application.status != ApplicationStatus.rejected)
        .order_by(ResumeAnalysis.overall_score.desc()).limit(5)).all()

    return {
        "total_jobs": db.scalar(select(func.count(Job.id))) or 0,
        "open_jobs": db.scalar(select(func.count(Job.id)).where(Job.status == JobStatus.open)) or 0,
        "total_applications": total_apps,
        "total_candidates": db.scalar(select(func.count(Candidate.id))) or 0,
        "resumes_screened": db.scalar(select(func.count(func.distinct(ResumeAnalysis.resume_id)))) or 0,
        "total_resumes": db.scalar(select(func.count(Resume.id))) or 0,
        "shortlisted": status_counts.get(ApplicationStatus.shortlisted, 0),
        "awaiting_review": status_counts.get(ApplicationStatus.applied, 0) + status_counts.get(ApplicationStatus.under_review, 0),
        "interviews_scheduled": db.scalar(select(func.count(Interview.id)).where(
            Interview.status == InterviewStatus.scheduled, Interview.scheduled_at >= utcnow())) or 0,
        "selected": selected,
        "shortlist_rate": round(100 * shortlisted_or_later / total_apps, 1) if total_apps else 0.0,
        "selection_rate": round(100 * selected / total_apps, 1) if total_apps else 0.0,
        "avg_match_score": round(float(avg), 1) if (avg := db.scalar(
            select(func.avg(ResumeAnalysis.overall_score)).join(Application, _ANALYSIS_JOIN))) is not None else None,
        "status_breakdown": {s.value: status_counts.get(s, 0) for s in ApplicationStatus},
        "recent_applications": [application_out(a, analyses.get((a.resume_id, a.job_id))) for a in recent],
        "top_candidates": [{
            "application_id": app.id, "candidate_id": app.candidate_id, "candidate_name": app.candidate.full_name,
            "job_id": app.job_id, "job_title": app.job.title, "overall_score": score, "status": app.status.value,
        } for app, score in top_rows],
    }


@router.get("/analytics")
def analytics(_: User = Depends(require_recruiter), db: Session = Depends(get_db)):
    per_job = db.execute(
        select(Job.id, Job.title, func.count(Application.id), func.avg(ResumeAnalysis.overall_score))
        .outerjoin(Application, Application.job_id == Job.id)
        .outerjoin(ResumeAnalysis, _ANALYSIS_JOIN)
        .group_by(Job.id, Job.title).order_by(func.count(Application.id).desc())
    ).all()
    status_by_job = db.execute(select(Application.job_id, Application.status, func.count())
                               .group_by(Application.job_id, Application.status)).all()
    sb: dict[int, dict] = {}
    for job_id, st, n in status_by_job:
        sb.setdefault(job_id, {})[st.value] = n

    buckets = {"0-20": 0, "20-40": 0, "40-60": 0, "60-80": 0, "80-100": 0}
    for (score,) in db.execute(select(ResumeAnalysis.overall_score).join(
            Application, _ANALYSIS_JOIN)).all():
        idx = min(int(score // 20), 4)
        buckets[list(buckets)[idx]] += 1

    since = utcnow() - timedelta(days=29)
    timeline: dict[str, int] = {}
    for (created,) in db.execute(select(Application.created_at).where(Application.created_at >= since)).all():
        key = created.date().isoformat()
        timeline[key] = timeline.get(key, 0) + 1
    days = [(since + timedelta(days=i)).date().isoformat() for i in range(30)]

    top_skills = db.execute(select(CandidateSkill.skill_name, func.count()).group_by(CandidateSkill.skill_name)
                            .order_by(func.count().desc()).limit(12)).all()

    missing_skills = db.execute(
        select(SkillMatch.skill_name, func.count()).join(ResumeAnalysis).join(Application, _ANALYSIS_JOIN)
        .where(SkillMatch.matched.is_(False), SkillMatch.skill_type == SkillType.required)
        .group_by(SkillMatch.skill_name).order_by(func.count().desc()).limit(10)).all()

    funnel_order = ["Applied", "Under Review", "Shortlisted", "Interview Scheduled", "Selected"]
    totals = dict(db.execute(select(Application.status, func.count()).group_by(Application.status)).all())
    total = sum(totals.values())
    # Funnel: count of applications that reached at least this stage (rejected/on-hold counted at Applied only).
    reached = []
    for i, stage in enumerate(funnel_order):
        later = funnel_order[i:]
        n = sum(totals.get(ApplicationStatus(s), 0) for s in later)
        reached.append({"stage": stage, "count": total if i == 0 else n})

    return {
        "jobs": [{"job_id": j, "title": t, "applications": n, "avg_score": round(float(avg), 1) if avg is not None else None,
                  "status_breakdown": sb.get(j, {})} for j, t, n, avg in per_job],
        "score_distribution": [{"range": k, "count": v} for k, v in buckets.items()],
        "applications_timeline": [{"date": d, "count": timeline.get(d, 0)} for d in days],
        "top_skills": [{"skill": s, "count": n} for s, n in top_skills],
        "common_missing_skills": [{"skill": s, "count": n} for s, n in missing_skills],
        "funnel": reached,
    }
