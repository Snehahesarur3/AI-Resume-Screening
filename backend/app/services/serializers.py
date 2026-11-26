"""Convert ORM objects to API response dicts where a flat shape is needed."""
from app.models import Application, Interview, RecruiterFeedback, ResumeAnalysis, User


def user_out(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at,
        "recruiter": user.recruiter,
        "candidate_id": user.candidate.id if user.candidate else None,
    }


def application_out(app: Application, analysis: ResumeAnalysis | None) -> dict:
    cand = app.candidate
    return {
        "id": app.id,
        "candidate_id": cand.id,
        "candidate_name": cand.full_name,
        "candidate_email": cand.email,
        "candidate_experience": cand.total_experience_years,
        "candidate_location": cand.location,
        "candidate_skills": [s.skill_name for s in cand.skills],
        "job_id": app.job_id,
        "job_title": app.job.title,
        "resume_id": app.resume_id,
        "status": app.status,
        "status_note": app.status_note,
        "source": app.source,
        "cover_note": app.cover_note,
        "overall_score": analysis.overall_score if analysis else None,
        "applied_at": app.created_at,
        "updated_at": app.updated_at,
    }


def interview_out(iv: Interview) -> dict:
    app = iv.application
    return {
        "id": iv.id,
        "application_id": app.id,
        "candidate_id": app.candidate_id,
        "candidate_name": app.candidate.full_name,
        "job_id": app.job_id,
        "job_title": app.job.title,
        "scheduled_at": iv.scheduled_at,
        "duration_minutes": iv.duration_minutes,
        "mode": iv.mode,
        "location_or_link": iv.location_or_link,
        "interviewer": iv.interviewer,
        "round_name": iv.round_name,
        "status": iv.status,
        "created_at": iv.created_at,
    }


def feedback_out(fb: RecruiterFeedback) -> dict:
    return {
        "id": fb.id,
        "application_id": fb.application_id,
        "interview_id": fb.interview_id,
        "recruiter_name": fb.recruiter.user.full_name if fb.recruiter and fb.recruiter.user else None,
        "rating": fb.rating,
        "recommendation": fb.recommendation,
        "comments": fb.comments,
        "created_at": fb.created_at,
    }
