import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import { Button, SkeletonBlock } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { ApiError, api } from '../services/api';
import { McqPracticePayload, SyllabusTopicItem, TrackSlug, TrackSyllabusPayload } from '../types';

const TRACK_OPTIONS: Array<{ slug: TrackSlug; label: string }> = [
  { slug: 'python', label: 'Python Programming' },
  { slug: 'c', label: 'C Programming' },
  { slug: 'cpp', label: 'C++ Programming' },
  { slug: 'dsa', label: 'Data Structures & Algorithms (DSA)' },
];

export const McqPracticePage: React.FC = () => {
  const { pushToast } = useAuth();
  const [selectedTrack, setSelectedTrack] = useState<TrackSlug>('python');
  const [topics, setTopics] = useState<SyllabusTopicItem[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);
  const [mcqSet, setMcqSet] = useState<McqPracticePayload | null>(null);
  const [answers, setAnswers] = useState<Record<number, 'A' | 'B' | 'C' | 'D'>>({});
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [poolMessage, setPoolMessage] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get<TrackSyllabusPayload>(`/tracks/${selectedTrack}/syllabus`)
      .then((res) => {
        if (!active) return;
        const unlocked = res.topics.filter((t) => t.is_unlocked);
        setTopics(unlocked);
        const firstId = unlocked[0]?.id ?? null;
        setSelectedTopicId(firstId);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedTrack]);

  const fetchUnseenMcqs = async (topicId: number) => {
    setLoading(true);
    setPoolMessage('');
    setAnswers({});
    setChecked({});
    try {
      const res = await api.get<McqPracticePayload>(`/mcq/practice/${topicId}`);
      setMcqSet(res);
    } catch (err) {
      if (err instanceof ApiError && err.poolExhausted) {
        setPoolMessage(err.message);
        setMcqSet(null);
      } else {
        pushToast({
          type: 'error',
          title: 'Failed to load MCQs',
          message: err instanceof Error ? err.message : 'Server error',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedTopicId) {
      fetchUnseenMcqs(selectedTopicId);
    }
  }, [selectedTopicId]);

  const batchStats = useMemo(() => {
    if (!mcqSet) return { checkedCount: 0, correctCount: 0, total: 0 };
    let checkedCount = 0;
    let correctCount = 0;
    for (const q of mcqSet.questions) {
      if (checked[q.id]) {
        checkedCount += 1;
        if (answers[q.id] === q.correct_option) correctCount += 1;
      }
    }
    return { checkedCount, correctCount, total: mcqSet.questions.length };
  }, [mcqSet, checked, answers]);

  return (
    <DashboardLayout
      title="MCQ Practice"
      breadcrumb="Non-Repeating Fingerprinted Question Bank"
    >
      <div className="space-y-6">
        {/* Controls Toolbar */}
        <section className="cp-card p-5 flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
            <select
              value={selectedTrack}
              onChange={(e) => setSelectedTrack(e.target.value as TrackSlug)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              {TRACK_OPTIONS.map((tr) => (
                <option key={tr.slug} value={tr.slug}>
                  {tr.label}
                </option>
              ))}
            </select>

            <select
              value={selectedTopicId ?? ''}
              onChange={(e) => setSelectedTopicId(Number(e.target.value))}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 max-w-sm truncate focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.order_index}. {t.title}
                </option>
              ))}
            </select>

            {mcqSet && (
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                Checked: {batchStats.checkedCount}/{batchStats.total}
                {batchStats.checkedCount > 0 ? ` · Correct: ${batchStats.correctCount}` : ''}
              </span>
            )}
          </div>

          {selectedTopicId && (
            <Button
              type="button"
              variant="indigo"
              onClick={() => fetchUnseenMcqs(selectedTopicId)}
              disabled={loading}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Load Next 5 Unseen MCQs</span>
            </Button>
          )}
        </section>

        {poolMessage && (
          <div className="cp-card border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-5 text-sm text-amber-900 dark:text-amber-200">
            {poolMessage}
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <SkeletonBlock key={i} className="h-44" />
            ))}
          </div>
        ) : (
          mcqSet && (
            <div className="space-y-4">
              {mcqSet.questions.map((q, idx) => {
                const picked = answers[q.id];
                const isChecked = checked[q.id];
                const isCorrect = picked === q.correct_option;
                return (
                  <article key={q.id} className="cp-card p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 capitalize">
                          Question {idx + 1} · {q.difficulty}
                        </p>
                        <h3 className="mt-1.5 text-sm sm:text-base font-semibold text-slate-900 dark:text-white leading-snug">
                          {q.question_text}
                        </h3>
                      </div>
                      <BookOpen className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(['A', 'B', 'C', 'D'] as const).map((optKey) => {
                        const isSelected = picked === optKey;
                        let cardCls =
                          'border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-700 bg-white dark:bg-[#0B1120]';
                        if (isChecked) {
                          if (optKey === q.correct_option) {
                            cardCls = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30';
                          } else if (isSelected) {
                            cardCls = 'border-rose-500 bg-rose-50 dark:bg-rose-950/30';
                          }
                        } else if (isSelected) {
                          cardCls = 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40';
                        }

                        return (
                          <button
                            key={optKey}
                            type="button"
                            disabled={isChecked}
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optKey }))}
                            className={`text-left rounded-xl border p-3.5 text-xs transition-colors flex items-start gap-2.5 ${cardCls}`}
                          >
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-300 shrink-0">
                              {optKey}.
                            </span>
                            <span className="text-slate-800 dark:text-slate-200 leading-relaxed">
                              {q.options[optKey]}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={!picked || isChecked}
                        onClick={() => setChecked((prev) => ({ ...prev, [q.id]: true }))}
                      >
                        Check Answer
                      </Button>

                      {isChecked && (
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          {isCorrect ? (
                            <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" /> Correct Answer
                            </span>
                          ) : (
                            <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                              <XCircle className="w-4 h-4" /> Correct Answer: {q.correct_option}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {isChecked && (
                      <div className="rounded-xl bg-slate-50 dark:bg-[#070B14] border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        <strong className="text-slate-900 dark:text-white">Explanation:</strong> {q.explanation}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )
        )}
      </div>
    </DashboardLayout>
  );
};
