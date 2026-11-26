"""Seed DEMO data: one recruiter, one candidate account, two jobs and a few sample
resumes. The resumes are generated as PDFs and pushed through the real parsing and
matching pipeline — no scores are hard-coded.

Usage (after `alembic upgrade head`):  python -m scripts.seed_demo
Demo logins:  recruiter@demo.com / Demo@1234   ·   candidate@demo.com / Demo@1234
"""
import pymupdf
from sqlalchemy import select

from app.database import SessionLocal
from app.models import Candidate, Job, Recruiter, User, UserRole
from app.services.resume_service import ingest
from app.utils.security import hash_password

DEMO_PASSWORD = "Demo@1234"

RESUMES = {
    "priya_sharma.pdf": """Priya Sharma
Senior Java Developer
priya.sharma@demo-mail.com | +91 98765 43210 | Pune, India
Professional Summary
Java full stack developer building REST APIs with Spring Boot and React.js front ends.
Technical Skills
Core Java, JavaScript, SQL, HTML, CSS, Spring Boot, Hibernate, React.js, MySQL, Git, Docker, Maven
Work Experience
Software Engineer | Infosys Ltd | Jan 2020 - Dec 2022
- Built REST API microservices with Spring Boot and MySQL
Associate Developer | Acme Technologies | Jan 2019 - Dec 2019
- Maintained Java web applications
Education
B.Tech in Computer Science, 2018
Projects
Online Recruitment Portal
- Spring Boot backend with React frontend
Certifications
Oracle Certified Java Programmer""",
    "ankit_patel.pdf": """Ankit Patel
ankit.patel@demo-mail.com | +91 99887 66554 | Mumbai, India
Skills
Java, Spring Boot, HTML, CSS, JavaScript, PostgreSQL
Experience
Junior Developer | Gamma Solutions | Jan 2022 - Dec 2023
- Spring Boot services and REST API integrations
Education
B.E. Information Technology, 2021""",
    "sara_khan.pdf": """Sara Khan
sara.khan@demo-mail.com | +91 90000 11122 | Bengaluru, India
Skills
Python, Django, FastAPI, PostgreSQL, Docker, AWS, React.js
Experience
Backend Engineer | Delta Software | Mar 2019 - Present
- Designed REST APIs in FastAPI and Django
Education
M.Tech Computer Science, 2019""",
    "rahul_verma.pdf": """Rahul Verma
rahul.verma@demo-mail.com | +91 91234 56789 | Delhi, India
Skills
Python, Pandas, Excel, Tableau, SQL
Experience
Data Analyst Intern | Beta Analytics | Jun 2023 - Dec 2023
- Built Excel and Tableau reports
Education
B.Sc Statistics, 2023""",
}

JOBS = [
    dict(title="Java Full Stack Developer", location="Pune", min_experience=2, max_experience=4,
         required_education="Bachelor's", vacancies=2,
         description="Build and maintain Java full stack applications: REST APIs with Spring Boot, "
                     "responsive React.js front ends and MySQL databases. Work in an agile team.",
         required_skills=["Java", "Spring Boot", "React.js", "MySQL", "REST API", "HTML", "CSS", "JavaScript"],
         preferred_skills=["Docker", "AWS", "Hibernate"]),
    dict(title="Python Backend Engineer", location="Bengaluru", min_experience=3, max_experience=6,
         required_education="Bachelor's", vacancies=1,
         description="Design scalable Python services with FastAPI or Django, PostgreSQL and Docker on AWS.",
         required_skills=["Python", "FastAPI", "PostgreSQL", "Docker", "REST API"],
         preferred_skills=["AWS", "Kubernetes"]),
]


def pdf_bytes(text: str) -> bytes:
    doc = pymupdf.open()
    doc.new_page().insert_textbox(pymupdf.Rect(40, 40, 560, 800), text, fontsize=10)
    data = doc.tobytes()
    doc.close()
    return data


def get_or_create_user(db, email, name, role):
    user = db.scalar(select(User).where(User.email == email))
    if user:
        return user
    user = User(email=email, full_name=name, role=role, password_hash=hash_password(DEMO_PASSWORD))
    db.add(user)
    db.flush()
    if role == UserRole.recruiter:
        db.add(Recruiter(user_id=user.id, company_name="Demo Corp", designation="Talent Acquisition Lead"))
    else:
        db.add(Candidate(user_id=user.id, full_name=name, email=email, education=[], experience=[], companies=[],
                         projects=[], certifications=[]))
    db.commit()
    db.refresh(user)
    return user


def main() -> None:
    db = SessionLocal()
    try:
        rec_user = get_or_create_user(db, "recruiter@demo.com", "Demo Recruiter", UserRole.recruiter)
        get_or_create_user(db, "candidate@demo.com", "Demo Candidate", UserRole.candidate)
        jobs = []
        for spec in JOBS:
            job = db.scalar(select(Job).where(Job.title == spec["title"]))
            if job is None:
                job = Job(recruiter_id=rec_user.recruiter.id, **spec)
                db.add(job)
                db.commit()
            jobs.append(job)
        for i, (name, text) in enumerate(RESUMES.items()):
            data = pdf_bytes(text)
            for job in jobs if i < 3 else jobs[:1]:
                res = ingest(db, data=data, file_type="pdf", filename=name, uploader=rec_user, job=job)
                print(f"{name:20s} -> {job.title:28s} {res['status']:9s} score={res.get('overall_score')}")
        print("\nDemo ready. Log in as recruiter@demo.com / Demo@1234 or candidate@demo.com / Demo@1234")
    finally:
        db.close()


if __name__ == "__main__":
    main()
