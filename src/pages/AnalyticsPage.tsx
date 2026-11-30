import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  Terminal,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { ProgressBar, ProgressRing, SkeletonBlock } from '../components/ui/Primitives';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { api } from '../services/api';
import { CodingSubmissionHistoryItem, DashboardPayload } from '../types';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Tooltip, Legend, Filler);

export const AnalyticsPage: React.FC = () => {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [submissions, setSubmissions] = useState<CodingSubmissionHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get<DashboardPayload>('/analytics'),
      api.get<{ submissions: CodingSubmissionHistoryItem[] }>('/coding/submissions').catch(() => ({ submissions: [] })),
    ])
      .then(([analyticsRes, subRes]) => {
        if (!active) return;
        setData(analyticsRes);
        setSubmissions(subRes.submissions || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const overallCompletionPct = useMemo(() => {
    if (!data || !data.stats.total_topics) return 0;
    return Math.round((data.stats.topics_completed / data.stats.total_topics) * 100);
  }, [data]);

  const codingAccuracyPct = useMemo(() => {
    if (submissions.length === 0) return null;
    const accepted = submissions.filter((s) => s.status_description === 'Accepted').length;
    return Math.round((accepted / submissions.length) * 100);
  }, [submissions]);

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
    const map = new Map(days.map((d) => [d.key, d]));
    for (const p of data?.score_progression || []) {
      const bucket = map.get(p.submitted_at.slice(0, 10));
      if (bucket) bucket.count += 1;
    }
    for (const s of submissions) {
      const bucket = map.get(s.created_at.slice(0, 10));
      if (bucket) bucket.count += 1;
    }
    return days;
  }, [data, submissions]);

  const scoreChart = data?.score_progression
    ? {
        labels: data.score_progression.map((p) => p.label),
        datasets: [
          {
            label: 'Exam Percentage (%)',
            data: data.score_progression.map((p) => p.percentage),
            borderColor: '#4F46E5',
            backgroundColor: 'rgba(79, 70, 229, 0.12)',
            pointBackgroundColor: '#4F46E5',
            pointBorderWidth: 0,
            pointRadius: 3.5,
            fill: true,
            tension: 0.32,
          },
        ],
      }
    : null;

  const trackChart = data
    ? {
        labels: data.track_summaries.map((t) => t.title),
        datasets: [
          {
            label: 'Completed Topics',
            data: data.track_summaries.map((t) => t.completed_topics),
            backgroundColor: '#4F46E5',
            borderRadius: 6,
          },
          {
            label: 'Total Topics',
            data: data.track_summaries.map((t) => t.total_topics),
            backgroundColor: 'rgba(148, 163, 184, 0.32)',
            borderRadius: 6,
          },
        ],
      }
    : null;

  return (
    <DashboardLayout
      title="Performance Analytics & Adaptive Guidance"
      breadcrumb="Rule-Based Adaptive Learning Tiers (<50%, 50–69%, 70–84%, >=85%)"
    >
      {loading || !data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <SkeletonBlock key={i} className="h-28" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SkeletonBlock className="h-72" />
            <SkeletonBlock className="h-72" />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top Metrics & Overall Mastery Ring */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 tabular-nums">
            <div className="lg:col-span-4 cp-card p-6 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Overall Syllabus Progress</p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {data.stats.topics_completed} / {data.stats.total_topics} Topics
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Across {data.track_summaries.length} core programming tracks
                </p>
              </div>
              <ProgressRing value={overallCompletionPct} size={92} strokeWidth={8} label="Mastery" tone="indigo" />
            </div>

            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="cp-card p-5 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>MCQ Accuracy</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    {data.stats.average_mcq_score}%
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {data.stats.mcqs_attempted} questions answered
                  </p>
                </div>
              </div>

              <div className="cp-card p-5 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Coding Accuracy</span>
                  <Terminal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                  <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    {codingAccuracyPct !== null ? `${codingAccuracyPct}%` : `${data.stats.coding_solved} Solved`}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {data.stats.coding_solved} solved · {data.stats.coding_attempted} runs
                  </p>
                </div>
              </div>

              <div className="cp-card p-5 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Exam Pass Rate</span>
                  <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div>
                  <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    {data.stats.exam_pass_count}
                    <span className="text-sm font-normal text-slate-400"> / {data.stats.exams_attempted}</span>
                  </p>
                  <ProgressBar value={data.stats.overall_percentage} className="mt-2" />
                </div>
              </div>
            </div>
          </section>

          {/* Charts Row */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 cp-card p-6">
              <div className="mb-4">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Examination Score Trends
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Chronological score trajectory across submitted exams
                </p>
              </div>
              {data.score_progression && data.score_progression.length > 0 && scoreChart ? (
                <div className="h-60">
                  <Line
                    data={scoreChart}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                      scales: {
                        y: { min: 0, max: 100 },
                        x: { grid: { display: false } },
                      },
                    }}
                  />
                </div>
              ) : (
                <div className="h-60 flex items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 px-6">
                  Submit your first examination to plot your chronological score progression curve.
                </div>
              )}
            </div>

            <div className="lg:col-span-4 cp-card p-6">
              <div className="mb-4">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Track-Wise Completion
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Topics completed relative to syllabus size
                </p>
              </div>
              {trackChart && (
                <div className="h-60">
                  <Bar
                    data={trackChart}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      scales: { x: { grid: { display: false } } },
                    }}
                  />
                </div>
              )}
            </div>

            <div className="lg:col-span-3 cp-card p-6">
              <div className="mb-4">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  7-Day Activity
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Exams &amp; code submissions
                </p>
              </div>
              <div className="h-60">
                <Bar
                  data={{
                    labels: weeklyActivity.map((d) => d.label),
                    datasets: [
                      {
                        label: 'Activities',
                        data: weeklyActivity.map((d) => d.count),
                        backgroundColor: '#2563EB',
                        borderRadius: 6,
                        maxBarThickness: 28,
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
          </section>

          {/* Strong / Weak Topics & Missed Concepts */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="cp-card p-6">
              <h3 className="font-display text-sm font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Strong Topics (&ge; 70%)</span>
              </h3>
              {data.strong_topics.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  No strong topics recorded yet. Score 70% or higher on topic exams to build this list.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80 text-xs tabular-nums">
                  {data.strong_topics.map((t) => (
                    <li key={t.topic_id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{t.topic_title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{t.track_title}</p>
                      </div>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {t.average_percentage}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="cp-card p-6">
              <h3 className="font-display text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
                <XCircle className="w-4 h-4" />
                <span>Weak Topics (&lt; 50%)</span>
              </h3>
              {data.weak_topics.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  No weak topics currently flagged. Keep maintaining 50%+ across exams.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80 text-xs tabular-nums">
                  {data.weak_topics.map((t) => (
                    <li key={t.topic_id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{t.topic_title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{t.track_title}</p>
                      </div>
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-400 shrink-0">
                        {t.average_percentage}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="cp-card p-6">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Frequently Missed Concepts</span>
              </h3>
              {data.missed_concepts.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  No missed MCQ concepts recorded yet.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80 text-xs tabular-nums">
                  {data.missed_concepts.map((mc) => (
                    <li key={mc.concept} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-300 truncate">{mc.concept}</span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {mc.misses} {mc.misses === 1 ? 'miss' : 'misses'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Transparent Rule-Based Adaptive Recommendations */}
          <section className="cp-card p-6 space-y-5">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Rule-Based Adaptive Study Recommendations</span>
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Computed directly from your latest examination percentages: &lt;50% triggers lesson revision, 50–69%
                assigns Practice Tests, 70–84% suggests Medium problems, and &ge;85% advances to Hard problems &amp; the
                next module.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.recommendations.map((rec) => (
                <Link
                  key={rec.id}
                  to={rec.action_url}
                  className="cp-card-interactive p-5 flex flex-col justify-between gap-3 group"
                >
                  <div>
                    <p className="text-[11px] font-mono font-semibold text-indigo-600 dark:text-indigo-400">{rec.tier}</p>
                    <h4 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {rec.title}
                    </h4>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{rec.reason}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    <span>Open Recommended Activity</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}
    </DashboardLayout>
  );
};
