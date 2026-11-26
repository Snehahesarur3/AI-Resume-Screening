from typing import TYPE_CHECKING, Optional

from sqlalchemy import JSON, Boolean, Enum, Float, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base, TimestampMixin
from app.models.enums import SkillType

if TYPE_CHECKING:
    from app.models.job import Job
    from app.models.resume import Resume


class ResumeAnalysis(TimestampMixin, Base):
    __tablename__ = "resume_analysis"
    __table_args__ = (UniqueConstraint("resume_id", "job_id", name="uq_analysis_resume_job"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    resume_id: Mapped[int] = mapped_column(ForeignKey("resumes.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    overall_score: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    required_skill_score: Mapped[float] = mapped_column(Float, nullable=False)
    preferred_skill_score: Mapped[float] = mapped_column(Float, nullable=False)
    semantic_score: Mapped[float] = mapped_column(Float, nullable=False)
    tfidf_score: Mapped[float] = mapped_column(Float, nullable=False)
    experience_score: Mapped[float] = mapped_column(Float, nullable=False)
    education_score: Mapped[float] = mapped_column(Float, nullable=False)
    candidate_experience_years: Mapped[Optional[float]] = mapped_column(Float)
    weights: Mapped[dict] = mapped_column(JSON, nullable=False)
    semantic_method: Mapped[str] = mapped_column(String(40), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    missing_info: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    is_stale: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    resume: Mapped["Resume"] = relationship()
    job: Mapped["Job"] = relationship()
    skill_matches: Mapped[list["SkillMatch"]] = relationship(
        back_populates="analysis", cascade="all, delete-orphan", order_by="SkillMatch.id"
    )


class SkillMatch(Base):
    __tablename__ = "skill_matches"

    id: Mapped[int] = mapped_column(primary_key=True)
    analysis_id: Mapped[int] = mapped_column(ForeignKey("resume_analysis.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_name: Mapped[str] = mapped_column(String(100), nullable=False)
    skill_type: Mapped[SkillType] = mapped_column(Enum(SkillType, name="skill_type"), nullable=False)
    matched: Mapped[bool] = mapped_column(Boolean, nullable=False)

    analysis: Mapped[ResumeAnalysis] = relationship(back_populates="skill_matches")
