import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';

export class QuestionPoolExhaustedError extends Error {}

export interface McqRow {
  id: number;
  track_id: number;
  topic_id: number;
  difficulty: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: string;
  explanation: string;
  concept_tag: string;
  marks: number;
  content_fingerprint: string;
}

export interface CodingProblemRow {
  id: number;
  track_id: number;
  topic_id: number;
  title: string;
  problem_statement: string;
  difficulty: string;
  input_format: string;
  output_format: string;
  constraints_text: string;
  sample_input: string;
  sample_output: string;
  explanation: string;
  requirements: string;
  starter_code_json: string;
  marks: number;
  content_fingerprint: string;
}

function fingerprint(text: string): string {
  return crypto.createHash('sha256').update(text.toLowerCase().replace(/\s+/g, ' ').trim()).digest('hex');
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getExposedSets(db: DatabaseSync, userId: number, kind: 'mcq' | 'coding') {
  const rows = db
    .prepare('SELECT question_id, content_fingerprint FROM question_exposure_history WHERE user_id = ? AND question_kind = ?')
    .all(userId, kind) as Array<{ question_id: number; content_fingerprint: string }>;
  return {
    ids: new Set(rows.map((r) => r.question_id)),
    fps: new Set(rows.map((r) => r.content_fingerprint)),
  };
}

function generateUniqueMcqVariant(
  db: DatabaseSync,
  trackId: number,
  trackTitle: string,
  trackSlug: string,
  topicId: number,
  topicTitle: string,
  seenFps: Set<string>,
  seqHint: number
): McqRow | null {
  const stems = [
    {
      q: `[Dynamic Practice #${seqHint}] In ${trackTitle} (${topicTitle}), which verification step catches off-by-one defects before submission?`,
      a: 'Testing minimum, single-element, and maximum boundary inputs explicitly',
      b: 'Assuming all test inputs have fixed length 5',
      c: 'Skipping output formatting checks',
      d: 'Removing base-case checks for speed',
      corr: 'A',
      expl: 'Explicit boundary testing prevents hidden test failures caused by off-by-one indexing.',
    },
    {
      q: `[Dynamic Practice #${seqHint}] Why does automated grading compare trimmed stdout against hidden test cases in ${topicTitle}?`,
      a: 'Because Judge0 ignores inputs',
      b: 'To verify your code solves general inputs rather than sample fixtures',
      c: 'To award full marks purely for compiling',
      d: 'To expose hidden answers before grading',
      corr: 'B',
      expl: 'Hidden test cases confirm that code generalizes beyond visible sample inputs.',
    },
    {
      q: `[Dynamic Practice #${seqHint}] What matters most when scaling ${topicTitle} solutions from N=10 to N=100,000?`,
      a: 'Printing extra debug banners',
      b: 'Ignoring memory limits completely',
      c: 'Analyzing asymptotic time and auxiliary space complexity (Big-O)',
      d: 'Hardcoding fixed-size loops of length 10',
      corr: 'C',
      expl: 'Asymptotic complexity determines whether a solution finishes within time limits at scale.',
    },
  ];

  for (const s of stems) {
    const fp = fingerprint(`variant::${trackSlug}::${topicId}::${seqHint}::${s.q}`);
    if (seenFps.has(fp)) continue;
    const exists = db.prepare('SELECT id FROM mcq_questions WHERE content_fingerprint = ?').get(fp);
    if (exists) continue;
    const res = db
      .prepare(
        `INSERT INTO mcq_questions
         (track_id, topic_id, difficulty, question_text, option_a, option_b, option_c, option_d,
          correct_option, explanation, concept_tag, marks, content_fingerprint)
         VALUES (?, ?, 'medium', ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(trackId, topicId, s.q, s.a, s.b, s.c, s.d, s.corr, s.expl, topicTitle, fp);
    return db.prepare('SELECT * FROM mcq_questions WHERE id = ?').get(Number(res.lastInsertRowid)) as unknown as McqRow;
  }
  return null;
}

function generateUniqueCodingVariant(
  db: DatabaseSync,
  trackId: number,
  trackSlug: string,
  supportedLangs: string[],
  topicId: number,
  topicTitle: string,
  difficulty: string,
  seenFps: Set<string>,
  seqHint: number
): CodingProblemRow | null {
  const kVal = (seqHint % 7) + 2;
  const title = `Filtered Multiples Sum (Step ${kVal}) — ${topicTitle} #${seqHint}`;
  const statement = `Given N and an array of N integers, compute the sum of all elements divisible by ${kVal}.`;
  const fp = fingerprint(`coding-variant::${trackSlug}::${topicId}::${seqHint}::${title}::${statement}`);
  if (seenFps.has(fp)) return null;
  if (db.prepare('SELECT id FROM coding_problems WHERE content_fingerprint = ?').get(fp)) return null;

  const starter: Record<string, string> = {};
  for (const lang of supportedLangs) {
    if (lang === 'Python') {
      starter[lang] = `# ${title}\nimport sys\ndata = list(map(int, sys.stdin.read().split()))\n`;
    } else if (lang === 'C') {
      starter[lang] = `#include <stdio.h>\n/* ${title} */\nint main(void) { return 0; }\n`;
    } else {
      starter[lang] = `#include <iostream>\nusing namespace std;\n// ${title}\nint main() { return 0; }\n`;
    }
  }

  const inputs = [
    `5\n${kVal} ${kVal + 1} ${kVal * 2} ${kVal + 3} ${kVal * 3}`,
    `3\n1 1 1`,
    `4\n0 ${kVal} -${kVal} 7`,
    `5\n${kVal * 10} ${kVal * 4} 3 5 ${kVal * 5}`,
    `2\n-${kVal * 2} ${kVal}`,
  ];
  const calc = (inp: string) =>
    String(
      inp
        .trim()
        .split(/\s+/)
        .slice(1)
        .map(Number)
        .filter((x) => x % kVal === 0)
        .reduce((a, b) => a + b, 0)
    );

  const tcases = inputs.map((inp, idx) => ({
    input_data: inp,
    expected_output: calc(inp),
    is_visible: idx < 2 ? 1 : 0,
    order_index: idx + 1,
  }));

  const pRes = db
    .prepare(
      `INSERT INTO coding_problems
       (track_id, topic_id, title, problem_statement, difficulty, input_format, output_format,
        constraints_text, sample_input, sample_output, explanation, requirements, starter_code_json,
        marks, content_fingerprint)
       VALUES (?, ?, ?, ?, ?, 'First line: N. Second line: N integers.', ?, '1 <= N <= 10^5', ?, ?, ?, 'Handle negative multiples cleanly.', ?, 10, ?)`
    )
    .run(
      trackId,
      topicId,
      title,
      statement,
      difficulty,
      `Print sum of integers divisible by ${kVal}.`,
      tcases[0].input_data,
      tcases[0].expected_output,
      `Sum elements where x % ${kVal} == 0.`,
      JSON.stringify(starter),
      fp
    );
  const probId = Number(pRes.lastInsertRowid);
  const insTc = db.prepare(
    'INSERT INTO coding_test_cases (problem_id, input_data, expected_output, is_visible, order_index) VALUES (?, ?, ?, ?, ?)'
  );
  for (const tc of tcases) {
    insTc.run(probId, tc.input_data, tc.expected_output, tc.is_visible, tc.order_index);
  }
  return db.prepare('SELECT * FROM coding_problems WHERE id = ?').get(probId) as unknown as CodingProblemRow;
}

export function selectUnseenMcqs(
  db: DatabaseSync,
  userId: number,
  trackId: number,
  topicIds: number[],
  count: number
): McqRow[] {
  const { ids: exposedIds, fps: exposedFps } = getExposedSets(db, userId, 'mcq');
  const placeholders = topicIds.map(() => '?').join(',');
  const candidates = db
    .prepare(`SELECT * FROM mcq_questions WHERE track_id = ? AND topic_id IN (${placeholders})`)
    .all(trackId, ...topicIds) as unknown as McqRow[];

  const unseen = shuffleInPlace(
    candidates.filter((q) => !exposedIds.has(q.id) && !exposedFps.has(q.content_fingerprint))
  );
  const selected: McqRow[] = [];
  const seenBatch = new Set(exposedFps);

  if (topicIds.length > 1) {
    const byTopic = new Map<number, McqRow[]>();
    for (const tid of topicIds) byTopic.set(tid, []);
    for (const q of unseen) byTopic.get(q.topic_id)?.push(q);
    while (selected.length < count) {
      let added = false;
      for (const tid of topicIds) {
        if (selected.length >= count) break;
        const bucket = byTopic.get(tid) || [];
        while (bucket.length) {
          const cand = bucket.pop()!;
          if (!seenBatch.has(cand.content_fingerprint)) {
            selected.push(cand);
            seenBatch.add(cand.content_fingerprint);
            added = true;
            break;
          }
        }
      }
      if (!added) break;
    }
  } else {
    for (const q of unseen) {
      if (selected.length >= count) break;
      if (!seenBatch.has(q.content_fingerprint)) {
        selected.push(q);
        seenBatch.add(q.content_fingerprint);
      }
    }
  }

  if (selected.length < count) {
    const tr = db.prepare('SELECT id, slug, title FROM learning_tracks WHERE id = ?').get(trackId) as {
      id: number;
      slug: string;
      title: string;
    };
    const top = db.prepare('SELECT id, title FROM topics WHERE id = ?').get(topicIds[0]) as { id: number; title: string };
    let seq = exposedIds.size + 1;
    let tries = 0;
    while (selected.length < count && tries < 50) {
      tries++;
      seq++;
      const gen = generateUniqueMcqVariant(db, tr.id, tr.title, tr.slug, top.id, top.title, seenBatch, seq);
      if (gen) {
        selected.push(gen);
        seenBatch.add(gen.content_fingerprint);
      }
    }
  }

  if (selected.length < count) {
    throw new QuestionPoolExhaustedError(
      'New unique questions are being prepared for your account because all available questions have been exposed.'
    );
  }
  return selected;
}

export function selectUnseenCodingProblems(
  db: DatabaseSync,
  userId: number,
  trackId: number,
  topicIds: number[],
  difficultyPlan: string[]
): CodingProblemRow[] {
  const { ids: exposedIds, fps: exposedFps } = getExposedSets(db, userId, 'coding');
  const placeholders = topicIds.map(() => '?').join(',');
  const candidates = db
    .prepare(`SELECT * FROM coding_problems WHERE track_id = ? AND topic_id IN (${placeholders})`)
    .all(trackId, ...topicIds) as unknown as CodingProblemRow[];

  const unseen = shuffleInPlace(
    candidates.filter((p) => !exposedIds.has(p.id) && !exposedFps.has(p.content_fingerprint))
  );
  const selected: CodingProblemRow[] = [];
  const usedIds = new Set(exposedIds);
  const seenBatch = new Set(exposedFps);

  const tr = db
    .prepare('SELECT id, slug, supported_languages_json FROM learning_tracks WHERE id = ?')
    .get(trackId) as { id: number; slug: string; supported_languages_json: string };
  const supportedLangs = JSON.parse(tr.supported_languages_json) as string[];

  for (let idx = 0; idx < difficultyPlan.length; idx++) {
    const targetDiff = difficultyPlan[idx];
    let chosen = unseen.find(
      (p) => !usedIds.has(p.id) && !seenBatch.has(p.content_fingerprint) && p.difficulty === targetDiff
    );
    if (!chosen) {
      chosen = unseen.find((p) => !usedIds.has(p.id) && !seenBatch.has(p.content_fingerprint));
    }
    if (!chosen) {
      const topId = topicIds[idx % topicIds.length];
      const top = db.prepare('SELECT id, title FROM topics WHERE id = ?').get(topId) as { id: number; title: string };
      chosen =
        generateUniqueCodingVariant(
          db,
          tr.id,
          tr.slug,
          supportedLangs,
          top.id,
          top.title,
          targetDiff,
          seenBatch,
          exposedIds.size + idx + 1
        ) || undefined;
    }
    if (!chosen) {
      throw new QuestionPoolExhaustedError(
        'New unique coding challenges are being prepared for your account. No previously seen problems will be repeated.'
      );
    }
    selected.push(chosen);
    usedIds.add(chosen.id);
    seenBatch.add(chosen.content_fingerprint);
  }

  return selected;
}

export function recordExposures(
  db: DatabaseSync,
  userId: number,
  examSessionId: number | null,
  mcqs: McqRow[],
  problems: CodingProblemRow[]
): void {
  const ins = db.prepare(
    `INSERT INTO question_exposure_history
     (user_id, question_kind, question_id, content_fingerprint, exam_session_id)
     VALUES (?, ?, ?, ?, ?)`
  );
  for (const q of mcqs) ins.run(userId, 'mcq', q.id, q.content_fingerprint, examSessionId);
  for (const p of problems) ins.run(userId, 'coding', p.id, p.content_fingerprint, examSessionId);
}
