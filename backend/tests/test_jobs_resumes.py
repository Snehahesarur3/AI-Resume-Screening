from tests.conftest import JOB_PAYLOAD, SAMPLE_RESUME, make_docx, make_pdf, register

PDF_MIME = "application/pdf"
DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


# ------------------------------------------------------------------ jobs

def test_job_crud(client, recruiter, candidate):
    r = client.post("/api/jobs", json=JOB_PAYLOAD, headers=recruiter)
    assert r.status_code == 201
    job = r.json()
    assert job["required_skills"][0] == "Java"  # normalised from "Core Java"

    assert client.get("/api/jobs", headers=candidate).json()["total"] == 1
    r = client.put(f"/api/jobs/{job['id']}", json={"status": "closed", "vacancies": 3}, headers=recruiter)
    assert r.status_code == 200 and r.json()["status"] == "closed"
    # candidates do not see closed jobs
    assert client.get("/api/jobs", headers=candidate).json()["total"] == 0
    assert client.get(f"/api/jobs/{job['id']}", headers=candidate).status_code == 404

    assert client.delete(f"/api/jobs/{job['id']}", headers=recruiter).status_code == 204
    assert client.get(f"/api/jobs/{job['id']}", headers=recruiter).status_code == 404


def test_job_validation(client, recruiter):
    bad = dict(JOB_PAYLOAD, min_experience=5, max_experience=2)
    assert client.post("/api/jobs", json=bad, headers=recruiter).status_code == 422
    assert client.post("/api/jobs", json=dict(JOB_PAYLOAD, title=""), headers=recruiter).status_code == 422
    assert client.get("/api/jobs/9999", headers=recruiter).status_code == 404


def test_only_owner_can_edit_job(client, recruiter, job):
    other = register(client, "other@example.com", "recruiter")
    assert client.put(f"/api/jobs/{job['id']}", json={"vacancies": 9}, headers=other).status_code == 403
    assert client.delete(f"/api/jobs/{job['id']}", headers=other).status_code == 403


def test_job_list_pagination_and_search(client, recruiter):
    for i in range(5):
        client.post("/api/jobs", json=dict(JOB_PAYLOAD, title=f"Role {i}"), headers=recruiter)
    page = client.get("/api/jobs?page=2&page_size=2", headers=recruiter).json()
    assert page["total"] == 5 and page["pages"] == 3 and len(page["items"]) == 2
    assert client.get("/api/jobs?q=Role%203", headers=recruiter).json()["total"] == 1


# ------------------------------------------------------------------ resumes

def test_recruiter_bulk_upload_parses_and_scores(client, recruiter, job):
    files = [("files", ("priya.pdf", make_pdf(SAMPLE_RESUME), PDF_MIME)),
             ("files", ("rahul.docx", make_docx("Rahul Verma\nrahul@example.com\nSkills\nPython, Excel\n"
                                                 "Education\nB.Sc Statistics"), DOCX_MIME))]
    r = client.post("/api/resumes/upload", files=files, data={"job_id": str(job["id"])}, headers=recruiter)
    assert r.status_code == 201, r.text
    res = r.json()
    assert [x["status"] for x in res] == ["created", "created"]
    assert res[0]["candidate_name"] == "Priya Sharma"
    assert res[0]["overall_score"] > res[1]["overall_score"]

    detail = client.get(f"/api/resumes/{res[0]['resume_id']}", headers=recruiter).json()
    assert "Spring Boot" in detail["raw_text"]
    f = client.get(f"/api/resumes/{res[0]['resume_id']}/file", headers=recruiter)
    assert f.status_code == 200 and f.content[:5] == b"%PDF-"

    cand = client.get(f"/api/candidates/{res[0]['candidate_id']}", headers=recruiter).json()
    assert cand["email"] == "priya.sharma@example.com"
    assert "Spring Boot" in [s["skill_name"] for s in cand["skills"]]


def test_duplicate_upload_detected(client, recruiter):
    pdf = make_pdf(SAMPLE_RESUME)
    first = client.post("/api/resumes/upload", files=[("files", ("a.pdf", pdf, PDF_MIME))], headers=recruiter).json()
    second = client.post("/api/resumes/upload", files=[("files", ("b.pdf", pdf, PDF_MIME))], headers=recruiter).json()
    assert first[0]["status"] == "created" and second[0]["status"] == "duplicate"
    assert second[0]["resume_id"] == first[0]["resume_id"]


def test_invalid_files_rejected(client, recruiter):
    r = client.post("/api/resumes/upload", files=[("files", ("evil.exe", b"MZ....", "application/octet-stream"))], headers=recruiter)
    assert r.status_code == 400
    r = client.post("/api/resumes/upload", files=[("files", ("fake.pdf", b"not a pdf at all", PDF_MIME))], headers=recruiter)
    assert r.status_code == 400
    r = client.post("/api/resumes/upload", files=[("files", ("empty.pdf", b"", PDF_MIME))], headers=recruiter)
    assert r.status_code == 400
    r = client.post("/api/resumes/upload", files=[("files", ("corrupt.pdf", b"%PDF-1.4 broken", PDF_MIME))], headers=recruiter)
    assert r.status_code == 422
    big = b"%PDF-" + b"0" * (5 * 1024 * 1024 + 10)
    r = client.post("/api/resumes/upload", files=[("files", ("big.pdf", big, PDF_MIME))], headers=recruiter)
    assert r.status_code == 413


def test_bulk_upload_reports_per_file_failures(client, recruiter):
    files = [("files", ("ok.pdf", make_pdf(SAMPLE_RESUME), PDF_MIME)),
             ("files", ("bad.txt", b"hello", "text/plain"))]
    res = client.post("/api/resumes/upload", files=files, headers=recruiter).json()
    assert [x["status"] for x in res] == ["created", "failed"]


def test_empty_resume_stored_with_status(client, recruiter):
    res = client.post("/api/resumes/upload", files=[("files", ("blank.docx", make_docx(""), DOCX_MIME))],
                      headers=recruiter).json()
    assert res[0]["status"] == "created" and res[0]["parse_status"] == "empty"


def test_candidate_upload_and_access_control(client, candidate):
    r = client.post("/api/resumes/upload", files=[("files", ("me.docx", make_docx(SAMPLE_RESUME), DOCX_MIME))], headers=candidate)
    assert r.status_code == 201
    resume_id = r.json()[0]["resume_id"]
    me = client.get("/api/candidates/me", headers=candidate).json()
    assert me["email"] == "cand@example.com"  # account email is not overwritten by the resume
    assert me["total_experience_years"] == 4.0

    # correct extracted info
    r = client.put(f"/api/candidates/{me['id']}", json={"location": "Mumbai", "skills": ["Java", "Kotlin"]}, headers=candidate)
    assert r.status_code == 200
    assert r.json()["location"] == "Mumbai"
    assert sorted(s["skill_name"] for s in r.json()["skills"]) == ["Java", "Kotlin"]

    other = register(client, "other.cand@example.com", "candidate")
    assert client.get(f"/api/resumes/{resume_id}", headers=other).status_code == 404
    assert client.get(f"/api/resumes/{resume_id}/file", headers=other).status_code == 404
    assert client.get(f"/api/candidates/{me['id']}", headers=other).status_code == 404
    assert client.put(f"/api/candidates/{me['id']}", json={"location": "x"}, headers=other).status_code == 404
    assert client.get("/api/resumes", headers=other).json()["total"] == 0

    assert client.delete(f"/api/resumes/{resume_id}", headers=candidate).status_code == 204
    assert client.get("/api/resumes", headers=candidate).json()["total"] == 0


def test_candidate_single_file_only(client, candidate):
    files = [("files", ("a.pdf", make_pdf(SAMPLE_RESUME), PDF_MIME)), ("files", ("b.pdf", make_pdf("x" * 50), PDF_MIME))]
    assert client.post("/api/resumes/upload", files=files, headers=candidate).status_code == 400
