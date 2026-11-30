import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import { refreshRecommendationsForUser } from './analyticsService';
import { evaluateAgainstTestCases, ExecuteSingleFn, executeSingleJudge0, TestCaseSpec } from './judge0';
import {
  CodingProblemRow,
  McqRow,
  recordExposures,
  selectUnseenCodingProblems,
  selectUnseenMcqs,
} from './questionEngine';

export class ExamAccessError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 403) {
    super(message);
    this.statusCode = statusCode;
  }
}

interface ExamDefRow {
  id: number;
  track_id: number;
  exam_type: 'TOPIC_EXAM' | 'PRACTICE_TEST' | 'GRAND_TEST' | 'FINAL_EXAM';
  topic_id: number | null;
  group_number: number | null;
  title: string;
  topic_start_order: number;
  topic_end_order: number;
  mcq_count: number;
  coding_count: number;
  total_marks: number;
  passing_marks: number;
  duration_minutes: number;
}

interface ExamSessionRow {
  id: number;
  user_id: number;
  exam_definition_id: number;
  track_id: number;
  exam_type: string;
  status: string;
  attempt_number: number;
  preferred_language: string;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
}

function checkExamEligibility(db: DatabaseSync, userId: number, examDef: ExamDefRow): void {
  if (examDef.exam_type === 'TOPIC_EXAM' || examDef.exam_type === 'PRACTICE_TEST') {
    const tp = db
      .prepare('SELECT is_unlocked FROM topic_progress WHERE user_id = ? AND topic_id = ?')
      .get(userId, examDef.topic_id) as { is_unlocked: number } | undefined;
    if (!tp || tp.is_unlocked !== 1) {
      throw new ExamAccessError('This topic is currently locked. Pass the previous topic or Grand Test first.', 403);
    }
  } else if (examDef.exam_type === 'GRAND_TEST') {
    const gp = db
      .prepare('SELECT is_unlocked FROM grand_test_progress WHERE user_id = ? AND track_id = ? AND group_number = ?')
      .get(userId, examDef.track_id, examDef.group_number) as { is_unlocked: number } | undefined;
    if (!gp || gp.is_unlocked !== 1) {
      throw new ExamAccessError('Complete and pass all topics in this 5-topic group before taking the Grand Test.', 403);
    }
  } else if (examDef.exam_type === 'FINAL_EXAM') {
    const fp = db
      .prepare('SELECT is_unlocked FROM final_exam_progress WHERE user_id = ? AND track_id = ?')
      .get(userId, examDef.track_id) as { is_unlocked: number } | undefined;
    if (!fp || fp.is_unlocked !== 1) {
      throw new ExamAccessError('Complete all topics and Grand Tests in this track to unlock the Final Examination.', 403);
    }
  }
}

function difficultyPlanForExam(examType: string): string[] {
  if (examType === 'TOPIC_EXAM' || examType === 'PRACTICE_TEST') return ['easy', 'medium'];
  if (examType === 'GRAND_TEST') return ['easy', 'medium', 'medium', 'hard'];
  return ['easy', 'medium', 'medium', 'hard', 'hard'];
}

export function serializeExamSession(db: DatabaseSync, sessionRow: ExamSessionRow) {
  const examDef = db
    .prepare('SELECT * FROM exam_definitions WHERE id = ?')
    .get(sessionRow.exam_definition_id) as unknown as ExamDefRow;
  const track = db
    .prepare('SELECT slug, title, supported_languages_json FROM learning_tracks WHERE id = ?')
    .get(sessionRow.track_id) as { slug: string; title: string; supported_languages_json: string };

  const eqRows = db
    .prepare('SELECT * FROM exam_questions WHERE exam_session_id = ? ORDER BY order_index ASC')
    .all(sessionRow.id) as Array<{
    question_kind: 'mcq' | 'coding';
    question_id: number;
    order_index: number;
    max_marks: number;
  }>;

  const ansRows = db
    .prepare('SELECT * FROM exam_answers WHERE exam_session_id = ?')
    .all(sessionRow.id) as Array<{
    question_kind: string;
    question_id: number;
    selected_option: string | null;
    code_submitted: string | null;
    language_used: string | null;
    marked_for_review: number;
  }>;

  const ansMap = new Map<string, (typeof ansRows)[0]>();
  for (const a of ansRows) ansMap.set(`${a.question_kind}:${a.question_id}`, a);

  const mcqs: Array<Record<string, unknown>> = [];
  const codingProblems: Array<Record<string, unknown>> = [];

  for (const eq of eqRows) {
    const ans = ansMap.get(`${eq.question_kind}:${eq.question_id}`);
    if (eq.question_kind === 'mcq') {
      const q = db.prepare('SELECT * FROM mcq_questions WHERE id = ?').get(eq.question_id) as unknown as McqRow;
      mcqs.push({
        order_index: eq.order_index,
        question_id: q.id,
        difficulty: q.difficulty,
        question_text: q.question_text,
        options: { A: q.option_a, B: q.option_b, C: q.option_c, D: q.option_d },
        marks: eq.max_marks,
        selected_option: ans?.selected_option || null,
        marked_for_review: Boolean(ans?.marked_for_review),
      });
    } else {
      const p = db.prepare('SELECT * FROM coding_problems WHERE id = ?').get(eq.question_id) as unknown as CodingProblemRow;
      const visibleTcs = db
        .prepare('SELECT input_data, expected_output FROM coding_test_cases WHERE problem_id = ? AND is_visible = 1 ORDER BY order_index ASC')
        .all(p.id);
      codingProblems.push({
        order_index: eq.order_index,
        problem_id: p.id,
        title: p.title,
        problem_statement: p.problem_statement,
        difficulty: p.difficulty,
        input_format: p.input_format,
        output_format: p.output_format,
        constraints_text: p.constraints_text,
        sample_input: p.sample_input,
        sample_output: p.sample_output,
        explanation: p.explanation,
        requirements: p.requirements,
        starter_code: JSON.parse(p.starter_code_json),
        visible_test_cases: visibleTcs,
        marks: eq.max_marks,
        code_submitted: ans?.code_submitted || null,
        language_used: ans?.language_used || sessionRow.preferred_language,
        marked_for_review: Boolean(ans?.marked_for_review),
      });
    }
  }

  const expiresMs = Date.parse(sessionRow.expires_at);
  const remainingSeconds = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));

  return {
    session_id: sessionRow.id,
    exam_definition_id: examDef.id,
    title: examDef.title,
    exam_type: examDef.exam_type,
    track_slug: track.slug,
    track_title: track.title,
    supported_languages: JSON.parse(track.supported_languages_json),
    preferred_language: sessionRow.preferred_language,
    status: sessionRow.status,
    attempt_number: sessionRow.attempt_number,
    total_marks: examDef.total_marks,
    passing_marks: examDef.passing_marks,
    duration_minutes: examDef.duration_minutes,
    remaining_seconds: remainingSeconds,
    mcqs,
    coding_problems: codingProblems,
  };
}

export function startOrResumeExamSession(
  db: DatabaseSync,
  userId: number,
  examDefinitionId: number,
  preferredLanguage?: string
) {
  const examDef = db
    .prepare('SELECT * FROM exam_definitions WHERE id = ?')
    .get(examDefinitionId) as unknown as ExamDefRow | undefined;
  if (!examDef) throw new ExamAccessError('Examination definition not found.', 404);

  checkExamEligibility(db, userId, examDef);

  const track = db
    .prepare('SELECT default_language, supported_languages_json FROM learning_tracks WHERE id = ?')
    .get(examDef.track_id) as { default_language: string; supported_languages_json: string };
  const supported = JSON.parse(track.supported_languages_json) as string[];
  const lang = preferredLanguage && supported.includes(preferredLanguage) ? preferredLanguage : track.default_language;

  const existing = db
    .prepare(
      "SELECT * FROM exam_sessions WHERE user_id = ? AND exam_definition_id = ? AND status = 'IN_PROGRESS' ORDER BY id DESC LIMIT 1"
    )
    .get(userId, examDefinitionId) as unknown as ExamSessionRow | undefined;
  if (existing) {
    return serializeExamSession(db, existing);
  }

  const prevAttempts = (
    db
      .prepare('SELECT COUNT(*) AS cnt FROM exam_results WHERE user_id = ? AND exam_definition_id = ?')
      .get(userId, examDefinitionId) as { cnt: number }
  ).cnt;
  const attemptNumber = prevAttempts + 1;

  const topicsInScope = db
    .prepare(
      'SELECT id FROM topics WHERE track_id = ? AND order_index >= ? AND order_index <= ? ORDER BY order_index ASC'
    )
    .all(examDef.track_id, examDef.topic_start_order, examDef.topic_end_order) as Array<{ id: number }>;
  const topicIds = topicsInScope.map((t) => t.id);

  db.exec('BEGIN IMMEDIATE');
  try {
    const mcqs = selectUnseenMcqs(db, userId, examDef.track_id, topicIds, examDef.mcq_count);
    const problems = selectUnseenCodingProblems(
      db,
      userId,
      examDef.track_id,
      topicIds,
      difficultyPlanForExam(examDef.exam_type)
    );

    const now = new Date();
    const expires = new Date(now.getTime() + examDef.duration_minutes * 60 * 1000);
    const sessRes = db
      .prepare(
        `INSERT INTO exam_sessions
         (user_id, exam_definition_id, track_id, exam_type, status, attempt_number, preferred_language, started_at, expires_at)
         VALUES (?, ?, ?, ?, 'IN_PROGRESS', ?, ?, ?, ?)`
      )
      .run(
        userId,
        examDef.id,
        examDef.track_id,
        examDef.exam_type,
        attemptNumber,
        lang,
        now.toISOString(),
        expires.toISOString()
      );
    const sessionId = Number(sessRes.lastInsertRowid);

    const insEq = db.prepare(
      'INSERT INTO exam_questions (exam_session_id, question_kind, question_id, order_index, max_marks) VALUES (?, ?, ?, ?, ?)'
    );
    let orderIdx = 1;
    for (const q of mcqs) insEq.run(sessionId, 'mcq', q.id, orderIdx++, q.marks);
    for (const p of problems) insEq.run(sessionId, 'coding', p.id, orderIdx++, p.marks);

    recordExposures(db, userId, sessionId, mcqs, problems);
    db.exec('COMMIT');

    const createdSess = db.prepare('SELECT * FROM exam_sessions WHERE id = ?').get(sessionId) as unknown as ExamSessionRow;
    return serializeExamSession(db, createdSess);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function saveExamAnswer(
  db: DatabaseSync,
  userId: number,
  sessionId: number,
  questionKind: string,
  questionId: number,
  payload: {
    selectedOption?: string | null;
    codeSubmitted?: string | null;
    languageUsed?: string | null;
    markedForReview?: boolean;
  }
): void {
  const sess = db.prepare('SELECT * FROM exam_sessions WHERE id = ?').get(sessionId) as unknown as ExamSessionRow | undefined;
  if (!sess || sess.user_id !== userId) throw new ExamAccessError('Exam session not found.', 404);
  if (sess.status !== 'IN_PROGRESS') throw new ExamAccessError('Exam session has already been submitted.', 409);

  const eq = db
    .prepare('SELECT id FROM exam_questions WHERE exam_session_id = ? AND question_kind = ? AND question_id = ?')
    .get(sessionId, questionKind, questionId);
  if (!eq) throw new ExamAccessError('Question does not belong to this exam session.', 400);

  const existing = db
    .prepare('SELECT * FROM exam_answers WHERE exam_session_id = ? AND question_kind = ? AND question_id = ?')
    .get(sessionId, questionKind, questionId) as
    | {
        selected_option: string | null;
        code_submitted: string | null;
        language_used: string | null;
        marked_for_review: number;
      }
    | undefined;

  const selOpt =
    payload.selectedOption !== undefined
      ? payload.selectedOption
        ? String(payload.selectedOption).toUpperCase()
        : null
      : existing?.selected_option ?? null;
  const codeSub = payload.codeSubmitted !== undefined ? payload.codeSubmitted : existing?.code_submitted ?? null;
  const langUsed = payload.languageUsed !== undefined ? payload.languageUsed : existing?.language_used ?? null;
  const review =
    payload.markedForReview !== undefined ? (payload.markedForReview ? 1 : 0) : existing?.marked_for_review ?? 0;

  db.prepare(
    `INSERT INTO exam_answers
     (exam_session_id, question_kind, question_id, selected_option, code_submitted, language_used, marked_for_review, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(exam_session_id, question_kind, question_id)
     DO UPDATE SET selected_option = excluded.selected_option,
                   code_submitted = excluded.code_submitted,
                   language_used = excluded.language_used,
                   marked_for_review = excluded.marked_for_review,
                   updated_at = CURRENT_TIMESTAMP`
  ).run(sessionId, questionKind, questionId, selOpt, codeSub, langUsed, review);
}

function unlockProgressionOnPass(db: DatabaseSync, userId: number, examDef: ExamDefRow, scoreVal: number, passed: boolean) {
  const unlocked: string[] = [];

  if (examDef.exam_type === 'TOPIC_EXAM') {
    const tp = db
      .prepare('SELECT best_score, passed_at FROM topic_progress WHERE user_id = ? AND topic_id = ?')
      .get(userId, examDef.topic_id) as { best_score: number; passed_at: string | null } | undefined;
    if (tp) {
      const nextBest = Math.max(tp.best_score, scoreVal);
      if (passed) {
        db.prepare(
          'UPDATE topic_progress SET best_score = ?, exam_passed = 1, passed_at = COALESCE(passed_at, CURRENT_TIMESTAMP) WHERE user_id = ? AND topic_id = ?'
        ).run(nextBest, userId, examDef.topic_id);
      } else {
        db.prepare('UPDATE topic_progress SET best_score = ? WHERE user_id = ? AND topic_id = ?').run(
          nextBest,
          userId,
          examDef.topic_id
        );
      }
    }

    if (passed) {
      const curTopic = db.prepare('SELECT order_index FROM topics WHERE id = ?').get(examDef.topic_id) as {
        order_index: number;
      };
      const grpNum = Math.floor((curTopic.order_index - 1) / 5) + 1;
      const grpStart = (grpNum - 1) * 5 + 1;
      const grpEnd = grpNum * 5;

      const nextTopic = db
        .prepare('SELECT id, order_index, title FROM topics WHERE track_id = ? AND order_index = ?')
        .get(examDef.track_id, curTopic.order_index + 1) as { id: number; order_index: number; title: string } | undefined;
      if (nextTopic && nextTopic.order_index <= grpEnd) {
        const res = db
          .prepare('UPDATE topic_progress SET is_unlocked = 1 WHERE user_id = ? AND topic_id = ? AND is_unlocked = 0')
          .run(userId, nextTopic.id);
        if (Number(res.changes) > 0) unlocked.push(`Topic ${nextTopic.order_index}: ${nextTopic.title}`);
      }

      const grpTopics = db
        .prepare('SELECT id FROM topics WHERE track_id = ? AND order_index >= ? AND order_index <= ?')
        .all(examDef.track_id, grpStart, grpEnd) as Array<{ id: number }>;
      const grpIds = grpTopics.map((t) => t.id);
      const ph = grpIds.map(() => '?').join(',');
      const passedCount = (
        db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM topic_progress WHERE user_id = ? AND topic_id IN (${ph}) AND exam_passed = 1`
          )
          .get(userId, ...grpIds) as { cnt: number }
      ).cnt;
      if (passedCount === grpIds.length) {
        const gtRes = db
          .prepare(
            'UPDATE grand_test_progress SET is_unlocked = 1 WHERE user_id = ? AND track_id = ? AND group_number = ? AND is_unlocked = 0'
          )
          .run(userId, examDef.track_id, grpNum);
        if (Number(gtRes.changes) > 0) unlocked.push(`Grand Test ${grpNum}`);
      }
    }
  } else if (examDef.exam_type === 'GRAND_TEST') {
    const gp = db
      .prepare('SELECT best_score FROM grand_test_progress WHERE user_id = ? AND track_id = ? AND group_number = ?')
      .get(userId, examDef.track_id, examDef.group_number) as { best_score: number } | undefined;
    if (gp) {
      const nextBest = Math.max(gp.best_score, scoreVal);
      if (passed) {
        db.prepare(
          'UPDATE grand_test_progress SET best_score = ?, passed = 1, passed_at = COALESCE(passed_at, CURRENT_TIMESTAMP) WHERE user_id = ? AND track_id = ? AND group_number = ?'
        ).run(nextBest, userId, examDef.track_id, examDef.group_number);
      } else {
        db.prepare(
          'UPDATE grand_test_progress SET best_score = ? WHERE user_id = ? AND track_id = ? AND group_number = ?'
        ).run(nextBest, userId, examDef.track_id, examDef.group_number);
      }
    }

    if (passed) {
      const nextStart = examDef.topic_end_order + 1;
      const firstOfNext = db
        .prepare('SELECT id, order_index, title FROM topics WHERE track_id = ? AND order_index = ?')
        .get(examDef.track_id, nextStart) as { id: number; order_index: number; title: string } | undefined;
      if (firstOfNext) {
        const res = db
          .prepare('UPDATE topic_progress SET is_unlocked = 1 WHERE user_id = ? AND topic_id = ? AND is_unlocked = 0')
          .run(userId, firstOfNext.id);
        if (Number(res.changes) > 0) unlocked.push(`Topic ${firstOfNext.order_index}: ${firstOfNext.title}`);
      } else {
        const unpassedGt = (
          db
            .prepare('SELECT COUNT(*) AS cnt FROM grand_test_progress WHERE user_id = ? AND track_id = ? AND passed = 0')
            .get(userId, examDef.track_id) as { cnt: number }
        ).cnt;
        if (unpassedGt === 0) {
          const feRes = db
            .prepare('UPDATE final_exam_progress SET is_unlocked = 1 WHERE user_id = ? AND track_id = ? AND is_unlocked = 0')
            .run(userId, examDef.track_id);
          if (Number(feRes.changes) > 0) unlocked.push('Final Full-Syllabus Examination');
        }
      }
    }
  } else if (examDef.exam_type === 'FINAL_EXAM') {
    const fp = db
      .prepare('SELECT best_score, certificate_code FROM final_exam_progress WHERE user_id = ? AND track_id = ?')
      .get(userId, examDef.track_id) as { best_score: number; certificate_code: string | null } | undefined;
    if (fp) {
      const nextBest = Math.max(fp.best_score, scoreVal);
      if (passed) {
        const cert = fp.certificate_code || `CP-${examDef.track_id}-${userId}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        db.prepare(
          'UPDATE final_exam_progress SET best_score = ?, passed = 1, certificate_code = ?, passed_at = COALESCE(passed_at, CURRENT_TIMESTAMP) WHERE user_id = ? AND track_id = ?'
        ).run(nextBest, cert, userId, examDef.track_id);
        unlocked.push('Verified Track Completion Certificate');
      } else {
        db.prepare('UPDATE final_exam_progress SET best_score = ? WHERE user_id = ? AND track_id = ?').run(
          nextBest,
          userId,
          examDef.track_id
        );
      }
    }
  }

  return unlocked;
}

export async function submitExamSession(
  db: DatabaseSync,
  userId: number,
  sessionId: number,
  compilerRunner: ExecuteSingleFn = executeSingleJudge0
) {
  const sess = db.prepare('SELECT * FROM exam_sessions WHERE id = ?').get(sessionId) as unknown as ExamSessionRow | undefined;
  if (!sess || sess.user_id !== userId) throw new ExamAccessError('Exam session not found.', 404);
  if (sess.status === 'SUBMITTED') {
    const existing = db.prepare('SELECT id FROM exam_results WHERE exam_session_id = ?').get(sessionId) as
      | { id: number }
      | undefined;
    if (existing) return { result_id: existing.id, already_submitted: true };
    throw new ExamAccessError('Exam session already submitted.', 409);
  }

  const examDef = db
    .prepare('SELECT * FROM exam_definitions WHERE id = ?')
    .get(sess.exam_definition_id) as unknown as ExamDefRow;
  const eqRows = db
    .prepare('SELECT * FROM exam_questions WHERE exam_session_id = ? ORDER BY order_index ASC')
    .all(sessionId) as Array<{
    question_kind: 'mcq' | 'coding';
    question_id: number;
    max_marks: number;
  }>;
  const ansRows = db.prepare('SELECT * FROM exam_answers WHERE exam_session_id = ?').all(sessionId) as Array<{
    question_kind: string;
    question_id: number;
    selected_option: string | null;
    code_submitted: string | null;
    language_used: string | null;
  }>;
  const ansMap = new Map<string, (typeof ansRows)[0]>();
  for (const a of ansRows) ansMap.set(`${a.question_kind}:${a.question_id}`, a);

  let mcqMarks = 0;
  let mcqTotal = 0;
  let codingMarks = 0;
  let codingTotal = 0;

  const mcqReview: Array<Record<string, unknown>> = [];
  const codingReview: Array<Record<string, unknown>> = [];
  const newCodingSubs: Array<{
    problem_id: number;
    language: string;
    source_code: string;
    stdout_output: string;
    stderr_output: string;
    status_description: string;
    passed_cases: number;
    total_cases: number;
    score_awarded: number;
    max_marks: number;
    test_results_json: string;
    execution_time: string | null;
    memory_kb: number | null;
  }> = [];

  for (const eq of eqRows) {
    const ans = ansMap.get(`${eq.question_kind}:${eq.question_id}`);
    if (eq.question_kind === 'mcq') {
      const q = db.prepare('SELECT * FROM mcq_questions WHERE id = ?').get(eq.question_id) as unknown as McqRow;
      mcqTotal += eq.max_marks;
      const chosen = ans?.selected_option || null;
      const isCorrect = Boolean(chosen && chosen === q.correct_option);
      if (isCorrect) mcqMarks += eq.max_marks;
      mcqReview.push({
        question_id: q.id,
        topic_id: q.topic_id,
        concept_tag: q.concept_tag,
        question_text: q.question_text,
        options: { A: q.option_a, B: q.option_b, C: q.option_c, D: q.option_d },
        selected_option: chosen,
        correct_option: q.correct_option,
        is_correct: isCorrect,
        explanation: q.explanation,
        marks_awarded: isCorrect ? eq.max_marks : 0,
        max_marks: eq.max_marks,
      });
    } else {
      const p = db.prepare('SELECT * FROM coding_problems WHERE id = ?').get(eq.question_id) as unknown as CodingProblemRow;
      codingTotal += eq.max_marks;
      const codeTxt = ans?.code_submitted || '';
      const lang = ans?.language_used || sess.preferred_language;

      const latestSub = db
        .prepare(
          'SELECT * FROM coding_submissions WHERE user_id = ? AND problem_id = ? AND exam_session_id = ? ORDER BY id DESC LIMIT 1'
        )
        .get(userId, p.id, sessionId) as
        | {
            source_code: string;
            language: string;
            status_description: string;
            passed_cases: number;
            total_cases: number;
            score_awarded: number;
            test_results_json: string;
          }
        | undefined;

      let evalData: {
        status_description: string;
        passed_cases: number;
        total_cases: number;
        score_awarded: number;
        test_results: unknown[];
      };

      if (latestSub && latestSub.source_code === codeTxt && latestSub.language === lang) {
        evalData = {
          status_description: latestSub.status_description,
          passed_cases: latestSub.passed_cases,
          total_cases: latestSub.total_cases,
          score_awarded: latestSub.score_awarded,
          test_results: JSON.parse(latestSub.test_results_json),
        };
      } else if (!codeTxt.trim()) {
        const totalTc = (
          db.prepare('SELECT COUNT(*) AS cnt FROM coding_test_cases WHERE problem_id = ?').get(p.id) as { cnt: number }
        ).cnt;
        evalData = {
          status_description: 'Not Attempted',
          passed_cases: 0,
          total_cases: totalTc,
          score_awarded: 0,
          test_results: [],
        };
      } else {
        const tcs = db
          .prepare('SELECT input_data, expected_output, is_visible, order_index FROM coding_test_cases WHERE problem_id = ? ORDER BY order_index ASC')
          .all(p.id) as unknown as TestCaseSpec[];
        const judged = await evaluateAgainstTestCases(lang, codeTxt, tcs, eq.max_marks, compilerRunner);
        evalData = judged;
        newCodingSubs.push({
          problem_id: p.id,
          language: lang,
          source_code: codeTxt,
          stdout_output: judged.stdout,
          stderr_output: judged.stderr,
          status_description: judged.status_description,
          passed_cases: judged.passed_cases,
          total_cases: judged.total_cases,
          score_awarded: judged.score_awarded,
          max_marks: eq.max_marks,
          test_results_json: JSON.stringify(judged.test_results),
          execution_time: judged.time ?? null,
          memory_kb: judged.memory ?? null,
        });
      }

      codingMarks += Number(evalData.score_awarded);
      codingReview.push({
        problem_id: p.id,
        title: p.title,
        difficulty: p.difficulty,
        language: lang,
        code_submitted: codeTxt,
        status_description: evalData.status_description,
        passed_cases: evalData.passed_cases,
        total_cases: evalData.total_cases,
        score_awarded: evalData.score_awarded,
        max_marks: eq.max_marks,
        test_results: evalData.test_results,
      });
    }
  }

  const totalMarks = Math.round((mcqMarks + codingMarks) * 100) / 100;
  const maxMarks = examDef.total_marks;
  const percentage = maxMarks ? Math.round((totalMarks / maxMarks) * 1000) / 10 : 0;
  const passed = totalMarks >= examDef.passing_marks;

  db.exec('BEGIN IMMEDIATE');
  try {
    const lockRes = db
      .prepare("UPDATE exam_sessions SET status = 'SUBMITTED', submitted_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'IN_PROGRESS'")
      .run(sessionId);
    if (Number(lockRes.changes) === 0) {
      db.exec('ROLLBACK');
      const existing = db.prepare('SELECT id FROM exam_results WHERE exam_session_id = ?').get(sessionId) as { id: number };
      return { result_id: existing.id, already_submitted: true };
    }

    const insSub = db.prepare(
      `INSERT INTO coding_submissions
       (user_id, problem_id, exam_session_id, language, source_code, stdout_output, stderr_output,
        status_description, passed_cases, total_cases, score_awarded, max_marks, test_results_json, execution_time, memory_kb)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const s of newCodingSubs) {
      insSub.run(
        userId,
        s.problem_id,
        sessionId,
        s.language,
        s.source_code,
        s.stdout_output,
        s.stderr_output,
        s.status_description,
        s.passed_cases,
        s.total_cases,
        s.score_awarded,
        s.max_marks,
        s.test_results_json,
        s.execution_time,
        s.memory_kb
      );
    }

    const unlocked = unlockProgressionOnPass(db, userId, examDef, totalMarks, passed);
    const summaryPayload = { mcq_review: mcqReview, coding_review: codingReview, unlocked };

    const resInsert = db
      .prepare(
        `INSERT INTO exam_results
         (exam_session_id, user_id, exam_definition_id, track_id, topic_id, group_number, exam_type, attempt_number,
          mcq_marks, mcq_total, coding_marks, coding_total, total_marks, max_marks, percentage, passed, summary_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        sessionId,
        userId,
        examDef.id,
        examDef.track_id,
        examDef.topic_id,
        examDef.group_number,
        examDef.exam_type,
        sess.attempt_number,
        mcqMarks,
        mcqTotal,
        Math.round(codingMarks * 100) / 100,
        codingTotal,
        totalMarks,
        maxMarks,
        percentage,
        passed ? 1 : 0,
        JSON.stringify(summaryPayload)
      );

    let certificateCode: string | null = null;
    if (examDef.exam_type === 'FINAL_EXAM' && passed) {
      const feRow = db
        .prepare('SELECT certificate_code FROM final_exam_progress WHERE user_id = ? AND track_id = ?')
        .get(userId, examDef.track_id) as { certificate_code: string | null } | undefined;
      certificateCode = feRow?.certificate_code ?? null;
    }

    refreshRecommendationsForUser(db, userId);
    db.exec('COMMIT');

    return {
      result_id: Number(resInsert.lastInsertRowid),
      passed,
      total_marks: totalMarks,
      max_marks: maxMarks,
      percentage,
      certificate_code: certificateCode,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
