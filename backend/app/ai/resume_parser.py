"""Heuristic resume parser.

Turns raw resume text into structured data. Everything is best-effort: values that
cannot be found are returned as ``None`` / empty lists and listed in
``uncertain_fields`` so the UI can ask the user to confirm or correct them.

Protected characteristics (gender, age/date of birth, religion, ethnicity, marital
status, nationality, disability) are deliberately NOT extracted.
"""
from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from datetime import date

from app.ai.skills import extract_skills

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?<!\d)(\+?\d{1,3}[\s\-.]?)?(\(?\d{2,5}\)?[\s\-.]?)?\d{3,5}[\s\-.]?\d{3,5}(?!\d)")
URL_RE = re.compile(r"(https?://\S+|www\.\S+|linkedin\.com/\S+|github\.com/\S+)", re.IGNORECASE)

SECTION_ALIASES: dict[str, list[str]] = {
    "summary": ["summary", "profile", "professional summary", "career objective", "objective", "about me", "profile summary"],
    "skills": ["skills", "technical skills", "key skills", "core competencies", "technologies", "tech stack",
               "skill set", "skills summary", "technical expertise", "tools and technologies", "tools & technologies"],
    "experience": ["experience", "work experience", "professional experience", "employment history",
                   "work history", "employment", "internships", "internship", "career history"],
    "education": ["education", "academic background", "academics", "educational qualifications",
                  "qualifications", "academic qualifications", "education and training"],
    "projects": ["projects", "academic projects", "personal projects", "key projects", "project experience"],
    "certifications": ["certifications", "certificates", "licenses & certifications", "certification",
                       "courses", "training", "licenses and certifications"],
    "personal": ["personal details", "personal information", "personal profile", "declaration", "hobbies",
                 "interests", "languages known", "achievements", "awards", "extracurricular activities"],
}
_HEADING_LOOKUP = {alias: sec for sec, aliases in SECTION_ALIASES.items() for alias in aliases}

MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], start=1)}
_MONTH = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
_DATE = rf"(?:{_MONTH}\.?\s*,?\s*\d{{4}}|\d{{1,2}}[/\-.]\d{{4}}|\d{{4}})"
_PRESENT = r"(?:present|current|now|till\s+date|to\s+date|ongoing)"
DATE_RANGE_RE = re.compile(rf"({_DATE})\s*(?:-|–|—|to|till|until)\s*({_DATE}|{_PRESENT})", re.IGNORECASE)
EXPLICIT_YEARS_RE = re.compile(
    r"(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\s*(?:of\s+)?(?:total\s+|overall\s+|professional\s+|industry\s+|work\s+)?(?:experience|exp)",
    re.IGNORECASE,
)

DEGREE_PATTERNS: list[tuple[int, str, re.Pattern]] = [
    (4, "Doctorate", re.compile(r"\b(ph\.?\s?d|doctorate|doctor of philosophy)\b", re.I)),
    (3, "Master's", re.compile(r"\b(m\.?\s?tech|m\.?\s?e\b|m\.?\s?sc|m\.?\s?s\b|mca|mba|m\.?\s?com|master'?s?|post\s?graduate|pgdm)\b", re.I)),
    (2, "Bachelor's", re.compile(r"\b(b\.?\s?tech|b\.?\s?e\b|b\.?\s?sc|bca|bba|b\.?\s?com|b\.?\s?a\b|bachelor'?s?|undergraduate|b\.?\s?s\b)\b", re.I)),
    (1, "Diploma", re.compile(r"\b(diploma|associate degree|polytechnic)\b", re.I)),
]

COMPANY_SUFFIX_RE = re.compile(
    r"\b([A-Z][\w&.\- ]{1,60}?\s(?:Pvt\.?\s?Ltd\.?|Private Limited|Ltd\.?|Limited|Inc\.?|LLC|LLP|Corp(?:oration)?\.?|"
    r"Technologies|Technology|Solutions|Systems|Software|Labs|Consulting|Services|Infotech|Group|Bank))\b"
)
_ROLE_WORDS = re.compile(
    r"\b(engineer|developer|intern|analyst|manager|lead|architect|consultant|designer|scientist|administrator|"
    r"specialist|associate|trainee|tester|programmer|officer|executive|head|director)\b", re.I)

_PROTECTED_RE = re.compile(
    r"\b(gender|sex|date of birth|d\.?o\.?b|age|religion|caste|ethnicity|race|marital status|married|unmarried|"
    r"nationality|disability|father'?s name|mother'?s name|spouse)\b", re.I)


@dataclass
class ParsedResume:
    full_name: str | None = None
    email: str | None = None
    phone: str | None = None
    location: str | None = None
    headline: str | None = None
    summary: str | None = None
    skills: dict[str, str] = field(default_factory=dict)
    education: list[dict] = field(default_factory=list)
    experience: list[dict] = field(default_factory=list)
    companies: list[str] = field(default_factory=list)
    projects: list[dict] = field(default_factory=list)
    certifications: list[str] = field(default_factory=list)
    total_experience_years: float | None = None
    experience_source: str | None = None  # date_ranges | stated | None
    highest_education_level: int | None = None
    uncertain_fields: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return asdict(self)


# --------------------------------------------------------------------------- helpers

def _clean_lines(text: str) -> list[str]:
    lines = []
    for raw in text.replace("\r", "\n").split("\n"):
        line = re.sub(r"[ \t ]+", " ", raw).strip()
        if line:
            lines.append(line)
    return lines


def _heading_key(line: str) -> str | None:
    candidate = re.sub(r"[:\-–|_*#•]+$", "", line).strip().lower()
    candidate = re.sub(r"^[\W_]+", "", candidate)
    if len(candidate) > 45:
        return None
    return _HEADING_LOOKUP.get(candidate)


def split_sections(lines: list[str]) -> dict[str, list[str]]:
    sections: dict[str, list[str]] = {"header": []}
    current = "header"
    for line in lines:
        key = _heading_key(line)
        if key:
            current = key
            sections.setdefault(current, [])
            continue
        # "Skills: Java, Python" inline heading
        m = re.match(r"^([A-Za-z &]{3,40}):\s*(.+)$", line)
        if m and _HEADING_LOOKUP.get(m.group(1).strip().lower()):
            sec = _HEADING_LOOKUP[m.group(1).strip().lower()]
            sections.setdefault(sec, []).append(m.group(2))
            continue
        sections.setdefault(current, []).append(line)
    return sections


def _strip_bullet(line: str) -> str:
    return re.sub(r"^[\s•●▪◦*\-–·>]+", "", line).strip()


def _is_bullet(line: str) -> bool:
    return bool(re.match(r"^[•●▪◦*\-–·>]", line.strip()))


def _parse_date(token: str, is_end: bool = False) -> date | None:
    token = token.strip().lower().replace(",", " ")
    if re.fullmatch(_PRESENT, token, re.I):
        return date.today()
    m = re.match(rf"({_MONTH})\.?\s*(\d{{4}})", token, re.I)
    if m:
        return date(int(m.group(2)), MONTHS[m.group(1)[:3].lower()], 1)
    m = re.match(r"(\d{1,2})[/\-.](\d{4})", token)
    if m and 1 <= int(m.group(1)) <= 12:
        return date(int(m.group(2)), int(m.group(1)), 1)
    m = re.match(r"(\d{4})", token)
    if m:
        return date(int(m.group(1)), 12 if is_end else 1, 1)
    return None


def _merge_years(intervals: list[tuple[date, date]]) -> float:
    intervals = sorted((s, e) for s, e in intervals if e >= s)
    merged: list[list[date]] = []
    for s, e in intervals:
        if merged and s <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    months = sum((e.year - s.year) * 12 + (e.month - s.month) + 1 for s, e in merged)
    return round(months / 12, 1)


# --------------------------------------------------------------------------- field extractors

def extract_email(text: str) -> str | None:
    m = EMAIL_RE.search(text)
    return m.group(0).rstrip(".").lower() if m else None


def extract_phone(text: str) -> str | None:
    for m in PHONE_RE.finditer(text):
        candidate = m.group(0).strip()
        digits = re.sub(r"\D", "", candidate)
        if not 10 <= len(digits) <= 15:
            continue
        # skip year ranges like "2018 - 2021"
        if re.fullmatch(r"(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}", candidate):
            continue
        return candidate
    return None


def extract_name(header_lines: list[str], email: str | None) -> str | None:
    for line in header_lines[:6]:
        clean = re.sub(r"(?i)^(name|resume|curriculum vitae|cv)\s*[:\-]?\s*", "", line).strip()
        if not clean or EMAIL_RE.search(clean) or URL_RE.search(clean) or re.search(r"\d", clean):
            continue
        if _heading_key(clean):
            continue
        words = clean.replace(",", " ").split()
        if 2 <= len(words) <= 4 and all(re.fullmatch(r"[A-Za-z][A-Za-z.'\-]*", w) for w in words):
            if _ROLE_WORDS.search(clean):
                continue
            return " ".join(w if w.isupper() and len(w) <= 2 else w.capitalize() if w.isupper() else w for w in words)
    if email:  # fallback: derive nothing (would be fabrication) – leave None
        return None
    return None


def extract_location(header_lines: list[str], text: str) -> str | None:
    m = re.search(r"(?im)^\s*(?:location|address|city|based in|current location)\s*[:\-]\s*(.+)$", text)
    if m:
        return m.group(1).strip()[:150]
    for line in header_lines[:8]:
        for part in re.split(r"[|•·]", line):
            part = part.strip()
            if EMAIL_RE.search(part) or URL_RE.search(part) or re.search(r"\d{3}", part):
                continue
            if re.fullmatch(r"[A-Z][A-Za-z .]+,\s*[A-Z][A-Za-z .]+(,\s*[A-Z][A-Za-z .]+)?", part) and len(part) <= 60:
                return part
    return None


def extract_education(section: list[str], full_lines: list[str]) -> tuple[list[dict], int | None]:
    source = section or [line for line in full_lines if any(p.search(line) for _, _, p in DEGREE_PATTERNS)]
    entries: list[dict] = []
    highest: int | None = None
    for line in source:
        clean = _strip_bullet(line)
        if _PROTECTED_RE.search(clean):
            continue
        for level, label, pattern in DEGREE_PATTERNS:
            if pattern.search(clean):
                year = re.findall(r"(?:19|20)\d{2}", clean)
                entries.append({"degree": clean[:200], "level": label, "year": year[-1] if year else None})
                highest = max(highest or 0, level)
                break
        else:
            if entries and not entries[-1].get("institution") and re.search(
                    r"(?i)(university|college|institute|school|academy|iit|nit)", clean):
                entries[-1]["institution"] = clean[:200]
    return entries, highest


def extract_experience(section: list[str]) -> tuple[list[dict], list[str], list[tuple[date, date]]]:
    entries: list[dict] = []
    companies: list[str] = []
    intervals: list[tuple[date, date]] = []
    current: dict | None = None

    for line in section:
        clean = _strip_bullet(line)
        dr = DATE_RANGE_RE.search(clean)
        if dr and not _is_bullet(line):
            start = _parse_date(dr.group(1))
            end = _parse_date(dr.group(2), is_end=True)
            if start and end:
                intervals.append((start, end))
            title_part = (clean[: dr.start()] + clean[dr.end():]).strip(" |,-–—()")
            current = {"title": title_part[:200] or None, "start": dr.group(1), "end": dr.group(2), "details": []}
            entries.append(current)
        elif current is not None and (_is_bullet(line) or len(clean) > 90):
            current["details"].append(clean[:300])
        elif current is not None and not current["details"] and len(clean) <= 90:
            current["title"] = f"{current['title']} — {clean}" if current["title"] else clean
        else:
            current = {"title": clean[:200], "start": None, "end": None, "details": []}
            entries.append(current)

        cm = COMPANY_SUFFIX_RE.search(clean)
        if cm:
            name = cm.group(1).strip(" ,|-")
            if name not in companies:
                companies.append(name)

    for e in entries:
        if not e["title"]:
            continue
        parts = re.split(r"\s+(?:at|@)\s+|\s*[|,]\s*|\s+[-–—]\s+", e["title"])
        for part in parts:
            part = part.strip()
            if part and not _ROLE_WORDS.search(part) and part[0].isupper() and 2 <= len(part) <= 60 \
                    and not DATE_RANGE_RE.search(part) and part not in companies and e["start"]:
                companies.append(part)
                break
    return entries, companies[:15], intervals


def extract_projects(section: list[str]) -> list[dict]:
    projects: list[dict] = []
    for line in section:
        clean = _strip_bullet(line)
        if not clean:
            continue
        if _is_bullet(line) and projects:
            projects[-1]["description"] = (projects[-1]["description"] + " " + clean).strip()[:800]
        elif len(clean) <= 100 and not clean.endswith("."):
            projects.append({"title": clean, "description": ""})
        elif projects:
            projects[-1]["description"] = (projects[-1]["description"] + " " + clean).strip()[:800]
        else:
            projects.append({"title": clean[:100], "description": clean[100:800]})
    return projects[:20]


def redact_protected(text: str) -> str:
    """Remove lines that mention protected characteristics before scoring."""
    return "\n".join(line for line in text.split("\n") if not _PROTECTED_RE.search(line))


# --------------------------------------------------------------------------- main entry

def parse_resume(text: str) -> ParsedResume:
    lines = _clean_lines(text)
    sections = split_sections(lines)
    result = ParsedResume()

    result.email = extract_email(text)
    result.phone = extract_phone("\n".join(sections.get("header", [])[:15]) or text) or extract_phone(text)
    result.full_name = extract_name(sections.get("header", []) or lines, result.email)
    result.location = extract_location(sections.get("header", []) or lines[:8], text)

    summary_lines = sections.get("summary", [])
    result.summary = " ".join(summary_lines)[:1500] or None

    skills_text = "\n".join(sections.get("skills", []))
    result.skills = extract_skills(redact_protected(text), skills_text or None)

    result.education, result.highest_education_level = extract_education(sections.get("education", []), lines)

    exp_entries, companies, intervals = extract_experience(sections.get("experience", []))
    result.experience = exp_entries
    result.companies = companies
    if intervals:
        result.total_experience_years = _merge_years(intervals)
        result.experience_source = "date_ranges"
    else:
        stated = [float(m.group(1)) for m in EXPLICIT_YEARS_RE.finditer(text)]
        if stated:
            result.total_experience_years = max(stated)
            result.experience_source = "stated"

    result.projects = extract_projects(sections.get("projects", []))
    result.certifications = [_strip_bullet(l)[:200] for l in sections.get("certifications", []) if _strip_bullet(l)][:20]

    header = sections.get("header", [])
    for line in header[1:4]:
        if _ROLE_WORDS.search(line) and not EMAIL_RE.search(line) and len(line) <= 120:
            result.headline = line
            break

    for fname in ("full_name", "email", "phone", "location", "total_experience_years"):
        if getattr(result, fname) in (None, ""):
            result.uncertain_fields.append(fname)
    if not result.education:
        result.uncertain_fields.append("education")
    if not result.skills:
        result.uncertain_fields.append("skills")
    if result.experience_source == "stated":
        result.uncertain_fields.append("total_experience_years (stated, not verified by dates)")
    return result
