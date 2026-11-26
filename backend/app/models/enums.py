import enum


class UserRole(str, enum.Enum):
    recruiter = "recruiter"
    candidate = "candidate"


class JobStatus(str, enum.Enum):
    draft = "draft"
    open = "open"
    closed = "closed"


class EmploymentType(str, enum.Enum):
    full_time = "full_time"
    part_time = "part_time"
    contract = "contract"
    internship = "internship"
    remote = "remote"


class ParseStatus(str, enum.Enum):
    parsed = "parsed"
    partial = "partial"
    empty = "empty"
    scanned = "scanned"
    failed = "failed"


class ApplicationStatus(str, enum.Enum):
    applied = "Applied"
    under_review = "Under Review"
    shortlisted = "Shortlisted"
    interview_scheduled = "Interview Scheduled"
    selected = "Selected"
    rejected = "Rejected"
    on_hold = "On Hold"


class SkillType(str, enum.Enum):
    required = "required"
    preferred = "preferred"


class InterviewMode(str, enum.Enum):
    online = "online"
    onsite = "onsite"
    phone = "phone"


class InterviewStatus(str, enum.Enum):
    scheduled = "scheduled"
    completed = "completed"
    cancelled = "cancelled"
    no_show = "no_show"


class Recommendation(str, enum.Enum):
    strong_hire = "strong_hire"
    hire = "hire"
    hold = "hold"
    no_hire = "no_hire"
