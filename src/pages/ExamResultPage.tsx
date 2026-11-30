import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArcElement, Chart as ChartJS, Legend, Tooltip } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import { ArrowLeft, Award, CheckCircle2, Download, RotateCcw, XCircle } from 'lucide-react';
import { ProgressRing, SkeletonBlock } from '../components/ui/Primitives';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { api } from '../services/api';
import { ExamResultDetailPayload } from '../types';

ChartJS.register(ArcElement, Tooltip, Legend);

function examRouteSlug(examType: ExamResultDetailPayload['exam_type']): string {
  if (examType === 'TOPIC_EXAM') return 'topic';
  if (examType === 'PRACTICE_TEST') return 'practice';
  if (examType === 'GRAND_TEST') return 'grand';
  return 'final';
}

export const ExamResultPage: React.FC = () => {
  const { resultId } = useParams<{ resultId: string }>();
  const [result, setResult] = useState<ExamResultDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!resultId) return;
    let active = true;
    setLoading(true);
    api
      .get<{ result: ExamResultDetailPayload }>(`/exams/results/${resultId}`)
      .then((res) => {
        if (active) setResult(res.result);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load examination result.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [resultId]);

  const handleDownloadCertificate = () => {
    if (!result || !result.certificate_code) return;
    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>CodePath Certificate - ${result.certificate_code}</title>
  <style>
    body { font-family: Georgia, serif; background: #f8fafc; margin: 0; padding: 40px; color: #0f172a; }
    .card { max-width: 820px; margin: 0 auto; background: #ffffff; border: 8px double #4f46e5; padding: 48px; text-align: center; }
    .brand { font-family: sans-serif; font-weight: 800; letter-spacing: 0.08em; color: #4f46e5; font-size: 14px; text-transform: uppercase; }
    h1 { font-size: 36px; margin: 16px 0 8px; }
    .name { font-size: 28px; font-weight: bold; color: #1e293b; margin: 18px 0; border-bottom: 2px solid #cbd5e1; display: inline-block; padding: 4px 24px; }
    .meta { font-family: monospace; margin-top: 28px; font-size: 13px; color: #475569; }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">CodePath Verified Track Certificate</div>
    <h1>Certificate of Completion</h1>
    <p>This certifies that</p>
    <div class="name">${result.student_name}</div>
    <p>has successfully completed and passed the <strong>${result.exam_name}</strong> (${result.track_title})</p>
    <p>with a score of <strong>${result.total_marks} / ${result.max_marks} (${result.percentage}%)</strong>.</p>
    <div class="meta">Certificate ID: ${result.certificate_code} · Issued ${new Date(result.submitted_at).toLocaleDateString()}</div>
  </div>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CodePath-Certificate-${result.certificate_code}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const correctCount = result ? result.mcq_review.filter((m) => m.is_correct).length : 0;
  const incorrectCount = result ? result.mcq_review.length - correctCount : 0;
  const missedMarks = result ? Math.max(0, result.max_marks - result.total_marks) : 0;

  return (
    <DashboardLayout
      title={result ? `${result.exam_name} — Result` : 'Examination Result'}
      breadcrumb={result ? `${result.track_title} · Attempt #${result.attempt_number}` : 'Loading Result'}
      action={
        result && (
          <div className="flex items-center gap-2">
            <Link
              to={`/tracks/${result.track_slug}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Track Syllabus</span>
            </Link>
            <Link
              to={`/exam/${examRouteSlug(result.exam_type)}/${result.exam_definition_id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry with Unseen Questions</span>
            </Link>
          </div>
        )
      }
    >
      {error && (
        <div className="cp-card border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading || !result ? (
        <SkeletonBlock className="h-64" />
      ) : (
        <div className="space-y-6">
          {/* Score Overview + Circular Ring + Breakdown Doughnut */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div
              className={`lg:col-span-8 cp-card p-6 flex flex-col justify-between gap-6 ${
                result.passed
                  ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20'
                  : 'border-rose-200 dark:border-rose-900/70 bg-rose-50/40 dark:bg-rose-950/20'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="flex items-start gap-4">
                  {result.passed ? (
                    <CheckCircle2 className="w-9 h-9 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-9 h-9 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      {result.passed ? 'Examination Passed' : 'Passing Threshold Not Met'}
                    </h2>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      Total Score: {result.total_marks} / {result.max_marks} · Required: {result.passing_marks} (50%) ·{' '}
                      {new Date(result.submitted_at).toLocaleString()}
                    </p>
                    {result.unlocked && result.unlocked.length > 0 && (
                      <p className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        Unlocked: {result.unlocked.join(', ')}
                      </p>
                    )}
                  </div>
                </div>

                <ProgressRing
                  value={result.percentage}
                  size={104}
                  strokeWidth={8}
                  label={result.passed ? 'Passed' : 'Failed'}
                  tone={result.passed ? 'emerald' : 'rose'}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-200/80 dark:border-slate-800/80 tabular-nums">
                <div className="cp-card p-3">
                  <p className="text-[11px] text-slate-500">MCQ Marks</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {result.mcq_marks}/{result.mcq_total}
                  </p>
                </div>
                <div className="cp-card p-3">
                  <p className="text-[11px] text-slate-500">Coding Marks</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {result.coding_marks}/{result.coding_total}
                  </p>
                </div>
                <div className="cp-card p-3">
                  <p className="text-[11px] text-slate-500">MCQs Correct</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    {correctCount}
                  </p>
                </div>
                <div className="cp-card p-3">
                  <p className="text-[11px] text-slate-500">MCQs Incorrect</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-rose-600 dark:text-rose-400">
                    {incorrectCount}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 cp-card p-6 flex flex-col items-center justify-between">
              <div className="w-full">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">Score Distribution</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Earned vs unattained marks</p>
              </div>
              <div className="h-44 w-44 my-2">
                <Doughnut
                  data={{
                    labels: ['MCQ Earned', 'Coding Earned', 'Missed'],
                    datasets: [
                      {
                        data: [result.mcq_marks, result.coding_marks, missedMarks],
                        backgroundColor: ['#4F46E5', '#2563EB', '#E2E8F0'],
                        borderWidth: 0,
                      },
                    ],
                  }}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } },
                  }}
                />
              </div>
            </div>
          </div>

          {/* Certificate Award Banner */}
          {result.certificate_code && (
            <div className="cp-card border-indigo-200 dark:border-indigo-800 bg-gradient-to-r from-indigo-50/70 via-white to-blue-50/60 dark:from-[#0F172A] dark:via-[#0D1322] dark:to-[#111936] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Award className="w-8 h-8 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Verified Track Completion Certificate Issued
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                    Recipient: {result.student_name} · Certificate ID: {result.certificate_code}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadCertificate}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>Download Certificate</span>
              </button>
            </div>
          )}

          {/* Coding Submissions Breakdown */}
          <section className="cp-card p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Coding Problems Performance
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(result.coding_review ?? []).map((cr) => (
                <div key={cr.problem_id} className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3 tabular-nums">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{cr.title}</p>
                    <p className="text-xs text-slate-500 capitalize">
                      {cr.difficulty} · {cr.language} · Verdict: {cr.status_description}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                    {cr.passed_cases}/{cr.total_cases} Test Cases · {cr.score_awarded}/{cr.max_marks} Marks
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* MCQ Review */}
          <section className="cp-card p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              MCQ Answer &amp; Explanation Review
            </h3>
            <div className="space-y-3">
              {(result.mcq_review ?? []).map((mq, idx) => (
                <div
                  key={mq.question_id}
                  className={`rounded-xl border p-4 space-y-2 ${
                    mq.is_correct
                      ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/30 dark:bg-emerald-950/15'
                      : 'border-rose-200 dark:border-rose-900 bg-rose-50/30 dark:bg-rose-950/15'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {idx + 1}. {mq.question_text}
                    </p>
                    <span
                      className={`text-xs font-mono font-bold shrink-0 ${
                        mq.is_correct ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {mq.marks_awarded}/{mq.max_marks}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Your Answer: <strong>{mq.selected_option || 'Unanswered'}</strong> · Correct Answer:{' '}
                    <strong>{mq.correct_option}</strong> ({mq.options[mq.correct_option as 'A' | 'B' | 'C' | 'D']})
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <strong>Explanation:</strong> {mq.explanation}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </DashboardLayout>
  );
};
