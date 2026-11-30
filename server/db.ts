import { execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const iterations = 260000;
  const dk = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256').toString('hex');
  return `pbkdf2_sha256$${iterations}$${salt}$${dk}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = (storedHash || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  const salt = parts[2];
  const expectedHex = parts[3];
  const derived = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function openCodePathDb(dbPathInput?: string): DatabaseSync {
  const target = dbPathInput || process.env.DATABASE_PATH || 'data/codepath.db';
  const fullPath = path.resolve(process.cwd(), target);

  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    const seederScript = path.resolve(process.cwd(), 'backend/seed_db.py');
    execFileSync('python3', [seederScript], {
      env: { ...process.env, DATABASE_PATH: fullPath },
      stdio: 'pipe',
    });
  }

  const db = new DatabaseSync(fullPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM learning_tracks').get() as { cnt: number };
  if (countRow.cnt === 0) {
    db.close();
    const seederScript = path.resolve(process.cwd(), 'backend/seed_db.py');
    execFileSync('python3', [seederScript], {
      env: { ...process.env, DATABASE_PATH: fullPath },
      stdio: 'pipe',
    });
    const reopened = new DatabaseSync(fullPath);
    reopened.exec('PRAGMA foreign_keys = ON;');
    reopened.exec('PRAGMA journal_mode = WAL;');
    return reopened;
  }

  return db;
}

export function initStudentProgression(db: DatabaseSync, userId: number): void {
  const tracks = db.prepare('SELECT id FROM learning_tracks ORDER BY order_index ASC').all() as Array<{ id: number }>;
  const insertTp = db.prepare(
    `INSERT OR IGNORE INTO topic_progress
     (user_id, track_id, topic_id, lesson_completed, is_unlocked, exam_passed, best_score)
     VALUES (?, ?, ?, 0, ?, 0, 0.0)`
  );
  const insertGp = db.prepare(
    `INSERT OR IGNORE INTO grand_test_progress
     (user_id, track_id, group_number, exam_definition_id, is_unlocked, passed, best_score)
     VALUES (?, ?, ?, ?, 0, 0, 0.0)`
  );
  const insertFp = db.prepare(
    `INSERT OR IGNORE INTO final_exam_progress
     (user_id, track_id, exam_definition_id, is_unlocked, passed, best_score)
     VALUES (?, ?, ?, 0, 0, 0.0)`
  );

  for (const tr of tracks) {
    const topics = db
      .prepare('SELECT id, order_index FROM topics WHERE track_id = ? ORDER BY order_index ASC')
      .all(tr.id) as Array<{ id: number; order_index: number }>;
    for (const t of topics) {
      insertTp.run(userId, tr.id, t.id, t.order_index === 1 ? 1 : 0);
    }

    const gdefs = db
      .prepare(
        "SELECT id, group_number FROM exam_definitions WHERE track_id = ? AND exam_type = 'GRAND_TEST' ORDER BY group_number ASC"
      )
      .all(tr.id) as Array<{ id: number; group_number: number }>;
    for (const gd of gdefs) {
      insertGp.run(userId, tr.id, gd.group_number, gd.id);
    }

    const fdef = db
      .prepare("SELECT id FROM exam_definitions WHERE track_id = ? AND exam_type = 'FINAL_EXAM' LIMIT 1")
      .get(tr.id) as { id: number } | undefined;
    if (fdef) {
      insertFp.run(userId, tr.id, fdef.id);
    }
  }
}
