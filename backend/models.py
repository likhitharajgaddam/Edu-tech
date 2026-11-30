from datetime import datetime
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from database import db


class User(db.Model):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(120), nullable=False)
    email = Column(String(180), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    selected_tracks_json = Column(Text, nullable=False, default='["python","c","cpp","dsa"]')
    streak_days = Column(Integer, nullable=False, default=1)
    last_active_date = Column(String(20), nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class LearningTrack(db.Model):
    __tablename__ = "learning_tracks"

    id = Column(Integer, primary_key=True, autoincrement=True)
    slug = Column(String(40), nullable=False, unique=True, index=True)
    title = Column(String(120), nullable=False)
    description = Column(Text, nullable=False)
    default_language = Column(String(20), nullable=False)
    supported_languages_json = Column(Text, nullable=False)
    order_index = Column(Integer, nullable=False)


class Topic(db.Model):
    __tablename__ = "topics"
    __table_args__ = (
        UniqueConstraint("track_id", "slug", name="uq_topic_track_slug"),
        UniqueConstraint("track_id", "order_index", name="uq_topic_track_order"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="CASCADE"), nullable=False, index=True)
    slug = Column(String(120), nullable=False)
    order_index = Column(Integer, nullable=False)
    unit_name = Column(String(120), nullable=False)
    title = Column(String(160), nullable=False)
    summary = Column(Text, nullable=False)


class Subtopic(db.Model):
    __tablename__ = "subtopics"

    id = Column(Integer, primary_key=True, autoincrement=True)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="CASCADE"), nullable=False, index=True)
    order_index = Column(Integer, nullable=False)
    title = Column(String(180), nullable=False)
    content = Column(Text, nullable=False)


class Lesson(db.Model):
    __tablename__ = "lessons"

    id = Column(Integer, primary_key=True, autoincrement=True)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="CASCADE"), nullable=False, unique=True)
    detailed_explanation = Column(Text, nullable=False)
    learning_objectives_json = Column(Text, nullable=False)
    syntax_concepts_json = Column(Text, nullable=False)
    code_examples_json = Column(Text, nullable=False)
    real_world_examples_json = Column(Text, nullable=False)
    common_mistakes_json = Column(Text, nullable=False)
    important_notes_json = Column(Text, nullable=False)


class CodingProblem(db.Model):
    __tablename__ = "coding_problems"

    id = Column(Integer, primary_key=True, autoincrement=True)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="CASCADE"), nullable=False, index=True)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    problem_statement = Column(Text, nullable=False)
    difficulty = Column(String(20), nullable=False, index=True)
    input_format = Column(Text, nullable=False)
    output_format = Column(Text, nullable=False)
    constraints_text = Column(Text, nullable=False)
    sample_input = Column(Text, nullable=False)
    sample_output = Column(Text, nullable=False)
    explanation = Column(Text, nullable=False)
    requirements = Column(Text, nullable=False)
    starter_code_json = Column(Text, nullable=False)
    marks = Column(Integer, nullable=False, default=10)
    content_fingerprint = Column(String(64), nullable=False, unique=True, index=True)


class CodingTestCase(db.Model):
    __tablename__ = "coding_test_cases"

    id = Column(Integer, primary_key=True, autoincrement=True)
    problem_id = Column(Integer, ForeignKey("coding_problems.id", ondelete="CASCADE"), nullable=False, index=True)
    input_data = Column(Text, nullable=False)
    expected_output = Column(Text, nullable=False)
    is_visible = Column(Boolean, nullable=False, default=False)
    order_index = Column(Integer, nullable=False, default=1)


class MCQQuestion(db.Model):
    __tablename__ = "mcq_questions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="CASCADE"), nullable=False, index=True)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="CASCADE"), nullable=False, index=True)
    difficulty = Column(String(20), nullable=False, default="medium")
    question_text = Column(Text, nullable=False)
    option_a = Column(Text, nullable=False)
    option_b = Column(Text, nullable=False)
    option_c = Column(Text, nullable=False)
    option_d = Column(Text, nullable=False)
    correct_option = Column(String(1), nullable=False)
    explanation = Column(Text, nullable=False)
    concept_tag = Column(String(100), nullable=False, default="General")
    marks = Column(Integer, nullable=False, default=1)
    content_fingerprint = Column(String(64), nullable=False, unique=True, index=True)


class QuestionExposureHistory(db.Model):
    __tablename__ = "question_exposure_history"
    __table_args__ = (
        UniqueConstraint("user_id", "question_kind", "question_id", name="uq_exposure_user_q"),
        UniqueConstraint("user_id", "question_kind", "content_fingerprint", name="uq_exposure_user_fp"),
        Index("ix_exposure_lookup", "user_id", "question_kind"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    question_kind = Column(String(10), nullable=False)  # 'mcq' | 'coding'
    question_id = Column(Integer, nullable=False)
    content_fingerprint = Column(String(64), nullable=False)
    exam_session_id = Column(Integer, ForeignKey("exam_sessions.id", ondelete="SET NULL"), nullable=True)
    exposed_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class ExamDefinition(db.Model):
    __tablename__ = "exam_definitions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="CASCADE"), nullable=False, index=True)
    exam_type = Column(String(24), nullable=False)  # TOPIC_EXAM | PRACTICE_TEST | GRAND_TEST | FINAL_EXAM
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="CASCADE"), nullable=True, index=True)
    group_number = Column(Integer, nullable=True)
    title = Column(String(200), nullable=False)
    topic_start_order = Column(Integer, nullable=True)
    topic_end_order = Column(Integer, nullable=True)
    mcq_count = Column(Integer, nullable=False)
    coding_count = Column(Integer, nullable=False)
    total_marks = Column(Integer, nullable=False)
    passing_marks = Column(Integer, nullable=False)
    duration_minutes = Column(Integer, nullable=False)


class ExamSession(db.Model):
    __tablename__ = "exam_sessions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    exam_definition_id = Column(Integer, ForeignKey("exam_definitions.id", ondelete="CASCADE"), nullable=False)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="CASCADE"), nullable=False)
    exam_type = Column(String(24), nullable=False)
    status = Column(String(20), nullable=False, default="IN_PROGRESS")
    attempt_number = Column(Integer, nullable=False, default=1)
    preferred_language = Column(String(20), nullable=False, default="Python")
    started_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    expires_at = Column(DateTime, nullable=False)
    submitted_at = Column(DateTime, nullable=True)


class ExamQuestion(db.Model):
    __tablename__ = "exam_questions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    exam_session_id = Column(Integer, ForeignKey("exam_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    question_kind = Column(String(10), nullable=False)  # 'mcq' | 'coding'
    question_id = Column(Integer, nullable=False)
    order_index = Column(Integer, nullable=False)
    max_marks = Column(Integer, nullable=False)


class ExamAnswer(db.Model):
    __tablename__ = "exam_answers"
    __table_args__ = (
        UniqueConstraint("exam_session_id", "question_kind", "question_id", name="uq_session_answer"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    exam_session_id = Column(Integer, ForeignKey("exam_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    question_kind = Column(String(10), nullable=False)
    question_id = Column(Integer, nullable=False)
    selected_option = Column(String(1), nullable=True)
    code_submitted = Column(Text, nullable=True)
    language_used = Column(String(20), nullable=True)
    marked_for_review = Column(Boolean, nullable=False, default=False)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class CodingSubmission(db.Model):
    __tablename__ = "coding_submissions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    problem_id = Column(Integer, ForeignKey("coding_problems.id", ondelete="CASCADE"), nullable=False, index=True)
    exam_session_id = Column(Integer, ForeignKey("exam_sessions.id", ondelete="SET NULL"), nullable=True)
    language = Column(String(20), nullable=False)
    source_code = Column(Text, nullable=False)
    stdin_input = Column(Text, nullable=False, default="")
    stdout_output = Column(Text, nullable=False, default="")
    stderr_output = Column(Text, nullable=False, default="")
    status_description = Column(String(40), nullable=False)
    passed_cases = Column(Integer, nullable=False, default=0)
    total_cases = Column(Integer, nullable=False, default=0)
    score_awarded = Column(Float, nullable=False, default=0.0)
    max_marks = Column(Integer, nullable=False, default=10)
    test_results_json = Column(Text, nullable=False, default="[]")
    execution_time = Column(String(30), nullable=True)
    memory_kb = Column(Integer, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class ExamResult(db.Model):
    __tablename__ = "exam_results"

    id = Column(Integer, primary_key=True, autoincrement=True)
    exam_session_id = Column(Integer, ForeignKey("exam_sessions.id", ondelete="CASCADE"), nullable=False, unique=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    exam_definition_id = Column(Integer, ForeignKey("exam_definitions.id", ondelete="CASCADE"), nullable=False)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="CASCADE"), nullable=False)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    group_number = Column(Integer, nullable=True)
    exam_type = Column(String(24), nullable=False)
    attempt_number = Column(Integer, nullable=False)
    mcq_marks = Column(Float, nullable=False, default=0.0)
    mcq_total = Column(Integer, nullable=False, default=0)
    coding_marks = Column(Float, nullable=False, default=0.0)
    coding_total = Column(Integer, nullable=False, default=0)
    total_marks = Column(Float, nullable=False, default=0.0)
    max_marks = Column(Integer, nullable=False, default=30)
    percentage = Column(Float, nullable=False, default=0.0)
    passed = Column(Boolean, nullable=False, default=False)
    summary_json = Column(Text, nullable=False, default="{}")
    submitted_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class TopicProgress(db.Model):
    __tablename__ = "topic_progress"
    __table_args__ = (UniqueConstraint("user_id", "topic_id", name="uq_user_topic_progress"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="CASCADE"), nullable=False)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="CASCADE"), nullable=False)
    lesson_completed = Column(Boolean, nullable=False, default=False)
    lesson_completed_at = Column(DateTime, nullable=True)
    is_unlocked = Column(Boolean, nullable=False, default=False)
    exam_passed = Column(Boolean, nullable=False, default=False)
    best_score = Column(Float, nullable=False, default=0.0)
    passed_at = Column(DateTime, nullable=True)


class GrandTestProgress(db.Model):
    __tablename__ = "grand_test_progress"
    __table_args__ = (UniqueConstraint("user_id", "track_id", "group_number", name="uq_user_grand_progress"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="CASCADE"), nullable=False)
    group_number = Column(Integer, nullable=False)
    exam_definition_id = Column(Integer, ForeignKey("exam_definitions.id", ondelete="CASCADE"), nullable=False)
    is_unlocked = Column(Boolean, nullable=False, default=False)
    passed = Column(Boolean, nullable=False, default=False)
    best_score = Column(Float, nullable=False, default=0.0)
    passed_at = Column(DateTime, nullable=True)


class FinalExamProgress(db.Model):
    __tablename__ = "final_exam_progress"
    __table_args__ = (UniqueConstraint("user_id", "track_id", name="uq_user_final_progress"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="CASCADE"), nullable=False)
    exam_definition_id = Column(Integer, ForeignKey("exam_definitions.id", ondelete="CASCADE"), nullable=False)
    is_unlocked = Column(Boolean, nullable=False, default=False)
    passed = Column(Boolean, nullable=False, default=False)
    best_score = Column(Float, nullable=False, default=0.0)
    certificate_code = Column(String(40), nullable=True)
    passed_at = Column(DateTime, nullable=True)


class Recommendation(db.Model):
    __tablename__ = "recommendations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    track_id = Column(Integer, ForeignKey("learning_tracks.id", ondelete="CASCADE"), nullable=False)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    tier = Column(String(30), nullable=False)  # REVISION | ADDITIONAL_PRACTICE | MEDIUM_CHALLENGE | ADVANCED_NEXT
    title = Column(String(200), nullable=False)
    reason = Column(Text, nullable=False)
    action_url = Column(String(255), nullable=False)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow)
