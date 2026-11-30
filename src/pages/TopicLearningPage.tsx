import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Lightbulb,
  Lock,
  Play,
  Terminal,
} from 'lucide-react';
import { CodeBlock, SkeletonBlock } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { api } from '../services/api';
import { TopicDetailPayload } from '../types';

const TOC_ITEMS = [
  { id: 'sec-subtopic', label: 'Active Subtopic' },
  { id: 'sec-explanation', label: 'Concept Explanation' },
  { id: 'sec-syntax', label: 'Syntax & Core Rules' },
  { id: 'sec-examples', label: 'Worked Code Examples' },
  { id: 'sec-notes', label: 'Mistakes & Notes' },
  { id: 'sec-practice', label: 'Topic Coding Practice' },
  { id: 'sec-exam', label: 'Topic Examination' },
];

export const TopicLearningPage: React.FC = () => {
  const { trackSlug, topicSlug } = useParams<{ trackSlug: string; topicSlug: string }>();
  const { pushToast } = useAuth();
  const [data, setData] = useState<TopicDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeSubIdx, setActiveSubIdx] = useState(0);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    if (!trackSlug || !topicSlug) return;
    let active = true;
    setLoading(true);
    setError('');
    setActiveSubIdx(0);
    api
      .get<TopicDetailPayload>(`/tracks/${trackSlug}/topics/${topicSlug}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load topic module.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [trackSlug, topicSlug]);

  const handleToggleLessonComplete = async () => {
    if (!data || toggling) return;
    setToggling(true);
    const nextState = !data.topic.lesson_completed;
    try {
      const res = await api.post<{ topic_id: number; lesson_completed: boolean }>(
        `/topics/${data.topic.id}/lesson-complete`,
        { completed: nextState }
      );
      setData({
        ...data,
        topic: { ...data.topic, lesson_completed: res.lesson_completed },
      });
      pushToast({
        type: 'success',
        title: res.lesson_completed ? 'Lesson marked completed' : 'Lesson status updated',
        message: 'Progress persisted to database.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Failed to update status',
        message: err instanceof Error ? err.message : 'Server error',
      });
    } finally {
      setToggling(false);
    }
  };

  return (
    <DashboardLayout
      title={data ? `${data.topic.order_index}. ${data.topic.title}` : 'Topic Module'}
      breadcrumb={data ? `${data.track.title} · ${data.topic.unit_name}` : 'Loading Documentation'}
      action={
        data && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleLessonComplete}
              disabled={toggling}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                data.topic.lesson_completed
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{data.topic.lesson_completed ? 'Lesson Completed' : 'Mark Completed'}</span>
            </button>

            <Link
              to={`/tracks/${data.track.slug}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Syllabus</span>
            </Link>
          </div>
        )
      }
    >
      {error && (
        <div className="cp-card border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-6 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          {trackSlug && (
            <Link
              to={`/tracks/${trackSlug}`}
              className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
            >
              Return to Syllabus
            </Link>
          )}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <SkeletonBlock className="lg:col-span-3 h-72" />
          <SkeletonBlock className="lg:col-span-9 h-96" />
        </div>
      ) : (
        data && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Topic & Subtopic Navigation */}
            <aside className="lg:col-span-3 lg:sticky lg:top-24 space-y-4">
              <div className="cp-card p-4">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                  Subtopics Navigation
                </p>
                <div className="space-y-1">
                  {data.subtopics.map((sub, idx) => (
                    <a
                      key={sub.id}
                      href="#sec-subtopic"
                      onClick={() => setActiveSubIdx(idx)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-2 border ${
                        activeSubIdx === idx
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/80'
                          : 'border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="font-mono text-[11px] opacity-75">{sub.order_index}.</span>
                      <span className="truncate">{sub.title}</span>
                    </a>
                  ))}
                </div>
              </div>

              <div className="cp-card p-4 space-y-2.5">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Learning Objectives</p>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                  {data.lesson.learning_objectives.map((obj, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{obj}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>

            {/* Center Documentation Reading Surface */}
            <article className="lg:col-span-9 xl:col-span-7 space-y-8 min-w-0">
              <header className="pb-6 border-b border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  {data.topic.unit_name} · {data.track.supported_languages.join(', ')}
                </p>
                <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                  {data.topic.order_index}. {data.topic.title}
                </h2>
                <p className="mt-3 text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-[68ch]">
                  {data.topic.summary}
                </p>
              </header>

              {/* Active Subtopic */}
              {data.subtopics[activeSubIdx] && (
                <section id="sec-subtopic" className="cp-card p-6 bg-indigo-50/35 dark:bg-[#0D1528]">
                  <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    Subtopic {data.subtopics[activeSubIdx].order_index} of {data.subtopics.length}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {data.subtopics[activeSubIdx].title}
                  </h3>
                  <p className="mt-2.5 text-[15px] text-slate-700 dark:text-slate-300 leading-[1.7] max-w-[68ch] whitespace-pre-line">
                    {data.subtopics[activeSubIdx].content}
                  </p>
                </section>
              )}

              {/* Detailed Concept Explanation */}
              <section id="sec-explanation" className="space-y-3">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Detailed Concept Explanation</span>
                </h3>
                <p className="text-[15px] text-slate-700 dark:text-slate-300 leading-[1.75] max-w-[68ch] whitespace-pre-line">
                  {data.lesson.detailed_explanation}
                </p>
              </section>

              {/* Syntax & Core Rules */}
              <section id="sec-syntax" className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Syntax &amp; Core Rules
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {data.lesson.syntax_concepts.map((sc, i) => (
                    <div
                      key={i}
                      className="cp-card p-3.5 text-xs font-mono text-slate-800 dark:text-slate-200 bg-slate-50/80 dark:bg-[#0A101E]"
                    >
                      {sc}
                    </div>
                  ))}
                </div>

                <div className="pt-2">
                  <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Real-World Engineering Applications
                  </h4>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-600 dark:text-slate-400 list-disc pl-5 max-w-[68ch]">
                    {data.lesson.real_world_examples.map((rw, i) => (
                      <li key={i}>{rw}</li>
                    ))}
                  </ul>
                </div>
              </section>

              {/* Worked Code Examples with Copy Buttons */}
              <section id="sec-examples" className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-5">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Worked Code Examples</span>
                </h3>

                {data.lesson.code_examples.map((ex, i) => (
                  <div key={i} className="space-y-2.5">
                    <CodeBlock title={ex.title} language={ex.language} code={ex.code} />
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pl-1">
                      {ex.code_explanation}
                    </p>
                  </div>
                ))}
              </section>

              {/* Mistakes & Important Notes */}
              <section id="sec-notes" className="pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="cp-card border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-5">
                  <h4 className="font-display text-sm font-bold text-amber-900 dark:text-amber-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Common Mistakes</span>
                  </h4>
                  <ul className="mt-2.5 space-y-1.5 text-xs text-amber-950/85 dark:text-amber-200/85 list-disc pl-4 leading-relaxed">
                    {data.lesson.common_mistakes.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>

                <div className="cp-card border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-5">
                  <h4 className="font-display text-sm font-bold text-indigo-900 dark:text-indigo-300 flex items-center gap-2">
                    <Lightbulb className="w-4 h-4" />
                    <span>Important Notes</span>
                  </h4>
                  <ul className="mt-2.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                    {data.lesson.important_notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              </section>

              {/* Section A: Topic Coding Practice */}
              <section id="sec-practice" className="cp-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">Section A · Hands-On Drills</p>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Topic Coding Practice
                    </h3>
                  </div>
                  <Link
                    to={`/coding-practice?track=${data.track.slug}&topicId=${data.topic.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span>Open Practice IDE</span>
                  </Link>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.coding_problems.map((prob) => (
                    <div key={prob.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {prob.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                          Difficulty: {prob.difficulty}
                          {prob.solved ? ' · Solved' : ''}
                        </p>
                      </div>
                      <Link
                        to={`/coding-practice?track=${data.track.slug}&topicId=${data.topic.id}&problemId=${prob.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                      >
                        <span>{prob.solved ? 'Review Solution' : 'Solve Problem'}</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  ))}
                </div>
              </section>

              {/* Section B: Topic Examination & Practice Test */}
              <section id="sec-exam" className="cp-card p-6 bg-gradient-to-br from-indigo-50/70 via-white to-blue-50/40 dark:from-[#0F172A] dark:via-[#0D1322] dark:to-[#111936] space-y-5">
                <div>
                  <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    Section B · Mastery Gate
                  </p>
                  <h3 className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white">
                    Topic Examination
                  </h3>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                    Formal progression exam: <strong>10 MCQs (1 mark each)</strong> +{' '}
                    <strong>2 Coding Problems (10 marks each)</strong> = <strong>30 marks</strong>. Score at least{' '}
                    <strong>15/30 (50%)</strong> to unlock the next topic. Every attempt draws unseen questions.
                  </p>
                  {data.topic.best_score > 0 && (
                    <p className="mt-2.5 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      Best Score: {data.topic.best_score}% · {data.topic.exam_passed ? 'Passed' : 'Not yet passed'}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-3">
                  {data.topic.topic_exam_id && (
                    <Link
                      to={`/exam/topic/${data.topic.topic_exam_id}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{data.topic.exam_passed ? 'Retake Topic Examination' : 'Start Topic Examination'}</span>
                    </Link>
                  )}
                  {data.topic.practice_test_id && (
                    <Link
                      to={`/exam/practice/${data.topic.practice_test_id}`}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5 text-blue-600" />
                      <span>Take Unlimited Practice Test</span>
                    </Link>
                  )}
                </div>
              </section>

              {/* Prev / Next Topic Footer */}
              <div className="flex items-center justify-between pt-2">
                {data.navigation.prev_slug ? (
                  <Link
                    to={`/tracks/${data.track.slug}/topics/${data.navigation.prev_slug}`}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Previous Topic</span>
                  </Link>
                ) : (
                  <span />
                )}

                {data.navigation.next_slug &&
                  (data.navigation.next_unlocked ? (
                    <Link
                      to={`/tracks/${data.track.slug}/topics/${data.navigation.next_slug}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-indigo-700"
                    >
                      <span>Next Topic</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Pass Topic Exam (&ge; 50%) to unlock Next Topic</span>
                    </span>
                  ))}
              </div>
            </article>

            {/* Right Table of Contents */}
            <aside className="hidden xl:block xl:col-span-2 sticky top-24">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2.5">On this page</p>
              <nav className="space-y-1.5 border-l border-slate-200 dark:border-slate-800 pl-3">
                {TOC_ITEMS.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="block text-xs text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </aside>
          </div>
        )
      )}
    </DashboardLayout>
  );
};
