import pytest

from app.ai.resume_parser import parse_resume, redact_protected
from app.ai.skills import extract_skills, normalize_skill, text_mentions_skill
from app.ai.text_extraction import ExtractionError, extract_text
from tests.conftest import SAMPLE_RESUME, make_docx, make_pdf


def test_skill_extraction_boundaries():
    skills = extract_skills("Experienced in JavaScript, C++, C#, .NET Core and Node.js. Used REST APIs.")
    assert {"JavaScript", "C++", "C#", ".NET", "Node.js", "REST API"} <= skills.keys()
    assert "Java" not in skills  # "JavaScript" must not match "Java"


def test_ambiguous_skills_only_in_skills_section():
    prose = "I like to go hiking and rest on weekends."
    assert "Go" not in extract_skills(prose)
    assert "Go" in extract_skills(prose + "\nGo, R", skills_section="Go, R")


def test_longer_skill_does_not_double_count_shorter_one():
    section = "Spring Boot, React Native, Node.js"
    skills = extract_skills("Skills\n" + section, skills_section=section)
    assert {"Spring Boot", "React Native", "Node.js"} <= skills.keys()
    assert "Spring" not in skills and "React.js" not in skills
    # ...but a separate mention of the shorter skill still counts
    both = "Spring Boot, Spring MVC, React Native, React"
    skills = extract_skills(both, skills_section=both)
    assert {"Spring Boot", "Spring", "React Native", "React.js"} <= skills.keys()


def test_normalize_skill_aliases():
    assert normalize_skill("reactjs") == "React.js"
    assert normalize_skill("Core Java") == "Java"
    assert normalize_skill("k8s") == "Kubernetes"
    assert normalize_skill("Some Niche Tool") == "Some Niche Tool"
    assert text_mentions_skill("Built services in Spring Boot", "springboot")


def test_parse_sample_resume():
    p = parse_resume(SAMPLE_RESUME)
    assert p.full_name == "Priya Sharma"
    assert p.email == "priya.sharma@example.com"
    assert p.phone and "98765" in p.phone
    assert p.location == "Pune, India"
    for s in ("Java", "Spring Boot", "React.js", "MySQL", "Docker", "Hibernate"):
        assert s in p.skills, s
    assert p.total_experience_years == 4.0  # Jan 2019–Dec 2022 merged
    assert p.experience_source == "date_ranges"
    assert p.highest_education_level == 2
    assert any("Infosys" in c for c in p.companies)
    assert p.projects and p.projects[0]["title"] == "Online Recruitment Portal"
    assert p.certifications == ["Oracle Certified Java Programmer"]


def test_parse_stated_experience_and_missing_fields():
    p = parse_resume("John Smith\nI have 5+ years of experience in Python and Django development.")
    assert p.total_experience_years == 5.0
    assert p.experience_source == "stated"
    assert "email" in p.uncertain_fields and "phone" in p.uncertain_fields


def test_protected_characteristics_not_used():
    text = SAMPLE_RESUME + "\nPersonal Details\nGender: Female\nDate of Birth: 01/01/1995\nMarital Status: Single\n"
    p = parse_resume(text)
    flat = str(p.to_dict()).lower()
    assert "female" not in flat and "1995" not in flat and "single" not in flat
    assert "Gender" not in redact_protected(text)


def test_extract_pdf_and_docx():
    pdf = extract_text(make_pdf(SAMPLE_RESUME), "pdf")
    assert pdf.status == "parsed" and "Spring Boot" in pdf.text
    docx = extract_text(make_docx(SAMPLE_RESUME), "docx")
    assert docx.status == "parsed" and "priya.sharma@example.com" in docx.text
    assert parse_resume(pdf.text).email == "priya.sharma@example.com"
    assert parse_resume(docx.text).full_name == "Priya Sharma"


def test_empty_and_corrupt_files():
    assert extract_text(make_pdf(" "), "pdf").status == "empty"
    assert extract_text(make_docx(""), "docx").status == "empty"
    with pytest.raises(ExtractionError):
        extract_text(b"%PDF-1.4 garbage", "pdf")


def test_scanned_pdf_detected():
    import pymupdf

    doc = pymupdf.open()
    page = doc.new_page()
    pix = pymupdf.Pixmap(pymupdf.csRGB, pymupdf.IRect(0, 0, 50, 50), False)
    pix.clear_with(200)
    page.insert_image(pymupdf.Rect(0, 0, 200, 200), pixmap=pix)
    res = extract_text(doc.tobytes(), "pdf")
    assert res.status == "scanned"
    assert "OCR" in res.message
