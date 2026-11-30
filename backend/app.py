"""CodePath Python Flask + SQLAlchemy REST API server."""

from datetime import datetime, timedelta
from functools import wraps
import hashlib
import hmac
import json
import os
import secrets
import sys
from typing import Optional

from dotenv import load_dotenv
from flask import Flask, g, jsonify, request
from flask_cors import CORS
import jwt

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from database import db, get_database_uri  # noqa: E402
from models import (  # noqa: E402
    CodingProblem,
    CodingSubmission,
    CodingTestCase,
    ExamDefinition,
    ExamResult,
    FinalExamProgress,
    GrandTestProgress,
    LearningTrack,
    Lesson,
    MCQQuestion,
    Subtopic,
    Topic,
    TopicProgress,
    User,
)
from seed_db import hash_password, init_student_progression, seed_database  # noqa: E402
from services.analytics_service import get_student_analytics_and_dashboard  # noqa: E402
from services.exam_service import (  # noqa: E402
    ExamAccessError,
    save_exam_answer,
    start_or_resume_exam_session,
    submit_exam_session,
)
from services.judge0_service import (  # noqa: E402
    CompilerUnavailableError,
    evaluate_against_test_cases,
    execute_single,
    is_compiler_configured,
)
from services.question_engine import QuestionPoolExhaustedError  # noqa: E402

load_dotenv()


def verify_password(password: str, stored_hash: str) -> bool:
    parts = (stored_hash or "").split("$")
    if len(parts) != 4 or parts[0] != "pbkdf2_sha256":
        return False
    iterations = int(parts[1])
    salt = parts[2]
    expected_hex = parts[3]
    derived = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations).hex()
    return hmac.compare_digest(derived, expected_hex)


def create_app(test_db_path: Optional[str] = None) -> Flask:
    app = Flask(__name__)
    db_path = test_db_path or os.getenv("DATABASE_PATH", "data/codepath.db")
    seed_database(db_path)

    if test_db_path:
        app.config["SQLALCHEMY_DATABASE_URI"] = f"sqlite:///{os.path.abspath(test_db_path)}"
    else:
        app.config["SQLALCHEMY_DATABASE_URI"] = get_database_uri()
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["JWT_SECRET"] = os.getenv("JWT_SECRET", "").strip() or secrets.token_hex(32)

    allowed_origins = [
        o.strip() for o in os.getenv("CORS_ORIGIN", "http://localhost:3000,http://localhost:5173").split(",") if o.strip()
    ]
    CORS(app, resources={r"/api/*": {"origins": allowed_origins}}, supports_credentials=True)
    db.init_app(app)

    def sign_token(user: User) -> str:
        payload = {
            "sub": str(user.id),
            "email": user.email,
            "exp": datetime.utcnow() + timedelta(days=7),
        }
        return jwt.encode(payload, app.config["JWT_SECRET"], algorithm="HS256")

    def require_auth(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            auth_hdr = request.headers.get("Authorization", "")
            if not auth_hdr.startswith("Bearer "):
                return jsonify({"error": "Authentication required."}), 401
            token = auth_hdr[7:].strip()
            try:
                payload = jwt.decode(token, app.config["JWT_SECRET"], algorithms=["HS256"])
                user = db.session.get(User, int(payload["sub"]))
                if not user:
                    return jsonify({"error": "Student account not found."}), 401
                g.current_user = user
            except Exception:
                return jsonify({"error": "Invalid or expired session token."}), 401
            return fn(*args, **kwargs)

        return wrapper

    @app.get("/api/health")
    def health():
        return jsonify(
            {
                "status": "ok",
                "app": "CodePath – Programming Learning, Coding Practice & Adaptive Assessment",
                "database": "SQLite + SQLAlchemy",
                "compilerConfigured": is_compiler_configured(),
            }
        )

    # ---------------- Authentication & Profile ----------------
    @app.post("/api/auth/register")
    def register():
        data = request.get_json(silent=True) or {}
        name = str(data.get("name", "")).strip()
        email = str(data.get("email", "")).strip().lower()
        password = str(data.get("password", ""))
        selected_tracks = data.get("selected_tracks") or ["python", "c", "cpp", "dsa"]

        if len(name) < 2:
            return jsonify({"error": "Name must be at least 2 characters."}), 400
        if "@" not in email or "." not in email:
            return jsonify({"error": "Please enter a valid email address."}), 400
        if len(password) < 6:
            return jsonify({"error": "Password must be at least 6 characters."}), 400
        if User.query.filter_by(email=email).first():
            return jsonify({"error": "An account with this email already exists."}), 409

        user = User(
            name=name,
            email=email,
            password_hash=hash_password(password),
            selected_tracks_json=json.dumps(selected_tracks),
            streak_days=1,
            last_active_date=datetime.utcnow().strftime("%Y-%m-%d"),
        )
        db.session.add(user)
        db.session.flush()
        # Initialize progression directly using raw connection
        with db.engine.begin() as conn:
            pass
        # Use SQLAlchemy session for progression init
        tracks = LearningTrack.query.order_by(LearningTrack.order_index.asc()).all()
        for tr in tracks:
            topics = Topic.query.filter_by(track_id=tr.id).order_by(Topic.order_index.asc()).all()
            for t in topics:
                db.session.add(
                    TopicProgress(
                        user_id=user.id,
                        track_id=tr.id,
                        topic_id=t.id,
                        lesson_completed=False,
                        is_unlocked=(t.order_index == 1),
                        exam_passed=False,
                        best_score=0.0,
                    )
                )
            gdefs = ExamDefinition.query.filter_by(track_id=tr.id, exam_type="GRAND_TEST").all()
            for gd in gdefs:
                db.session.add(
                    GrandTestProgress(
                        user_id=user.id,
                        track_id=tr.id,
                        group_number=gd.group_number,
                        exam_definition_id=gd.id,
                        is_unlocked=False,
                        passed=False,
                        best_score=0.0,
                    )
                )
            fdef = ExamDefinition.query.filter_by(track_id=tr.id, exam_type="FINAL_EXAM").first()
            if fdef:
                db.session.add(
                    FinalExamProgress(
                        user_id=user.id,
                        track_id=tr.id,
                        exam_definition_id=fdef.id,
                        is_unlocked=False,
                        passed=False,
                        best_score=0.0,
                    )
                )
        db.session.commit()
        return (
            jsonify(
                {
                    "token": sign_token(user),
                    "user": {
                        "id": user.id,
                        "name": user.name,
                        "email": user.email,
                        "selected_tracks": json.loads(user.selected_tracks_json),
                        "created_at": user.created_at.isoformat(),
                    },
                }
            ),
            201,
        )

    @app.post("/api/auth/login")
    def login():
        data = request.get_json(silent=True) or {}
        email = str(data.get("email", "")).strip().lower()
        password = str(data.get("password", ""))
        user = User.query.filter_by(email=email).first()
        if not user or not verify_password(password, user.password_hash):
            return jsonify({"error": "Invalid email or password."}), 401

        today = datetime.utcnow().strftime("%Y-%m-%d")
        if user.last_active_date != today:
            yesterday = (datetime.utcnow() - timedelta(days=1)).strftime("%Y-%m-%d")
            user.streak_days = (user.streak_days + 1) if user.last_active_date == yesterday else max(1, user.streak_days)
            user.last_active_date = today
            db.session.commit()

        return jsonify(
            {
                "token": sign_token(user),
                "user": {
                    "id": user.id,
                    "name": user.name,
                    "email": user.email,
                    "selected_tracks": json.loads(user.selected_tracks_json),
                    "created_at": user.created_at.isoformat(),
                },
            }
        )

    @app.post("/api/auth/logout")
    @require_auth
    def logout():
        return jsonify({"message": "Logged out cleanly."})

    @app.get("/api/auth/me")
    @require_auth
    def me():
        user: User = g.current_user
        return jsonify(
            {
                "user": {
                    "id": user.id,
                    "name": user.name,
                    "email": user.email,
                    "selected_tracks": json.loads(user.selected_tracks_json),
                    "streak_days": user.streak_days,
                    "created_at": user.created_at.isoformat(),
                }
            }
        )

    @app.put("/api/profile")
    @require_auth
    def update_profile():
        user: User = g.current_user
        data = request.get_json(silent=True) or {}
        name = str(data.get("name", user.name)).strip()
        tracks = data.get("selected_tracks")
        if len(name) >= 2:
            user.name = name
        if isinstance(tracks, list) and tracks:
            user.selected_tracks_json = json.dumps([str(t) for t in tracks])
        db.session.commit()
        return jsonify(
            {
                "user": {
                    "id": user.id,
                    "name": user.name,
                    "email": user.email,
                    "selected_tracks": json.loads(user.selected_tracks_json),
                    "created_at": user.created_at.isoformat(),
                }
            }
        )

    # ---------------- Dashboard & Analytics ----------------
    @app.get("/api/dashboard")
    @require_auth
    def dashboard():
        return jsonify(get_student_analytics_and_dashboard(g.current_user.id))

    @app.get("/api/analytics")
    @require_auth
    def analytics():
        payload = get_student_analytics_and_dashboard(g.current_user.id)
        all_results = (
            ExamResult.query.filter_by(user_id=g.current_user.id)
            .order_by(ExamResult.submitted_at.asc())
            .all()
        )
        payload["score_progression"] = [
            {
                "id": r.id,
                "label": f"#{r.attempt_number} {r.exam_type}",
                "percentage": r.percentage,
                "submitted_at": r.submitted_at.isoformat(),
            }
            for r in all_results
        ]
        return jsonify(payload)

    # ---------------- Learning Tracks, Syllabus & Topic Details ----------------
    @app.get("/api/tracks")
    @require_auth
    def get_tracks():
        data = get_student_analytics_and_dashboard(g.current_user.id)
        tracks = LearningTrack.query.order_by(LearningTrack.order_index.asc()).all()
        summary_map = {s["id"]: s for s in data["track_summaries"]}
        out = []
        for tr in tracks:
            s = summary_map.get(tr.id, {})
            out.append(
                {
                    "id": tr.id,
                    "slug": tr.slug,
                    "title": tr.title,
                    "description": tr.description,
                    "default_language": tr.default_language,
                    "supported_languages": json.loads(tr.supported_languages_json),
                    **s,
                }
            )
        return jsonify({"tracks": out})

    @app.get("/api/tracks/<track_slug>/syllabus")
    @require_auth
    def get_track_syllabus(track_slug: str):
        uid = g.current_user.id
        tr = LearningTrack.query.filter_by(slug=track_slug).first()
        if not tr:
            return jsonify({"error": "Learning track not found."}), 404

        topics = Topic.query.filter_by(track_id=tr.id).order_by(Topic.order_index.asc()).all()
        tp_map = {tp.topic_id: tp for tp in TopicProgress.query.filter_by(user_id=uid, track_id=tr.id).all()}
        exam_defs = ExamDefinition.query.filter_by(track_id=tr.id).all()
        topic_exam_map = {ed.topic_id: ed.id for ed in exam_defs if ed.exam_type == "TOPIC_EXAM"}
        practice_map = {ed.topic_id: ed.id for ed in exam_defs if ed.exam_type == "PRACTICE_TEST"}

        topics_out = []
        for t in topics:
            tp = tp_map.get(t.id)
            topics_out.append(
                {
                    "id": t.id,
                    "slug": t.slug,
                    "order_index": t.order_index,
                    "unit_name": t.unit_name,
                    "title": t.title,
                    "summary": t.summary,
                    "lesson_completed": bool(tp and tp.lesson_completed),
                    "is_unlocked": bool(tp and tp.is_unlocked),
                    "exam_passed": bool(tp and tp.exam_passed),
                    "best_score": tp.best_score if tp else 0.0,
                    "topic_exam_id": topic_exam_map.get(t.id),
                    "practice_test_id": practice_map.get(t.id),
                }
            )

        gt_rows = GrandTestProgress.query.filter_by(user_id=uid, track_id=tr.id).order_by(GrandTestProgress.group_number.asc()).all()
        gt_def_map = {ed.id: ed for ed in exam_defs if ed.exam_type == "GRAND_TEST"}
        grand_tests = []
        for g_row in gt_rows:
            ed = gt_def_map.get(g_row.exam_definition_id)
            grand_tests.append(
                {
                    "exam_definition_id": g_row.exam_definition_id,
                    "group_number": g_row.group_number,
                    "title": ed.title if ed else f"Grand Test {g_row.group_number}",
                    "topic_start_order": ed.topic_start_order if ed else 1,
                    "topic_end_order": ed.topic_end_order if ed else 5,
                    "is_unlocked": bool(g_row.is_unlocked),
                    "passed": bool(g_row.passed),
                    "best_score": g_row.best_score,
                    "total_marks": ed.total_marks if ed else 60,
                    "passing_marks": ed.passing_marks if ed else 30,
                }
            )

        fe_row = FinalExamProgress.query.filter_by(user_id=uid, track_id=tr.id).first()
        fe_def = next((ed for ed in exam_defs if ed.exam_type == "FINAL_EXAM"), None)
        final_exam = (
            {
                "exam_definition_id": fe_def.id,
                "title": fe_def.title,
                "is_unlocked": bool(fe_row and fe_row.is_unlocked),
                "passed": bool(fe_row and fe_row.passed),
                "best_score": fe_row.best_score if fe_row else 0.0,
                "certificate_code": fe_row.certificate_code if fe_row else None,
                "total_marks": fe_def.total_marks,
                "passing_marks": fe_def.passing_marks,
            }
            if fe_def
            else None
        )

        return jsonify(
            {
                "track": {
                    "id": tr.id,
                    "slug": tr.slug,
                    "title": tr.title,
                    "description": tr.description,
                    "default_language": tr.default_language,
                    "supported_languages": json.loads(tr.supported_languages_json),
                },
                "topics": topics_out,
                "grand_tests": grand_tests,
                "final_exam": final_exam,
            }
        )

    @app.get("/api/tracks/<track_slug>/topics/<topic_slug>")
    @require_auth
    def get_topic_detail(track_slug: str, topic_slug: str):
        uid = g.current_user.id
        tr = LearningTrack.query.filter_by(slug=track_slug).first()
        if not tr:
            return jsonify({"error": "Track not found."}), 404
        topic = Topic.query.filter_by(track_id=tr.id, slug=topic_slug).first()
        if not topic:
            return jsonify({"error": "Topic not found."}), 404

        tp = TopicProgress.query.filter_by(user_id=uid, topic_id=topic.id).first()
        if not tp or not tp.is_unlocked:
            return jsonify({"error": "This topic is locked until you pass the prerequisite assessment."}), 403

        lesson = Lesson.query.filter_by(topic_id=topic.id).first()
        subtopics = Subtopic.query.filter_by(topic_id=topic.id).order_by(Subtopic.order_index.asc()).all()
        problems = CodingProblem.query.filter_by(topic_id=topic.id).order_by(CodingProblem.id.asc()).limit(8).all()
        topic_exam = ExamDefinition.query.filter_by(topic_id=topic.id, exam_type="TOPIC_EXAM").first()
        practice_exam = ExamDefinition.query.filter_by(topic_id=topic.id, exam_type="PRACTICE_TEST").first()

        prev_topic = Topic.query.filter_by(track_id=tr.id, order_index=topic.order_index - 1).first()
        next_topic = Topic.query.filter_by(track_id=tr.id, order_index=topic.order_index + 1).first()
        next_tp = TopicProgress.query.filter_by(user_id=uid, topic_id=next_topic.id).first() if next_topic else None

        solved_ids = {
            s.problem_id
            for s in CodingSubmission.query.filter_by(user_id=uid, status_description="Accepted").all()
        }

        return jsonify(
            {
                "track": {
                    "id": tr.id,
                    "slug": tr.slug,
                    "title": tr.title,
                    "default_language": tr.default_language,
                    "supported_languages": json.loads(tr.supported_languages_json),
                },
                "topic": {
                    "id": topic.id,
                    "slug": topic.slug,
                    "order_index": topic.order_index,
                    "unit_name": topic.unit_name,
                    "title": topic.title,
                    "summary": topic.summary,
                    "lesson_completed": bool(tp.lesson_completed),
                    "exam_passed": bool(tp.exam_passed),
                    "best_score": tp.best_score,
                    "topic_exam_id": topic_exam.id if topic_exam else None,
                    "practice_test_id": practice_exam.id if practice_exam else None,
                },
                "lesson": {
                    "detailed_explanation": lesson.detailed_explanation,
                    "learning_objectives": json.loads(lesson.learning_objectives_json),
                    "syntax_concepts": json.loads(lesson.syntax_concepts_json),
                    "code_examples": json.loads(lesson.code_examples_json),
                    "real_world_examples": json.loads(lesson.real_world_examples_json),
                    "common_mistakes": json.loads(lesson.common_mistakes_json),
                    "important_notes": json.loads(lesson.important_notes_json),
                },
                "subtopics": [{"id": s.id, "order_index": s.order_index, "title": s.title, "content": s.content} for s in subtopics],
                "coding_problems": [
                    {
                        "id": p.id,
                        "title": p.title,
                        "difficulty": p.difficulty,
                        "solved": p.id in solved_ids,
                    }
                    for p in problems
                ],
                "navigation": {
                    "prev_slug": prev_topic.slug if prev_topic else None,
                    "next_slug": next_topic.slug if next_topic else None,
                    "next_unlocked": bool(next_tp and next_tp.is_unlocked),
                },
            }
        )

    @app.post("/api/topics/<int:topic_id>/lesson-complete")
    @require_auth
    def toggle_lesson_complete(topic_id: int):
        data = request.get_json(silent=True) or {}
        completed = bool(data.get("completed", True))
        tp = TopicProgress.query.filter_by(user_id=g.current_user.id, topic_id=topic_id).first()
        if not tp:
            return jsonify({"error": "Topic progress record not found."}), 404
        if not tp.is_unlocked:
            return jsonify({"error": "Topic is locked."}), 403
        tp.lesson_completed = completed
        tp.lesson_completed_at = datetime.utcnow() if completed else None
        db.session.commit()
        return jsonify({"topic_id": topic_id, "lesson_completed": tp.lesson_completed})

    # ---------------- Coding Practice & Judge0 Compiler ----------------
    @app.get("/api/coding/problems")
    @require_auth
    def list_coding_problems():
        uid = g.current_user.id
        track_slug = request.args.get("track", "").strip()
        topic_id = request.args.get("topicId", type=int)
        difficulty = request.args.get("difficulty", "").strip().lower()

        query = CodingProblem.query
        if track_slug:
            tr = LearningTrack.query.filter_by(slug=track_slug).first()
            if tr:
                query = query.filter(CodingProblem.track_id == tr.id)
        if topic_id:
            query = query.filter(CodingProblem.topic_id == topic_id)
        if difficulty in ("easy", "medium", "hard"):
            query = query.filter(CodingProblem.difficulty == difficulty)

        problems = query.order_by(CodingProblem.topic_id.asc(), CodingProblem.id.asc()).limit(60).all()
        solved_ids = {
            s.problem_id
            for s in CodingSubmission.query.filter_by(user_id=uid, status_description="Accepted").all()
        }
        topic_map = {t.id: t.title for t in Topic.query.all()}
        track_map = {t.id: t for t in LearningTrack.query.all()}

        return jsonify(
            {
                "problems": [
                    {
                        "id": p.id,
                        "title": p.title,
                        "difficulty": p.difficulty,
                        "topic_id": p.topic_id,
                        "topic_title": topic_map.get(p.topic_id, ""),
                        "track_slug": track_map[p.track_id].slug,
                        "track_title": track_map[p.track_id].title,
                        "supported_languages": json.loads(track_map[p.track_id].supported_languages_json),
                        "marks": p.marks,
                        "solved": p.id in solved_ids,
                    }
                    for p in problems
                ]
            }
        )

    @app.get("/api/coding/problems/<int:problem_id>")
    @require_auth
    def get_coding_problem_detail(problem_id: int):
        p = db.session.get(CodingProblem, problem_id)
        if not p:
            return jsonify({"error": "Coding problem not found."}), 404
        tr = db.session.get(LearningTrack, p.track_id)
        topic = db.session.get(Topic, p.topic_id)
        visible_tcs = (
            CodingTestCase.query.filter_by(problem_id=p.id, is_visible=True)
            .order_by(CodingTestCase.order_index.asc())
            .all()
        )
        return jsonify(
            {
                "problem": {
                    "id": p.id,
                    "title": p.title,
                    "problem_statement": p.problem_statement,
                    "difficulty": p.difficulty,
                    "input_format": p.input_format,
                    "output_format": p.output_format,
                    "constraints_text": p.constraints_text,
                    "sample_input": p.sample_input,
                    "sample_output": p.sample_output,
                    "explanation": p.explanation,
                    "requirements": p.requirements,
                    "starter_code": json.loads(p.starter_code_json),
                    "marks": p.marks,
                    "track_slug": tr.slug,
                    "track_title": tr.title,
                    "supported_languages": json.loads(tr.supported_languages_json),
                    "topic_title": topic.title,
                    "visible_test_cases": [
                        {"input_data": tc.input_data, "expected_output": tc.expected_output} for tc in visible_tcs
                    ],
                }
            }
        )

    @app.post("/api/compiler/run")
    @require_auth
    def compiler_run():
        data = request.get_json(silent=True) or {}
        language = str(data.get("language", "")).strip()
        source_code = str(data.get("sourceCode", ""))
        stdin_input = str(data.get("stdin", ""))
        try:
            res = execute_single(language, source_code, stdin_input)
            return jsonify(res)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
        except CompilerUnavailableError as err:
            return (
                jsonify(
                    {
                        "error": str(err),
                        "details": err.details,
                        "configurationRequired": err.config_required,
                    }
                ),
                err.status_code,
            )

    @app.post("/api/coding/problems/<int:problem_id>/submit")
    @require_auth
    def submit_coding_solution(problem_id: int):
        p = db.session.get(CodingProblem, problem_id)
        if not p:
            return jsonify({"error": "Coding problem not found."}), 404
        data = request.get_json(silent=True) or {}
        language = str(data.get("language", "")).strip()
        source_code = str(data.get("sourceCode", ""))
        exam_session_id = data.get("examSessionId")

        tcs = (
            CodingTestCase.query.filter_by(problem_id=p.id)
            .order_by(CodingTestCase.order_index.asc())
            .all()
        )
        try:
            eval_res = evaluate_against_test_cases(
                language,
                source_code,
                [
                    {
                        "input_data": tc.input_data,
                        "expected_output": tc.expected_output,
                        "is_visible": tc.is_visible,
                        "order_index": tc.order_index,
                    }
                    for tc in tcs
                ],
                max_marks=p.marks,
            )
        except ValueError as err:
            return jsonify({"error": str(err)}), 400
        except CompilerUnavailableError as err:
            return (
                jsonify(
                    {
                        "error": str(err),
                        "details": err.details,
                        "configurationRequired": err.config_required,
                    }
                ),
                err.status_code,
            )

        sub = CodingSubmission(
            user_id=g.current_user.id,
            problem_id=p.id,
            exam_session_id=exam_session_id,
            language=language,
            source_code=source_code,
            stdout_output=eval_res["stdout"],
            stderr_output=eval_res["stderr"],
            status_description=eval_res["status_description"],
            passed_cases=eval_res["passed_cases"],
            total_cases=eval_res["total_cases"],
            score_awarded=eval_res["score_awarded"],
            max_marks=p.marks,
            test_results_json=json.dumps(eval_res["test_results"]),
            execution_time=eval_res.get("time"),
            memory_kb=eval_res.get("memory"),
        )
        db.session.add(sub)
        db.session.commit()
        return jsonify({"submission_id": sub.id, **eval_res})

    @app.get("/api/coding/submissions")
    @require_auth
    def coding_submission_history():
        subs = (
            CodingSubmission.query.filter_by(user_id=g.current_user.id)
            .order_by(CodingSubmission.created_at.desc(), CodingSubmission.id.desc())
            .limit(40)
            .all()
        )
        prob_map = {p.id: p.title for p in CodingProblem.query.all()}
        return jsonify(
            {
                "submissions": [
                    {
                        "id": s.id,
                        "problem_id": s.problem_id,
                        "problem_title": prob_map.get(s.problem_id, f"Problem #{s.problem_id}"),
                        "language": s.language,
                        "status_description": s.status_description,
                        "passed_cases": s.passed_cases,
                        "total_cases": s.total_cases,
                        "score_awarded": s.score_awarded,
                        "max_marks": s.max_marks,
                        "created_at": s.created_at.isoformat(),
                    }
                    for s in subs
                ]
            }
        )

    # ---------------- Examinations & Practice Tests ----------------
    @app.post("/api/exams/start")
    @require_auth
    def start_exam():
        data = request.get_json(silent=True) or {}
        exam_def_id = data.get("examDefinitionId")
        preferred_lang = data.get("preferredLanguage")
        if not exam_def_id:
            return jsonify({"error": "examDefinitionId is required."}), 400
        try:
            session_payload = start_or_resume_exam_session(
                g.current_user.id, int(exam_def_id), preferred_lang
            )
            return jsonify(session_payload)
        except ExamAccessError as err:
            return jsonify({"error": err.message if hasattr(err, "message") else str(err)}), err.status_code
        except QuestionPoolExhaustedError as err:
            return jsonify({"error": str(err), "poolExhausted": True}), 409

    @app.put("/api/exams/sessions/<int:session_id>/answer")
    @require_auth
    def save_answer_route(session_id: int):
        data = request.get_json(silent=True) or {}
        try:
            save_exam_answer(
                user_id=g.current_user.id,
                session_id=session_id,
                question_kind=str(data.get("questionKind", "")),
                question_id=int(data.get("questionId")),
                selected_option=data.get("selectedOption"),
                code_submitted=data.get("codeSubmitted"),
                language_used=data.get("languageUsed"),
                marked_for_review=data.get("markedForReview"),
            )
            return jsonify({"saved": True})
        except ExamAccessError as err:
            return jsonify({"error": str(err)}), err.status_code

    @app.post("/api/exams/sessions/<int:session_id>/submit")
    @require_auth
    def submit_exam_route(session_id: int):
        try:
            res = submit_exam_session(g.current_user.id, session_id)
            return jsonify(res)
        except ExamAccessError as err:
            return jsonify({"error": str(err)}), err.status_code
        except CompilerUnavailableError as err:
            return (
                jsonify(
                    {
                        "error": str(err),
                        "details": err.details,
                        "configurationRequired": err.config_required,
                    }
                ),
                err.status_code,
            )

    @app.get("/api/exams/history")
    @require_auth
    def exam_history():
        results = (
            ExamResult.query.filter_by(user_id=g.current_user.id)
            .order_by(ExamResult.submitted_at.desc(), ExamResult.id.desc())
            .all()
        )
        ed_map = {e.id: e for e in ExamDefinition.query.all()}
        tr_map = {t.id: t for t in LearningTrack.query.all()}
        tp_map = {t.id: t.title for t in Topic.query.all()}
        return jsonify(
            {
                "results": [
                    {
                        "id": r.id,
                        "exam_name": ed_map[r.exam_definition_id].title if r.exam_definition_id in ed_map else r.exam_type,
                        "track_title": tr_map[r.track_id].title if r.track_id in tr_map else "",
                        "track_slug": tr_map[r.track_id].slug if r.track_id in tr_map else "",
                        "topic_or_group": tp_map[r.topic_id] if r.topic_id in tp_map else (f"Group {r.group_number}" if r.group_number else "Full Syllabus"),
                        "exam_type": r.exam_type,
                        "attempt_number": r.attempt_number,
                        "mcq_marks": r.mcq_marks,
                        "mcq_total": r.mcq_total,
                        "coding_marks": r.coding_marks,
                        "coding_total": r.coding_total,
                        "total_marks": r.total_marks,
                        "max_marks": r.max_marks,
                        "percentage": r.percentage,
                        "passed": bool(r.passed),
                        "submitted_at": r.submitted_at.isoformat(),
                    }
                    for r in results
                ]
            }
        )

    @app.get("/api/exams/results/<int:result_id>")
    @require_auth
    def exam_result_detail(result_id: int):
        r = db.session.get(ExamResult, result_id)
        if not r or r.user_id != g.current_user.id:
            return jsonify({"error": "Examination result not found."}), 404
        ed = db.session.get(ExamDefinition, r.exam_definition_id)
        tr = db.session.get(LearningTrack, r.track_id)
        summary = json.loads(r.summary_json or "{}")
        fe = FinalExamProgress.query.filter_by(user_id=g.current_user.id, track_id=r.track_id).first()

        return jsonify(
            {
                "result": {
                    "id": r.id,
                    "exam_definition_id": r.exam_definition_id,
                    "exam_name": ed.title if ed else r.exam_type,
                    "track_slug": tr.slug if tr else "",
                    "track_title": tr.title if tr else "",
                    "topic_id": r.topic_id,
                    "group_number": r.group_number,
                    "exam_type": r.exam_type,
                    "attempt_number": r.attempt_number,
                    "mcq_marks": r.mcq_marks,
                    "mcq_total": r.mcq_total,
                    "coding_marks": r.coding_marks,
                    "coding_total": r.coding_total,
                    "total_marks": r.total_marks,
                    "max_marks": r.max_marks,
                    "passing_marks": ed.passing_marks if ed else 15,
                    "percentage": r.percentage,
                    "passed": bool(r.passed),
                    "submitted_at": r.submitted_at.isoformat(),
                    "certificate_code": fe.certificate_code if (r.exam_type == "FINAL_EXAM" and r.passed and fe) else None,
                    "student_name": g.current_user.name,
                    **summary,
                }
            }
        )

    @app.get("/api/mcq/practice/<int:topic_id>")
    @require_auth
    def standalone_mcq_practice(topic_id: int):
        """Serve unexposed MCQs for quick topic MCQ practice while recording permanent exposures."""
        topic = db.session.get(Topic, topic_id)
        if not topic:
            return jsonify({"error": "Topic not found."}), 404
        tp = TopicProgress.query.filter_by(user_id=g.current_user.id, topic_id=topic_id).first()
        if not tp or not tp.is_unlocked:
            return jsonify({"error": "This topic is locked."}), 403

        from services.question_engine import select_unseen_mcqs
        from models import QuestionExposureHistory

        try:
            mcqs = select_unseen_mcqs(g.current_user.id, topic.track_id, [topic.id], 5)
        except QuestionPoolExhaustedError as err:
            return jsonify({"error": str(err), "poolExhausted": True}), 409

        for q in mcqs:
            db.session.add(
                QuestionExposureHistory(
                    user_id=g.current_user.id,
                    question_kind="mcq",
                    question_id=q.id,
                    content_fingerprint=q.content_fingerprint,
                )
            )
        db.session.commit()
        return jsonify(
            {
                "topic": {"id": topic.id, "title": topic.title},
                "questions": [
                    {
                        "id": q.id,
                        "difficulty": q.difficulty,
                        "question_text": q.question_text,
                        "options": {"A": q.option_a, "B": q.option_b, "C": q.option_c, "D": q.option_d},
                        "correct_option": q.correct_option,
                        "explanation": q.explanation,
                    }
                    for q in mcqs
                ],
            }
        )

    return app


if __name__ == "__main__":
    flask_app = create_app()
    port = int(os.getenv("FLASK_PORT", "5000"))
    flask_app.run(host="0.0.0.0", port=port, debug=os.getenv("FLASK_DEBUG", "false").lower() == "true")
