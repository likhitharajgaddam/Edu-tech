import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, CheckCircle2, ClipboardCheck, Lock, Trophy } from 'lucide-react';
import { ProgressBar, SkeletonBlock } from '../components/ui/Primitives';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { api } from '../services/api';
import { TrackSlug, TrackSyllabusPayload } from '../types';

interface AssessmentCatalogPageProps {
  mode: 'practice' | 'grand' | 'final';
}

const TRACK_SLUGS: TrackSlug[] = ['python', 'c', 'cpp', 'dsa'];

export const AssessmentCatalogPage: React.FC<AssessmentCatalogPageProps> = ({ mode }) => {
  const [syllabi, setSyllabi] = useState<TrackSyllabusPayload[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all(TRACK_SLUGS.map((slug) => api.get<TrackSyllabusPayload>(`/tracks/${slug}/syllabus`)))
      .then((res) => {
        if (active) setSyllabi(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load assessments.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const title =
    mode === 'practice'
      ? 'Practice Tests'
      : mode === 'grand'
      ? 'Grand Milestone Tests'
      : 'Final Full-Syllabus Examinations';

  const breadcrumb =
    mode === 'practice'
      ? 'Unlimited Practice Mode · Does Not Unlock Progression'
      : mode === 'grand'
      ? 'Unit Gates Every 5 Topics · 20 MCQs + 4 Coding Problems (60 Marks)'
      : 'Full-Syllabus Certification Exams · 50 MCQs + 5 Coding Problems (100 Marks)';

  return (
    <DashboardLayout title={title} breadcrumb={breadcrumb}>
      {error && (
        <div className="mb-6 cp-card border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <SkeletonBlock key={i} className="h-40" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {syllabi.map((sy) => {
            const unlockedPractice = sy.topics.filter((t) => t.is_unlocked && t.practice_test_id);
            const passedGrand = sy.grand_tests.filter((g) => g.passed).length;
            const grandPct =
              sy.grand_tests.length > 0 ? Math.round((passedGrand / sy.grand_tests.length) * 100) : 0;

            return (
              <section key={sy.track.id} className="cp-card overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#070B14]/60 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {sy.track.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Supported Languages: {sy.track.supported_languages.join(', ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-5">
                    {mode === 'grand' && sy.grand_tests.length > 0 && (
                      <div className="hidden sm:block w-36 tabular-nums">
                        <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                          <span>Passed</span>
                          <span className="font-mono font-semibold">
                            {passedGrand}/{sy.grand_tests.length}
                          </span>
                        </div>
                        <ProgressBar value={grandPct} />
                      </div>
                    )}
                    <Link
                      to={`/tracks/${sy.track.slug}`}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      Open Syllabus →
                    </Link>
                  </div>
                </div>

                {mode === 'practice' && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {unlockedPractice.length === 0 ? (
                      <div className="px-6 py-6 text-xs text-slate-500 dark:text-slate-400">
                        Unlock modules in {sy.track.title} to access topic practice tests.
                      </div>
                    ) : (
                      unlockedPractice.map((t) => (
                        <div key={t.id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                              <ClipboardCheck className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {String(t.order_index).padStart(2, '0')}. {t.title} — Practice Test
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                10 MCQs + 2 Coding Problems (30 marks) · Non-repeating pool
                              </p>
                            </div>
                          </div>
                          <Link
                            to={`/exam/practice/${t.practice_test_id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
                          >
                            <span>Start Practice Test</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {mode === 'grand' && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {sy.grand_tests.map((gt) => (
                      <div key={gt.exam_definition_id} className="px-6 py-4 flex items-center justify-between gap-4">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              gt.passed
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                                : gt.is_unlocked
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                            }`}
                          >
                            {gt.passed ? <CheckCircle2 className="w-4 h-4" /> : <Trophy className="w-4 h-4" />}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{gt.title}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              Topics {gt.topic_start_order}–{gt.topic_end_order} · 20 MCQs + 4 Coding ({gt.total_marks}{' '}
                              marks, pass &ge; {gt.passing_marks})
                              {gt.best_score > 0 ? ` · Best: ${gt.best_score}%` : ''}
                            </p>
                          </div>
                        </div>

                        {gt.is_unlocked ? (
                          <Link
                            to={`/exam/grand/${gt.exam_definition_id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
                          >
                            <span>{gt.passed ? 'Retake Grand Test' : 'Start Grand Test'}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                            <Lock className="w-3.5 h-3.5" />
                            <span>Locked</span>
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {mode === 'final' && sy.final_exam && (
                  <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          sy.final_exam.passed
                            ? 'bg-emerald-600 text-white'
                            : sy.final_exam.is_unlocked
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        <Award className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          {sy.final_exam.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          50 MCQs (1 mark each) + 5 Coding Problems (10 marks each) = {sy.final_exam.total_marks} marks ·
                          Pass &ge; {sy.final_exam.passing_marks} marks
                          {sy.final_exam.best_score > 0 ? ` · Best: ${sy.final_exam.best_score}%` : ''}
                        </p>
                        {sy.final_exam.certificate_code && (
                          <p className="mt-1.5 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            Certificate Issued: {sy.final_exam.certificate_code}
                          </p>
                        )}
                      </div>
                    </div>

                    {sy.final_exam.is_unlocked ? (
                      <Link
                        to={`/exam/final/${sy.final_exam.exam_definition_id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{sy.final_exam.passed ? 'Retake Final Exam' : 'Start Final Exam'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Pass All Grand Tests to Unlock</span>
                      </span>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
};
