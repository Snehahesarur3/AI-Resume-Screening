from tests.conftest import SAMPLE_RESUME, WEAK_RESUME, make_docx, make_pdf, register

PDF_MIME = "application/pdf"
DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

MID_RESUME = """Ankit Patel
ankit.patel@example.com | +91 99887 66554 | Mumbai, India
Skills
Java, Spring Boot, HTML, CSS
Experience
Junior Developer | Gamma Solutions | Jan 2023 - Dec 2023
- Spring Boot services
Education
B.E. Information Technology, 2022
"""


def _upload(client, headers, job_id, *texts):
    files = [("files", (f"r{i}.pdf", make_pdf(t), PDF_MIME)) for i, t in enumerate(texts)]
    r = client.post("/api/resumes/upload", files=files, data={"job_id": str(job_id)}, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


def test_rankings_sorted_and_filterable(client, recruiter, job):
    _upload(client, recruiter, job["id"], WEAK_RESUME, SAMPLE_RESUME, MID_RESUME)
    ranks = client.get(f"/api/jobs/{job['id']}/rankings", headers=recruiter).json()
    assert [r["candidate_name"] for r in ranks] == ["Priya Sharma", "Ankit Patel", "Rahul Verma"]
    assert [r["rank"] for r in ranks] == [1, 2, 3]
    scores = [r["overall_score"] for r in ranks]
    assert scores == sorted(scores, reverse=True)
    assert "Spring Boot" in ranks[2]["missing_skills"]

    assert len(client.get(f"/api/jobs/{job['id']}/rankings?min_experience=2", headers=recruiter).json()) == 1
    assert [r["candidate_name"] for r in client.get(f"/api/jobs/{job['id']}/rankings?location=mumbai",
                                                    headers=recruiter).json()] == ["Ankit Patel"]
    assert len(client.get(f"/api/jobs/{job['id']}/rankings?skill=Spring Boot", headers=recruiter).json()) == 2


def test_analysis_endpoints_and_stale_recompute(client, recruiter, job):
    res = _upload(client, recruiter, job["id"], SAMPLE_RESUME)[0]
    a = client.get(f"/api/analysis/{res['resume_id']}/{job['id']}", headers=recruiter).json()
    assert a["overall_score"] == res["overall_score"]
    assert {m["skill_name"] for m in a["skill_matches"] if m["matched"] and m["skill_type"] == "required"} >= {"Java", "Spring Boot"}

    # Editing the job's required skills invalidates the analysis; next read recomputes.
    client.put(f"/api/jobs/{job['id']}", json={"required_skills": ["Kubernetes", "Go"]}, headers=recruiter)
    a2 = client.get(f"/api/analysis/{res['resume_id']}/{job['id']}", headers=recruiter).json()
    assert a2["required_skill_score"] == 0.0
    assert a2["overall_score"] < a["overall_score"]

    r = client.post(f"/api/analysis/{res['resume_id']}/{job['id']}", headers=recruiter)
    assert r.status_code == 200


def test_candidate_applies_and_tracks_status(client, recruiter, candidate, job):
    # cannot apply without a resume
    assert client.post("/api/applications", json={"job_id": job["id"]}, headers=candidate).status_code == 400
    client.post("/api/resumes/upload", files=[("files", ("me.docx", make_docx(SAMPLE_RESUME), DOCX_MIME))], headers=candidate)
    r = client.post("/api/applications", json={"job_id": job["id"], "cover_note": "Keen!"}, headers=candidate)
    assert r.status_code == 201, r.text
    app = r.json()
    assert app["status"] == "Applied" and app["overall_score"] is not None
    assert client.post("/api/applications", json={"job_id": job["id"]}, headers=candidate).status_code == 409

    # candidate can view own analysis; cannot change status
    assert client.get(f"/api/analysis/{app['resume_id']}/{job['id']}", headers=candidate).status_code == 200
    assert client.put(f"/api/applications/{app['id']}/status", json={"status": "Selected"}, headers=candidate).status_code == 403

    # recruiter updates status
    r = client.put(f"/api/applications/{app['id']}/status", json={"status": "Shortlisted", "note": "Strong"}, headers=recruiter)
    assert r.status_code == 200 and r.json()["status"] == "Shortlisted"
    assert client.put(f"/api/applications/{app['id']}/status", json={"status": "Hired!!"}, headers=recruiter).status_code == 422

    mine = client.get("/api/applications", headers=candidate).json()
    assert mine["total"] == 1 and mine["items"][0]["status"] == "Shortlisted"

    other = register(client, "nosy@example.com", "candidate")
    assert client.get(f"/api/applications/{app['id']}", headers=other).status_code == 404
    assert client.get("/api/applications", headers=other).json()["total"] == 0


def test_interviews_feedback_and_dashboard(client, recruiter, job):
    res = _upload(client, recruiter, job["id"], SAMPLE_RESUME, WEAK_RESUME)
    app_id = res[0]["application_id"]
    r = client.post("/api/interviews", json={"application_id": app_id, "scheduled_at": "2030-01-15T10:00:00Z",
                                             "mode": "online", "interviewer": "Tech Lead", "round_name": "Technical"},
                    headers=recruiter)
    assert r.status_code == 201, r.text
    iv = r.json()
    assert client.get(f"/api/applications/{app_id}", headers=recruiter).json()["status"] == "Interview Scheduled"

    r = client.put(f"/api/interviews/{iv['id']}", json={"status": "completed"}, headers=recruiter)
    assert r.json()["status"] == "completed"
    r = client.post(f"/api/applications/{app_id}/feedback",
                    json={"interview_id": iv["id"], "rating": 5, "recommendation": "hire", "comments": "Great"}, headers=recruiter)
    assert r.status_code == 201 and r.json()["recruiter_name"] == "Rita Recruiter"
    assert client.post(f"/api/applications/{app_id}/feedback", json={"rating": 9, "recommendation": "hire"},
                       headers=recruiter).status_code == 422
    assert len(client.get(f"/api/applications/{app_id}/feedback", headers=recruiter).json()) == 1

    s = client.get("/api/dashboard/summary", headers=recruiter).json()
    assert s["total_jobs"] == 1 and s["total_applications"] == 2 and s["resumes_screened"] == 2
    assert s["top_candidates"][0]["candidate_name"] == "Priya Sharma"
    a = client.get("/api/dashboard/analytics", headers=recruiter).json()
    assert a["jobs"][0]["applications"] == 2
    assert sum(b["count"] for b in a["score_distribution"]) == 2
    assert a["funnel"][0]["count"] == 2
    assert len(a["applications_timeline"]) == 30


def test_candidates_listing_filters(client, recruiter, job):
    _upload(client, recruiter, job["id"], SAMPLE_RESUME, MID_RESUME, WEAK_RESUME)
    all_ = client.get("/api/candidates", headers=recruiter).json()
    assert all_["total"] == 3
    assert client.get("/api/candidates?skill=Spring Boot", headers=recruiter).json()["total"] == 2
    assert client.get("/api/candidates?min_experience=3", headers=recruiter).json()["total"] == 1
    assert client.get("/api/candidates?q=ankit", headers=recruiter).json()["items"][0]["full_name"] == "Ankit Patel"


def test_error_responses(client, recruiter):
    assert client.get("/api/applications/999", headers=recruiter).status_code == 404
    assert client.get("/api/jobs/999/rankings", headers=recruiter).status_code == 404
    r = client.post("/api/jobs", json={"title": "x"}, headers=recruiter)
    assert r.status_code == 422 and "detail" in r.json()
    assert client.get("/api/jobs?page=0", headers=recruiter).status_code == 422
