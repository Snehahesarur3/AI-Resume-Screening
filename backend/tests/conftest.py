"""Test fixtures: in-memory SQLite database, temp upload dir, embeddings disabled
(TF-IDF fallback) so the suite runs offline. MySQL-specific behaviour is covered by
the Alembic migration / schema.sql, not by these tests."""
import io
import os
import tempfile

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["USE_EMBEDDINGS"] = os.environ.get("TEST_USE_EMBEDDINGS", "false")
os.environ["UPLOAD_DIR"] = tempfile.mkdtemp(prefix="resume_uploads_")
os.environ["JWT_SECRET"] = "test-secret-key-for-pytest-only-0123456789"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

import app.models  # noqa: E402,F401
from app.database import Base, enable_sqlite_fk, get_db  # noqa: E402
from app.main import app  # noqa: E402

SAMPLE_RESUME = """Priya Sharma
Senior Java Developer
priya.sharma@example.com | +91 98765 43210 | Pune, India

Professional Summary
Java full stack developer with experience building REST APIs using Spring Boot and React.js.

Technical Skills
Languages: Core Java, JavaScript, SQL, HTML, CSS
Frameworks: Spring Boot, Hibernate, React.js, Bootstrap
Databases: MySQL, MongoDB
Tools: Git, Docker, Jenkins, Maven

Work Experience
Software Engineer | Infosys Ltd | Jan 2020 - Dec 2022
- Built REST API microservices with Spring Boot and MySQL
- Developed React.js dashboards
Associate Developer | Acme Technologies | Jan 2019 - Dec 2019
- Maintained Java web applications

Education
B.Tech in Computer Science, 2018
Savitribai Phule Pune University

Projects
Online Recruitment Portal
- Spring Boot backend with React frontend and MySQL database

Certifications
Oracle Certified Java Programmer
"""

WEAK_RESUME = """Rahul Verma
rahul.verma@example.com | +91 91234 56789

Skills
Python, Pandas, Excel, Tableau

Experience
Data Analyst Intern | Beta Analytics | Jun 2023 - Dec 2023
- Built Excel and Tableau reports

Education
B.Sc Statistics, 2023
"""


def make_pdf(text: str) -> bytes:
    import pymupdf

    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_textbox(pymupdf.Rect(40, 40, 560, 800), text, fontsize=9)
    data = doc.tobytes()
    doc.close()
    return data


def make_docx(text: str) -> bytes:
    import docx

    d = docx.Document()
    for line in text.split("\n"):
        d.add_paragraph(line)
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


@pytest.fixture()
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    enable_sqlite_fk(engine)
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)


def register(client, email, role="recruiter", password="Passw0rd!", name="Test User"):
    r = client.post("/api/auth/register", json={"email": email, "password": password, "full_name": name, "role": role})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture()
def recruiter(client):
    return register(client, "recruiter@example.com", "recruiter", name="Rita Recruiter")


@pytest.fixture()
def candidate(client):
    return register(client, "cand@example.com", "candidate", name="Carl Candidate")


JOB_PAYLOAD = {
    "title": "Java Full Stack Developer",
    "description": "We are hiring a Java full stack developer to build REST APIs with Spring Boot and "
                   "front-end applications with React.js backed by MySQL.",
    "required_skills": ["Core Java", "Spring Boot", "React.js", "MySQL", "REST API", "HTML", "CSS", "JavaScript"],
    "preferred_skills": ["Docker", "AWS"],
    "min_experience": 2,
    "max_experience": 4,
    "required_education": "Bachelor's degree in Computer Science",
    "location": "Pune",
    "employment_type": "full_time",
    "vacancies": 2,
    "status": "open",
}


@pytest.fixture()
def job(client, recruiter):
    r = client.post("/api/jobs", json=JOB_PAYLOAD, headers=recruiter)
    assert r.status_code == 201, r.text
    return r.json()
