"""Idempotent SQLite database migrator and seeder for CodePath (4 tracks, 107 topics, 6,420+ MCQs, 2,354+ coding problems)."""

import hashlib
import json
import math
import os
import secrets
import sqlite3
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from migrations.schema_001 import run_migration  # noqa: E402
from curriculum.tracks_data import TRACKS, TRACK_TOPICS  # noqa: E402
from curriculum.problem_bank import generate_problems_for_topic  # noqa: E402
from curriculum.mcq_bank import generate_mcqs_for_topic  # noqa: E402


def hash_password(password: str) -> str:
    """Cross-runtime PBKDF2-HMAC-SHA256 password hash compatible with both Python and Node.js."""
    salt = secrets.token_hex(16)
    iterations = 260000
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations).hex()
    return f"pbkdf2_sha256${iterations}${salt}${dk}"


def slugify(text: str) -> str:
    cleaned = "".join(ch.lower() if ch.isalnum() else "-" for ch in text)
    while "--" in cleaned:
        cleaned = cleaned.replace("--", "-")
    return cleaned.strip("-")


def init_student_progression(conn: sqlite3.Connection, user_id: int) -> None:
    """Unlock Topic 1 for each track and create initial progress rows for a student."""
    tracks = conn.execute("SELECT id FROM learning_tracks ORDER BY order_index ASC").fetchall()
    for (track_id,) in tracks:
        topics = conn.execute(
            "SELECT id, order_index FROM topics WHERE track_id = ? ORDER BY order_index ASC",
            (track_id,),
        ).fetchall()
        for t_id, order_idx in topics:
            conn.execute(
                """INSERT OR IGNORE INTO topic_progress
                   (user_id, track_id, topic_id, lesson_completed, is_unlocked, exam_passed, best_score)
                   VALUES (?, ?, ?, 0, ?, 0, 0.0)""",
                (user_id, track_id, t_id, 1 if order_idx == 1 else 0),
            )

        grand_defs = conn.execute(
            "SELECT id, group_number FROM exam_definitions WHERE track_id = ? AND exam_type = 'GRAND_TEST' ORDER BY group_number ASC",
            (track_id,),
        ).fetchall()
        for def_id, grp_num in grand_defs:
            conn.execute(
                """INSERT OR IGNORE INTO grand_test_progress
                   (user_id, track_id, group_number, exam_definition_id, is_unlocked, passed, best_score)
                   VALUES (?, ?, ?, ?, 0, 0, 0.0)""",
                (user_id, track_id, grp_num, def_id),
            )

        final_def = conn.execute(
            "SELECT id FROM exam_definitions WHERE track_id = ? AND exam_type = 'FINAL_EXAM' LIMIT 1",
            (track_id,),
        ).fetchone()
        if final_def:
            conn.execute(
                """INSERT OR IGNORE INTO final_exam_progress
                   (user_id, track_id, exam_definition_id, is_unlocked, passed, best_score)
                   VALUES (?, ?, ?, 0, 0, 0.0)""",
                (user_id, track_id, final_def[0]),
            )


def _build_lesson_payload(track_slug: str, track_title: str, topic_title: str, topic_order: int, summary: str, keywords: list, code_hint: str, real_world: str, mistake: str):
    lang = {"python": "Python", "c": "C", "cpp": "C++", "dsa": "Python"}.get(track_slug, "Python")
    detailed_explanation = (
        f"{topic_title} is Module #{topic_order} in the {track_title} track. {summary} "
        f"Understanding {topic_title} equips you to write clean, maintainable programs and pass both visible and hidden automated test cases.\n\n"
        f"In practice, developers pair core ideas such as {', '.join(keywords)} with defensive boundary checks so programs remain fast and reliable on empty, minimum, and maximum constraints."
    )
    objectives = [
        f"Explain the core principles of {topic_title} and when to apply them in {track_title}.",
        f"Write clean, bug-free programs using {keywords[0] if keywords else topic_title}.",
        f"Trace code step-by-step and diagnose errors like {mistake.lower()}.",
        f"Pass timed coding exercises and the mandatory 30-mark {topic_title} Topic Examination.",
    ]
    subtopics = [
        (1, f"Core Concept: {keywords[0] if len(keywords) > 0 else topic_title}", f"Explore the mental model behind {topic_title}. {summary}"),
        (2, f"Syntax & Mechanics: {keywords[1] if len(keywords) > 1 else 'Structure'}", f"Review standard syntax rules and common idioms in {lang} when implementing {topic_title}."),
        (3, f"Worked Code Walkthrough: {keywords[2] if len(keywords) > 2 else 'Trace'}", f"Trace inputs, intermediate state variables, and outputs line by line for {topic_title}."),
        (4, f"Edge Cases & Best Practices", f"Avoid pitfalls such as {mistake.lower()} and validate boundary inputs systematically."),
    ]
    syntax_concepts = [f"{kw}: core concept in {topic_title}" for kw in keywords]
    if track_slug == "dsa":
        code_examples = [
            {
                "title": f"Python Reference — {topic_title}",
                "language": "Python",
                "code": code_hint,
                "code_explanation": f"Demonstrates {topic_title} clearly in Python, focusing on {keywords[0] if keywords else 'clean structure'} and readable steps.",
            },
            {
                "title": f"C++ Complexity-Minded Pattern — {topic_title}",
                "language": "C++",
                "code": f"// {topic_title} in C++\n#include <iostream>\nusing namespace std;\nint main() {{\n    cout << \"{topic_title} ready\" << '\\n';\n    return 0;\n}}",
                "code_explanation": "Shows standard C++ structure so you can implement any DSA exercise in your preferred language (Python, C, or C++).",
            },
        ]
    else:
        code_examples = [
            {
                "title": f"Core Example — {topic_title}",
                "language": lang,
                "code": code_hint,
                "code_explanation": f"Illustrates idiomatic {lang} syntax for {topic_title} without hidden side effects.",
            },
            {
                "title": f"Boundary-Safe Template — {topic_title}",
                "language": lang,
                "code": f"# {topic_title} safe check\n{code_hint}" if lang == "Python" else f"/* {topic_title} safe check */\n{code_hint}",
                "code_explanation": f"Highlights how to guard against {mistake.lower()} during coding assessments.",
            },
        ]
    real_world_examples = [
        real_world,
        f"Automated assessment pipelines verifying {topic_title} invariants across hidden input cases.",
    ]
    common_mistakes = [
        mistake,
        "Forgetting to test minimum (0 or 1 element) and maximum boundary cases before submission.",
        "Leaving extra prompt text like 'Enter N:' in stdout, which causes automated test-case mismatches.",
    ]
    important_notes = [
        "Always read strictly from stdin and print only the required answer format to stdout.",
        "You must score at least 15/30 (50%) on the Topic Examination to unlock the next topic.",
        "Every Topic Exam and Practice Test serves fresh, never-before-seen questions.",
    ]
    return detailed_explanation, objectives, subtopics, syntax_concepts, code_examples, real_world_examples, common_mistakes, important_notes


def seed_database(db_path: str = "data/codepath.db") -> None:
    if db_path != ":memory:":
        os.makedirs(os.path.dirname(os.path.abspath(db_path)), exist_ok=True)
    conn = sqlite3.connect(db_path)
    run_migration(conn)

    existing_tracks = conn.execute("SELECT COUNT(*) FROM learning_tracks").fetchone()[0]
    if existing_tracks == 0:
        for track in TRACKS:
            cur = conn.execute(
                """INSERT INTO learning_tracks
                   (slug, title, description, default_language, supported_languages_json, order_index)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (
                    track["slug"],
                    track["title"],
                    track["description"],
                    track["default_language"],
                    json.dumps(track["supported_languages"]),
                    track["order_index"],
                ),
            )
            track_id = cur.lastrowid
            topics_spec = TRACK_TOPICS[track["slug"]]
            total_topics = len(topics_spec)

            for idx, (unit_name, title, summary, keywords, code_hint, real_world, mistake) in enumerate(topics_spec, start=1):
                t_slug = f"{track['slug']}-{idx:02d}-{slugify(title)}"
                t_cur = conn.execute(
                    """INSERT INTO topics (track_id, slug, order_index, unit_name, title, summary)
                       VALUES (?, ?, ?, ?, ?, ?)""",
                    (track_id, t_slug, idx, unit_name, title, summary),
                )
                topic_id = t_cur.lastrowid

                (
                    detailed_expl,
                    objectives,
                    subtopics,
                    syntax_concepts,
                    code_examples,
                    real_world_examples,
                    common_mistakes,
                    important_notes,
                ) = _build_lesson_payload(track["slug"], track["title"], title, idx, summary, keywords, code_hint, real_world, mistake)

                for s_order, s_title, s_content in subtopics:
                    conn.execute(
                        "INSERT INTO subtopics (topic_id, order_index, title, content) VALUES (?, ?, ?, ?)",
                        (topic_id, s_order, s_title, s_content),
                    )

                conn.execute(
                    """INSERT INTO lessons
                       (topic_id, detailed_explanation, learning_objectives_json, syntax_concepts_json,
                        code_examples_json, real_world_examples_json, common_mistakes_json, important_notes_json)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        topic_id,
                        detailed_expl,
                        json.dumps(objectives),
                        json.dumps(syntax_concepts),
                        json.dumps(code_examples),
                        json.dumps(real_world_examples),
                        json.dumps(common_mistakes),
                        json.dumps(important_notes),
                    ),
                )

                # Seed 22 unique coding problems + 5 test cases each
                problems = generate_problems_for_topic(
                    track_slug=track["slug"],
                    topic_title=title,
                    topic_order=idx,
                    supported_langs=track["supported_languages"],
                    count=22,
                )
                for p in problems:
                    p_cur = conn.execute(
                        """INSERT INTO coding_problems
                           (track_id, topic_id, title, problem_statement, difficulty, input_format, output_format,
                            constraints_text, sample_input, sample_output, explanation, requirements, starter_code_json,
                            marks, content_fingerprint)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                        (
                            track_id,
                            topic_id,
                            p["title"],
                            p["problem_statement"],
                            p["difficulty"],
                            p["input_format"],
                            p["output_format"],
                            p["constraints_text"],
                            p["sample_input"],
                            p["sample_output"],
                            p["explanation"],
                            p["requirements"],
                            p["starter_code_json"],
                            p["marks"],
                            p["content_fingerprint"],
                        ),
                    )
                    prob_id = p_cur.lastrowid
                    conn.executemany(
                        """INSERT INTO coding_test_cases (problem_id, input_data, expected_output, is_visible, order_index)
                           VALUES (?, ?, ?, ?, ?)""",
                        [
                            (prob_id, tc["input_data"], tc["expected_output"], tc["is_visible"], tc["order_index"])
                            for tc in p["test_cases"]
                        ],
                    )

                # Seed 60 unique MCQs per topic
                mcqs = generate_mcqs_for_topic(
                    track_slug=track["slug"],
                    track_title=track["title"],
                    topic_title=title,
                    topic_order=idx,
                    summary=summary,
                    keywords=keywords,
                    mistake_hint=mistake,
                    real_world_case=real_world,
                    count=60,
                )
                conn.executemany(
                    """INSERT INTO mcq_questions
                       (track_id, topic_id, difficulty, question_text, option_a, option_b, option_c, option_d,
                        correct_option, explanation, concept_tag, marks, content_fingerprint)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    [
                        (
                            track_id,
                            topic_id,
                            m["difficulty"],
                            m["question_text"],
                            m["option_a"],
                            m["option_b"],
                            m["option_c"],
                            m["option_d"],
                            m["correct_option"],
                            m["explanation"],
                            m["concept_tag"],
                            m["marks"],
                            m["content_fingerprint"],
                        )
                        for m in mcqs
                    ],
                )

                # Topic Exam + Practice Test definitions
                conn.execute(
                    """INSERT INTO exam_definitions
                       (track_id, exam_type, topic_id, group_number, title, topic_start_order, topic_end_order,
                        mcq_count, coding_count, total_marks, passing_marks, duration_minutes)
                       VALUES (?, 'TOPIC_EXAM', ?, NULL, ?, ?, ?, 10, 2, 30, 15, 45)""",
                    (track_id, topic_id, f"{title} — Mandatory Topic Exam", idx, idx),
                )
                conn.execute(
                    """INSERT INTO exam_definitions
                       (track_id, exam_type, topic_id, group_number, title, topic_start_order, topic_end_order,
                        mcq_count, coding_count, total_marks, passing_marks, duration_minutes)
                       VALUES (?, 'PRACTICE_TEST', ?, NULL, ?, ?, ?, 10, 2, 30, 15, 45)""",
                    (track_id, topic_id, f"{title} — Practice Test", idx, idx),
                )

            # 5-Topic Grand Tests (plus final partial group if not divisible by 5)
            num_groups = math.ceil(total_topics / 5)
            for grp in range(1, num_groups + 1):
                start_ord = (grp - 1) * 5 + 1
                end_ord = min(grp * 5, total_topics)
                label = (
                    f"{track['title']} — Grand Test {grp} (Topics {start_ord}–{end_ord})"
                    if grp < num_groups or (end_ord - start_ord + 1) == 5
                    else f"{track['title']} — Final Group Grand Test {grp} (Topics {start_ord}–{end_ord})"
                )
                conn.execute(
                    """INSERT INTO exam_definitions
                       (track_id, exam_type, topic_id, group_number, title, topic_start_order, topic_end_order,
                        mcq_count, coding_count, total_marks, passing_marks, duration_minutes)
                       VALUES (?, 'GRAND_TEST', NULL, ?, ?, ?, ?, 20, 4, 60, 30, 75)""",
                    (track_id, grp, label, start_ord, end_ord),
                )

            # Final Full-Syllabus Examination
            conn.execute(
                """INSERT INTO exam_definitions
                   (track_id, exam_type, topic_id, group_number, title, topic_start_order, topic_end_order,
                    mcq_count, coding_count, total_marks, passing_marks, duration_minutes)
                   VALUES (?, 'FINAL_EXAM', NULL, NULL, ?, 1, ?, 50, 5, 100, 50, 120)""",
                (track_id, f"{track['title']} — Final Full-Syllabus Examination", total_topics),
            )

    # Seed default clean demo student account (0 fabricated scores)
    demo_email = "alex@codepath.edu"
    demo_row = conn.execute("SELECT id FROM users WHERE email = ?", (demo_email,)).fetchone()
    if not demo_row:
        cur = conn.execute(
            "INSERT INTO users (name, email, password_hash, selected_tracks_json) VALUES (?, ?, ?, ?)",
            ("Alex Rivera", demo_email, hash_password("CodePath123!"), '["python","c","cpp","dsa"]'),
        )
        init_student_progression(conn, cur.lastrowid)

    conn.commit()
    conn.close()


if __name__ == "__main__":
    target = os.getenv("DATABASE_PATH", "data/codepath.db")
    seed_database(target)
    conn = sqlite3.connect(target)
    counts = {
        "tracks": conn.execute("SELECT COUNT(*) FROM learning_tracks").fetchone()[0],
        "topics": conn.execute("SELECT COUNT(*) FROM topics").fetchone()[0],
        "mcqs": conn.execute("SELECT COUNT(*) FROM mcq_questions").fetchone()[0],
        "coding_problems": conn.execute("SELECT COUNT(*) FROM coding_problems").fetchone()[0],
        "test_cases": conn.execute("SELECT COUNT(*) FROM coding_test_cases").fetchone()[0],
        "exam_definitions": conn.execute("SELECT COUNT(*) FROM exam_definitions").fetchone()[0],
    }
    conn.close()
    print("Seeded CodePath database:", json.dumps(counts))
