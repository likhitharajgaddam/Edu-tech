import { DatabaseSync } from 'node:sqlite';

function classifyTier(pct: number): string {
  if (pct < 50) return 'REVISION';
  if (pct < 70) return 'ADDITIONAL_PRACTICE';
  if (pct < 85) return 'MEDIUM_CHALLENGE';
  return 'ADVANCED_NEXT';
}

export function refreshRecommendationsForUser(db: DatabaseSync, userId: number): void {
  db.prepare('DELETE FROM recommendations WHERE user_id = ?').run(userId);

  const results = db
    .prepare('SELECT * FROM exam_results WHERE user_id = ? ORDER BY submitted_at DESC, id DESC')
    .all(userId) as Array<{
    track_id: number;
    topic_id: number | null;
    percentage: number;
  }>;

  const insertRec = db.prepare(
    `INSERT INTO recommendations (user_id, track_id, topic_id, tier, title, reason, action_url)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  const seenTopics = new Set<number>();
  for (const r of results) {
    if (r.topic_id && !seenTopics.has(r.topic_id)) {
      seenTopics.add(r.topic_id);
      const topic = db.prepare('SELECT id, slug, title FROM topics WHERE id = ?').get(r.topic_id) as {
        id: number;
        slug: string;
        title: string;
      };
      const track = db.prepare('SELECT id, slug FROM learning_tracks WHERE id = ?').get(r.track_id) as {
        id: number;
        slug: string;
      };
      const tier = classifyTier(r.percentage);
      let title = '';
      let reason = '';
      let actionUrl = '';

      if (tier === 'REVISION') {
        title = `Revise ${topic.title}`;
        reason = `Latest score on ${topic.title} is ${r.percentage}% (< 50%). Revisit lesson explanations, worked examples, and Easy coding drills before retrying.`;
        actionUrl = `/tracks/${track.slug}/topics/${topic.slug}`;
      } else if (tier === 'ADDITIONAL_PRACTICE') {
        const practiceDef = db
          .prepare("SELECT id FROM exam_definitions WHERE topic_id = ? AND exam_type = 'PRACTICE_TEST' LIMIT 1")
          .get(topic.id) as { id: number } | undefined;
        title = `Practice More on {topic.title}`.replace('{topic.title}', topic.title);
        reason = `Scored ${r.percentage}% (50%–69%) on ${topic.title}. Attempt a Practice Test and 2 more coding exercises to push above 70%.`;
        actionUrl = practiceDef ? `/exam/practice/${practiceDef.id}` : `/tracks/${track.slug}/topics/${topic.slug}`;
      } else if (tier === 'MEDIUM_CHALLENGE') {
        title = `Tackle Medium Problems in ${topic.title}`;
        reason = `Solid ${r.percentage}% (70%–84%) on ${topic.title}. Solve Medium coding challenges to sharpen edge-case mastery.`;
        actionUrl = `/coding-practice?track=${track.slug}&topicId=${topic.id}&difficulty=medium`;
      } else {
        const nextTp = db
          .prepare(
            `SELECT t.slug, t.title FROM topic_progress tp
             JOIN topics t ON t.id = tp.topic_id
             WHERE tp.user_id = ? AND tp.track_id = ? AND tp.is_unlocked = 1 AND tp.exam_passed = 0
             ORDER BY t.order_index ASC LIMIT 1`
          )
          .get(userId, track.id) as { slug: string; title: string } | undefined;
        if (nextTp) {
          title = `Advance to ${nextTp.title} & Hard Challenges`;
          reason = `Excellent ${r.percentage}% (>= 85%) on ${topic.title}! Try Hard coding problems or start ${nextTp.title}.`;
          actionUrl = `/tracks/${track.slug}/topics/${nextTp.slug}`;
        } else {
          title = `Master Hard Challenges in ${topic.title}`;
          reason = `Outstanding ${r.percentage}% (>= 85%) on ${topic.title}! Challenge yourself with Hard problems.`;
          actionUrl = `/coding-practice?track=${track.slug}&topicId=${topic.id}&difficulty=hard`;
        }
      }

      insertRec.run(userId, r.track_id, r.topic_id, tier, title, reason, actionUrl);
    }
  }

  if (seenTopics.size === 0) {
    const first = db
      .prepare(
        `SELECT tr.id AS track_id, tr.slug AS track_slug, tr.title AS track_title,
                t.id AS topic_id, t.slug AS topic_slug, t.title AS topic_title
         FROM learning_tracks tr
         JOIN topics t ON t.track_id = tr.id AND t.order_index = 1
         ORDER BY tr.order_index ASC LIMIT 1`
      )
      .get() as
      | {
          track_id: number;
          track_slug: string;
          track_title: string;
          topic_id: number;
          topic_slug: string;
          topic_title: string;
        }
      | undefined;
    if (first) {
      insertRec.run(
        userId,
        first.track_id,
        first.topic_id,
        'REVISION',
        `Start ${first.track_title}: ${first.topic_title}`,
        'Begin with your first unlocked module, read the lesson, and complete coding exercises.',
        `/tracks/${first.track_slug}/topics/${first.topic_slug}`
      );
    }
  }
}

export function getStudentAnalyticsAndDashboard(db: DatabaseSync, userId: number) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as {
    id: number;
    name: string;
    email: string;
    selected_tracks_json: string;
    streak_days: number;
    created_at: string;
  };

  const tpRows = db.prepare('SELECT * FROM topic_progress WHERE user_id = ?').all(userId) as Array<{
    track_id: number;
    topic_id: number;
    lesson_completed: number;
    is_unlocked: number;
    exam_passed: number;
    best_score: number;
  }>;

  const totalTopics = tpRows.length;
  const completedTopics = tpRows.filter((tp) => tp.lesson_completed === 1 || tp.exam_passed === 1).length;
  const lockedTopics = tpRows.filter((tp) => tp.is_unlocked === 0).length;

  const codingSubs = db
    .prepare('SELECT problem_id, status_description FROM coding_submissions WHERE user_id = ?')
    .all(userId) as Array<{ problem_id: number; status_description: string }>;
  const solvedProblemIds = new Set(
    codingSubs.filter((s) => s.status_description === 'Accepted').map((s) => s.problem_id)
  );

  const examResults = db
    .prepare('SELECT * FROM exam_results WHERE user_id = ? ORDER BY submitted_at DESC, id DESC')
    .all(userId) as Array<{
    id: number;
    exam_definition_id: number;
    track_id: number;
    topic_id: number | null;
    exam_type: string;
    attempt_number: number;
    mcq_marks: number;
    mcq_total: number;
    total_marks: number;
    max_marks: number;
    percentage: number;
    passed: number;
    summary_json: string;
    submitted_at: string;
  }>;

  const totalExams = examResults.length;
  const passCount = examResults.filter((r) => r.passed === 1).length;
  const failCount = totalExams - passCount;
  const highestScore = examResults.reduce((acc, r) => Math.max(acc, r.percentage), 0);
  const overallPct = totalExams ? Math.round((examResults.reduce((a, r) => a + r.percentage, 0) / totalExams) * 10) / 10 : 0;

  const mcqAttempted = examResults.reduce((a, r) => a + r.mcq_total, 0);
  const mcqEarned = examResults.reduce((a, r) => a + r.mcq_marks, 0);
  const avgMcqScore = mcqAttempted ? Math.round((mcqEarned / mcqAttempted) * 1000) / 10 : 0;

  const topicScores = new Map<number, number[]>();
  const missedConcepts = new Map<string, number>();

  for (const r of examResults) {
    if (r.topic_id) {
      const list = topicScores.get(r.topic_id) || [];
      list.push(r.percentage);
      topicScores.set(r.topic_id, list);
    }
    try {
      const summary = JSON.parse(r.summary_json || '{}') as {
        mcq_review?: Array<{ is_correct: boolean; concept_tag?: string }>;
      };
      for (const mq of summary.mcq_review || []) {
        if (!mq.is_correct) {
          const tag = mq.concept_tag || 'General';
          missedConcepts.set(tag, (missedConcepts.get(tag) || 0) + 1);
        }
      }
    } catch {
      // ignore malformed json
    }
  }

  const weakTopics: Array<{ topic_id: number; topic_title: string; track_title: string; average_percentage: number }> = [];
  const strongTopics: Array<{ topic_id: number; topic_title: string; track_title: string; average_percentage: number }> = [];

  for (const [tid, scores] of topicScores.entries()) {
    const avgS = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
    const info = db
      .prepare(
        'SELECT t.title AS topic_title, tr.title AS track_title FROM topics t JOIN learning_tracks tr ON tr.id = t.track_id WHERE t.id = ?'
      )
      .get(tid) as { topic_title: string; track_title: string };
    const entry = { topic_id: tid, topic_title: info.topic_title, track_title: info.track_title, average_percentage: avgS };
    if (avgS < 50) weakTopics.push(entry);
    else if (avgS >= 70) strongTopics.push(entry);
  }

  const upcomingTopic = db
    .prepare(
      `SELECT t.id AS topic_id, t.title, t.slug, t.order_index, tr.slug AS track_slug, tr.title AS track_title
       FROM topic_progress tp
       JOIN topics t ON t.id = tp.topic_id
       JOIN learning_tracks tr ON tr.id = t.track_id
       WHERE tp.user_id = ? AND tp.is_unlocked = 1 AND tp.exam_passed = 0
       ORDER BY tr.order_index ASC, t.order_index ASC
       LIMIT 1`
    )
    .get(userId) as
    | { topic_id: number; title: string; slug: string; order_index: number; track_slug: string; track_title: string }
    | undefined;

  const tracks = db.prepare('SELECT * FROM learning_tracks ORDER BY order_index ASC').all() as Array<{
    id: number;
    slug: string;
    title: string;
  }>;
  const trackSummaries = tracks.map((tr) => {
    const trTps = tpRows.filter((tp) => tp.track_id === tr.id);
    const trGt = db
      .prepare('SELECT passed FROM grand_test_progress WHERE user_id = ? AND track_id = ?')
      .all(userId, tr.id) as Array<{ passed: number }>;
    const trFe = db
      .prepare('SELECT is_unlocked, passed FROM final_exam_progress WHERE user_id = ? AND track_id = ?')
      .get(userId, tr.id) as { is_unlocked: number; passed: number } | undefined;
    return {
      id: tr.id,
      slug: tr.slug,
      title: tr.title,
      total_topics: trTps.length,
      completed_topics: trTps.filter((tp) => tp.exam_passed === 1).length,
      unlocked_topics: trTps.filter((tp) => tp.is_unlocked === 1).length,
      grand_tests_passed: trGt.filter((g) => g.passed === 1).length,
      grand_tests_total: trGt.length,
      final_exam_unlocked: Boolean(trFe && trFe.is_unlocked === 1),
      final_exam_passed: Boolean(trFe && trFe.passed === 1),
    };
  });

  let recs = db
    .prepare('SELECT id, tier, title, reason, action_url FROM recommendations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 6')
    .all(userId);
  if (recs.length === 0) {
    refreshRecommendationsForUser(db, userId);
    recs = db
      .prepare('SELECT id, tier, title, reason, action_url FROM recommendations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 6')
      .all(userId);
  }

  const recentResults = examResults.slice(0, 8).map((r) => {
    const ed = db.prepare('SELECT title FROM exam_definitions WHERE id = ?').get(r.exam_definition_id) as
      | { title: string }
      | undefined;
    const tr = db.prepare('SELECT title FROM learning_tracks WHERE id = ?').get(r.track_id) as
      | { title: string }
      | undefined;
    return {
      id: r.id,
      exam_name: ed?.title || r.exam_type,
      track_title: tr?.title || '',
      exam_type: r.exam_type,
      attempt_number: r.attempt_number,
      total_marks: r.total_marks,
      max_marks: r.max_marks,
      percentage: r.percentage,
      passed: Boolean(r.passed),
      submitted_at: r.submitted_at,
    };
  });

  return {
    profile: {
      id: user.id,
      name: user.name,
      email: user.email,
      created_at: user.created_at,
      selected_tracks: JSON.parse(user.selected_tracks_json),
      streak_days: user.streak_days,
    },
    stats: {
      total_topics: totalTopics,
      topics_completed: completedTopics,
      topics_locked: lockedTopics,
      coding_attempted: codingSubs.length,
      coding_solved: solvedProblemIds.size,
      mcqs_attempted: mcqAttempted,
      average_mcq_score: avgMcqScore,
      exams_attempted: totalExams,
      exam_pass_count: passCount,
      exam_fail_count: failCount,
      highest_exam_score: highestScore,
      overall_percentage: overallPct,
      streak_days: user.streak_days,
    },
    track_summaries: trackSummaries,
    weak_topics: weakTopics,
    strong_topics: strongTopics,
    missed_concepts: Array.from(missedConcepts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([concept, misses]) => ({ concept, misses })),
    recent_results: recentResults,
    upcoming_topic: upcomingTopic || null,
    recommendations: recs,
  };
}
