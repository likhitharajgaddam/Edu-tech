import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  Play,
  Trophy,
} from 'lucide-react';
import { ProgressBar, ProgressRing, SkeletonBlock } from '../components/ui/Primitives';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { api } from '../services/api';
import { GrandTestItem, SyllabusTopicItem, TrackSyllabusPayload } from '../types';

function getTopicStatus(topic: SyllabusTopicItem): {
  label: string;
  toneClass: string;
} {
  if (topic.exam_passed) {
    return { label: 'Examination Passed', toneClass: 'text-emerald-600 dark:text-emerald-400' };
  }
  if (!topic.is_unlocked) {
    return { label: 'Locked', toneClass: 'text-slate-400 dark:text-slate-500' };
  }
  if (topic.lesson_completed) {
    return { label: 'Completed', toneClass: 'text-blue-600 dark:text-blue-400' };
  }
  if (topic.best_score > 0) {
    return { label: 'In Progress', toneClass: 'text-amber-600 dark:text-amber-400' };
  }
  return { label: 'Available', toneClass: 'text-indigo-600 dark:text-indigo-400' };
}

export const TrackSyllabusPage: React.FC = () => {
  const { trackSlug } = useParams<{ trackSlug: string }>();
  const [data, setData] = useState<TrackSyllabusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!trackSlug) return;
    let active = true;
    setLoading(true);
    setError('');
    api
      .get<TrackSyllabusPayload>(`/tracks/${trackSlug}/syllabus`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load syllabus.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [trackSlug]);

  const groups: Array<{
    groupNumber: number;
    topics: SyllabusTopicItem[];
    grandTest?: GrandTestItem;
  }> = [];

  if (data) {
    for (let i = 0; i < data.topics.length; i += 5) {
      const groupNum = Math.floor(i / 5) + 1;
      groups.push({
        groupNumber: groupNum,
        topics: data.topics.slice(i, i + 5),
        grandTest: data.grand_tests.find((g) => g.group_number === groupNum),
      });
    }
  }

  const passedTopicsCount = data ? data.topics.filter((t) => t.exam_passed).length : 0;
  const completedCount = data ? data.topics.filter((t) => t.lesson_completed || t.exam_passed).length : 0;
  const lockedCount = data ? data.topics.filter((t) => !t.is_unlocked).length : 0;
  const totalCount = data ? data.topics.length : 0;
  const pct = totalCount ? Math.round((passedTopicsCount / totalCount) * 100) : 0;

  const scoredTopics = data ? data.topics.filter((t) => t.best_score > 0) : [];
  const overallTrackScore =
    scoredTopics.length > 0
      ? Math.round((scoredTopics.reduce((acc, t) => acc + t.best_score, 0) / scoredTopics.length) * 10) / 10
      : 0;

  return (
    <DashboardLayout
      title={data ? data.track.title : 'Track Syllabus'}
      breadcrumb={data ? `Syllabus · ${totalCount} Structured Modules` : 'Loading Syllabus'}
      action={
        <Link
          to="/tracks"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Tracks</span>
        </Link>
      }
    >
      {error && (
        <div className="mb-6 cp-card border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="space-y-4">
          <SkeletonBlock className="h-36" />
          <SkeletonBlock className="h-64" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Track Header Metrics */}
          <section className="cp-card p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  Supported Languages: {data.track.supported_languages.join(', ')} · Default: {data.track.default_language}
                </p>
                <h2 className="mt-1.5 font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {data.track.title}
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {data.track.description}
                </p>

                <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 tabular-nums">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Completed Topics</p>
                    <p className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white">
                      {completedCount} / {totalCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Exams Passed</p>
                    <p className="mt-0.5 font-display text-lg font-bold text-emerald-600 dark:text-emerald-400">
                      {passedTopicsCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Locked Topics</p>
                    <p className="mt-0.5 font-display text-lg font-bold text-slate-700 dark:text-slate-300">
                      {lockedCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Overall Score</p>
                    <p className="mt-0.5 font-display text-lg font-bold text-indigo-600 dark:text-indigo-400">
                      {overallTrackScore}%
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-5 shrink-0">
                <ProgressRing value={pct} size={100} strokeWidth={8} label="Mastery" tone="indigo" />
              </div>
            </div>
          </section>

          {/* 5-Topic Milestone Units */}
          {groups.map((group) => {
            const groupPassed = group.topics.filter((t) => t.exam_passed).length;
            const groupPct = group.topics.length ? Math.round((groupPassed / group.topics.length) * 100) : 0;

            return (
              <section key={group.groupNumber} className="cp-card overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#090F1D] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      Unit {group.groupNumber} · Topics {group.topics[0]?.order_index}–
                      {group.topics[group.topics.length - 1]?.order_index}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Pass each topic exam (&ge; 15/30 marks) sequentially, then clear Grand Test {group.groupNumber}.
                    </p>
                  </div>
                  <div className="w-40 shrink-0 tabular-nums">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      <span>Unit Progress</span>
                      <span className="font-mono font-semibold">
                        {groupPassed}/{group.topics.length}
                      </span>
                    </div>
                    <ProgressBar value={groupPct} />
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {group.topics.map((topic) => {
                    const status = getTopicStatus(topic);
                    return (
                      <div
                        key={topic.id}
                        className={`p-5 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                          topic.is_unlocked
                            ? 'hover:bg-slate-50/70 dark:hover:bg-slate-800/25'
                            : 'opacity-70 bg-slate-50/40 dark:bg-[#090D18]'
                        }`}
                      >
                        <div className="flex items-start gap-4 min-w-0">
                          <div
                            className={`mt-0.5 w-9 h-9 rounded-lg flex items-center justify-center shrink-0 font-mono text-xs font-bold border ${
                              topic.exam_passed
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                                : topic.is_unlocked
                                ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-400'
                                : 'bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-400'
                            }`}
                          >
                            {topic.exam_passed ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : topic.is_unlocked ? (
                              String(topic.order_index).padStart(2, '0')
                            ) : (
                              <Lock className="w-4 h-4" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              <span>{topic.unit_name}</span>
                              <span aria-hidden="true">·</span>
                              <span className={`font-semibold inline-flex items-center gap-1 ${status.toneClass}`}>
                                {topic.best_score > 0 && !topic.exam_passed && <Clock className="w-3 h-3" />}
                                {status.label}
                              </span>
                              {topic.best_score > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-300">
                                    Best Score: {topic.best_score}%
                                  </span>
                                </>
                              )}
                            </div>

                            <h4 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
                              {topic.order_index}. {topic.title}
                            </h4>
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                              {topic.summary}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {topic.is_unlocked ? (
                            <>
                              <Link
                                to={`/tracks/${data.track.slug}/topics/${topic.slug}`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                              >
                                <BookOpen className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                <span>Open Lesson</span>
                              </Link>
                              {topic.practice_test_id && (
                                <Link
                                  to={`/exam/practice/${topic.practice_test_id}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                                >
                                  <ClipboardCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                  <span>Practice</span>
                                </Link>
                              )}
                              {topic.topic_exam_id && (
                                <Link
                                  to={`/exam/topic/${topic.topic_exam_id}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                  <span>{topic.exam_passed ? 'Retake Exam' : 'Topic Exam'}</span>
                                </Link>
                              )}
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 dark:text-slate-500">
                              <Lock className="w-3.5 h-3.5" />
                              <span>Locked until prerequisite passed</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Grand Test Gate */}
                {group.grandTest && (
                  <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-indigo-50/40 dark:bg-indigo-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-0.5 w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                          group.grandTest.passed
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                            : group.grandTest.is_unlocked
                            ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-400'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        <Trophy className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          {group.grandTest.title}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          Topics {group.grandTest.topic_start_order}–{group.grandTest.topic_end_order} · 20 MCQs + 4 Coding
                          Problems ({group.grandTest.total_marks} marks, pass &ge; {group.grandTest.passing_marks})
                          {group.grandTest.best_score > 0 ? ` · Best: ${group.grandTest.best_score}%` : ''}
                        </p>
                      </div>
                    </div>

                    {group.grandTest.is_unlocked ? (
                      <Link
                        to={`/exam/grand/${group.grandTest.exam_definition_id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{group.grandTest.passed ? 'Retake Grand Test' : 'Start Grand Test'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Pass Unit Topics to Unlock</span>
                      </span>
                    )}
                  </div>
                )}
              </section>
            );
          })}

          {/* Final Track Examination Card */}
          {data.final_exam && (
            <section className="cp-card p-6 bg-gradient-to-br from-indigo-50/70 via-white to-blue-50/40 dark:from-[#0F172A] dark:via-[#0D1322] dark:to-[#111936] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {data.final_exam.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    Full-Syllabus Assessment · 50 MCQs + 5 Coding Problems ({data.final_exam.total_marks} marks, pass &ge;{' '}
                    {data.final_exam.passing_marks}). Passing issues an official verified track certificate.
                  </p>
                  {data.final_exam.certificate_code && (
                    <p className="mt-1.5 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      Verified Certificate Issued: {data.final_exam.certificate_code}
                    </p>
                  )}
                </div>
              </div>

              {data.final_exam.is_unlocked ? (
                <Link
                  to={`/exam/final/${data.final_exam.exam_definition_id}`}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{data.final_exam.passed ? 'Retake Final Exam' : 'Take Final Exam'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Pass All Grand Tests to Unlock</span>
                </span>
              )}
            </section>
          )}
        </div>
      )}
    </DashboardLayout>
  );
};
