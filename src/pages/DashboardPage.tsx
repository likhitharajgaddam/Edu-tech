import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  Compass,
  Flame,
  Lock,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import { ProgressBar, ProgressRing, SkeletonBlock } from '../components/ui/Primitives';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { api } from '../services/api';
import { DashboardPayload } from '../types';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export const DashboardPage: React.FC = () => {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get<DashboardPayload>('/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    []
  );

  // Real weekly activity grouped across the last 7 days from actual exam_results timestamps
  const weeklyActivity = useMemo(() => {
    const days: Array<{ key: string; label: string; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      days.push({
        key: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString(undefined, { weekday: 'short' }),
        count: 0,
      });
    }
    if (data?.recent_results) {
      const map = new Map(days.map((d) => [d.key, d]));
      for (const r of data.recent_results) {
        const dayKey = r.submitted_at.slice(0, 10);
        const bucket = map.get(dayKey);
        if (bucket) bucket.count += 1;
      }
    }
    return days;
  }, [data]);

  // Real notifications derived directly from student DB state
  const notifications = useMemo(() => {
    if (!data) return [];
    const items: Array<{ id: string; title: string; detail: string; to: string }> = [];
    if (data.upcoming_topic) {
      items.push({
        id: 'upcoming',
        title: `Next module unlocked: ${data.upcoming_topic.title}`,
        detail: `${data.upcoming_topic.track_title} · Module ${data.upcoming_topic.order_index}`,
        to: `/tracks/${data.upcoming_topic.track_slug}/topics/${data.upcoming_topic.slug}`,
      });
    }
    if (data.recent_results[0]) {
      const latest = data.recent_results[0];
      items.push({
        id: 'latest-exam',
        title: `${latest.passed ? 'Passed' : 'Review needed'}: ${latest.exam_name}`,
        detail: `Score ${latest.total_marks}/${latest.max_marks} (${latest.percentage}%)`,
        to: `/exam-results/${latest.id}`,
      });
    }
    if (data.recommendations[0]) {
      items.push({
        id: 'rec',
        title: data.recommendations[0].title,
        detail: data.recommendations[0].reason,
        to: data.recommendations[0].action_url,
      });
    }
    return items;
  }, [data]);

  const overallCompletionPct =
    data && data.stats.total_topics > 0
      ? Math.round((data.stats.topics_completed / data.stats.total_topics) * 100)
      : 0;

  return (
    <DashboardLayout
      title="Overview"
      breadcrumb={`Student Workspace · ${todayFormatted}`}
      action={
        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Toggle learning notifications"
          >
            <Bell className="w-4 h-4" />
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-12 z-40 w-80 cp-card p-4 shadow-xl space-y-3 cp-page-enter">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-900 dark:text-white">Learning Updates</p>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  Close
                </button>
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-500">No updates yet. Start Topic 1 to begin tracking.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {notifications.map((n) => (
                    <Link
                      key={n.id}
                      to={n.to}
                      onClick={() => setNotifOpen(false)}
                      className="block py-2.5 first:pt-0 last:pb-0 hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{n.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{n.detail}</p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          <Link
            to="/tracks"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Browse Tracks</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      }
    >
      {error && (
        <div className="mb-6 cp-card border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="space-y-6">
          <SkeletonBlock className="h-24" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <SkeletonBlock key={i} className="h-28" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <SkeletonBlock className="lg:col-span-5 h-64" />
            <SkeletonBlock className="lg:col-span-7 h-64" />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top Personalized Welcome & Profile Strip */}
          <section className="cp-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{todayFormatted}</p>
              <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                Welcome back, {data.profile.name}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {data.profile.email} · Enrolled Tracks:{' '}
                {data.profile.selected_tracks.map((t) => t.toUpperCase()).join(', ')} · Member since{' '}
                {new Date(data.profile.created_at).toLocaleDateString()}
              </p>
            </div>

            <div className="flex items-center gap-6 shrink-0 tabular-nums">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Flame className="w-4 h-4 text-amber-500" />
                <span>{data.stats.streak_days} Day Streak</span>
              </div>
              <div className="pl-5 border-l border-slate-200 dark:border-slate-800 text-right">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Highest Exam</p>
                <p className="font-display text-lg font-bold text-indigo-600 dark:text-indigo-400">
                  {data.stats.highest_exam_score}%
                </p>
              </div>
            </div>
          </section>

          {/* 6 Crisp KPI Statistic Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 tabular-nums">
            <div className="cp-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Overall Progress</span>
                <TrendingUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {overallCompletionPct}%
                </p>
                <ProgressBar value={overallCompletionPct} className="mt-2" />
              </div>
            </div>

            <div className="cp-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Topics Completed</span>
                <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {data.stats.topics_completed}
                  <span className="text-sm font-normal text-slate-400"> / {data.stats.total_topics}</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Lock className="w-3 h-3" /> {data.stats.topics_locked} locked
                </p>
              </div>
            </div>

            <div className="cp-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Coding Solved</span>
                <Terminal className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {data.stats.coding_solved}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {data.stats.coding_attempted} total submissions
                </p>
              </div>
            </div>

            <div className="cp-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>MCQs Attempted</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {data.stats.mcqs_attempted}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {data.stats.average_mcq_score}% MCQ accuracy
                </p>
              </div>
            </div>

            <div className="cp-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Average Score</span>
                <Compass className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {data.stats.overall_percentage}%
                </p>
                <ProgressBar value={data.stats.overall_percentage} className="mt-2" />
              </div>
            </div>

            <div className="cp-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Exams Passed</span>
                <Award className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {data.stats.exam_pass_count}
                  <span className="text-sm font-normal text-slate-400"> / {data.stats.exams_attempted}</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {data.stats.exam_fail_count} retakes needed
                </p>
              </div>
            </div>
          </section>

          {/* Continue Learning + My Learning Tracks */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 cp-card p-6 flex flex-col justify-between bg-gradient-to-br from-indigo-50/60 via-white to-blue-50/40 dark:from-[#0F172A] dark:via-[#0D1322] dark:to-[#111936]">
              <div>
                <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">Continue Learning</p>
                {data.upcoming_topic ? (
                  <>
                    <h3 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">
                      {String(data.upcoming_topic.order_index).padStart(2, '0')}. {data.upcoming_topic.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                      {data.upcoming_topic.track_title} · Next unlocked module ready for study and examination
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">
                      All Unlocked Modules Completed
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                      Open Grand Tests or Coding Practice to sharpen mastery across tracks.
                    </p>
                  </>
                )}
              </div>

              <div className="mt-6 flex flex-wrap gap-2.5">
                {data.upcoming_topic && (
                  <Link
                    to={`/tracks/${data.upcoming_topic.track_slug}/topics/${data.upcoming_topic.slug}`}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
                  >
                    <span>Resume Lesson</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
                <Link
                  to="/compiler"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  Open Compiler
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 cp-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">My Learning Tracks</h3>
                <Link to="/tracks" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                  View All →
                </Link>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.track_summaries.map((tr) => {
                  const pct = tr.total_topics ? Math.round((tr.completed_topics / tr.total_topics) * 100) : 0;
                  return (
                    <Link
                      key={tr.id}
                      to={`/tracks/${tr.slug}`}
                      className="block py-3 first:pt-0 last:pb-0 group"
                    >
                      <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                          {tr.title}
                        </span>
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {tr.completed_topics}/{tr.total_topics} passed · {tr.grand_tests_passed}/{tr.grand_tests_total}{' '}
                          Grand Tests
                        </span>
                      </div>
                      <ProgressBar value={pct} className="mt-2" />
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Weekly Learning Activity + Performance Overview */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 cp-card p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Weekly Learning Activity
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Assessments submitted over the past 7 days
                  </p>
                </div>
                <Link to="/analytics" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                  Full Analytics →
                </Link>
              </div>
              <div className="h-44">
                <Bar
                  data={{
                    labels: weeklyActivity.map((d) => d.label),
                    datasets: [
                      {
                        label: 'Assessments',
                        data: weeklyActivity.map((d) => d.count),
                        backgroundColor: '#4F46E5',
                        borderRadius: 6,
                        maxBarThickness: 32,
                      },
                    ],
                  }}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                      y: { beginAtZero: true, ticks: { stepSize: 1 } },
                      x: { grid: { display: false } },
                    },
                  }}
                />
              </div>
            </div>

            <div className="lg:col-span-5 cp-card p-6 flex flex-col justify-between gap-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Performance Overview
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Aggregate mastery across submitted exams &amp; MCQs
                  </p>
                </div>
                <ProgressRing value={data.stats.overall_percentage} size={88} strokeWidth={7} label="Avg Score" tone="indigo" />
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400">Strong Topics (&ge; 70%)</p>
                  {data.strong_topics.length === 0 ? (
                    <p className="mt-1 text-slate-500">None &ge; 70% yet.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 tabular-nums">
                      {data.strong_topics.slice(0, 3).map((t) => (
                        <li key={t.topic_id} className="truncate text-slate-700 dark:text-slate-300">
                          {t.topic_title} · {t.average_percentage}%
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <p className="font-semibold text-rose-700 dark:text-rose-400">Weak Topics (&lt; 50%)</p>
                  {data.weak_topics.length === 0 ? (
                    <p className="mt-1 text-slate-500">No weak topics.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 tabular-nums">
                      {data.weak_topics.slice(0, 3).map((t) => (
                        <li key={t.topic_id} className="truncate text-slate-700 dark:text-slate-300">
                          {t.topic_title} · {t.average_percentage}%
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Recommended Next Activity + Recent Examination Results */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 cp-card p-6">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
                Recommended Next Activity
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.recommendations.slice(0, 4).map((rec) => (
                  <Link
                    key={rec.id}
                    to={rec.action_url}
                    className="block py-3 first:pt-0 last:pb-0 group"
                  >
                    <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400">{rec.tier}</p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {rec.title}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{rec.reason}</p>
                  </Link>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 cp-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Recent Examination Results
                </h3>
                <Link to="/exam-history" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
                  Full History →
                </Link>
              </div>

              {data.recent_results.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No examinations submitted yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Complete Topic 1 in any track and submit your first assessment to see results here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2 pr-3 font-medium">Examination</th>
                        <th className="py-2 pr-3 font-medium">Type</th>
                        <th className="py-2 pr-3 text-right font-medium">Score</th>
                        <th className="py-2 text-right font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {data.recent_results.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-2.5 pr-3">
                            <Link
                              to={`/exam-results/${r.id}`}
                              className="font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400"
                            >
                              {r.exam_name}
                            </Link>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {r.track_title} · Attempt #{r.attempt_number}
                            </p>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-400">{r.exam_type}</td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {r.total_marks}/{r.max_marks} ({r.percentage}%)
                          </td>
                          <td
                            className={`py-2.5 text-right font-semibold ${
                              r.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {r.passed ? 'Passed' : 'Failed'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </DashboardLayout>
  );
};
