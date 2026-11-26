from typing import TYPE_CHECKING, Optional

from sqlalchemy import JSON, Enum, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base, TimestampMixin
from app.models.enums import EmploymentType, JobStatus

if TYPE_CHECKING:
    from app.models.application import Application
    from app.models.user import Recruiter


class Job(TimestampMixin, Base):
    __tablename__ = "jobs"

    id: Mapped[int] = mapped_column(primary_key=True)
    recruiter_id: Mapped[int] = mapped_column(ForeignKey("recruiters.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    required_skills: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    preferred_skills: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    min_experience: Mapped[float] = mapped_column(Float, default=0, nullable=False)
    max_experience: Mapped[Optional[float]] = mapped_column(Float)
    required_education: Mapped[Optional[str]] = mapped_column(String(200))
    location: Mapped[Optional[str]] = mapped_column(String(150))
    employment_type: Mapped[EmploymentType] = mapped_column(
        Enum(EmploymentType, name="employment_type"), default=EmploymentType.full_time, nullable=False
    )
    vacancies: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[JobStatus] = mapped_column(Enum(JobStatus, name="job_status"), default=JobStatus.open, nullable=False, index=True)
    scoring_weights: Mapped[Optional[dict]] = mapped_column(JSON)

    recruiter: Mapped["Recruiter"] = relationship()
    applications: Mapped[list["Application"]] = relationship(back_populates="job", cascade="all, delete-orphan")
