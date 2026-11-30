"""End-to-end Pytest suite for CodePath Flask + SQLAlchemy backend."""

import os
import sys
import tempfile
from unittest.mock import patch

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import create_app  # noqa: E402


@pytest.fixture()
def client():
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    app = create_app(test_db_path=path)
    app.config["TESTING"] = True
    with app.test_client() as test_client:
        yield test_client
    if os.path.exists(path):
        os.remove(path)


def test_full_student_progression_and_no_question_repetition(client):
    # 1. Protected route requires JWT
    assert client.get("/api/dashboard").status_code == 401

    # 2. Register two students to verify record privacy isolation
    r1 = client.post(
        "/api/auth/register",
        json={"name": "Student One", "email": "s1@codepath.edu", "password": "Password123!"},
    )
    assert r1.status_code == 201
    h1 = {"Authorization": f"Bearer {r1.get_json()['token']}"}

    r2 = client.post(
        "/api/auth/register",
        json={"name": "Student Two", "email": "s2@codepath.edu", "password": "Password123!"},
    )
    assert r2.status_code == 201
    h2 = {"Authorization": f"Bearer {r2.get_json()['token']}"}

    # 3. Verify 4 tracks & Python syllabus (24 topics, only Topic 1 unlocked)
    syl = client.get("/api/tracks/python/syllabus", headers=h1).get_json()
    assert len(syl["topics"]) == 24
    assert syl["topics"][0]["is_unlocked"] is True
    assert syl["topics"][1]["is_unlocked"] is False
    topic1_exam_id = syl["topics"][0]["topic_exam_id"]

    # 4. Compiler returns honest 503 when Judge0 credentials are unset
    comp_unconf = client.post(
        "/api/compiler/run",
        json={"language": "Python", "sourceCode": "print(42)"},
        headers=h1,
    )
    assert comp_unconf.status_code == 503
    assert comp_unconf.get_json()["configurationRequired"] is True

    # 5. Start Topic 1 Exam, fail deliberately (< 15/30), confirm Topic 2 remains locked
    ex1 = client.post("/api/exams/start", json={"examDefinitionId": topic1_exam_id}, headers=h1).get_json()
    assert len(ex1["mcqs"]) == 10
    assert len(ex1["coding_problems"]) == 2
    seen_mcq_ids = {q["question_id"] for q in ex1["mcqs"]}
    seen_prob_ids = {p["problem_id"] for p in ex1["coding_problems"]}

    # Leave coding blank -> 0 coding marks, total <= 10/30 -> FAIL
    for q in ex1["mcqs"]:
        client.put(
            f"/api/exams/sessions/{ex1['session_id']}/answer",
            json={"questionKind": "mcq", "questionId": q["question_id"], "selectedOption": "A"},
            headers=h1,
        )
    sub_fail = client.post(f"/api/exams/sessions/{ex1['session_id']}/submit", headers=h1).get_json()
    assert sub_fail["passed"] is False

    syl_after_fail = client.get("/api/tracks/python/syllabus", headers=h1).get_json()
    assert syl_after_fail["topics"][1]["is_unlocked"] is False

    # 6. Retry Topic 1 Exam -> verify ZERO repeated MCQs and ZERO repeated coding problems!
    ex2 = client.post("/api/exams/start", json={"examDefinitionId": topic1_exam_id}, headers=h1).get_json()
    retry_mcq_ids = {q["question_id"] for q in ex2["mcqs"]}
    retry_prob_ids = {p["problem_id"] for p in ex2["coding_problems"]}
    assert seen_mcq_ids.isdisjoint(retry_mcq_ids)
    assert seen_prob_ids.isdisjoint(retry_prob_ids)

    # 7. Mock Judge0 execution cleanly to test passing Topic 1 Exam (>= 15/30) and unlocking Topic 2
    with patch("services.exam_service.evaluate_against_test_cases") as mock_eval:
        mock_eval.return_value = {
            "status_description": "Accepted",
            "passed_cases": 5,
            "total_cases": 5,
            "score_awarded": 10.0,
            "stdout": "ok",
            "stderr": "",
            "time": "0.02",
            "memory": 4096,
            "test_results": [],
        }
        for p in ex2["coding_problems"]:
            client.put(
                f"/api/exams/sessions/{ex2['session_id']}/answer",
                json={
                    "questionKind": "coding",
                    "questionId": p["problem_id"],
                    "codeSubmitted": "print(1)",
                    "languageUsed": "Python",
                },
                headers=h1,
            )
        sub_pass = client.post(f"/api/exams/sessions/{ex2['session_id']}/submit", headers=h1).get_json()
        assert sub_pass["passed"] is True

    syl_after_pass = client.get("/api/tracks/python/syllabus", headers=h1).get_json()
    assert syl_after_pass["topics"][1]["is_unlocked"] is True

    # 8. Student 2 cannot inspect Student 1's exam result (privacy isolation)
    res_other = client.get(f"/api/exams/results/{sub_pass['result_id']}", headers=h2)
    assert res_other.status_code == 404

    # 9. Student 1 sees both attempts in Examination History (never overwritten)
    hist = client.get("/api/exams/history", headers=h1).get_json()["results"]
    assert len(hist) == 2
