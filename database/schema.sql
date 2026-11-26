-- AI Resume Screening & Recruitment Agent — SQLite schema
-- Generated from SQLAlchemy models by backend/scripts/export_schema.py. Prefer `alembic upgrade head`.
-- Foreign keys are only enforced when enabled per connection (the app does this automatically).
PRAGMA foreign_keys = ON;

CREATE TABLE users (
	id INTEGER NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	password_hash VARCHAR(255) NOT NULL, 
	full_name VARCHAR(150) NOT NULL, 
	role VARCHAR(9) NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	PRIMARY KEY (id)
);

CREATE UNIQUE INDEX ix_users_email ON users (email);
CREATE INDEX ix_users_role ON users (role);

CREATE TABLE candidates (
	id INTEGER NOT NULL, 
	user_id INTEGER, 
	full_name VARCHAR(150), 
	email VARCHAR(255), 
	phone VARCHAR(40), 
	location VARCHAR(150), 
	headline VARCHAR(255), 
	total_experience_years FLOAT, 
	education JSON NOT NULL, 
	experience JSON NOT NULL, 
	companies JSON NOT NULL, 
	projects JSON NOT NULL, 
	certifications JSON NOT NULL, 
	summary TEXT, 
	created_by_user_id INTEGER, 
	created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (user_id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE SET NULL, 
	FOREIGN KEY(created_by_user_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX ix_candidates_email ON candidates (email);
CREATE INDEX ix_candidates_full_name ON candidates (full_name);
CREATE INDEX ix_candidates_location ON candidates (location);

CREATE TABLE recruiters (
	id INTEGER NOT NULL, 
	user_id INTEGER NOT NULL, 
	company_name VARCHAR(150), 
	designation VARCHAR(100), 
	phone VARCHAR(30), 
	created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (user_id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);


CREATE TABLE candidate_skills (
	id INTEGER NOT NULL, 
	candidate_id INTEGER NOT NULL, 
	skill_name VARCHAR(100) NOT NULL, 
	category VARCHAR(40) NOT NULL, 
	source VARCHAR(20) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_candidate_skill UNIQUE (candidate_id, skill_name), 
	FOREIGN KEY(candidate_id) REFERENCES candidates (id) ON DELETE CASCADE
);

CREATE INDEX ix_candidate_skills_candidate_id ON candidate_skills (candidate_id);
CREATE INDEX ix_candidate_skills_skill_name ON candidate_skills (skill_name);

CREATE TABLE jobs (
	id INTEGER NOT NULL, 
	recruiter_id INTEGER NOT NULL, 
	title VARCHAR(200) NOT NULL, 
	description TEXT NOT NULL, 
	required_skills JSON NOT NULL, 
	preferred_skills JSON NOT NULL, 
	min_experience FLOAT NOT NULL, 
	max_experience FLOAT, 
	required_education VARCHAR(200), 
	location VARCHAR(150), 
	employment_type VARCHAR(10) NOT NULL, 
	vacancies INTEGER NOT NULL, 
	status VARCHAR(6) NOT NULL, 
	scoring_weights JSON, 
	created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(recruiter_id) REFERENCES recruiters (id) ON DELETE CASCADE
);

CREATE INDEX ix_jobs_recruiter_id ON jobs (recruiter_id);
CREATE INDEX ix_jobs_status ON jobs (status);
CREATE INDEX ix_jobs_title ON jobs (title);

CREATE TABLE resumes (
	id INTEGER NOT NULL, 
	candidate_id INTEGER NOT NULL, 
	uploaded_by INTEGER, 
	original_filename VARCHAR(255) NOT NULL, 
	stored_filename VARCHAR(100) NOT NULL, 
	file_type VARCHAR(10) NOT NULL, 
	file_size INTEGER NOT NULL, 
	file_hash VARCHAR(64) NOT NULL, 
	raw_text TEXT, 
	parse_status VARCHAR(7) NOT NULL, 
	parse_error VARCHAR(500), 
	is_active BOOLEAN NOT NULL, 
	created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(candidate_id) REFERENCES candidates (id) ON DELETE CASCADE, 
	FOREIGN KEY(uploaded_by) REFERENCES users (id) ON DELETE SET NULL, 
	UNIQUE (stored_filename)
);

CREATE INDEX ix_resumes_candidate_id ON resumes (candidate_id);
CREATE INDEX ix_resumes_file_hash ON resumes (file_hash);

CREATE TABLE applications (
	id INTEGER NOT NULL, 
	candidate_id INTEGER NOT NULL, 
	job_id INTEGER NOT NULL, 
	resume_id INTEGER, 
	status VARCHAR(19) NOT NULL, 
	source VARCHAR(20) NOT NULL, 
	cover_note TEXT, 
	status_note VARCHAR(500), 
	created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_application_candidate_job UNIQUE (candidate_id, job_id), 
	FOREIGN KEY(candidate_id) REFERENCES candidates (id) ON DELETE CASCADE, 
	FOREIGN KEY(job_id) REFERENCES jobs (id) ON DELETE CASCADE, 
	FOREIGN KEY(resume_id) REFERENCES resumes (id) ON DELETE SET NULL
);

CREATE INDEX ix_applications_candidate_id ON applications (candidate_id);
CREATE INDEX ix_applications_job_id ON applications (job_id);
CREATE INDEX ix_applications_status ON applications (status);

CREATE TABLE resume_analysis (
	id INTEGER NOT NULL, 
	resume_id INTEGER NOT NULL, 
	job_id INTEGER NOT NULL, 
	overall_score FLOAT NOT NULL, 
	required_skill_score FLOAT NOT NULL, 
	preferred_skill_score FLOAT NOT NULL, 
	semantic_score FLOAT NOT NULL, 
	tfidf_score FLOAT NOT NULL, 
	experience_score FLOAT NOT NULL, 
	education_score FLOAT NOT NULL, 
	candidate_experience_years FLOAT, 
	weights JSON NOT NULL, 
	semantic_method VARCHAR(40) NOT NULL, 
	explanation TEXT NOT NULL, 
	missing_info JSON NOT NULL, 
	is_stale BOOLEAN NOT NULL, 
	created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_analysis_resume_job UNIQUE (resume_id, job_id), 
	FOREIGN KEY(resume_id) REFERENCES resumes (id) ON DELETE CASCADE, 
	FOREIGN KEY(job_id) REFERENCES jobs (id) ON DELETE CASCADE
);

CREATE INDEX ix_resume_analysis_job_id ON resume_analysis (job_id);
CREATE INDEX ix_resume_analysis_overall_score ON resume_analysis (overall_score);
CREATE INDEX ix_resume_analysis_resume_id ON resume_analysis (resume_id);

CREATE TABLE interviews (
	id INTEGER NOT NULL, 
	application_id INTEGER NOT NULL, 
	scheduled_at DATETIME NOT NULL, 
	duration_minutes INTEGER NOT NULL, 
	mode VARCHAR(6) NOT NULL, 
	location_or_link VARCHAR(500), 
	interviewer VARCHAR(150), 
	round_name VARCHAR(100), 
	status VARCHAR(9) NOT NULL, 
	created_by INTEGER, 
	created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(application_id) REFERENCES applications (id) ON DELETE CASCADE, 
	FOREIGN KEY(created_by) REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX ix_interviews_application_id ON interviews (application_id);
CREATE INDEX ix_interviews_scheduled_at ON interviews (scheduled_at);

CREATE TABLE skill_matches (
	id INTEGER NOT NULL, 
	analysis_id INTEGER NOT NULL, 
	skill_name VARCHAR(100) NOT NULL, 
	skill_type VARCHAR(9) NOT NULL, 
	matched BOOLEAN NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(analysis_id) REFERENCES resume_analysis (id) ON DELETE CASCADE
);

CREATE INDEX ix_skill_matches_analysis_id ON skill_matches (analysis_id);

CREATE TABLE recruiter_feedback (
	id INTEGER NOT NULL, 
	application_id INTEGER NOT NULL, 
	interview_id INTEGER, 
	recruiter_id INTEGER NOT NULL, 
	rating INTEGER NOT NULL, 
	recommendation VARCHAR(11) NOT NULL, 
	comments TEXT, 
	created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_feedback_rating CHECK (rating BETWEEN 1 AND 5), 
	FOREIGN KEY(application_id) REFERENCES applications (id) ON DELETE CASCADE, 
	FOREIGN KEY(interview_id) REFERENCES interviews (id) ON DELETE SET NULL, 
	FOREIGN KEY(recruiter_id) REFERENCES recruiters (id) ON DELETE CASCADE
);

CREATE INDEX ix_recruiter_feedback_application_id ON recruiter_feedback (application_id);
