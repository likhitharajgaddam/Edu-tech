import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { hashPassword, initStudentProgression, openCodePathDb, verifyPassword } from './db';
import {
  CompilerUnavailableError,
  evaluateAgainstTestCases,
  ExecuteSingleFn,
  executeSingleJudge0,
  isCompilerConfigured,
  TestCaseSpec,
} from './judge0';
import { getStudentAnalyticsAndDashboard } from './analyticsService';
import {
  ExamAccessError,
  saveExamAnswer,
  startOrResumeExamSession,
  submitExamSession,
} from './examService';
import { QuestionPoolExhaustedError, recordExposures, selectUnseenMcqs } from './questionEngine';

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

interface AuthedRequest extends Request {
  userId?: number;
}

export interface AppOptions {
  db?: DatabaseSync;
  compilerRunner?: ExecuteSingleFn;
}

export function createCodePathApp(options: AppOptions = {}) {
  const db = options.db || openCodePathDb();
  const compilerRunner = options.compilerRunner || executeSingleJudge0;

  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));

  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:5173')
    .split(',')
    .map((s) => s.trim());

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV !== 'production') {
          cb(null, true);
        } else {
          cb(new Error('CORS origin not allowed'));
        }
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false });

  function signToken(userId: number, email: string): string {
    return jwt.sign({ sub: String(userId), email }, JWT_SECRET, { expiresIn: '7d' });
  }

  function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    const authHdr = req.headers.authorization || '';
    if (!authHdr.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const token = authHdr.slice(7).trim();
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
      const uid = Number(payload.sub);
      const user = db.prepare('SELECT id FROM users WHERE id = ?').get(uid);
      if (!user) {
        res.status(401).json({ error: 'Student account not found.' });
        return;
      }
      req.userId = uid;
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired session token.' });
    }
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'CodePath – Programming Learning, Coding Practice & Adaptive Assessment',
      database: 'SQLite (data/codepath.db)',
      compilerConfigured: isCompilerConfigured(),
    });
  });

  // ---------------- Authentication & Profile ----------------
  app.post('/api/auth/register', authLimiter, (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const selectedTracks = Array.isArray(req.body?.selected_tracks)
      ? req.body.selected_tracks.map(String)
      : ['python', 'c', 'cpp', 'dsa'];

    if (name.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters.' });
      return;
    }
    if (!email.includes('@') || !email.includes('.')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    db.exec('BEGIN IMMEDIATE');
    try {
      const uRes = db
        .prepare(
          'INSERT INTO users (name, email, password_hash, selected_tracks_json, streak_days, last_active_date) VALUES (?, ?, ?, ?, 1, ?)'
        )
        .run(name, email, hashPassword(password), JSON.stringify(selectedTracks), today);
      const userId = Number(uRes.lastInsertRowid);
      initStudentProgression(db, userId);
      db.exec('COMMIT');

      const userRow = db
        .prepare('SELECT id, name, email, selected_tracks_json, created_at FROM users WHERE id = ?')
        .get(userId) as { id: number; name: string; email: string; selected_tracks_json: string; created_at: string };

      res.status(201).json({
        token: signToken(userId, email),
        user: {
          id: userRow.id,
          name: userRow.name,
          email: userRow.email,
          selected_tracks: JSON.parse(userRow.selected_tracks_json),
          created_at: userRow.created_at,
        },
      });
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
    }
  });

  app.post('/api/auth/login', authLimiter, (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as
      | {
          id: number;
          name: string;
          email: string;
          password_hash: string;
          selected_tracks_json: string;
          streak_days: number;
          last_active_date: string | null;
          created_at: string;
        }
      | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    if (user.last_active_date !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const nextStreak = user.last_active_date === yesterday ? user.streak_days + 1 : Math.max(1, user.streak_days);
      db.prepare('UPDATE users SET streak_days = ?, last_active_date = ? WHERE id = ?').run(nextStreak, today, user.id);
    }

    res.json({
      token: signToken(user.id, user.email),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        selected_tracks: JSON.parse(user.selected_tracks_json),
        created_at: user.created_at,
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, (_req, res) => {
    res.json({ message: 'Logged out cleanly.' });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const user = db
      .prepare('SELECT id, name, email, selected_tracks_json, streak_days, created_at FROM users WHERE id = ?')
      .get(req.userId!) as {
      id: number;
      name: string;
      email: string;
      selected_tracks_json: string;
      streak_days: number;
      created_at: string;
    };
    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        selected_tracks: JSON.parse(user.selected_tracks_json),
        streak_days: user.streak_days,
        created_at: user.created_at,
      },
    });
  });

  app.put('/api/profile', requireAuth, (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim();
    const tracks = req.body?.selected_tracks;
    const current = db.prepare('SELECT name, selected_tracks_json FROM users WHERE id = ?').get(req.userId!) as {
      name: string;
      selected_tracks_json: string;
    };
    const nextName = name.length >= 2 ? name : current.name;
    const nextTracks =
      Array.isArray(tracks) && tracks.length > 0 ? JSON.stringify(tracks.map(String)) : current.selected_tracks_json;

    db.prepare('UPDATE users SET name = ?, selected_tracks_json = ? WHERE id = ?').run(nextName, nextTracks, req.userId!);
    const updated = db
      .prepare('SELECT id, name, email, selected_tracks_json, created_at FROM users WHERE id = ?')
      .get(req.userId!) as {
      id: number;
      name: string;
      email: string;
      selected_tracks_json: string;
      created_at: string;
    };
    res.json({
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        selected_tracks: JSON.parse(updated.selected_tracks_json),
        created_at: updated.created_at,
      },
    });
  });

  // ---------------- Dashboard & Analytics ----------------
  app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
    res.json(getStudentAnalyticsAndDashboard(db, req.userId!));
  });

  app.get('/api/analytics', requireAuth, (req: AuthedRequest, res) => {
    const payload = getStudentAnalyticsAndDashboard(db, req.userId!);
    const progRows = db
      .prepare('SELECT id, attempt_number, exam_type, percentage, submitted_at FROM exam_results WHERE user_id = ? ORDER BY submitted_at ASC, id ASC')
      .all(req.userId!) as Array<{
      id: number;
      attempt_number: number;
      exam_type: string;
      percentage: number;
      submitted_at: string;
    }>;
    res.json({
      ...payload,
      score_progression: progRows.map((r) => ({
        id: r.id,
        label: `#${r.attempt_number} ${r.exam_type}`,
        percentage: r.percentage,
        submitted_at: r.submitted_at,
      })),
    });
  });

  // ---------------- Tracks, Syllabus & Lessons ----------------
  app.get('/api/tracks', requireAuth, (req: AuthedRequest, res) => {
    const data = getStudentAnalyticsAndDashboard(db, req.userId!);
    const summaryMap = new Map(data.track_summaries.map((s) => [s.id, s]));
    const tracks = db.prepare('SELECT * FROM learning_tracks ORDER BY order_index ASC').all() as Array<{
      id: number;
      slug: string;
      title: string;
      description: string;
      default_language: string;
      supported_languages_json: string;
    }>;
    res.json({
      tracks: tracks.map((tr) => ({
        id: tr.id,
        slug: tr.slug,
        title: tr.title,
        description: tr.description,
        default_language: tr.default_language,
        supported_languages: JSON.parse(tr.supported_languages_json),
        ...(summaryMap.get(tr.id) || {}),
      })),
    });
  });

  app.get('/api/tracks/:trackSlug/syllabus', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.userId!;
    const tr = db.prepare('SELECT * FROM learning_tracks WHERE slug = ?').get(req.params.trackSlug) as
      | {
          id: number;
          slug: string;
          title: string;
          description: string;
          default_language: string;
          supported_languages_json: string;
        }
      | undefined;
    if (!tr) {
      res.status(404).json({ error: 'Learning track not found.' });
      return;
    }

    const topics = db.prepare('SELECT * FROM topics WHERE track_id = ? ORDER BY order_index ASC').all(tr.id) as Array<{
      id: number;
      slug: string;
      order_index: number;
      unit_name: string;
      title: string;
      summary: string;
    }>;
    const tpRows = db.prepare('SELECT * FROM topic_progress WHERE user_id = ? AND track_id = ?').all(uid, tr.id) as Array<{
      topic_id: number;
      lesson_completed: number;
      is_unlocked: number;
      exam_passed: number;
      best_score: number;
    }>;
    const tpMap = new Map(tpRows.map((r) => [r.topic_id, r]));

    const examDefs = db.prepare('SELECT * FROM exam_definitions WHERE track_id = ?').all(tr.id) as Array<{
      id: number;
      exam_type: string;
      topic_id: number | null;
      group_number: number | null;
      title: string;
      topic_start_order: number;
      topic_end_order: number;
      total_marks: number;
      passing_marks: number;
    }>;
    const topicExamMap = new Map<number, number>();
    const practiceMap = new Map<number, number>();
    const gtDefMap = new Map<number, (typeof examDefs)[0]>();
    let finalDef: (typeof examDefs)[0] | undefined;

    for (const ed of examDefs) {
      if (ed.exam_type === 'TOPIC_EXAM' && ed.topic_id) topicExamMap.set(ed.topic_id, ed.id);
      if (ed.exam_type === 'PRACTICE_TEST' && ed.topic_id) practiceMap.set(ed.topic_id, ed.id);
      if (ed.exam_type === 'GRAND_TEST') gtDefMap.set(ed.id, ed);
      if (ed.exam_type === 'FINAL_EXAM') finalDef = ed;
    }

    const gtRows = db
      .prepare('SELECT * FROM grand_test_progress WHERE user_id = ? AND track_id = ? ORDER BY group_number ASC')
      .all(uid, tr.id) as Array<{
      group_number: number;
      exam_definition_id: number;
      is_unlocked: number;
      passed: number;
      best_score: number;
    }>;

    const feRow = db
      .prepare('SELECT * FROM final_exam_progress WHERE user_id = ? AND track_id = ?')
      .get(uid, tr.id) as
      | { is_unlocked: number; passed: number; best_score: number; certificate_code: string | null }
      | undefined;

    res.json({
      track: {
        id: tr.id,
        slug: tr.slug,
        title: tr.title,
        description: tr.description,
        default_language: tr.default_language,
        supported_languages: JSON.parse(tr.supported_languages_json),
      },
      topics: topics.map((t) => {
        const tp = tpMap.get(t.id);
        return {
          id: t.id,
          slug: t.slug,
          order_index: t.order_index,
          unit_name: t.unit_name,
          title: t.title,
          summary: t.summary,
          lesson_completed: Boolean(tp && tp.lesson_completed === 1),
          is_unlocked: Boolean(tp && tp.is_unlocked === 1),
          exam_passed: Boolean(tp && tp.exam_passed === 1),
          best_score: tp?.best_score ?? 0,
          topic_exam_id: topicExamMap.get(t.id) || null,
          practice_test_id: practiceMap.get(t.id) || null,
        };
      }),
      grand_tests: gtRows.map((g) => {
        const ed = gtDefMap.get(g.exam_definition_id);
        return {
          exam_definition_id: g.exam_definition_id,
          group_number: g.group_number,
          title: ed?.title || `Grand Test ${g.group_number}`,
          topic_start_order: ed?.topic_start_order ?? 1,
          topic_end_order: ed?.topic_end_order ?? 5,
          is_unlocked: Boolean(g.is_unlocked === 1),
          passed: Boolean(g.passed === 1),
          best_score: g.best_score,
          total_marks: ed?.total_marks ?? 60,
          passing_marks: ed?.passing_marks ?? 30,
        };
      }),
      final_exam: finalDef
        ? {
            exam_definition_id: finalDef.id,
            title: finalDef.title,
            is_unlocked: Boolean(feRow && feRow.is_unlocked === 1),
            passed: Boolean(feRow && feRow.passed === 1),
            best_score: feRow?.best_score ?? 0,
            certificate_code: feRow?.certificate_code ?? null,
            total_marks: finalDef.total_marks,
            passing_marks: finalDef.passing_marks,
          }
        : null,
    });
  });

  app.get('/api/tracks/:trackSlug/topics/:topicSlug', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.userId!;
    const tr = db.prepare('SELECT * FROM learning_tracks WHERE slug = ?').get(req.params.trackSlug) as
      | { id: number; slug: string; title: string; default_language: string; supported_languages_json: string }
      | undefined;
    if (!tr) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    const topic = db.prepare('SELECT * FROM topics WHERE track_id = ? AND slug = ?').get(tr.id, req.params.topicSlug) as
      | { id: number; slug: string; order_index: number; unit_name: string; title: string; summary: string }
      | undefined;
    if (!topic) {
      res.status(404).json({ error: 'Topic not found.' });
      return;
    }

    const tp = db.prepare('SELECT * FROM topic_progress WHERE user_id = ? AND topic_id = ?').get(uid, topic.id) as
      | { lesson_completed: number; is_unlocked: number; exam_passed: number; best_score: number }
      | undefined;
    if (!tp || tp.is_unlocked !== 1) {
      res.status(403).json({ error: 'This topic is locked until you pass the prerequisite assessment.' });
      return;
    }

    const lesson = db.prepare('SELECT * FROM lessons WHERE topic_id = ?').get(topic.id) as {
      detailed_explanation: string;
      learning_objectives_json: string;
      syntax_concepts_json: string;
      code_examples_json: string;
      real_world_examples_json: string;
      common_mistakes_json: string;
      important_notes_json: string;
    };
    const subtopics = db
      .prepare('SELECT id, order_index, title, content FROM subtopics WHERE topic_id = ? ORDER BY order_index ASC')
      .all(topic.id);
    const problems = db
      .prepare('SELECT id, title, difficulty FROM coding_problems WHERE topic_id = ? ORDER BY id ASC LIMIT 8')
      .all(topic.id) as Array<{ id: number; title: string; difficulty: string }>;

    const topicExam = db
      .prepare("SELECT id FROM exam_definitions WHERE topic_id = ? AND exam_type = 'TOPIC_EXAM'")
      .get(topic.id) as { id: number } | undefined;
    const practiceExam = db
      .prepare("SELECT id FROM exam_definitions WHERE topic_id = ? AND exam_type = 'PRACTICE_TEST'")
      .get(topic.id) as { id: number } | undefined;

    const prevTopic = db
      .prepare('SELECT slug FROM topics WHERE track_id = ? AND order_index = ?')
      .get(tr.id, topic.order_index - 1) as { slug: string } | undefined;
    const nextTopic = db
      .prepare('SELECT id, slug FROM topics WHERE track_id = ? AND order_index = ?')
      .get(tr.id, topic.order_index + 1) as { id: number; slug: string } | undefined;
    const nextTp = nextTopic
      ? (db.prepare('SELECT is_unlocked FROM topic_progress WHERE user_id = ? AND topic_id = ?').get(uid, nextTopic.id) as
          | { is_unlocked: number }
          | undefined)
      : undefined;

    const solvedRows = db
      .prepare("SELECT DISTINCT problem_id FROM coding_submissions WHERE user_id = ? AND status_description = 'Accepted'")
      .all(uid) as Array<{ problem_id: number }>;
    const solvedSet = new Set(solvedRows.map((r) => r.problem_id));

    res.json({
      track: {
        id: tr.id,
        slug: tr.slug,
        title: tr.title,
        default_language: tr.default_language,
        supported_languages: JSON.parse(tr.supported_languages_json),
      },
      topic: {
        id: topic.id,
        slug: topic.slug,
        order_index: topic.order_index,
        unit_name: topic.unit_name,
        title: topic.title,
        summary: topic.summary,
        lesson_completed: Boolean(tp.lesson_completed === 1),
        exam_passed: Boolean(tp.exam_passed === 1),
        best_score: tp.best_score,
        topic_exam_id: topicExam?.id ?? null,
        practice_test_id: practiceExam?.id ?? null,
      },
      lesson: {
        detailed_explanation: lesson.detailed_explanation,
        learning_objectives: JSON.parse(lesson.learning_objectives_json),
        syntax_concepts: JSON.parse(lesson.syntax_concepts_json),
        code_examples: JSON.parse(lesson.code_examples_json),
        real_world_examples: JSON.parse(lesson.real_world_examples_json),
        common_mistakes: JSON.parse(lesson.common_mistakes_json),
        important_notes: JSON.parse(lesson.important_notes_json),
      },
      subtopics,
      coding_problems: problems.map((p) => ({ ...p, solved: solvedSet.has(p.id) })),
      navigation: {
        prev_slug: prevTopic?.slug ?? null,
        next_slug: nextTopic?.slug ?? null,
        next_unlocked: Boolean(nextTp && nextTp.is_unlocked === 1),
      },
    });
  });

  app.post('/api/topics/:topicId/lesson-complete', requireAuth, (req: AuthedRequest, res) => {
    const topicId = Number(req.params.topicId);
    const completed = req.body?.completed !== false;
    const tp = db
      .prepare('SELECT is_unlocked FROM topic_progress WHERE user_id = ? AND topic_id = ?')
      .get(req.userId!, topicId) as { is_unlocked: number } | undefined;
    if (!tp) {
      res.status(404).json({ error: 'Topic progress record not found.' });
      return;
    }
    if (tp.is_unlocked !== 1) {
      res.status(403).json({ error: 'Topic is locked.' });
      return;
    }
    db.prepare(
      'UPDATE topic_progress SET lesson_completed = ?, lesson_completed_at = CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP ELSE NULL END WHERE user_id = ? AND topic_id = ?'
    ).run(completed ? 1 : 0, completed ? 1 : 0, req.userId!, topicId);

    res.json({ topic_id: topicId, lesson_completed: completed });
  });

  // ---------------- Coding Practice & Judge0 Compiler ----------------
  app.get('/api/coding/problems', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.userId!;
    const trackSlug = String(req.query.track || '').trim();
    const topicId = req.query.topicId ? Number(req.query.topicId) : null;
    const difficulty = String(req.query.difficulty || '').trim().toLowerCase();

    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (trackSlug) {
      const tr = db.prepare('SELECT id FROM learning_tracks WHERE slug = ?').get(trackSlug) as { id: number } | undefined;
      if (tr) {
        clauses.push('cp.track_id = ?');
        params.push(tr.id);
      }
    }
    if (topicId) {
      clauses.push('cp.topic_id = ?');
      params.push(topicId);
    }
    if (['easy', 'medium', 'hard'].includes(difficulty)) {
      clauses.push('cp.difficulty = ?');
      params.push(difficulty);
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT cp.id, cp.title, cp.difficulty, cp.topic_id, cp.marks,
                t.title AS topic_title, tr.slug AS track_slug, tr.title AS track_title, tr.supported_languages_json
         FROM coding_problems cp
         JOIN topics t ON t.id = cp.topic_id
         JOIN learning_tracks tr ON tr.id = cp.track_id
         ${whereSql}
         ORDER BY cp.topic_id ASC, cp.id ASC
         LIMIT 60`
      )
      .all(...params) as Array<{
      id: number;
      title: string;
      difficulty: string;
      topic_id: number;
      marks: number;
      topic_title: string;
      track_slug: string;
      track_title: string;
      supported_languages_json: string;
    }>;

    const solvedRows = db
      .prepare("SELECT DISTINCT problem_id FROM coding_submissions WHERE user_id = ? AND status_description = 'Accepted'")
      .all(uid) as Array<{ problem_id: number }>;
    const solvedSet = new Set(solvedRows.map((r) => r.problem_id));

    res.json({
      problems: rows.map((r) => ({
        id: r.id,
        title: r.title,
        difficulty: r.difficulty,
        topic_id: r.topic_id,
        topic_title: r.topic_title,
        track_slug: r.track_slug,
        track_title: r.track_title,
        supported_languages: JSON.parse(r.supported_languages_json),
        marks: r.marks,
        solved: solvedSet.has(r.id),
      })),
    });
  });

  app.get('/api/coding/problems/:problemId', requireAuth, (req, res) => {
    const problemId = Number(req.params.problemId);
    const row = db
      .prepare(
        `SELECT cp.*, t.title AS topic_title, tr.slug AS track_slug, tr.title AS track_title, tr.supported_languages_json
         FROM coding_problems cp
         JOIN topics t ON t.id = cp.topic_id
         JOIN learning_tracks tr ON tr.id = cp.track_id
         WHERE cp.id = ?`
      )
      .get(problemId) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Coding problem not found.' });
      return;
    }

    const visibleTcs = db
      .prepare('SELECT input_data, expected_output FROM coding_test_cases WHERE problem_id = ? AND is_visible = 1 ORDER BY order_index ASC')
      .all(problemId);

    res.json({
      problem: {
        id: row.id,
        title: row.title,
        problem_statement: row.problem_statement,
        difficulty: row.difficulty,
        input_format: row.input_format,
        output_format: row.output_format,
        constraints_text: row.constraints_text,
        sample_input: row.sample_input,
        sample_output: row.sample_output,
        explanation: row.explanation,
        requirements: row.requirements,
        starter_code: JSON.parse(String(row.starter_code_json)),
        marks: row.marks,
        track_slug: row.track_slug,
        track_title: row.track_title,
        supported_languages: JSON.parse(String(row.supported_languages_json)),
        topic_title: row.topic_title,
        visible_test_cases: visibleTcs,
      },
    });
  });

  app.post('/api/compiler/run', requireAuth, async (req, res) => {
    const language = String(req.body?.language || '').trim();
    const sourceCode = String(req.body?.sourceCode || '');
    const stdin = String(req.body?.stdin || '');
    try {
      const out = await compilerRunner(language, sourceCode, stdin);
      res.json(out);
    } catch (err) {
      if (err instanceof CompilerUnavailableError) {
        res.status(err.statusCode).json({
          error: err.message,
          details: err.details,
          configurationRequired: err.configurationRequired,
        });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid compiler request.' });
    }
  });

  app.post('/api/coding/problems/:problemId/submit', requireAuth, async (req: AuthedRequest, res) => {
    const problemId = Number(req.params.problemId);
    const prob = db.prepare('SELECT id, marks FROM coding_problems WHERE id = ?').get(problemId) as
      | { id: number; marks: number }
      | undefined;
    if (!prob) {
      res.status(404).json({ error: 'Coding problem not found.' });
      return;
    }

    const language = String(req.body?.language || '').trim();
    const sourceCode = String(req.body?.sourceCode || '');
    const examSessionId = req.body?.examSessionId ? Number(req.body.examSessionId) : null;

    const tcs = db
      .prepare('SELECT input_data, expected_output, is_visible, order_index FROM coding_test_cases WHERE problem_id = ? ORDER BY order_index ASC')
      .all(problemId) as unknown as TestCaseSpec[];

    try {
      const evalRes = await evaluateAgainstTestCases(language, sourceCode, tcs, prob.marks, compilerRunner);
      const ins = db
        .prepare(
          `INSERT INTO coding_submissions
           (user_id, problem_id, exam_session_id, language, source_code, stdout_output, stderr_output,
            status_description, passed_cases, total_cases, score_awarded, max_marks, test_results_json, execution_time, memory_kb)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.userId!,
          problemId,
          examSessionId,
          language,
          sourceCode,
          evalRes.stdout,
          evalRes.stderr,
          evalRes.status_description,
          evalRes.passed_cases,
          evalRes.total_cases,
          evalRes.score_awarded,
          prob.marks,
          JSON.stringify(evalRes.test_results),
          evalRes.time ?? null,
          evalRes.memory ?? null
        );

      res.json({ submission_id: Number(ins.lastInsertRowid), ...evalRes });
    } catch (err) {
      if (err instanceof CompilerUnavailableError) {
        res.status(err.statusCode).json({
          error: err.message,
          details: err.details,
          configurationRequired: err.configurationRequired,
        });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to evaluate code.' });
    }
  });

  app.get('/api/coding/submissions', requireAuth, (req: AuthedRequest, res) => {
    const subs = db
      .prepare(
        `SELECT cs.id, cs.problem_id, cp.title AS problem_title, cs.language, cs.status_description,
                cs.passed_cases, cs.total_cases, cs.score_awarded, cs.max_marks, cs.created_at
         FROM coding_submissions cs
         JOIN coding_problems cp ON cp.id = cs.problem_id
         WHERE cs.user_id = ?
         ORDER BY cs.created_at DESC, cs.id DESC
         LIMIT 40`
      )
      .all(req.userId!);
    res.json({ submissions: subs });
  });

  // ---------------- Examinations & Practice Tests ----------------
  app.post('/api/exams/start', requireAuth, (req: AuthedRequest, res) => {
    const examDefinitionId = Number(req.body?.examDefinitionId);
    const preferredLanguage = req.body?.preferredLanguage ? String(req.body.preferredLanguage) : undefined;
    if (!examDefinitionId) {
      res.status(400).json({ error: 'examDefinitionId is required.' });
      return;
    }

    try {
      const sessionPayload = startOrResumeExamSession(db, req.userId!, examDefinitionId, preferredLanguage);
      res.json(sessionPayload);
    } catch (err) {
      if (err instanceof ExamAccessError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      if (err instanceof QuestionPoolExhaustedError) {
        res.status(409).json({ error: err.message, poolExhausted: true });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to start examination.' });
    }
  });

  app.put('/api/exams/sessions/:sessionId/answer', requireAuth, (req: AuthedRequest, res) => {
    const sessionId = Number(req.params.sessionId);
    try {
      saveExamAnswer(db, req.userId!, sessionId, String(req.body?.questionKind || ''), Number(req.body?.questionId), {
        selectedOption: req.body?.selectedOption,
        codeSubmitted: req.body?.codeSubmitted,
        languageUsed: req.body?.languageUsed,
        markedForReview: req.body?.markedForReview,
      });
      res.json({ saved: true });
    } catch (err) {
      if (err instanceof ExamAccessError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save answer.' });
    }
  });

  app.post('/api/exams/sessions/:sessionId/submit', requireAuth, async (req: AuthedRequest, res) => {
    const sessionId = Number(req.params.sessionId);
    try {
      const result = await submitExamSession(db, req.userId!, sessionId, compilerRunner);
      res.json(result);
    } catch (err) {
      if (err instanceof ExamAccessError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      if (err instanceof CompilerUnavailableError) {
        res.status(err.statusCode).json({
          error: err.message,
          details: err.details,
          configurationRequired: err.configurationRequired,
        });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Submission error.' });
    }
  });

  app.get('/api/exams/history', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT er.*, ed.title AS exam_name, tr.title AS track_title, tr.slug AS track_slug, tp.title AS topic_title
         FROM exam_results er
         JOIN exam_definitions ed ON ed.id = er.exam_definition_id
         JOIN learning_tracks tr ON tr.id = er.track_id
         LEFT JOIN topics tp ON tp.id = er.topic_id
         WHERE er.user_id = ?
         ORDER BY er.submitted_at DESC, er.id DESC`
      )
      .all(req.userId!) as Array<Record<string, unknown>>;

    res.json({
      results: rows.map((r) => ({
        id: r.id,
        exam_name: r.exam_name,
        track_title: r.track_title,
        track_slug: r.track_slug,
        topic_or_group: r.topic_title || (r.group_number ? `Group ${r.group_number}` : 'Full Syllabus'),
        exam_type: r.exam_type,
        attempt_number: r.attempt_number,
        mcq_marks: r.mcq_marks,
        mcq_total: r.mcq_total,
        coding_marks: r.coding_marks,
        coding_total: r.coding_total,
        total_marks: r.total_marks,
        max_marks: r.max_marks,
        percentage: r.percentage,
        passed: Boolean(r.passed === 1),
        submitted_at: r.submitted_at,
      })),
    });
  });

  app.get('/api/exams/results/:resultId', requireAuth, (req: AuthedRequest, res) => {
    const resultId = Number(req.params.resultId);
    const r = db.prepare('SELECT * FROM exam_results WHERE id = ?').get(resultId) as Record<string, unknown> | undefined;
    if (!r || Number(r.user_id) !== req.userId!) {
      res.status(404).json({ error: 'Examination result not found.' });
      return;
    }

    const ed = db.prepare('SELECT title, passing_marks FROM exam_definitions WHERE id = ?').get(Number(r.exam_definition_id)) as {
      title: string;
      passing_marks: number;
    };
    const tr = db.prepare('SELECT slug, title FROM learning_tracks WHERE id = ?').get(Number(r.track_id)) as {
      slug: string;
      title: string;
    };
    const fe = db
      .prepare('SELECT certificate_code FROM final_exam_progress WHERE user_id = ? AND track_id = ?')
      .get(req.userId!, Number(r.track_id)) as { certificate_code: string | null } | undefined;
    const student = db.prepare('SELECT name FROM users WHERE id = ?').get(req.userId!) as { name: string };

    res.json({
      result: {
        id: r.id,
        exam_definition_id: r.exam_definition_id,
        exam_name: ed.title,
        track_slug: tr.slug,
        track_title: tr.title,
        topic_id: r.topic_id,
        group_number: r.group_number,
        exam_type: r.exam_type,
        attempt_number: r.attempt_number,
        mcq_marks: r.mcq_marks,
        mcq_total: r.mcq_total,
        coding_marks: r.coding_marks,
        coding_total: r.coding_total,
        total_marks: r.total_marks,
        max_marks: r.max_marks,
        passing_marks: ed.passing_marks,
        percentage: r.percentage,
        passed: Boolean(r.passed === 1),
        submitted_at: r.submitted_at,
        certificate_code: r.exam_type === 'FINAL_EXAM' && Number(r.passed) === 1 ? fe?.certificate_code ?? null : null,
        student_name: student.name,
        ...JSON.parse(String(r.summary_json || '{}')),
      },
    });
  });

  app.get('/api/mcq/practice/:topicId', requireAuth, (req: AuthedRequest, res) => {
    const topicId = Number(req.params.topicId);
    const topic = db.prepare('SELECT id, track_id, title FROM topics WHERE id = ?').get(topicId) as
      | { id: number; track_id: number; title: string }
      | undefined;
    if (!topic) {
      res.status(404).json({ error: 'Topic not found.' });
      return;
    }
    const tp = db
      .prepare('SELECT is_unlocked FROM topic_progress WHERE user_id = ? AND topic_id = ?')
      .get(req.userId!, topicId) as { is_unlocked: number } | undefined;
    if (!tp || tp.is_unlocked !== 1) {
      res.status(403).json({ error: 'This topic is locked.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const mcqs = selectUnseenMcqs(db, req.userId!, topic.track_id, [topic.id], 5);
      recordExposures(db, req.userId!, null, mcqs, []);
      db.exec('COMMIT');

      res.json({
        topic: { id: topic.id, title: topic.title },
        questions: mcqs.map((q) => ({
          id: q.id,
          difficulty: q.difficulty,
          question_text: q.question_text,
          options: { A: q.option_a, B: q.option_b, C: q.option_c, D: q.option_d },
          correct_option: q.correct_option,
          explanation: q.explanation,
        })),
      });
    } catch (err) {
      db.exec('ROLLBACK');
      if (err instanceof QuestionPoolExhaustedError) {
        res.status(409).json({ error: err.message, poolExhausted: true });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load MCQs.' });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}
