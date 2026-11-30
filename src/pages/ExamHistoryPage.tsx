import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { Award, CheckCircle2, FileText, Search, TrendingUp } from 'lucide-react';
import { ProgressBar, SkeletonBlock } from '../components/ui/Primitives';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { api } from '../services/api';
import { ExamHistoryItem } from '../types';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);

const EXAM_TYPE_LABELS: Record<string, string> = {
  TOPIC_EXAM: 'Topic Exam',
  PRACTICE_TEST: 'Practice Test',
  GRAND_TEST: 'Grand Test',
  FINAL_EXAM: 'Final Exam',
};

export const ExamHistoryPage: React.FC = () => {
  const [results, setResults] = useState<ExamHistoryItem[]>([]);
  const [trackFilter, setTrackFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'passed' | 'failed'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get<{ results: ExamHistoryItem[] }>('/exams/history')
      .then((res) => {
        if (active) setResults(res.results);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const summary = useMemo(() => {
    const total = results.length;
    const passed = results.filter((r) => r.passed).length;
    const highest = total > 0 ? Math.max(...results.map((r) => r.percentage)) : 0;
    const average = total > 0 ? Math.round(results.reduce((acc, r) => acc + r.percentage, 0) / total) : 0;
    return { total, passed, highest, average };
  }, [results]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return results.filter((r) => {
      if (trackFilter && r.track_slug !== trackFilter) return false;
      if (typeFilter && r.exam_type !== typeFilter) return false;
      if (statusFilter === 'passed' && !r.passed) return false;
      if (statusFilter === 'failed' && r.passed) return false;
      if (q && !r.exam_name.toLowerCase().includes(q) && !r.track_title.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [results, trackFilter, typeFilter, statusFilter, search]);

  const chartOrdered = useMemo(() => [...filtered].reverse(), [filtered]);
  const chartData = {
    labels: chartOrdered.map((r) => `#${r.attempt_number} ${r.exam_name.slice(0, 18)}`),
    datasets: [
      {
        label: 'Score (%)',
        data: chartOrdered.map((r) => r.percentage),
        borderColor: '#4F46E5',
        backgroundColor: 'rgba(79, 70, 229, 0.12)',
        pointBackgroundColor: '#4F46E5',
        pointBorderWidth: 0,
        pointRadius: 3.5,
        tension: 0.32,
        fill: true,
      },
    ],
  };

  return (
    <DashboardLayout
      title="Examination History"
      breadcrumb="Permanent Attempt & Score Ledger"
    >
      <div className="space-y-6">
        {/* KPI Overview Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="cp-card p-4 flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Recorded Attempts</span>
              <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">{summary.total}</p>
          </div>

          <div className="cp-card p-4 flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Examinations Passed</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {summary.passed}
              <span className="text-sm font-normal text-slate-400"> / {summary.total}</span>
            </p>
          </div>

          <div className="cp-card p-4 flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Average Score</span>
              <TrendingUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">{summary.average}%</p>
              <ProgressBar value={summary.average} className="mt-2" />
            </div>
          </div>

          <div className="cp-card p-4 flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Highest Score</span>
              <Award className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <p className="font-display text-2xl font-bold text-indigo-600 dark:text-indigo-400">{summary.highest}%</p>
          </div>
        </section>

        {/* Filter Bar */}
        <section className="cp-card p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exam or track..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          <select
            value={trackFilter}
            onChange={(e) => setTrackFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            <option value="">All Tracks</option>
            <option value="python">Python Programming</option>
            <option value="c">C Programming</option>
            <option value="cpp">C++ Programming</option>
            <option value="dsa">Data Structures &amp; Algorithms</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            <option value="">All Examination Types</option>
            <option value="TOPIC_EXAM">Topic Exam</option>
            <option value="PRACTICE_TEST">Practice Test</option>
            <option value="GRAND_TEST">Grand Test</option>
            <option value="FINAL_EXAM">Final Exam</option>
          </select>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] p-0.5 text-xs">
            {(['all', 'passed', 'failed'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1.5 rounded-md font-medium capitalize transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <span className="ml-auto text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
            {filtered.length} {filtered.length === 1 ? 'attempt' : 'attempts'}
          </span>
        </section>

        {/* Score Progression Chart */}
        {chartOrdered.length > 0 && (
          <section className="cp-card p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Score Progression Across Attempts
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Chronological trend for currently filtered examination attempts
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                Pass threshold: 50%
              </span>
            </div>
            <div className="h-60">
              <Line
                data={chartData}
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
          </section>
        )}

        {/* Ledger Table */}
        <section className="cp-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Attempt Ledger</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">Click any examination to review answers</span>
          </div>

          {loading ? (
            <div className="space-y-3">
              <SkeletonBlock className="h-12" />
              <SkeletonBlock className="h-12" />
              <SkeletonBlock className="h-12" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No matching examination attempts found
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {results.length === 0
                  ? 'Complete any module examination or practice test to build your permanent attempt ledger.'
                  : 'Try clearing or adjusting your track, type, or search filters.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Examination</th>
                    <th className="py-2.5 pr-3 font-medium">Track</th>
                    <th className="py-2.5 pr-3 font-medium">Type</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Attempt</th>
                    <th className="py-2.5 pr-3 text-right font-medium">MCQ</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Coding</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Total</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filtered.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 pr-3 font-semibold">
                        <Link
                          to={`/exam-results/${r.id}`}
                          className="text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          {r.exam_name}
                        </Link>
                      </td>
                      <td className="py-3 pr-3 text-slate-600 dark:text-slate-400">{r.track_title}</td>
                      <td className="py-3 pr-3 text-slate-600 dark:text-slate-400">
                        {EXAM_TYPE_LABELS[r.exam_type] || r.exam_type}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono text-slate-700 dark:text-slate-300">
                        #{r.attempt_number}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono text-slate-700 dark:text-slate-300">
                        {r.mcq_marks ?? 0}/{r.mcq_total ?? 0}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono text-slate-700 dark:text-slate-300">
                        {r.coding_marks ?? 0}/{r.coding_total ?? 0}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {r.total_marks}/{r.max_marks} ({r.percentage}%)
                      </td>
                      <td
                        className={`py-3 pr-3 text-right font-semibold ${
                          r.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {r.passed ? 'Passed' : 'Failed'}
                      </td>
                      <td className="py-3 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {new Date(r.submitted_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
};
