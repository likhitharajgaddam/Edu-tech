"""Strict No-Question-Repetition selection engine and unique variant generator."""

import hashlib
import json
import random
from typing import Dict, List, Optional, Tuple
from sqlalchemy import text
from database import db
from models import (
    CodingProblem,
    CodingTestCase,
    MCQQuestion,
    QuestionExposureHistory,
    Topic,
    LearningTrack,
)


class QuestionPoolExhaustedError(Exception):
    """Raised when unique unseen questions cannot be satisfied without violating non-repetition."""


def _fingerprint(text_val: str) -> str:
    return hashlib.sha256(" ".join(text_val.lower().split()).encode("utf-8")).hexdigest()


def _get_exposed_sets(user_id: int, kind: str) -> Tuple[set, set]:
    rows = (
        db.session.query(QuestionExposureHistory.question_id, QuestionExposureHistory.content_fingerprint)
        .filter_by(user_id=user_id, question_kind=kind)
        .all()
    )
    ids = {r[0] for r in rows}
    fps = {r[1] for r in rows}
    return ids, fps


def _generate_unique_mcq_variant(track: LearningTrack, topic: Topic, existing_fps: set, seq_hint: int) -> Optional[MCQQuestion]:
    """Generate and persist a genuinely distinct MCQ variant when the unexposed pool needs replenishment."""
    stems = [
        (
            f"[Dynamic Practice #{seq_hint}] In {track.title} ({topic.title}), which verification step catches off-by-one boundary defects before final submission?",
            "Testing minimum, single-element, and maximum boundary inputs explicitly",
            "Assuming all test inputs have fixed length 5",
            "Skipping output formatting checks",
            "Removing base-case checks for speed",
            "A",
            "Explicit boundary testing prevents hidden test failures caused by off-by-one indexing.",
        ),
        (
            f"[Dynamic Practice #{seq_hint}] While revising {topic.title}, why does automated grading compare trimmed stdout against hidden cases?",
            "Because Judge0 runs the code blindly without inputs",
            "To verify your logic generalizes beyond visible sample inputs without hardcoding",
            "To award full marks purely for compiling",
            "To reveal hidden answers in the UI",
            "B",
            "Hidden test cases confirm that code solves the general problem rather than sample fixtures.",
        ),
        (
            f"[Dynamic Practice #{seq_hint}] Which engineering trade-off matters most when scaling {topic.title} solutions from N=10 to N=100,000?",
            "Replacing loops with extra print statements",
            "Ignoring memory limits completely",
            "Analyzing asymptotic time and auxiliary space complexity (Big-O)",
            "Hardcoding lookup arrays of size 10",
            "C",
            "Asymptotic complexity determines whether a solution finishes within time limits at scale.",
        ),
    ]
    for q_text, oa, ob, oc, od, corr, expl in stems:
        fp = _fingerprint(f"variant::{track.slug}::{topic.id}::{seq_hint}::{q_text}")
        if fp in existing_fps:
            continue
        if db.session.query(MCQQuestion.id).filter_by(content_fingerprint=fp).first():
            continue
        mcq = MCQQuestion(
            track_id=track.id,
            topic_id=topic.id,
            difficulty="medium",
            question_text=q_text,
            option_a=oa,
            option_b=ob,
            option_c=oc,
            option_d=od,
            correct_option=corr,
            explanation=expl,
            concept_tag=topic.title,
            marks=1,
            content_fingerprint=fp,
        )
        db.session.add(mcq)
        db.session.flush()
        return mcq
    return None


def _generate_unique_coding_variant(
    track: LearningTrack,
    topic: Topic,
    difficulty: str,
    existing_fps: set,
    seq_hint: int,
) -> Optional[CodingProblem]:
    """Generate a genuinely new algorithmic coding problem with computed test cases when pool runs low."""
    k_val = (seq_hint % 7) + 2
    variants = [
        {
            "title": f"Filtered Multiples Sum (Step {k_val}) — {topic.title} #{seq_hint}",
            "statement": f"Given N and an array of N integers, compute the sum of all array elements that are divisible by {k_val}.",
            "in_fmt": "First line: N. Second line: N space-separated integers.",
            "out_fmt": f"Print the sum of integers divisible by {k_val}.",
            "constraints": "1 <= N <= 10^5",
            "expl": f"Add element x if x % {k_val} == 0.",
            "req": "Handle negative multiples and zero cleanly.",
            "inputs": [
                f"5\n{k_val} {k_val+1} {k_val*2} {k_val+3} {k_val*3}",
                "3\n1 1 1",
                f"4\n0 {k_val} -{k_val} 7",
                f"5\n{k_val*10} {k_val*4} 3 5 {k_val*5}",
                f"2\n-{k_val*2} {k_val}",
            ],
            "fn": lambda s, d=k_val: str(sum(x for x in [int(v) for v in s.split()][1:] if x % d == 0)),
        },
        {
            "title": f"Threshold Counter (>= {k_val * 5}) — {topic.title} #{seq_hint}",
            "statement": f"Given N integers, count how many elements are strictly greater than or equal to {k_val * 5}.",
            "in_fmt": "First line: N. Second line: N integers.",
            "out_fmt": "Print the integer count.",
            "constraints": "1 <= N <= 10^5",
            "expl": f"Increment count whenever x >= {k_val * 5}.",
            "req": "Compare inclusive of the threshold boundary.",
            "inputs": [
                f"5\n1 {k_val*5} {k_val*5 - 1} {k_val*6} 100",
                "3\n-5 0 2",
                f"4\n{k_val*5} {k_val*5} {k_val*5} 0",
                "1\n999",
                f"4\n{k_val*5 - 1} {k_val*5 - 2} {k_val*5 + 1} {k_val*10}",
            ],
            "fn": lambda s, t=k_val * 5: str(sum(1 for x in [int(v) for v in s.split()][1:] if x >= t)),
        },
    ]

    supported_langs = json.loads(track.supported_languages_json)
    for spec in variants:
        fp = _fingerprint(f"coding-variant::{track.slug}::{topic.id}::{seq_hint}::{spec['title']}::{spec['statement']}")
        if fp in existing_fps:
            continue
        if db.session.query(CodingProblem.id).filter_by(content_fingerprint=fp).first():
            continue

        starter = {}
        for lang in supported_langs:
            if lang == "Python":
                starter[lang] = f"# {spec['title']}\nimport sys\ndata = list(map(int, sys.stdin.read().split()))\n"
            elif lang == "C":
                starter[lang] = f"#include <stdio.h>\n/* {spec['title']} */\nint main(void) {{ return 0; }}\n"
            else:
                starter[lang] = f"#include <iostream>\nusing namespace std;\n// {spec['title']}\nint main() {{ return 0; }}\n"

        tcases = []
        for idx, inp in enumerate(spec["inputs"]):
            tcases.append((inp, spec["fn"](inp), idx < 2, idx + 1))

        prob = CodingProblem(
            track_id=track.id,
            topic_id=topic.id,
            title=spec["title"],
            problem_statement=spec["statement"],
            difficulty=difficulty,
            input_format=spec["in_fmt"],
            output_format=spec["out_fmt"],
            constraints_text=spec["constraints"],
            sample_input=tcases[0][0],
            sample_output=tcases[0][1],
            explanation=spec["expl"],
            requirements=spec["req"],
            starter_code_json=json.dumps(starter),
            marks=10,
            content_fingerprint=fp,
        )
        db.session.add(prob)
        db.session.flush()
        for inp, exp, vis, ord_i in tcases:
            db.session.add(
                CodingTestCase(
                    problem_id=prob.id,
                    input_data=inp,
                    expected_output=exp,
                    is_visible=vis,
                    order_index=ord_i,
                )
            )
        db.session.flush()
        return prob
    return None


def select_unseen_mcqs(
    user_id: int,
    track_id: int,
    topic_ids: List[int],
    count: int,
) -> List[MCQQuestion]:
    """Select `count` unique MCQs across `topic_ids` that this student has NEVER seen before."""
    exposed_ids, exposed_fps = _get_exposed_sets(user_id, "mcq")

    candidates = (
        db.session.query(MCQQuestion)
        .filter(MCQQuestion.track_id == track_id, MCQQuestion.topic_id.in_(topic_ids))
        .all()
    )
    unseen = [q for q in candidates if q.id not in exposed_ids and q.content_fingerprint not in exposed_fps]

    # Spread selection across topics when multiple topics are requested (Grand Test / Final Exam)
    random.shuffle(unseen)
    selected: List[MCQQuestion] = []
    seen_fp_batch = set(exposed_fps)

    if len(topic_ids) > 1:
        by_topic: Dict[int, List[MCQQuestion]] = {tid: [] for tid in topic_ids}
        for q in unseen:
            by_topic.setdefault(q.topic_id, []).append(q)
        while len(selected) < count:
            added_in_round = False
            for tid in topic_ids:
                if len(selected) >= count:
                    break
                bucket = by_topic.get(tid, [])
                while bucket:
                    cand = bucket.pop()
                    if cand.content_fingerprint not in seen_fp_batch:
                        selected.append(cand)
                        seen_fp_batch.add(cand.content_fingerprint)
                        added_in_round = True
                        break
            if not added_in_round:
                break
    else:
        for q in unseen:
            if len(selected) >= count:
                break
            if q.content_fingerprint not in seen_fp_batch:
                selected.append(q)
                seen_fp_batch.add(q.content_fingerprint)

    # Dynamic unique variant fallback if pool is exhausted
    if len(selected) < count:
        track = db.session.get(LearningTrack, track_id)
        topic = db.session.get(Topic, topic_ids[0])
        seq = len(exposed_ids) + 1
        attempts = 0
        while len(selected) < count and attempts < 50:
            attempts += 1
            seq += 1
            gen = _generate_unique_mcq_variant(track, topic, seen_fp_batch, seq)
            if gen:
                selected.append(gen)
                seen_fp_batch.add(gen.content_fingerprint)

    if len(selected) < count:
        raise QuestionPoolExhaustedError(
            "New unique questions are being prepared for your account because all available questions have been exposed."
        )
    return selected


def select_unseen_coding_problems(
    user_id: int,
    track_id: int,
    topic_ids: List[int],
    difficulty_plan: List[str],
) -> List[CodingProblem]:
    """Select unseen coding problems matching `difficulty_plan` (e.g. ['easy', 'medium', 'medium', 'hard'])."""
    exposed_ids, exposed_fps = _get_exposed_sets(user_id, "coding")

    candidates = (
        db.session.query(CodingProblem)
        .filter(CodingProblem.track_id == track_id, CodingProblem.topic_id.in_(topic_ids))
        .all()
    )
    unseen = [p for p in candidates if p.id not in exposed_ids and p.content_fingerprint not in exposed_fps]
    random.shuffle(unseen)

    selected: List[CodingProblem] = []
    seen_fp_batch = set(exposed_fps)
    used_ids = set(exposed_ids)

    for idx, target_diff in enumerate(difficulty_plan):
        chosen: Optional[CodingProblem] = None
        # Prefer exact difficulty match first, then any unseen problem from a distinct topic if possible
        for p in unseen:
            if p.id not in used_ids and p.content_fingerprint not in seen_fp_batch and p.difficulty == target_diff:
                chosen = p
                break
        if not chosen:
            for p in unseen:
                if p.id not in used_ids and p.content_fingerprint not in seen_fp_batch:
                    chosen = p
                    break
        if not chosen:
            track = db.session.get(LearningTrack, track_id)
            topic = db.session.get(Topic, topic_ids[idx % len(topic_ids)])
            chosen = _generate_unique_coding_variant(
                track, topic, target_diff, seen_fp_batch, len(exposed_ids) + idx + 1
            )

        if not chosen:
            raise QuestionPoolExhaustedError(
                "New unique coding challenges are being prepared for your account. No previously seen problems will be repeated."
            )
        selected.append(chosen)
        used_ids.add(chosen.id)
        seen_fp_batch.add(chosen.content_fingerprint)

    return selected


def record_exposures(
    user_id: int,
    exam_session_id: int,
    mcqs: List[MCQQuestion],
    problems: List[CodingProblem],
) -> None:
    """Persist permanent exposure records for all served questions (never deleted on retries)."""
    for q in mcqs:
        db.session.add(
            QuestionExposureHistory(
                user_id=user_id,
                question_kind="mcq",
                question_id=q.id,
                content_fingerprint=q.content_fingerprint,
                exam_session_id=exam_session_id,
            )
        )
    for p in problems:
        db.session.add(
            QuestionExposureHistory(
                user_id=user_id,
                question_kind="coding",
                question_id=p.id,
                content_fingerprint=p.content_fingerprint,
                exam_session_id=exam_session_id,
            )
        )
