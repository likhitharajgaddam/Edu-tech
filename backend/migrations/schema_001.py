"""Initial SQLite schema migration for CodePath (19 relational tables + indexes)."""

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  selected_tracks_json TEXT NOT NULL DEFAULT '["python","c","cpp","dsa"]',
  streak_days INTEGER NOT NULL DEFAULT 1,
  last_active_date VARCHAR(20),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ix_users_email ON users(email);

CREATE TABLE IF NOT EXISTS learning_tracks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug VARCHAR(40) NOT NULL UNIQUE,
  title VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  default_language VARCHAR(20) NOT NULL,
  supported_languages_json TEXT NOT NULL,
  order_index INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  track_id INTEGER NOT NULL,
  slug VARCHAR(120) NOT NULL,
  order_index INTEGER NOT NULL,
  unit_name VARCHAR(120) NOT NULL,
  title VARCHAR(160) NOT NULL,
  summary TEXT NOT NULL,
  UNIQUE(track_id, slug),
  UNIQUE(track_id, order_index),
  FOREIGN KEY (track_id) REFERENCES learning_tracks(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_topics_track ON topics(track_id);

CREATE TABLE IF NOT EXISTS subtopics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL,
  order_index INTEGER NOT NULL,
  title VARCHAR(180) NOT NULL,
  content TEXT NOT NULL,
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_subtopics_topic ON subtopics(topic_id);

CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL UNIQUE,
  detailed_explanation TEXT NOT NULL,
  learning_objectives_json TEXT NOT NULL,
  syntax_concepts_json TEXT NOT NULL,
  code_examples_json TEXT NOT NULL,
  real_world_examples_json TEXT NOT NULL,
  common_mistakes_json TEXT NOT NULL,
  important_notes_json TEXT NOT NULL,
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS coding_problems (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  track_id INTEGER NOT NULL,
  topic_id INTEGER NOT NULL,
  title VARCHAR(200) NOT NULL,
  problem_statement TEXT NOT NULL,
  difficulty VARCHAR(20) NOT NULL,
  input_format TEXT NOT NULL,
  output_format TEXT NOT NULL,
  constraints_text TEXT NOT NULL,
  sample_input TEXT NOT NULL,
  sample_output TEXT NOT NULL,
  explanation TEXT NOT NULL,
  requirements TEXT NOT NULL,
  starter_code_json TEXT NOT NULL,
  marks INTEGER NOT NULL DEFAULT 10,
  content_fingerprint VARCHAR(64) NOT NULL UNIQUE,
  FOREIGN KEY (track_id) REFERENCES learning_tracks(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_coding_track ON coding_problems(track_id);
CREATE INDEX IF NOT EXISTS ix_coding_topic ON coding_problems(topic_id);
CREATE INDEX IF NOT EXISTS ix_coding_diff ON coding_problems(difficulty);

CREATE TABLE IF NOT EXISTS coding_test_cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  problem_id INTEGER NOT NULL,
  input_data TEXT NOT NULL,
  expected_output TEXT NOT NULL,
  is_visible BOOLEAN NOT NULL DEFAULT 0,
  order_index INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (problem_id) REFERENCES coding_problems(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_tcase_problem ON coding_test_cases(problem_id);

CREATE TABLE IF NOT EXISTS mcq_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  track_id INTEGER NOT NULL,
  topic_id INTEGER NOT NULL,
  difficulty VARCHAR(20) NOT NULL DEFAULT 'medium',
  question_text TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct_option VARCHAR(1) NOT NULL CHECK(correct_option IN ('A', 'B', 'C', 'D')),
  explanation TEXT NOT NULL,
  concept_tag VARCHAR(100) NOT NULL DEFAULT 'General',
  marks INTEGER NOT NULL DEFAULT 1,
  content_fingerprint VARCHAR(64) NOT NULL UNIQUE,
  FOREIGN KEY (track_id) REFERENCES learning_tracks(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_mcq_track ON mcq_questions(track_id);
CREATE INDEX IF NOT EXISTS ix_mcq_topic ON mcq_questions(topic_id);

CREATE TABLE IF NOT EXISTS exam_definitions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  track_id INTEGER NOT NULL,
  exam_type VARCHAR(24) NOT NULL CHECK(exam_type IN ('TOPIC_EXAM', 'PRACTICE_TEST', 'GRAND_TEST', 'FINAL_EXAM')),
  topic_id INTEGER,
  group_number INTEGER,
  title VARCHAR(200) NOT NULL,
  topic_start_order INTEGER,
  topic_end_order INTEGER,
  mcq_count INTEGER NOT NULL,
  coding_count INTEGER NOT NULL,
  total_marks INTEGER NOT NULL,
  passing_marks INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL,
  FOREIGN KEY (track_id) REFERENCES learning_tracks(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_examdef_track ON exam_definitions(track_id);
CREATE INDEX IF NOT EXISTS ix_examdef_topic ON exam_definitions(topic_id);

CREATE TABLE IF NOT EXISTS exam_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  exam_definition_id INTEGER NOT NULL,
  track_id INTEGER NOT NULL,
  exam_type VARCHAR(24) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS',
  attempt_number INTEGER NOT NULL DEFAULT 1,
  preferred_language VARCHAR(20) NOT NULL DEFAULT 'Python',
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  submitted_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (exam_definition_id) REFERENCES exam_definitions(id) ON DELETE CASCADE,
  FOREIGN KEY (track_id) REFERENCES learning_tracks(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_examsess_user ON exam_sessions(user_id);

CREATE TABLE IF NOT EXISTS question_exposure_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  question_kind VARCHAR(10) NOT NULL CHECK(question_kind IN ('mcq', 'coding')),
  question_id INTEGER NOT NULL,
  content_fingerprint VARCHAR(64) NOT NULL,
  exam_session_id INTEGER,
  exposed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, question_kind, question_id),
  UNIQUE(user_id, question_kind, content_fingerprint),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (exam_session_id) REFERENCES exam_sessions(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_exposure_lookup ON question_exposure_history(user_id, question_kind);

CREATE TABLE IF NOT EXISTS exam_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_session_id INTEGER NOT NULL,
  question_kind VARCHAR(10) NOT NULL,
  question_id INTEGER NOT NULL,
  order_index INTEGER NOT NULL,
  max_marks INTEGER NOT NULL,
  FOREIGN KEY (exam_session_id) REFERENCES exam_sessions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_examq_session ON exam_questions(exam_session_id);

CREATE TABLE IF NOT EXISTS exam_answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_session_id INTEGER NOT NULL,
  question_kind VARCHAR(10) NOT NULL,
  question_id INTEGER NOT NULL,
  selected_option VARCHAR(1),
  code_submitted TEXT,
  language_used VARCHAR(20),
  marked_for_review BOOLEAN NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(exam_session_id, question_kind, question_id),
  FOREIGN KEY (exam_session_id) REFERENCES exam_sessions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_examans_session ON exam_answers(exam_session_id);

CREATE TABLE IF NOT EXISTS coding_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  problem_id INTEGER NOT NULL,
  exam_session_id INTEGER,
  language VARCHAR(20) NOT NULL,
  source_code TEXT NOT NULL,
  stdin_input TEXT NOT NULL DEFAULT '',
  stdout_output TEXT NOT NULL DEFAULT '',
  stderr_output TEXT NOT NULL DEFAULT '',
  status_description VARCHAR(40) NOT NULL,
  passed_cases INTEGER NOT NULL DEFAULT 0,
  total_cases INTEGER NOT NULL DEFAULT 0,
  score_awarded REAL NOT NULL DEFAULT 0.0,
  max_marks INTEGER NOT NULL DEFAULT 10,
  test_results_json TEXT NOT NULL DEFAULT '[]',
  execution_time VARCHAR(30),
  memory_kb INTEGER,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (problem_id) REFERENCES coding_problems(id) ON DELETE CASCADE,
  FOREIGN KEY (exam_session_id) REFERENCES exam_sessions(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_csub_user ON coding_submissions(user_id);
CREATE INDEX IF NOT EXISTS ix_csub_problem ON coding_submissions(problem_id);

CREATE TABLE IF NOT EXISTS exam_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_session_id INTEGER NOT NULL UNIQUE,
  user_id INTEGER NOT NULL,
  exam_definition_id INTEGER NOT NULL,
  track_id INTEGER NOT NULL,
  topic_id INTEGER,
  group_number INTEGER,
  exam_type VARCHAR(24) NOT NULL,
  attempt_number INTEGER NOT NULL,
  mcq_marks REAL NOT NULL DEFAULT 0.0,
  mcq_total INTEGER NOT NULL DEFAULT 0,
  coding_marks REAL NOT NULL DEFAULT 0.0,
  coding_total INTEGER NOT NULL DEFAULT 0,
  total_marks REAL NOT NULL DEFAULT 0.0,
  max_marks INTEGER NOT NULL DEFAULT 30,
  percentage REAL NOT NULL DEFAULT 0.0,
  passed BOOLEAN NOT NULL DEFAULT 0,
  summary_json TEXT NOT NULL DEFAULT '{}',
  submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (exam_session_id) REFERENCES exam_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (exam_definition_id) REFERENCES exam_definitions(id) ON DELETE CASCADE,
  FOREIGN KEY (track_id) REFERENCES learning_tracks(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_examres_user ON exam_results(user_id);

CREATE TABLE IF NOT EXISTS topic_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  track_id INTEGER NOT NULL,
  topic_id INTEGER NOT NULL,
  lesson_completed BOOLEAN NOT NULL DEFAULT 0,
  lesson_completed_at DATETIME,
  is_unlocked BOOLEAN NOT NULL DEFAULT 0,
  exam_passed BOOLEAN NOT NULL DEFAULT 0,
  best_score REAL NOT NULL DEFAULT 0.0,
  passed_at DATETIME,
  UNIQUE(user_id, topic_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (track_id) REFERENCES learning_tracks(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_tprog_user ON topic_progress(user_id);

CREATE TABLE IF NOT EXISTS grand_test_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  track_id INTEGER NOT NULL,
  group_number INTEGER NOT NULL,
  exam_definition_id INTEGER NOT NULL,
  is_unlocked BOOLEAN NOT NULL DEFAULT 0,
  passed BOOLEAN NOT NULL DEFAULT 0,
  best_score REAL NOT NULL DEFAULT 0.0,
  passed_at DATETIME,
  UNIQUE(user_id, track_id, group_number),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (track_id) REFERENCES learning_tracks(id) ON DELETE CASCADE,
  FOREIGN KEY (exam_definition_id) REFERENCES exam_definitions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_gtprog_user ON grand_test_progress(user_id);

CREATE TABLE IF NOT EXISTS final_exam_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  track_id INTEGER NOT NULL,
  exam_definition_id INTEGER NOT NULL,
  is_unlocked BOOLEAN NOT NULL DEFAULT 0,
  passed BOOLEAN NOT NULL DEFAULT 0,
  best_score REAL NOT NULL DEFAULT 0.0,
  certificate_code VARCHAR(40),
  passed_at DATETIME,
  UNIQUE(user_id, track_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (track_id) REFERENCES learning_tracks(id) ON DELETE CASCADE,
  FOREIGN KEY (exam_definition_id) REFERENCES exam_definitions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_feprog_user ON final_exam_progress(user_id);

CREATE TABLE IF NOT EXISTS recommendations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  track_id INTEGER NOT NULL,
  topic_id INTEGER,
  tier VARCHAR(30) NOT NULL,
  title VARCHAR(200) NOT NULL,
  reason TEXT NOT NULL,
  action_url VARCHAR(255) NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (track_id) REFERENCES learning_tracks(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_rec_user ON recommendations(user_id);
"""


def run_migration(conn):
    conn.executescript(SCHEMA_SQL)
    conn.execute(
        "INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)",
        ("001_initial_schema",),
    )
    conn.commit()
