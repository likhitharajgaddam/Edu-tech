"""Rule-based adaptive learning recommendations and student analytics."""

from datetime import datetime
import json
from typing import Any, Dict, List
from database import db
from models import (
    CodingSubmission,
    ExamDefinition,
    ExamResult,
    FinalExamProgress,
    GrandTestProgress,
    LearningTrack,
    Recommendation,
    Topic,
    TopicProgress,
    User,
)


def _classify_tier(percentage: float) -> str:
    if percentage < 50.0:
        return "REVISION"
    if percentage < 70.0:
        return "ADDITIONAL_PRACTICE"
    if percentage < 85.0:
        return "MEDIUM_CHALLENGE"
    return "ADVANCED_NEXT"


def refresh_recommendations_for_user(user_id: int) -> None:
    """Recompute transparent rule-based study recommendations from student exam & coding history."""
    Recommendation.query.filter_by(user_id=user_id).delete()

    results = (
        ExamResult.query.filter_by(user_id=user_id)
        .order_by(ExamResult.submitted_at.desc())
        .all()
    )
    seen_topics = set()
    for r in results:
        if r.topic_id and r.topic_id not in seen_topics:
            seen_topics.add(r.topic_id)
            topic = db.session.get(Topic, r.topic_id)
            track = db.session.get(LearningTrack, r.track_id)
            tier = _classify_tier(r.percentage)
            if tier == "REVISION":
                title = f"Revise {topic.title}"
                reason = (
                    f"Latest score on {topic.title} is {r.percentage}% (< 50%). "
                    f"Revisit lesson explanations, worked examples, and Easy coding drills before retrying."
                )
                action_url = f"/tracks/{track.slug}/topics/{topic.slug}"
            elif tier == "ADDITIONAL_PRACTICE":
                practice_def = ExamDefinition.query.filter_by(
                    topic_id=topic.id, exam_type="PRACTICE_TEST"
                ).first()
                title = f"Practice More on {topic.title}"
                reason = (
                    f"Scored {r.percentage}% (50%–69%) on {topic.title}. "
                    f"Attempt a Practice Test and 2 more coding exercises to push above 70%."
                )
                action_url = (
                    f"/exam/practice/{practice_def.id}"
                    if practice_def
                    else f"/tracks/{track.slug}/topics/{topic.slug}"
                )
            elif tier == "MEDIUM_CHALLENGE":
                title = f"Tackle Medium Problems in {topic.title}"
                reason = (
                    f"Solid {r.percentage}% (70%–84%) on {topic.title}. "
                    f"Solve Medium coding challenges to sharpen edge-case mastery."
                )
                action_url = f"/coding-practice?track={track.slug}&topicId={topic.id}&difficulty=medium"
            else:
                next_tp = (
                    TopicProgress.query.join(Topic, Topic.id == TopicProgress.topic_id)
                    .filter(
                        TopicProgress.user_id == user_id,
                        TopicProgress.track_id == track.id,
                        TopicProgress.is_unlocked.is_(True),
                        TopicProgress.exam_passed.is_(False),
                    )
                    .order_by(Topic.order_index.asc())
                    .first()
                )
                if next_tp:
                    nxt = db.session.get(Topic, next_tp.topic_id)
                    title = f"Advance to {nxt.title} & Hard Challenges"
                    reason = (
                        f"Excellent {r.percentage}% (>= 85%) on {topic.title}! "
                        f"Try Hard coding problems or start {nxt.title}."
                    )
                    action_url = f"/tracks/{track.slug}/topics/{nxt.slug}"
                else:
                    title = f"Master Hard Challenges in {topic.title}"
                    reason = f"Outstanding {r.percentage}% (>= 85%) on {topic.title}! Challenge yourself with Hard problems."
                    action_url = f"/coding-practice?track={track.slug}&topicId={topic.id}&difficulty=hard"

            db.session.add(
                Recommendation(
                    user_id=user_id,
                    track_id=r.track_id,
                    topic_id=r.topic_id,
                    tier=tier,
                    title=title,
                    reason=reason,
                    action_url=action_url,
                    updated_at=datetime.utcnow(),
                )
            )

    if not seen_topics:
        first_track = LearningTrack.query.order_by(LearningTrack.order_index.asc()).first()
        first_topic = Topic.query.filter_by(track_id=first_track.id, order_index=1).first() if first_track else None
        if first_track and first_topic:
            db.session.add(
                Recommendation(
                    user_id=user_id,
                    track_id=first_track.id,
                    topic_id=first_topic.id,
                    tier="REVISION",
                    title=f"Start {first_track.title}: {first_topic.title}",
                    reason="Begin with your first unlocked module, read the lesson, and complete coding exercises.",
                    action_url=f"/tracks/{first_track.slug}/topics/{first_topic.slug}",
                )
            )


def get_student_analytics_and_dashboard(user_id: int) -> Dict[str, Any]:
    user = db.session.get(User, user_id)
    tracks = LearningTrack.query.order_by(LearningTrack.order_index.asc()).all()
    tp_rows = TopicProgress.query.filter_by(user_id=user_id).all()

    total_topics = len(tp_rows)
    completed_topics = sum(1 for tp in tp_rows if tp.lesson_completed or tp.exam_passed)
    locked_topics = sum(1 for tp in tp_rows if not tp.is_unlocked)

    coding_subs = CodingSubmission.query.filter_by(user_id=user_id).all()
    total_coding_attempts = len(coding_subs)
    solved_problem_ids = {s.problem_id for s in coding_subs if s.status_description == "Accepted"}

    exam_results = (
        ExamResult.query.filter_by(user_id=user_id)
        .order_by(ExamResult.submitted_at.desc())
        .all()
    )
    total_exams = len(exam_results)
    pass_count = sum(1 for r in exam_results if r.passed)
    fail_count = total_exams - pass_count
    highest_score = max((r.percentage for r in exam_results), default=0.0)
    overall_pct = round(sum(r.percentage for r in exam_results) / total_exams, 1) if total_exams else 0.0

    mcq_attempted = sum(r.mcq_total for r in exam_results)
    mcq_earned = sum(r.mcq_marks for r in exam_results)
    avg_mcq_score = round((mcq_earned / mcq_attempted) * 100, 1) if mcq_attempted else 0.0

    # Per-topic mastery classification + missed concept tally
    topic_scores: Dict[int, List[float]] = {}
    missed_concepts: Dict[str, int] = {}
    for r in exam_results:
        if r.topic_id:
            topic_scores.setdefault(r.topic_id, []).append(r.percentage)
        try:
            summary = json.loads(r.summary_json or "{}")
            for mq in summary.get("mcq_review", []):
                if not mq.get("is_correct"):
                    tag = mq.get("concept_tag") or "General"
                    missed_concepts[tag] = missed_concepts.get(tag, 0) + 1
        except Exception:
            pass

    weak_topics = []
    strong_topics = []
    for tid, scores in topic_scores.items():
        avg_s = round(sum(scores) / len(scores), 1)
        t = db.session.get(Topic, tid)
        tr = db.session.get(LearningTrack, t.track_id)
        entry = {"topic_id": tid, "topic_title": t.title, "track_title": tr.title, "average_percentage": avg_s}
        if avg_s < 50.0:
            weak_topics.append(entry)
        elif avg_s >= 70.0:
            strong_topics.append(entry)

    # Upcoming unlocked topic (first unlocked topic whose exam is not yet passed)
    upcoming_topic = None
    next_tp = (
        TopicProgress.query.join(Topic, Topic.id == TopicProgress.topic_id)
        .filter(
            TopicProgress.user_id == user_id,
            TopicProgress.is_unlocked.is_(True),
            TopicProgress.exam_passed.is_(False),
        )
        .order_by(TopicProgress.track_id.asc(), Topic.order_index.asc())
        .first()
    )
    if next_tp:
        t = db.session.get(Topic, next_tp.topic_id)
        tr = db.session.get(LearningTrack, t.track_id)
        upcoming_topic = {
            "topic_id": t.id,
            "title": t.title,
            "slug": t.slug,
            "track_slug": tr.slug,
            "track_title": tr.title,
            "order_index": t.order_index,
        }

    # Per-track overview
    track_summaries = []
    for tr in tracks:
        tr_tps = [tp for tp in tp_rows if tp.track_id == tr.id]
        tr_gt = GrandTestProgress.query.filter_by(user_id=user_id, track_id=tr.id).all()
        tr_fe = FinalExamProgress.query.filter_by(user_id=user_id, track_id=tr.id).first()
        track_summaries.append(
            {
                "id": tr.id,
                "slug": tr.slug,
                "title": tr.title,
                "total_topics": len(tr_tps),
                "completed_topics": sum(1 for tp in tr_tps if tp.exam_passed),
                "unlocked_topics": sum(1 for tp in tr_tps if tp.is_unlocked),
                "grand_tests_passed": sum(1 for g in tr_gt if g.passed),
                "grand_tests_total": len(tr_gt),
                "final_exam_unlocked": bool(tr_fe and tr_fe.is_unlocked),
                "final_exam_passed": bool(tr_fe and fp_passed(tr_fe)),
            }
        )

    recs = Recommendation.query.filter_by(user_id=user_id).order_by(Recommendation.updated_at.desc()).limit(6).all()
    if not recs:
        refresh_recommendations_for_user(user_id)
        db.session.commit()
        recs = Recommendation.query.filter_by(user_id=user_id).all()

    recent_results = []
    for r in exam_results[:8]:
        ed = db.session.get(ExamDefinition, r.exam_definition_id)
        tr = db.session.get(LearningTrack, r.track_id)
        recent_results.append(
            {
                "id": r.id,
                "exam_name": ed.title if ed else r.exam_type,
                "track_title": tr.title if tr else "",
                "exam_type": r.exam_type,
                "attempt_number": r.attempt_number,
                "total_marks": r.total_marks,
                "max_marks": r.max_marks,
                "percentage": r.percentage,
                "passed": bool(r.passed),
                "submitted_at": r.submitted_at.isoformat(),
            }
        )

    return {
        "profile": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "created_at": user.created_at.isoformat(),
            "selected_tracks": json.loads(user.selected_tracks_json),
            "streak_days": user.streak_days,
        },
        "stats": {
            "total_topics": total_topics,
            "topics_completed": completed_topics,
            "topics_locked": locked_topics,
            "coding_attempted": total_coding_attempts,
            "coding_solved": len(solved_problem_ids),
            "mcqs_attempted": mcq_attempted,
            "average_mcq_score": avg_mcq_score,
            "exams_attempted": total_exams,
            "exam_pass_count": pass_count,
            "exam_fail_count": fail_count,
            "highest_exam_score": highest_score,
            "overall_percentage": overall_pct,
            "streak_days": user.streak_days,
        },
        "track_summaries": track_summaries,
        "weak_topics": weak_topics,
        "strong_topics": strong_topics,
        "missed_concepts": [
            {"concept": k, "misses": v}
            for k, v in sorted(missed_concepts.items(), key=lambda kv: -kv[1])[:8]
        ],
        "recent_results": recent_results,
        "upcoming_topic": upcoming_topic,
        "recommendations": [
            {
                "id": rec.id,
                "tier": rec.tier,
                "title": rec.title,
                "reason": rec.reason,
                "action_url": rec.action_url,
            }
            for rec in recs
        ],
    }


def fp_passed(fe: FinalExamProgress) -> bool:
    return bool(fe.passed)
