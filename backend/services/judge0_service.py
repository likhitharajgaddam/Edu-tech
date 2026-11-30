"""Real Judge0 CE compiler execution and visible/hidden test-case evaluator."""

import base64
import os
from typing import Any, Dict, List, Optional
import requests

JUDGE0_LANGUAGE_IDS = {
    "C": 50,       # GCC 9.2.0
    "C++": 54,     # GCC 9.2.0
    "Python": 71,  # Python 3.8.1
}


class CompilerUnavailableError(Exception):
    def __init__(self, message: str, details: str = "", config_required: bool = False, status_code: int = 503):
        super().__init__(message)
        self.details = details
        self.config_required = config_required
        self.status_code = status_code


def is_compiler_configured() -> bool:
    url = os.getenv("JUDGE0_API_URL", "").strip()
    key = os.getenv("JUDGE0_API_KEY", "").strip()
    return bool(url and key)


def _encode_b64(text: str) -> str:
    return base64.b64encode((text or "").encode("utf-8")).decode("ascii")


def _decode_b64(value: Optional[str]) -> str:
    if not value:
        return ""
    try:
        return base64.b64decode(value).decode("utf-8", errors="replace")
    except Exception:
        return str(value)


def _normalize_output(text: str) -> str:
    lines = [line.rstrip() for line in (text or "").replace("\r\n", "\n").strip().split("\n")]
    return "\n".join(lines).strip()


def _map_judge0_status(status_id: Optional[int], raw_desc: str) -> str:
    if status_id == 1:
        return "Queued"
    if status_id == 2:
        return "Processing"
    if status_id == 3:
        return "Accepted"
    if status_id == 4:
        return "Wrong Answer"
    if status_id == 5:
        return "Time Limit Exceeded"
    if status_id == 6:
        return "Compilation Error"
    if status_id in (7, 8, 9, 10, 11, 12):
        return "Runtime Error"
    return raw_desc or "Runtime Error"


def execute_single(language: str, source_code: str, stdin_input: str = "") -> Dict[str, Any]:
    if language not in JUDGE0_LANGUAGE_IDS:
        raise ValueError("Unsupported language. Choose Python, C, or C++.")
    if not source_code or not source_code.strip():
        raise ValueError("Source code cannot be empty.")

    judge0_url = os.getenv("JUDGE0_API_URL", "").strip().rstrip("/")
    judge0_key = os.getenv("JUDGE0_API_KEY", "").strip()
    judge0_host = os.getenv("JUDGE0_API_HOST", "").strip()

    if not judge0_url or not judge0_key:
        raise CompilerUnavailableError(
            "Online compiler service (Judge0 CE) is not configured.",
            details=(
                "Set JUDGE0_API_URL and JUDGE0_API_KEY (plus JUDGE0_API_HOST when using RapidAPI) "
                "in your backend .env file and restart the server. Fake execution outputs are disabled."
            ),
            config_required=True,
            status_code=503,
        )

    headers = {"Content-Type": "application/json"}
    if judge0_host:
        headers["X-RapidAPI-Host"] = judge0_host
        headers["X-RapidAPI-Key"] = judge0_key
    else:
        headers["X-Auth-Token"] = judge0_key

    payload = {
        "language_id": JUDGE0_LANGUAGE_IDS[language],
        "source_code": _encode_b64(source_code),
        "stdin": _encode_b64(stdin_input),
        "cpu_time_limit": 2.0,
        "memory_limit": 128000,
    }

    try:
        resp = requests.post(
            f"{judge0_url}/submissions?base64_encoded=true&wait=true",
            headers=headers,
            json=payload,
            timeout=20,
        )
    except requests.RequestException as exc:
        raise CompilerUnavailableError(
            "Unable to reach the Judge0 compiler API.",
            details=str(exc),
            config_required=False,
            status_code=502,
        ) from exc

    if not resp.ok:
        raise CompilerUnavailableError(
            f"Judge0 compiler returned HTTP {resp.status_code}.",
            details="Verify your JUDGE0_API_URL, JUDGE0_API_KEY, and quota limits.",
            config_required=False,
            status_code=502,
        )

    data = resp.json()
    status_obj = data.get("status") or {}
    status_id = status_obj.get("id")
    raw_desc = status_obj.get("description") or ""
    mapped_status = _map_judge0_status(status_id, raw_desc)

    stdout = _decode_b64(data.get("stdout"))
    compile_out = _decode_b64(data.get("compile_output"))
    stderr = _decode_b64(data.get("stderr")) or compile_out
    if status_id == 6 and not stderr:
        stderr = "Compilation failed."

    return {
        "stdout": stdout,
        "stderr": stderr,
        "status_description": mapped_status,
        "time": data.get("time"),
        "memory": data.get("memory"),
    }


def evaluate_against_test_cases(
    language: str,
    source_code: str,
    test_cases: List[Dict[str, Any]],
    max_marks: int = 10,
) -> Dict[str, Any]:
    """Execute student code against every visible & hidden test case on Judge0 CE."""
    total_cases = len(test_cases)
    if total_cases == 0:
        raise ValueError("Problem has no test cases configured.")

    passed_cases = 0
    overall_status = "Accepted"
    first_stdout = ""
    first_stderr = ""
    exec_time = None
    memory_kb = None
    case_results = []

    for idx, tc in enumerate(test_cases):
        res = execute_single(language, source_code, tc["input_data"])
        if idx == 0:
            first_stdout = res["stdout"]
            first_stderr = res["stderr"]
            exec_time = res.get("time")
            memory_kb = res.get("memory")

        status_desc = res["status_description"]
        actual_norm = _normalize_output(res["stdout"])
        expected_norm = _normalize_output(tc["expected_output"])

        if status_desc == "Compilation Error":
            overall_status = "Compilation Error"
            first_stderr = res["stderr"]
            case_results.append(
                {
                    "order_index": tc["order_index"],
                    "is_visible": bool(tc["is_visible"]),
                    "passed": False,
                    "status": "Compilation Error",
                    "input": tc["input_data"] if tc["is_visible"] else None,
                    "expected_output": tc["expected_output"] if tc["is_visible"] else None,
                    "actual_output": None,
                }
            )
            break

        if status_desc in ("Time Limit Exceeded", "Runtime Error", "Queued", "Processing"):
            if overall_status == "Accepted":
                overall_status = status_desc
            if res["stderr"] and not first_stderr:
                first_stderr = res["stderr"]
            case_passed = False
        else:
            case_passed = actual_norm == expected_norm
            if not case_passed and overall_status == "Accepted":
                overall_status = "Wrong Answer"

        if case_passed:
            passed_cases += 1

        case_results.append(
            {
                "order_index": tc["order_index"],
                "is_visible": bool(tc["is_visible"]),
                "passed": case_passed,
                "status": "Accepted" if case_passed else (status_desc if status_desc != "Accepted" else "Wrong Answer"),
                "input": tc["input_data"] if tc["is_visible"] else None,
                "expected_output": tc["expected_output"] if tc["is_visible"] else None,
                "actual_output": res["stdout"] if tc["is_visible"] else None,
            }
        )

    if overall_status == "Compilation Error":
        score_awarded = 0.0
    elif passed_cases == total_cases:
        overall_status = "Accepted"
        score_awarded = float(max_marks)
    else:
        score_awarded = round((passed_cases / total_cases) * max_marks, 2)

    return {
        "status_description": overall_status,
        "passed_cases": passed_cases,
        "total_cases": total_cases,
        "score_awarded": score_awarded,
        "max_marks": max_marks,
        "stdout": first_stdout,
        "stderr": first_stderr,
        "time": exec_time,
        "memory": memory_kb,
        "test_results": case_results,
    }
