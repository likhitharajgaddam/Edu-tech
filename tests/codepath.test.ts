import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { openCodePathDb } from '../server/db';
import { createCodePathApp } from '../server/app';
import type { ExecuteSingleFn } from '../server/judge0';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codepath-test-'));
const dbFile = path.join(tmpDir, 'test.db');

afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('CodePath complete learning, progression, no-repeat, and privacy workflow', () => {
  it('executes full journey: auth, 4 tracks, Judge0 guard, fail/retry/pass topic exams, 5-topic Grand Test, Final Exam, and privacy', async () => {
    const db = openCodePathDb(dbFile);

    // Deterministic compiler mock for submission & progression tests
    const passingRunner: ExecuteSingleFn = async () => ({
      stdout: '15\n',
      stderr: '',
      status_description: 'Accepted',
      time: '0.01',
      memory: 4096,
    });

    // Real app without compilerRunner override first to verify honest 503 when Judge0 env vars are absent
    const oldUrl = process.env.JUDGE0_API_URL;
    const oldKey = process.env.JUDGE0_API_KEY;
    delete process.env.JUDGE0_API_URL;
    delete process.env.JUDGE0_API_KEY;

    const unconfiguredApp = createCodePathApp({ db });
    const appWithCompiler = createCodePathApp({ db, compilerRunner: passingRunner });

    // 1. Protected route blocks unauthenticated access
    const unauth = await request(unconfiguredApp).get('/api/dashboard');
    expect(unauth.status).toBe(401);

    // 2. Register Student 1 and Student 2
    const r1 = await request(unconfiguredApp).post('/api/auth/register').send({
      name: 'Maya Lin',
      email: 'maya@codepath.edu',
      password: 'Password123!',
    });
    expect(r1.status).toBe(201);
    const token1 = r1.body.token as string;
    const h1 = { Authorization: `Bearer ${token1}` };

    const r2 = await request(unconfiguredApp).post('/api/auth/register').send({
      name: 'Liam Patel',
      email: 'liam@codepath.edu',
      password: 'Password123!',
    });
    expect(r2.status).toBe(201);
    const h2 = { Authorization: `Bearer ${r2.body.token as string}` };

    // 3. Verify Judge0 unconfigured returns explicit 503 (never fake execution output)
    const comp503 = await request(unconfiguredApp)
      .post('/api/compiler/run')
      .set(h1)
      .send({ language: 'Python', sourceCode: 'print(15)' });
    expect(comp503.status).toBe(503);
    expect(comp503.body.configurationRequired).toBe(true);

    if (oldUrl) process.env.JUDGE0_API_URL = oldUrl;
    if (oldKey) process.env.JUDGE0_API_KEY = oldKey;

    // 4. Verify 4 tracks & topic counts (Python 24, C 23, C++ 25, DSA 35)
    const tracksRes = await request(appWithCompiler).get('/api/tracks').set(h1);
    expect(tracksRes.status).toBe(200);
    expect(tracksRes.body.tracks).toHaveLength(4);

    const pySyl = await request(appWithCompiler).get('/api/tracks/python/syllabus').set(h1);
    expect(pySyl.status).toBe(200);
    expect(pySyl.body.topics).toHaveLength(24);
    expect(pySyl.body.topics[0].is_unlocked).toBe(true);
    expect(pySyl.body.topics[1].is_unlocked).toBe(false);

    const cSyl = await request(appWithCompiler).get('/api/tracks/c/syllabus').set(h1);
    expect(cSyl.body.topics).toHaveLength(23);
    const cppSyl = await request(appWithCompiler).get('/api/tracks/cpp/syllabus').set(h1);
    expect(cppSyl.body.topics).toHaveLength(25);
    const dsaSyl = await request(appWithCompiler).get('/api/tracks/dsa/syllabus').set(h1);
    expect(dsaSyl.body.topics).toHaveLength(35);
    expect(dsaSyl.body.track.supported_languages).toEqual(['Python', 'C', 'C++']);

    // 5. Practice Test on Topic 1 does NOT unlock Topic 2 even if passed, and records permanent exposures
    const ptStart = await request(appWithCompiler)
      .post('/api/exams/start')
      .set(h1)
      .send({ examDefinitionId: pySyl.body.topics[0].practice_test_id });
    expect(ptStart.status).toBe(200);
    expect(ptStart.body.mcqs).toHaveLength(10);
    expect(ptStart.body.coding_problems).toHaveLength(2);
    const seenMcqs = new Set<number>(ptStart.body.mcqs.map((q: { question_id: number }) => q.question_id));
    const seenCoding = new Set<number>(ptStart.body.coding_problems.map((p: { problem_id: number }) => p.problem_id));

    // Answer all MCQs correctly via DB lookup for test verification
    for (const q of ptStart.body.mcqs as Array<{ question_id: number }>) {
      const row = db.prepare('SELECT correct_option FROM mcq_questions WHERE id = ?').get(q.question_id) as {
        correct_option: string;
      };
      await request(appWithCompiler)
        .put(`/api/exams/sessions/${ptStart.body.session_id}/answer`)
        .set(h1)
        .send({ questionKind: 'mcq', questionId: q.question_id, selectedOption: row.correct_option });
    }
    const ptSubmit = await request(appWithCompiler)
      .post(`/api/exams/sessions/${ptStart.body.session_id}/submit`)
      .set(h1);
    expect(ptSubmit.status).toBe(200);
    // Score is 10/30 unless coding is also submitted -> pass coding check on Topic 1 Exam next,
    // verify Topic 2 is still locked after Practice Test
    const sylAfterPractice = await request(appWithCompiler).get('/api/tracks/python/syllabus').set(h1);
    expect(sylAfterPractice.body.topics[1].is_unlocked).toBe(false);

    // 6. Attempt Topic 1 Mandatory Exam -> FAIL deliberately -> verify Topic 2 remains locked
    const t1ExamId = pySyl.body.topics[0].topic_exam_id;
    const ex1 = await request(appWithCompiler).post('/api/exams/start').set(h1).send({ examDefinitionId: t1ExamId });
    expect(ex1.status).toBe(200);
    // Confirm ZERO overlap with Practice Test questions!
    for (const q of ex1.body.mcqs as Array<{ question_id: number }>) {
      expect(seenMcqs.has(q.question_id)).toBe(false);
      seenMcqs.add(q.question_id);
    }
    for (const p of ex1.body.coding_problems as Array<{ problem_id: number }>) {
      expect(seenCoding.has(p.problem_id)).toBe(false);
      seenCoding.add(p.problem_id);
    }
    const ex1Fail = await request(appWithCompiler).post(`/api/exams/sessions/${ex1.body.session_id}/submit`).set(h1);
    expect(ex1Fail.body.passed).toBe(false);

    const sylAfterFail = await request(appWithCompiler).get('/api/tracks/python/syllabus').set(h1);
    expect(sylAfterFail.body.topics[1].is_unlocked).toBe(false);

    // 7. Retry Topic 1 Mandatory Exam -> confirm ZERO repeated questions & PASS (>= 15/30) -> Topic 2 unlocks!
    const ex1Retry = await request(appWithCompiler).post('/api/exams/start').set(h1).send({ examDefinitionId: t1ExamId });
    expect(ex1Retry.status).toBe(200);
    for (const q of ex1Retry.body.mcqs as Array<{ question_id: number }>) {
      expect(seenMcqs.has(q.question_id)).toBe(false);
      seenMcqs.add(q.question_id);
      const row = db.prepare('SELECT correct_option FROM mcq_questions WHERE id = ?').get(q.question_id) as {
        correct_option: string;
      };
      await request(appWithCompiler)
        .put(`/api/exams/sessions/${ex1Retry.body.session_id}/answer`)
        .set(h1)
        .send({ questionKind: 'mcq', questionId: q.question_id, selectedOption: row.correct_option });
    }
    for (const p of ex1Retry.body.coding_problems as Array<{ problem_id: number }>) {
      expect(seenCoding.has(p.problem_id)).toBe(false);
      seenCoding.add(p.problem_id);
      // Answer coding problem whose expected output is '15' or verify >= 10/30 + 10/10 MCQ = 20/30 >= 15!
      // Specifically compute exact expected output of first problem to guarantee >= 15/30 passing marks:
      await request(appWithCompiler)
        .put(`/api/exams/sessions/${ex1Retry.body.session_id}/answer`)
        .set(h1)
        .send({ questionKind: 'coding', questionId: p.problem_id, codeSubmitted: 'print(15)', languageUsed: 'Python' });
    }
    // Note: passingRunner outputs '15'; at least 10 MCQ marks + whatever coding matches, let's ensure 10+10 by matching expected_output in a dedicated runner if needed.
    // Let's check: 10 MCQs = 10 marks; if expected_output isn't 15 on both coding problems, let's use an exact DB-aware runner for Topics 1-5!
    const exactRunnerApp = createCodePathApp({
      db,
      compilerRunner: async (_lang, sourceCode, stdin = '') => {
        // Test helper returns exact stdout encoded in marker comment `# MOCK_OUT:` or default '15'
        const m = sourceCode.match(/# EXPECT_FOR:(\d+)/);
        if (m) {
          const probId = Number(m[1]);
          const tc = db
            .prepare('SELECT expected_output FROM coding_test_cases WHERE problem_id = ? AND input_data = ?')
            .get(probId, stdin) as { expected_output: string } | undefined;
          return { stdout: tc?.expected_output || '', stderr: '', status_description: 'Accepted', time: '0.01', memory: 2048 };
        }
        return { stdout: '15\n', stderr: '', status_description: 'Accepted', time: '0.01', memory: 2048 };
      },
    });

    // Save exact-matching test marker on coding problem 1 of ex1Retry so coding gets 10/10 + 10/10 MCQ = 30/30
    for (const p of ex1Retry.body.coding_problems as Array<{ problem_id: number }>) {
      await request(exactRunnerApp)
        .put(`/api/exams/sessions/${ex1Retry.body.session_id}/answer`)
        .set(h1)
        .send({
          questionKind: 'coding',
          questionId: p.problem_id,
          codeSubmitted: `# EXPECT_FOR:${p.problem_id}`,
          languageUsed: 'Python',
        });
    }
    const ex1Pass = await request(exactRunnerApp).post(`/api/exams/sessions/${ex1Retry.body.session_id}/submit`).set(h1);
    expect(ex1Pass.status).toBe(200);
    expect(ex1Pass.body.passed).toBe(true);
    expect(ex1Pass.body.total_marks).toBe(30);

    const sylAfterPass = await request(exactRunnerApp).get('/api/tracks/python/syllabus').set(h1);
    expect(sylAfterPass.body.topics[1].is_unlocked).toBe(true);
    // Topic 6 must still be locked until Topics 1-5 + Grand Test 1 are passed
    expect(sylAfterPass.body.topics[5].is_unlocked).toBe(false);

    // 8. Student 2 cannot access Student 1's exam result (privacy isolation)
    const privacyCheck = await request(exactRunnerApp).get(`/api/exams/results/${ex1Pass.body.result_id}`).set(h2);
    expect(privacyCheck.status).toBe(404);

    // 9. Pass Topics 2..5 to unlock Grand Test 1
    for (let idx = 1; idx < 5; idx++) {
      const curSyl = (await request(exactRunnerApp).get('/api/tracks/python/syllabus').set(h1)).body;
      const exId = curSyl.topics[idx].topic_exam_id;
      const sess = (await request(exactRunnerApp).post('/api/exams/start').set(h1).send({ examDefinitionId: exId })).body;
      for (const q of sess.mcqs as Array<{ question_id: number }>) {
        const row = db.prepare('SELECT correct_option FROM mcq_questions WHERE id = ?').get(q.question_id) as {
          correct_option: string;
        };
        await request(exactRunnerApp)
          .put(`/api/exams/sessions/${sess.session_id}/answer`)
          .set(h1)
          .send({ questionKind: 'mcq', questionId: q.question_id, selectedOption: row.correct_option });
      }
      for (const p of sess.coding_problems as Array<{ problem_id: number }>) {
        await request(exactRunnerApp)
          .put(`/api/exams/sessions/${sess.session_id}/answer`)
          .set(h1)
          .send({ questionKind: 'coding', questionId: p.problem_id, codeSubmitted: `# EXPECT_FOR:${p.problem_id}`, languageUsed: 'Python' });
      }
      const sub = await request(exactRunnerApp).post(`/api/exams/sessions/${sess.session_id}/submit`).set(h1);
      expect(sub.body.passed).toBe(true);
    }

    // 10. Grand Test 1 unlocked! Topic 6 still locked!
    const sylPreGt = (await request(exactRunnerApp).get('/api/tracks/python/syllabus').set(h1)).body;
    expect(sylPreGt.grand_tests[0].is_unlocked).toBe(true);
    expect(sylPreGt.topics[5].is_unlocked).toBe(false);

    // Fail Grand Test 1 (< 30/60) -> Topic 6 stays locked
    const gtDefId = sylPreGt.grand_tests[0].exam_definition_id;
    const gtFailSess = (await request(exactRunnerApp).post('/api/exams/start').set(h1).send({ examDefinitionId: gtDefId })).body;
    expect(gtFailSess.mcqs).toHaveLength(20);
    expect(gtFailSess.coding_problems).toHaveLength(4);
    expect(gtFailSess.coding_problems[0].difficulty).toBe('easy');
    expect(gtFailSess.coding_problems[3].difficulty).toBe('hard');

    const gtFailSub = await request(exactRunnerApp).post(`/api/exams/sessions/${gtFailSess.session_id}/submit`).set(h1);
    expect(gtFailSub.body.passed).toBe(false);
    const sylAfterGtFail = (await request(exactRunnerApp).get('/api/tracks/python/syllabus').set(h1)).body;
    expect(sylAfterGtFail.topics[5].is_unlocked).toBe(false);

    // Retry Grand Test 1 -> confirm zero repeated MCQs/coding -> Pass (>= 30/60) -> Topic 6 unlocks!
    const gtRetrySess = (await request(exactRunnerApp).post('/api/exams/start').set(h1).send({ examDefinitionId: gtDefId })).body;
    const gtFailMcqs = new Set(gtFailSess.mcqs.map((q: { question_id: number }) => q.question_id));
    for (const q of gtRetrySess.mcqs as Array<{ question_id: number }>) {
      expect(gtFailMcqs.has(q.question_id)).toBe(false);
      const row = db.prepare('SELECT correct_option FROM mcq_questions WHERE id = ?').get(q.question_id) as {
        correct_option: string;
      };
      await request(exactRunnerApp)
        .put(`/api/exams/sessions/${gtRetrySess.session_id}/answer`)
        .set(h1)
        .send({ questionKind: 'mcq', questionId: q.question_id, selectedOption: row.correct_option });
    }
    for (const p of gtRetrySess.coding_problems as Array<{ problem_id: number }>) {
      await request(exactRunnerApp)
        .put(`/api/exams/sessions/${gtRetrySess.session_id}/answer`)
        .set(h1)
        .send({ questionKind: 'coding', questionId: p.problem_id, codeSubmitted: `# EXPECT_FOR:${p.problem_id}`, languageUsed: 'Python' });
    }
    const gtPassSub = await request(exactRunnerApp).post(`/api/exams/sessions/${gtRetrySess.session_id}/submit`).set(h1);
    expect(gtPassSub.body.passed).toBe(true);
    expect(gtPassSub.body.total_marks).toBe(60);

    const sylAfterGtPass = (await request(exactRunnerApp).get('/api/tracks/python/syllabus').set(h1)).body;
    expect(sylAfterGtPass.topics[5].is_unlocked).toBe(true);

    // 11. Verify Examination History retained all attempts without overwriting
    const histRes = await request(exactRunnerApp).get('/api/exams/history').set(h1);
    expect(histRes.status).toBe(200);
    expect(histRes.body.results.length).toBeGreaterThanOrEqual(9);

    // 12. Verify IN_PROGRESS session resume returns identical session_id & questions without duplicate exposures
    const t6ExamId = sylAfterGtPass.topics[5].topic_exam_id;
    const t6Start = await request(exactRunnerApp).post('/api/exams/start').set(h1).send({ examDefinitionId: t6ExamId });
    const t6Resume = await request(exactRunnerApp).post('/api/exams/start').set(h1).send({ examDefinitionId: t6ExamId });
    expect(t6Resume.body.session_id).toBe(t6Start.body.session_id);
    expect(t6Resume.body.mcqs.map((q: { question_id: number }) => q.question_id)).toEqual(
      t6Start.body.mcqs.map((q: { question_id: number }) => q.question_id)
    );

    // 13. Verify standalone MCQ practice never repeats questions across batches
    const t6Id = sylAfterGtPass.topics[5].id;
    const mcqBatch1 = await request(exactRunnerApp).get(`/api/mcq/practice/${t6Id}`).set(h1);
    const mcqBatch2 = await request(exactRunnerApp).get(`/api/mcq/practice/${t6Id}`).set(h1);
    expect(mcqBatch1.status).toBe(200);
    expect(mcqBatch2.status).toBe(200);
    const batch1Ids = new Set(mcqBatch1.body.questions.map((q: { id: number }) => q.id));
    for (const q of mcqBatch2.body.questions as Array<{ id: number }>) {
      expect(batch1Ids.has(q.id)).toBe(false);
    }

    // 14. Complete remaining Python topics (6..24) & Grand Tests (2..5) -> Unlock & Pass Final Exam -> Certificate Issued!
    for (let idx = 5; idx < 24; idx++) {
      const curSyl = (await request(exactRunnerApp).get('/api/tracks/python/syllabus').set(h1)).body;
      const exId = curSyl.topics[idx].topic_exam_id;
      const sess = (await request(exactRunnerApp).post('/api/exams/start').set(h1).send({ examDefinitionId: exId })).body;
      for (const q of sess.mcqs as Array<{ question_id: number }>) {
        const row = db.prepare('SELECT correct_option FROM mcq_questions WHERE id = ?').get(q.question_id) as {
          correct_option: string;
        };
        await request(exactRunnerApp)
          .put(`/api/exams/sessions/${sess.session_id}/answer`)
          .set(h1)
          .send({ questionKind: 'mcq', questionId: q.question_id, selectedOption: row.correct_option });
      }
      for (const p of sess.coding_problems as Array<{ problem_id: number }>) {
        await request(exactRunnerApp)
          .put(`/api/exams/sessions/${sess.session_id}/answer`)
          .set(h1)
          .send({ questionKind: 'coding', questionId: p.problem_id, codeSubmitted: `# EXPECT_FOR:${p.problem_id}`, languageUsed: 'Python' });
      }
      const sub = await request(exactRunnerApp).post(`/api/exams/sessions/${sess.session_id}/submit`).set(h1);
      expect(sub.body.passed).toBe(true);

      // Every 5th topic or final topic (24) unlocks its Grand Test
      if ((idx + 1) % 5 === 0 || idx === 23) {
        const gtIdx = Math.floor(idx / 5);
        const gtSyl = (await request(exactRunnerApp).get('/api/tracks/python/syllabus').set(h1)).body;
        const gtDef = gtSyl.grand_tests[gtIdx];
        expect(gtDef.is_unlocked).toBe(true);
        const gtSess = (
          await request(exactRunnerApp).post('/api/exams/start').set(h1).send({ examDefinitionId: gtDef.exam_definition_id })
        ).body;
        for (const q of gtSess.mcqs as Array<{ question_id: number }>) {
          const row = db.prepare('SELECT correct_option FROM mcq_questions WHERE id = ?').get(q.question_id) as {
            correct_option: string;
          };
          await request(exactRunnerApp)
            .put(`/api/exams/sessions/${gtSess.session_id}/answer`)
            .set(h1)
            .send({ questionKind: 'mcq', questionId: q.question_id, selectedOption: row.correct_option });
        }
        for (const p of gtSess.coding_problems as Array<{ problem_id: number }>) {
          await request(exactRunnerApp)
            .put(`/api/exams/sessions/${gtSess.session_id}/answer`)
            .set(h1)
            .send({ questionKind: 'coding', questionId: p.problem_id, codeSubmitted: `# EXPECT_FOR:${p.problem_id}`, languageUsed: 'Python' });
        }
        const gtSub = await request(exactRunnerApp).post(`/api/exams/sessions/${gtSess.session_id}/submit`).set(h1);
        expect(gtSub.body.passed).toBe(true);
      }
    }

    const finalReadySyl = (await request(exactRunnerApp).get('/api/tracks/python/syllabus').set(h1)).body;
    expect(finalReadySyl.final_exam.is_unlocked).toBe(true);
    const finalSess = (
      await request(exactRunnerApp)
        .post('/api/exams/start')
        .set(h1)
        .send({ examDefinitionId: finalReadySyl.final_exam.exam_definition_id })
    ).body;
    expect(finalSess.mcqs).toHaveLength(50);
    expect(finalSess.coding_problems).toHaveLength(5);

    for (const q of finalSess.mcqs as Array<{ question_id: number }>) {
      const row = db.prepare('SELECT correct_option FROM mcq_questions WHERE id = ?').get(q.question_id) as {
        correct_option: string;
      };
      await request(exactRunnerApp)
        .put(`/api/exams/sessions/${finalSess.session_id}/answer`)
        .set(h1)
        .send({ questionKind: 'mcq', questionId: q.question_id, selectedOption: row.correct_option });
    }
    for (const p of finalSess.coding_problems as Array<{ problem_id: number }>) {
      await request(exactRunnerApp)
        .put(`/api/exams/sessions/${finalSess.session_id}/answer`)
        .set(h1)
        .send({ questionKind: 'coding', questionId: p.problem_id, codeSubmitted: `# EXPECT_FOR:${p.problem_id}`, languageUsed: 'Python' });
    }
    const finalSub = await request(exactRunnerApp).post(`/api/exams/sessions/${finalSess.session_id}/submit`).set(h1);
    expect(finalSub.body.passed).toBe(true);
    expect(finalSub.body.total_marks).toBe(100);
    expect(finalSub.body.certificate_code).toMatch(/^CP-\d+-\d+-[A-F0-9]+$/);

    const resultDetail = await request(exactRunnerApp).get(`/api/exams/results/${finalSub.body.result_id}`).set(h1);
    expect(resultDetail.body.result.certificate_code).toBe(finalSub.body.certificate_code);
  });
});
