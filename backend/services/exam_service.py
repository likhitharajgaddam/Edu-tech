"""Examination orchestration, progression unlocking, and transactional server-side grading."""

from datetime import datetime, timedelta
import json
import secrets
from typing import Any, Dict, List, Optional
from database import db
from models import (
    CodingProblem,
    CodingSubmission,
    CodingTestCase,
    ExamAnswer,
    ExamDefinition,
    ExamQuestion,
    ExamResult,
    ExamSession,
    FinalExamProgress,
    GrandTestProgress,
    LearningTrack,
    MCQQuestion,
    Topic,
    TopicProgress,
)
from services.judge0_service import CompilerUnavailableError, evaluate_against_test_cases
from services.question_engine import (
    record_exposures,
    select_unseen_coding_problems,
    select_unseen_mcqs,
)
from services.analytics_service import refresh_recommendations_for_user


class ExamAccessError(Exception):
    def __init__(self, message: str, status_code: int = 403):
        super().__init__(message)
        self.status_code = status_code


def _check_exam_eligibility(user_id: int, exam_def: ExamDefinition) -> None:
    if exam_def.exam_type in ("TOPIC_EXAM", "PRACTICE_TEST"):
        tp = TopicProgress.query.filter_by(user_id=user_id, topic_id=exam_def.topic_id).first()
        if not tp or not tp.is_unlocked:
            raise ExamAccessError("This topic is currently locked. Pass the previous topic or Grand Test first.", 403)
    elif exam_def.exam_type == "GRAND_TEST":
        gp = GrandTestProgress.query.filter_by(
            user_id=user_id, track_id=exam_def.track_id, group_number=exam_def.group_number
        ).first()
        if not gp or not gp.is_unlocked:
            raise ExamAccessError("Complete and pass all topics in this 5-topic group before taking the Grand Test.", 403)
    elif exam_def.exam_type == "FINAL_EXAM":
        fp = FinalExamProgress.query.filter_by(user_id=user_id, track_id=exam_def.track_id).first()
        if not fp or not fp.is_unlocked:
            raise ExamAccessError("Complete all topics and Grand Tests in this track to unlock the Final Examination.", 403)


def _difficulty_plan_for_exam(exam_def: ExamDefinition) -> List[str]:
    if exam_def.exam_type in ("TOPIC_EXAM", "PRACTICE_TEST"):
        return ["easy", "medium"]
    if exam_def.exam_type == "GRAND_TEST":
        return ["easy", "medium", "medium", "hard"]
    return ["easy", "medium", "medium", "hard", "hard"]


def start_or_resume_exam_session(
    user_id: int,
    exam_definition_id: int,
    preferred_language: Optional[str] = None,
) -> Dict[str, Any]:
    exam_def = db.session.get(ExamDefinition, exam_definition_id)
    if not exam_def:
        raise ExamAccessError("Examination definition not found.", 404)

    _check_exam_eligibility(user_id, exam_def)
    track = db.session.get(LearningTrack, exam_def.track_id)
    supported = json.loads(track.supported_languages_json)
    lang = preferred_language if preferred_language in supported else track.default_language

    # Resume existing IN_PROGRESS session so page refreshes never issue duplicate exposures
    existing = (
        ExamSession.query.filter_by(
            user_id=user_id, exam_definition_id=exam_definition_id, status="IN_PROGRESS"
        )
        .order_by(ExamSession.id.desc())
        .first()
    )
    if existing:
        return serialize_exam_session(existing)

    prev_attempts = ExamResult.query.filter_by(user_id=user_id, exam_definition_id=exam_definition_id).count()
    attempt_num = prev_attempts + 1

    # Gather topic IDs covered by this examination
    topics_in_scope = (
        Topic.query.filter(
            Topic.track_id == exam_def.track_id,
            Topic.order_index >= exam_def.topic_start_order,
            Topic.order_index <= exam_def.topic_end_order,
        )
        .order_by(Topic.order_index.asc())
        .all()
    )
    topic_ids = [t.id for t in topics_in_scope]

    mcqs = select_unseen_mcqs(user_id, exam_def.track_id, topic_ids, exam_def.mcq_count)
    problems = select_unseen_coding_problems(
        user_id, exam_def.track_id, topic_ids, _difficulty_plan_for_exam(exam_def)
    )

    now = datetime.utcnow()
    session_obj = ExamSession(
        user_id=user_id,
        exam_definition_id=exam_def.id,
        track_id=exam_def.track_id,
        exam_type=exam_def.exam_type,
        status="IN_PROGRESS",
        attempt_number=attempt_num,
        preferred_language=lang,
        started_at=now,
        expires_at=now + timedelta(minutes=exam_def.duration_minutes),
    )
    db.session.add(session_obj)
    db.session.flush()

    order_i = 1
    for q in mcqs:
        db.session.add(
            ExamQuestion(
                exam_session_id=session_obj.id,
                question_kind="mcq",
                question_id=q.id,
                order_index=order_i,
                max_marks=q.marks,
            )
        )
        order_i += 1
    for p in problems:
        db.session.add(
            ExamQuestion(
                exam_session_id=session_obj.id,
                question_kind="coding",
                question_id=p.id,
                order_index=order_i,
                max_marks=p.marks,
            )
        )
        order_i += 1

    record_exposures(user_id, session_obj.id, mcqs, problems)
    db.session.commit()
    return serialize_exam_session(session_obj)


def serialize_exam_session(session_obj: ExamSession) -> Dict[str, Any]:
    exam_def = db.session.get(ExamDefinition, session_obj.exam_definition_id)
    track = db.session.get(LearningTrack, session_obj.track_id)
    eq_rows = (
        ExamQuestion.query.filter_by(exam_session_id=session_obj.id)
        .order_by(ExamQuestion.order_index.asc())
        .all()
    )
    ans_rows = ExamAnswer.query.filter_by(exam_session_id=session_obj.id).all()
    ans_map = {(a.question_kind, a.question_id): a for a in ans_rows}

    mcqs_out = []
    coding_out = []

    for eq in eq_rows:
        ans = ans_map.get((eq.question_kind, eq.question_id))
        if eq.question_kind == "mcq":
            q = db.session.get(MCQQuestion, eq.question_id)
            mcqs_out.append(
                {
                    "order_index": eq.order_index,
                    "question_id": q.id,
                    "difficulty": q.difficulty,
                    "question_text": q.question_text,
                    "options": {
                        "A": q.option_a,
                        "B": q.option_b,
                        "C": q.option_c,
                        "D": q.option_d,
                    },
                    "marks": eq.max_marks,
                    "selected_option": ans.selected_option if ans else None,
                    "marked_for_review": bool(ans.marked_for_review) if ans else False,
                }
            )
        else:
            p = db.session.get(CodingProblem, eq.question_id)
            visible_tcs = (
                CodingTestCase.query.filter_by(problem_id=p.id, is_visible=True)
                .order_by(CodingTestCase.order_index.asc())
                .all()
            )
            coding_out.append(
                {
                    "order_index": eq.order_index,
                    "problem_id": p.id,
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
                    "visible_test_cases": [
                        {"input_data": tc.input_data, "expected_output": tc.expected_output} for tc in visible_tcs
                    ],
                    "marks": eq.max_marks,
                    "code_submitted": ans.code_submitted if ans else None,
                    "language_used": ans.language_used if ans else session_obj.preferred_language,
                    "marked_for_review": bool(ans.marked_for_review) if ans else False,
                }
            )

    remaining_seconds = max(0, int((session_obj.expires_at - datetime.utcnow()).total_seconds()))
    return {
        "session_id": session_obj.id,
        "exam_definition_id": exam_def.id,
        "title": exam_def.title,
        "exam_type": exam_def.exam_type,
        "track_slug": track.slug,
        "track_title": track.title,
        "supported_languages": json.loads(track.supported_languages_json),
        "preferred_language": session_obj.preferred_language,
        "status": session_obj.status,
        "attempt_number": session_obj.attempt_number,
        "total_marks": exam_def.total_marks,
        "passing_marks": exam_def.passing_marks,
        "duration_minutes": exam_def.duration_minutes,
        "remaining_seconds": remaining_seconds,
        "mcqs": mcqs_out,
        "coding_problems": coding_out,
    }


def save_exam_answer(
    user_id: int,
    session_id: int,
    question_kind: str,
    question_id: int,
    selected_option: Optional[str] = None,
    code_submitted: Optional[str] = None,
    language_used: Optional[str] = None,
    marked_for_review: Optional[bool] = None,
) -> None:
    sess = db.session.get(ExamSession, session_id)
    if not sess or sess.user_id != user_id:
        raise ExamAccessError("Exam session not found.", 404)
    if sess.status != "IN_PROGRESS":
        raise ExamAccessError("Exam session has already been submitted.", 409)

    eq = ExamQuestion.query.filter_by(
        exam_session_id=session_id, question_kind=question_kind, question_id=question_id
    ).first()
    if not eq:
        raise ExamAccessError("Question does not belong to this exam session.", 400)

    ans = ExamAnswer.query.filter_by(
        exam_session_id=session_id, question_kind=question_kind, question_id=question_id
    ).first()
    if not ans:
        ans = ExamAnswer(
            exam_session_id=session_id,
            question_kind=question_kind,
            question_id=question_id,
        )
        db.session.add(ans)

    if selected_option is not None:
        ans.selected_option = selected_option.upper() if selected_option else None
    if code_submitted is not None:
        ans.code_submitted = code_submitted
    if language_used is not None:
        ans.language_used = language_used
    if marked_for_review is not None:
        ans.marked_for_review = bool(marked_for_review)
    ans.updated_at = datetime.utcnow()
    db.session.commit()


def _unlock_progression_on_pass(user_id: int, exam_def: ExamDefinition, score_val: float, passed: bool) -> Dict[str, Any]:
    unlocked_items: List[str] = []
    if exam_def.exam_type == "TOPIC_EXAM":
        tp = TopicProgress.query.filter_by(user_id=user_id, topic_id=exam_def.topic_id).first()
        if tp:
            tp.best_score = max(tp.best_score, score_val)
            if passed:
                tp.exam_passed = True
                tp.passed_at = tp.passed_at or datetime.utcnow()

        if passed:
            cur_topic = db.session.get(Topic, exam_def.topic_id)
            grp_num = (cur_topic.order_index - 1) // 5 + 1
            grp_start = (grp_num - 1) * 5 + 1
            grp_end = grp_num * 5
            next_topic = (
                Topic.query.filter_by(track_id=exam_def.track_id, order_index=cur_topic.order_index + 1).first()
            )
            # Only unlock next topic inside the same 5-topic group directly; cross-group requires passing Grand Test
            if next_topic and next_topic.order_index <= grp_end:
                ntp = TopicProgress.query.filter_by(user_id=user_id, topic_id=next_topic.id).first()
                if ntp and not ntp.is_unlocked:
                    ntp.is_unlocked = True
                    unlocked_items.append(f"Topic {next_topic.order_index}: {next_topic.title}")

            # Check if all topics in this 5-topic group (or final partial group) are passed -> unlock Grand Test
            group_topics = Topic.query.filter(
                Topic.track_id == exam_def.track_id,
                Topic.order_index >= grp_start,
                Topic.order_index <= grp_end,
            ).all()
            group_tids = [t.id for t in group_topics]
            passed_in_grp = TopicProgress.query.filter(
                TopicProgress.user_id == user_id,
                TopicProgress.topic_id.in_(group_tids),
                TopicProgress.exam_passed.is_(True),
            ).count()
            if passed_in_grp == len(group_tids):
                gp = GrandTestProgress.query.filter_by(
                    user_id=user_id, track_id=exam_def.track_id, group_number=grp_num
                ).first()
                if gp and not gp.is_unlocked:
                    gp.is_unlocked = True
                    unlocked_items.append(f"Grand Test {grp_num}")

    elif exam_def.exam_type == "GRAND_TEST":
        gp = GrandTestProgress.query.filter_by(
            user_id=user_id, track_id=exam_def.track_id, group_number=exam_def.group_number
        ).first()
        if gp:
            gp.best_score = max(gp.best_score, score_val)
            if passed:
                gp.passed = True
                gp.passed_at = gp.passed_at or datetime.utcnow()

        if passed:
            next_start = exam_def.topic_end_order + 1
            first_of_next = Topic.query.filter_by(track_id=exam_def.track_id, order_index=next_start).first()
            if first_of_next:
                ntp = TopicProgress.query.filter_by(user_id=user_id, topic_id=first_of_next.id).first()
                if ntp and not ntp.is_unlocked:
                    ntp.is_unlocked = True
                    unlocked_items.append(f"Topic {first_of_next.order_index}: {first_of_next.title}")
            else:
                # All Grand Tests & topics completed -> check Final Exam unlock
                all_gt = GrandTestProgress.query.filter_by(user_id=user_id, track_id=exam_def.track_id).all()
                if all(g.passed for g in all_gt):
                    fp = FinalExamProgress.query.filter_by(user_id=user_id, track_id=exam_def.track_id).first()
                    if fp and not fp.is_unlocked:
                        fp.is_unlocked = True
                        unlocked_items.append("Final Full-Syllabus Examination")

    elif exam_def.exam_type == "FINAL_EXAM":
        fp = FinalExamProgress.query.filter_by(user_id=user_id, track_id=exam_def.track_id).first()
        if fp:
            fp.best_score = max(fp.best_score, score_val)
            if passed:
                fp.passed = True
                fp.passed_at = fp.passed_at or datetime.utcnow()
                if not fp.certificate_code:
                    fp.certificate_code = f"CP-{exam_def.track_id}-{user_id}-{secrets.token_hex(4).upper()}"
                unlocked_items.append("Verified Track Completion Certificate")

    return {"unlocked": unlocked_items}


def submit_exam_session(user_id: int, session_id: int) -> Dict[str, Any]:
    sess = db.session.get(ExamSession, session_id)
    if not sess or sess.user_id != user_id:
        raise ExamAccessError("Exam session not found.", 404)
    if sess.status == "SUBMITTED":
        existing_res = ExamResult.query.filter_by(exam_session_id=session_id).first()
        if existing_res:
            return {"result_id": existing_res.id, "already_submitted": True}
        raise ExamAccessError("Exam session already submitted.", 409)

    exam_def = db.session.get(ExamDefinition, sess.exam_definition_id)
    eq_rows = (
        ExamQuestion.query.filter_by(exam_session_id=session_id)
        .order_by(ExamQuestion.order_index.asc())
        .all()
    )
    ans_rows = ExamAnswer.query.filter_by(exam_session_id=session_id).all()
    ans_map = {(a.question_kind, a.question_id): a for a in ans_rows}

    mcq_marks = 0.0
    mcq_total = 0
    coding_marks = 0.0
    coding_total = 0

    mcq_review = []
    coding_review = []

    for eq in eq_rows:
        ans = ans_map.get((eq.question_kind, eq.question_id))
        if eq.question_kind == "mcq":
            q = db.session.get(MCQQuestion, eq.question_id)
            mcq_total += eq.max_marks
            chosen = ans.selected_option if ans else None
            is_correct = bool(chosen and chosen == q.correct_option)
            if is_correct:
                mcq_marks += eq.max_marks
            mcq_review.append(
                {
                    "question_id": q.id,
                    "topic_id": q.topic_id,
                    "concept_tag": q.concept_tag,
                    "question_text": q.question_text,
                    "options": {"A": q.option_a, "B": q.option_b, "C": q.option_c, "D": q.option_d},
                    "selected_option": chosen,
                    "correct_option": q.correct_option,
                    "is_correct": is_correct,
                    "explanation": q.explanation,
                    "marks_awarded": eq.max_marks if is_correct else 0,
                    "max_marks": eq.max_marks,
                }
            )
        else:
            p = db.session.get(CodingProblem, eq.question_id)
            coding_total += eq.max_marks
            code_txt = (ans.code_submitted if ans else None) or ""
            lang = (ans.language_used if ans else None) or sess.preferred_language

            # Prefer latest CodingSubmission recorded inside this exam_session if unchanged, else execute via Judge0
            latest_sub = (
                CodingSubmission.query.filter_by(
                    user_id=user_id, problem_id=p.id, exam_session_id=session_id
                )
                .order_by(CodingSubmission.id.desc())
                .first()
            )
            if latest_sub and latest_sub.source_code == code_txt and latest_sub.language == lang:
                eval_data = {
                    "status_description": latest_sub.status_description,
                    "passed_cases": latest_sub.passed_cases,
                    "total_cases": latest_sub.total_cases,
                    "score_awarded": latest_sub.score_awarded,
                    "test_results": json.loads(latest_sub.test_results_json),
                }
            elif not code_txt.strip():
                eval_data = {
                    "status_description": "Not Attempted",
                    "passed_cases": 0,
                    "total_cases": CodingTestCase.query.filter_by(problem_id=p.id).count(),
                    "score_awarded": 0.0,
                    "test_results": [],
                }
            else:
                tcs = (
                    CodingTestCase.query.filter_by(problem_id=p.id)
                    .order_by(CodingTestCase.order_index.asc())
                    .all()
                )
                eval_data = evaluate_against_test_cases(
                    lang,
                    code_txt,
                    [
                        {
                            "input_data": tc.input_data,
                            "expected_output": tc.expected_output,
                            "is_visible": tc.is_visible,
                            "order_index": tc.order_index,
                        }
                        for tc in tcs
                    ],
                    max_marks=eq.max_marks,
                )
                sub = CodingSubmission(
                    user_id=user_id,
                    problem_id=p.id,
                    exam_session_id=session_id,
                    language=lang,
                    source_code=code_txt,
                    stdout_output=eval_data.get("stdout", ""),
                    stderr_output=eval_data.get("stderr", ""),
                    status_description=eval_data["status_description"],
                    passed_cases=eval_data["passed_cases"],
                    total_cases=eval_data["total_cases"],
                    score_awarded=eval_data["score_awarded"],
                    max_marks=eq.max_marks,
                    test_results_json=json.dumps(eval_data["test_results"]),
                    execution_time=eval_data.get("time"),
                    memory_kb=eval_data.get("memory"),
                )
                db.session.add(sub)

            coding_marks += float(eval_data["score_awarded"])
            coding_review.append(
                {
                    "problem_id": p.id,
                    "title": p.title,
                    "difficulty": p.difficulty,
                    "language": lang,
                    "code_submitted": code_txt,
                    "status_description": eval_data["status_description"],
                    "passed_cases": eval_data["passed_cases"],
                    "total_cases": eval_data["total_cases"],
                    "score_awarded": eval_data["score_awarded"],
                    "max_marks": eq.max_marks,
                    "test_results": eval_data["test_results"],
                }
            )

    total_marks = round(mcq_marks + coding_marks, 2)
    max_marks = exam_def.total_marks
    percentage = round((total_marks / max_marks) * 100, 1) if max_marks else 0.0
    passed = total_marks >= exam_def.passing_marks

    sess.status = "SUBMITTED"
    sess.submitted_at = datetime.utcnow()

    unlock_info = _unlock_progression_on_pass(user_id, exam_def, total_marks, passed)

    summary_payload = {
        "mcq_review": mcq_review,
        "coding_review": coding_review,
        "unlocked": unlock_info["unlocked"],
    }

    res_row = ExamResult(
        exam_session_id=session_id,
        user_id=user_id,
        exam_definition_id=exam_def.id,
        track_id=exam_def.track_id,
        topic_id=exam_def.topic_id,
        group_number=exam_def.group_number,
        exam_type=exam_def.exam_type,
        attempt_number=sess.attempt_number,
        mcq_marks=mcq_marks,
        mcq_total=mcq_total,
        coding_marks=round(coding_marks, 2),
        coding_total=coding_total,
        total_marks=total_marks,
        max_marks=max_marks,
        percentage=percentage,
        passed=passed,
        summary_json=json.dumps(summary_payload),
    )
    db.session.add(res_row)
    db.session.flush()
    certificate_code = None
    if exam_def.exam_type == "FINAL_EXAM" and passed:
        fe = FinalExamProgress.query.filter_by(user_id=user_id, track_id=exam_def.track_id).first()
        certificate_code = fe.certificate_code if fe else None

    refresh_recommendations_for_user(user_id)
    db.session.commit()

    return {
        "result_id": res_row.id,
        "passed": passed,
        "total_marks": total_marks,
        "max_marks": max_marks,
        "percentage": percentage,
        "certificate_code": certificate_code,
    }
