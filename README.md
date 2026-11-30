# CodePath – Programming Learning, Coding Practice & Adaptive Assessment Platform

CodePath is a full-stack programming learning and assessment platform featuring four structured tracks (**Python Programming**, **C Programming**, **C++ Programming**, and **Data Structures & Algorithms (DSA)**), sequential topic-locked progression, milestone Grand Tests after every 5 topics, Final Full-Syllabus Examinations with verified certificates, a strictly non-repeating fingerprinted question engine, rule-based adaptive study recommendations, and real Judge0 CE code execution.

---

## Project Structure

```text
CodePath/
├── backend/                     # Python Flask + SQLAlchemy REST API & Curriculum Engine
│   ├── app.py                   # Flask entry point & all REST endpoints
│   ├── database.py              # SQLAlchemy engine & SQLite initialization
│   ├── models.py                # 19 relational SQLAlchemy models
│   ├── seed_db.py               # Migration runner & idempotent curriculum/question seeder
│   ├── requirements.txt         # Flask, SQLAlchemy, PyJWT, pytest dependencies
│   ├── migrations/
│   │   └── schema_001.py        # Idempotent SQLite DDL schema migration
│   ├── curriculum/
│   │   ├── tracks_data.py       # 4 tracks, 107 structured topics & lesson walkthroughs
│   │   ├── problem_bank.py      # 2,354 coding problems + 11,770 visible/hidden test cases
│   │   └── mcq_bank.py          # 6,420 fingerprinted MCQs with explanations
│   ├── services/
│   │   ├── judge0_service.py    # Real Judge0 CE proxy (Python, C, C++) & test grading
│   │   ├── question_engine.py   # Permanent non-repeating SHA-256 fingerprint selector
│   │   ├── exam_service.py      # Topic Exam, Practice Test, Grand Test & Final Exam engine
│   │   └── analytics_service.py # Dashboard metrics & rule-based recommendations
│   └── tests/
│       └── test_app.py          # Pytest integration suite
├── server/ & server.ts          # Container Express + node:sqlite runtime sharing data/codepath.db
├── src/                         # React + TypeScript + Tailwind CSS + Monaco Editor + Chart.js
│   ├── contexts/AuthContext.tsx
│   ├── layouts/DashboardLayout.tsx
│   ├── services/api.ts
│   ├── types/index.ts
│   └── pages/                   # 18 pages (Landing, Auth, Dashboard, Tracks, Syllabus, Topic, Compiler, Exams, Results, History, Analytics, Profile)
├── tests/codepath.test.ts       # Vitest + Supertest end-to-end API suite
├── .env.example
└── package.json
```

---

## Learning Tracks & Assessment Rules

| Track | Topics | Languages Supported |
|---|---|---|
| **Python Programming** | 24 topics | Python |
| **C Programming** | 23 topics | C |
| **C++ Programming** | 25 topics | C++ |
| **Data Structures & Algorithms (DSA)** | 35 topics | Python, C, or C++ (student choice) |

- **Topic Examination**: 10 MCQs (1 mark each) + 2 Coding Problems (10 marks each) = **30 marks**. Scoring **>= 15 (50%)** unlocks the next topic inside the current 5-topic unit.
- **Practice Test**: 10 MCQs + 2 Coding Problems (30 marks). Unlimited attempts using unseen questions; does not unlock progression.
- **Grand Test (Every 5 Topics)**: 20 MCQs (1 mark each) + 4 Coding Problems (1 Easy, 2 Medium, 1 Hard = 40 marks) = **60 marks**. Scoring **>= 30 (50%)** unlocks the next 5-topic unit (or the Final Exam after the last unit).
- **Final Full-Syllabus Examination**: 50 MCQs (1 mark each) + 5 Coding Problems (1 Easy, 2 Medium, 2 Hard = 50 marks) = **100 marks**. Scoring **>= 50 (50%)** awards a verified **Certificate Code** and downloadable certificate.
- **No-Question-Repetition Engine**: Every MCQ and coding problem issued to a student is recorded in `question_exposure_history` by both `question_id` and normalized SHA-256 `content_fingerprint`.

---

## Installation & Running Commands

### 1. Environment Variables
Copy `.env.example` to `.env` and fill in your Judge0 CE credentials and secrets:

```bash
cp .env.example .env
```

Required Judge0 CE variables in `.env` (never exposed to the frontend):
```env
JUDGE0_API_URL=https://judge0-ce.p.rapidapi.com
JUDGE0_API_KEY=your-rapidapi-or-judge0-key
JUDGE0_API_HOST=judge0-ce.p.rapidapi.com
JWT_SECRET=replace-with-a-random-64-char-secret
```
*(If `JUDGE0_API_URL` is omitted, the backend explicitly returns HTTP `503` with a clear configuration message rather than faking execution results.)*

### 2. Python Flask Backend + SQLite Database

```bash
python3 -m venv .venv
source .venv/bin/activate        # On Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt

# Run SQLite migration & seed 107 topics, 6,420 MCQs, 2,354 coding problems, and demo user
python3 backend/seed_db.py

# Start Flask API on http://localhost:5000
python3 backend/app.py
```

### 3. React Frontend (Standalone Vite Dev)

```bash
npm install
npm run dev:frontend             # Starts Vite on http://localhost:5173
```

### 4. Integrated Port-3000 Full-Stack Server (Preview / Production)

```bash
npm run dev                      # Starts Express + node:sqlite + Vite on http://localhost:3000
```

---

## Demo Student Account

Seeded automatically by `python3 backend/seed_db.py`:
- **Email**: `alex@codepath.edu`
- **Password**: `CodePath123!`

---

## Running Automated Tests

```bash
# Backend Vitest + Supertest integration suite (auth, privacy, Judge0 503 guard, progression, no-repeat, Final Exam & certificate)
npm test

# Python Pytest suite (requires pytest & Flask dependencies installed locally)
pytest backend/tests
```
