import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { AlertCircle, Bookmark, CheckCircle2, Clock, Lock, Play, Save, Send } from 'lucide-react';
import { Modal, SkeletonBlock } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { ApiError, api } from '../services/api';
import { CodeLanguage, CodingSubmissionResult, CompilerRunResult, ExamSessionPayload } from '../types';

function toMonacoLang(lang: CodeLanguage): string {
  if (lang === 'Python') return 'python';
  if (lang === 'C') return 'c';
  return 'cpp';
}

function formatTimer(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const ExamRunnerPage: React.FC = () => {
  const { examDefinitionId } = useParams<{ examType: string; examDefinitionId: string }>();
  const navigate = useNavigate();
  const { pushToast } = useAuth();

  const [session, setSession] = useState<ExamSessionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState('');
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const [activeTab, setActiveTab] = useState<{ kind: 'mcq' | 'coding'; index: number }>({
    kind: 'mcq',
    index: 0,
  });
  const [visitedKeys, setVisitedKeys] = useState<Set<string>>(new Set(['mcq:0']));

  const [stdinByProblem, setStdinByProblem] = useState<Record<number, string>>({});
  const [runResult, setRunResult] = useState<CompilerRunResult | null>(null);
  const [testCheckResult, setTestCheckResult] = useState<CodingSubmissionResult | null>(null);
  const [compilerError, setCompilerError] = useState<{ message: string; details?: string; config?: boolean } | null>(
    null
  );
  const [runningCode, setRunningCode] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submittingExam, setSubmittingExam] = useState(false);

  const openQuestion = (kind: 'mcq' | 'coding', index: number) => {
    setActiveTab({ kind, index });
    setVisitedKeys((prev) => {
      const next = new Set(prev);
      next.add(`${kind}:${index}`);
      return next;
    });
    setRunResult(null);
    setTestCheckResult(null);
    setCompilerError(null);
  };

  useEffect(() => {
    if (!examDefinitionId) return;
    let active = true;
    setLoading(true);
    setAccessError('');
    api
      .post<ExamSessionPayload>('/exams/start', { examDefinitionId: Number(examDefinitionId) })
      .then((res) => {
        if (!active) return;
        setSession(res);
        setRemainingSeconds(res.remaining_seconds);
        const initStdin: Record<number, string> = {};
        res.coding_problems.forEach((cp) => {
          initStdin[cp.problem_id] = cp.sample_input || '';
        });
        setStdinByProblem(initStdin);
        if (res.mcqs.length === 0 && res.coding_problems.length > 0) {
          setActiveTab({ kind: 'coding', index: 0 });
          setVisitedKeys(new Set(['coding:0']));
        } else {
          setVisitedKeys(new Set(['mcq:0']));
        }
      })
      .catch((err) => {
        if (!active) return;
        setAccessError(err instanceof Error ? err.message : 'Unable to start examination.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [examDefinitionId]);

  useEffect(() => {
    if (!session || remainingSeconds <= 0) return;
    const id = setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [session, remainingSeconds > 0]);

  const handleSelectMcq = async (mcqIndex: number, option: 'A' | 'B' | 'C' | 'D') => {
    if (!session) return;
    const q = session.mcqs[mcqIndex];
    setSession((prev) =>
      prev
        ? {
            ...prev,
            mcqs: prev.mcqs.map((item, idx) =>
              idx === mcqIndex ? { ...item, selected_option: option } : item
            ),
          }
        : prev
    );
    try {
      await api.put(`/exams/sessions/${session.session_id}/answer`, {
        questionKind: 'mcq',
        questionId: q.question_id,
        selectedOption: option,
        markedForReview: q.marked_for_review,
      });
    } catch {
      // ignore transient autosave failure
    }
  };

  const handleToggleMcqReview = async (mcqIndex: number) => {
    if (!session) return;
    const q = session.mcqs[mcqIndex];
    const nextReview = !q.marked_for_review;
    setSession((prev) =>
      prev
        ? {
            ...prev,
            mcqs: prev.mcqs.map((item, idx) =>
              idx === mcqIndex ? { ...item, marked_for_review: nextReview } : item
            ),
          }
        : prev
    );
    await api.put(`/exams/sessions/${session.session_id}/answer`, {
      questionKind: 'mcq',
      questionId: q.question_id,
      selectedOption: q.selected_option,
      markedForReview: nextReview,
    });
  };

  const handleCodingChange = (probIdx: number, nextCode: string, nextLang?: CodeLanguage) => {
    if (!session) return;
    const cp = session.coding_problems[probIdx];
    const langToUse = nextLang || cp.language_used;
    setSession((prev) =>
      prev
        ? {
            ...prev,
            coding_problems: prev.coding_problems.map((item, idx) =>
              idx === probIdx ? { ...item, code_submitted: nextCode, language_used: langToUse } : item
            ),
          }
        : prev
    );
  };

  const saveCodingAnswer = async (probIdx: number, showToast = false) => {
    if (!session) return;
    const cp = session.coding_problems[probIdx];
    await api.put(`/exams/sessions/${session.session_id}/answer`, {
      questionKind: 'coding',
      questionId: cp.problem_id,
      codeSubmitted: cp.code_submitted ?? cp.starter_code[cp.language_used] ?? '',
      languageUsed: cp.language_used,
      markedForReview: cp.marked_for_review,
    });
    if (showToast) {
      pushToast({ type: 'success', title: 'Code answer saved' });
    }
  };

  const handleToggleCodingReview = async (probIdx: number) => {
    if (!session) return;
    const cp = session.coding_problems[probIdx];
    const nextReview = !cp.marked_for_review;
    setSession((prev) =>
      prev
        ? {
            ...prev,
            coding_problems: prev.coding_problems.map((item, idx) =>
              idx === probIdx ? { ...item, marked_for_review: nextReview } : item
            ),
          }
        : prev
    );
    await api.put(`/exams/sessions/${session.session_id}/answer`, {
      questionKind: 'coding',
      questionId: cp.problem_id,
      codeSubmitted: cp.code_submitted ?? cp.starter_code[cp.language_used] ?? '',
      languageUsed: cp.language_used,
      markedForReview: nextReview,
    });
  };

  const handleRunExamCode = async (probIdx: number) => {
    if (!session) return;
    const cp = session.coding_problems[probIdx];
    const sourceCode = cp.code_submitted ?? cp.starter_code[cp.language_used] ?? '';
    setRunningCode(true);
    setCompilerError(null);
    setRunResult(null);
    setTestCheckResult(null);
    try {
      await saveCodingAnswer(probIdx);
      const res = await api.post<CompilerRunResult>('/compiler/run', {
        language: cp.language_used,
        sourceCode,
        stdin: stdinByProblem[cp.problem_id] || '',
      });
      setRunResult(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setCompilerError({
          message: err.message,
          details: err.details,
          config: err.configurationRequired,
        });
      } else {
        setCompilerError({ message: err instanceof Error ? err.message : 'Execution error.' });
      }
    } finally {
      setRunningCode(false);
    }
  };

  const handleTestProblemCases = async (probIdx: number) => {
    if (!session) return;
    const cp = session.coding_problems[probIdx];
    const sourceCode = cp.code_submitted ?? cp.starter_code[cp.language_used] ?? '';
    setRunningCode(true);
    setCompilerError(null);
    setRunResult(null);
    setTestCheckResult(null);
    try {
      await saveCodingAnswer(probIdx);
      const res = await api.post<CodingSubmissionResult>(`/coding/problems/${cp.problem_id}/submit`, {
        language: cp.language_used,
        sourceCode,
        examSessionId: session.session_id,
      });
      setTestCheckResult(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setCompilerError({
          message: err.message,
          details: err.details,
          config: err.configurationRequired,
        });
      } else {
        setCompilerError({ message: err instanceof Error ? err.message : 'Test check failed.' });
      }
    } finally {
      setRunningCode(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (!session || submittingExam) return;
    setSubmittingExam(true);
    setCompilerError(null);
    try {
      for (let i = 0; i < session.coding_problems.length; i++) {
        await saveCodingAnswer(i);
      }
      const res = await api.post<{ result_id: number }>(`/exams/sessions/${session.session_id}/submit`);
      pushToast({ type: 'success', title: 'Examination submitted & graded' });
      navigate(`/exam-results/${res.result_id}`);
    } catch (err) {
      setConfirmOpen(false);
      if (err instanceof ApiError && err.configurationRequired) {
        setCompilerError({
          message: err.message,
          details: err.details,
          config: true,
        });
        pushToast({
          type: 'error',
          title: 'Compiler Configuration Required',
          message: 'Judge0 credentials are required to grade coding sections.',
        });
      } else {
        pushToast({
          type: 'error',
          title: 'Submission failed',
          message: err instanceof Error ? err.message : 'Server error',
        });
      }
    } finally {
      setSubmittingExam(false);
    }
  };

  const currentMcq = session && activeTab.kind === 'mcq' ? session.mcqs[activeTab.index] : null;
  const currentCoding = session && activeTab.kind === 'coding' ? session.coding_problems[activeTab.index] : null;
  const answeredMcqCount = session ? session.mcqs.filter((m) => m.selected_option !== null).length : 0;

  return (
    <DashboardLayout
      title={session ? session.title : 'Examination'}
      breadcrumb={
        session
          ? `${session.track_title} · Attempt #${session.attempt_number} · Pass ${session.passing_marks}/${session.total_marks} Marks`
          : 'Loading Examination'
      }
      action={
        session && (
          <div className="flex items-center gap-2.5 tabular-nums">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white">
              <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{formatTimer(remainingSeconds)}</span>
            </div>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit Exam</span>
            </button>
          </div>
        )
      }
    >
      {accessError && (
        <div className="cp-card border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-6 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 shrink-0" />
            <span>{accessError}</span>
          </div>
          <Link
            to="/tracks"
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
          >
            Back to Learning Tracks
          </Link>
        </div>
      )}

      {loading && <SkeletonBlock className="h-80" />}

      {session && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question Navigation Palette with 5 Explicit Visual States */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 cp-card p-5 space-y-5">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3 tabular-nums">
                <span>MCQ Section ({answeredMcqCount}/{session.mcqs.length})</span>
                <span className="font-mono text-slate-500">1 mark each</span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {(session.mcqs ?? []).map((m, idx) => {
                  const key = `mcq:${idx}`;
                  const isCurrent = activeTab.kind === 'mcq' && activeTab.index === idx;
                  const isVisited = visitedKeys.has(key);

                  let cls =
                    'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] text-slate-500 dark:text-slate-400'; // Not visited
                  if (isCurrent) {
                    cls = 'border-indigo-600 bg-indigo-600 text-white shadow-xs';
                  } else if (m.marked_for_review) {
                    cls =
                      'border-amber-400 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300';
                  } else if (m.selected_option) {
                    cls =
                      'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300';
                  } else if (isVisited) {
                    cls =
                      'border-rose-300 dark:border-rose-800 bg-white dark:bg-[#0D1322] text-rose-700 dark:text-rose-300';
                  }

                  return (
                    <button
                      key={m.question_id}
                      type="button"
                      onClick={() => openQuestion('mcq', idx)}
                      className={`h-9 rounded-lg border text-xs font-mono font-bold transition-colors ${cls}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
                <span>Coding Section ({session.coding_problems.length})</span>
                <span className="font-mono text-slate-500">10 marks each</span>
              </div>

              <div className="space-y-2">
                {(session.coding_problems ?? []).map((cp, idx) => {
                  const key = `coding:${idx}`;
                  const isCurrent = activeTab.kind === 'coding' && activeTab.index === idx;
                  const hasCode = Boolean(cp.code_submitted && cp.code_submitted.trim());
                  const isVisited = visitedKeys.has(key);

                  let cls =
                    'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] text-slate-600 dark:text-slate-400';
                  if (isCurrent) cls = 'border-indigo-600 bg-indigo-600 text-white';
                  else if (cp.marked_for_review)
                    cls = 'border-amber-400 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200';
                  else if (hasCode)
                    cls = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300';
                  else if (isVisited)
                    cls = 'border-rose-300 dark:border-rose-800 bg-white dark:bg-[#0D1322] text-rose-700 dark:text-rose-300';

                  return (
                    <button
                      key={cp.problem_id}
                      type="button"
                      onClick={() => openQuestion('coding', idx)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${cls}`}
                    >
                      <span className="truncate">
                        C{idx + 1}. {cp.title}
                      </span>
                      <span className="capitalize text-[11px] opacity-80 shrink-0">{cp.difficulty}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Palette Legend */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-indigo-600 shrink-0" />
                <span>Current</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded border border-emerald-500 bg-emerald-50 dark:bg-emerald-950 shrink-0" />
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded border border-amber-400 bg-amber-50 dark:bg-amber-950 shrink-0" />
                <span>Review</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded border border-rose-300 bg-white dark:bg-[#0D1322] shrink-0" />
                <span>Not Answered</span>
              </div>
              <div className="flex items-center gap-1.5 col-span-2">
                <span className="w-3 h-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] shrink-0" />
                <span>Not Visited</span>
              </div>
            </div>
          </aside>

          {/* Active Question Panel */}
          <div className="lg:col-span-8 space-y-4">
            {currentMcq && (
              <div className="cp-card p-6 sm:p-8 space-y-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 capitalize">
                      MCQ {activeTab.index + 1} of {session.mcqs.length} · {currentMcq.difficulty} · {currentMcq.marks}{' '}
                      Mark
                    </p>
                    <h2 className="mt-2 text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                      {currentMcq.question_text}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleMcqReview(activeTab.index)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold shrink-0 transition-colors ${
                      currentMcq.marked_for_review
                        ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>{currentMcq.marked_for_review ? 'Marked for Review' : 'Mark for Review'}</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                    const selected = currentMcq.selected_option === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleSelectMcq(activeTab.index, opt)}
                        className={`w-full text-left rounded-lg border p-4 text-sm transition-colors flex items-start gap-3 ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                        }`}
                      >
                        <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{opt}.</span>
                        <span>{currentMcq.options[opt]}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={activeTab.index === 0}
                    onClick={() => openQuestion('mcq', activeTab.index - 1)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Previous
                  </button>

                  {activeTab.index < session.mcqs.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => openQuestion('mcq', activeTab.index + 1)}
                      className="rounded-lg bg-slate-900 dark:bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-indigo-500"
                    >
                      Save &amp; Next
                    </button>
                  ) : session.coding_problems.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => openQuestion('coding', 0)}
                      className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      Proceed to Coding Section
                    </button>
                  ) : null}
                </div>
              </div>
            )}

            {currentCoding && (
              <div className="space-y-4">
                <div className="cp-card p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 capitalize">
                        Coding Problem {activeTab.index + 1} of {session.coding_problems.length} ·{' '}
                        {currentCoding.difficulty} · {currentCoding.marks} Marks
                      </p>
                      <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                        {currentCoding.title}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleCodingReview(activeTab.index)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        currentCoding.marked_for_review
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>{currentCoding.marked_for_review ? 'Marked for Review' : 'Mark for Review'}</span>
                    </button>
                  </div>

                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {currentCoding.problem_statement}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-slate-50 dark:bg-[#070B14] p-3 border border-slate-200 dark:border-slate-800">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">Sample Input</p>
                      <pre className="mt-1 font-mono">{currentCoding.sample_input}</pre>
                    </div>
                    <div className="rounded-lg bg-slate-50 dark:bg-[#070B14] p-3 border border-slate-200 dark:border-slate-800">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">Sample Output</p>
                      <pre className="mt-1 font-mono">{currentCoding.sample_output}</pre>
                    </div>
                  </div>
                </div>

                {/* Dark Monaco Coding Editor Inside Exam */}
                <div className="rounded-xl border border-slate-800 bg-[#0B1120] overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-800 bg-[#0F172A] flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={currentCoding.language_used}
                      onChange={(e) => {
                        const nextLang = e.target.value as CodeLanguage;
                        const nextStarter = currentCoding.starter_code[nextLang] || '';
                        handleCodingChange(activeTab.index, nextStarter, nextLang);
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-100"
                    >
                      {(session.supported_languages ?? ['Python']).map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => saveCodingAnswer(activeTab.index, true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Answer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRunExamCode(activeTab.index)}
                        disabled={runningCode}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Run Code</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTestProblemCases(activeTab.index)}
                        disabled={runningCode}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Run Test Cases</span>
                      </button>
                    </div>
                  </div>

                  <Editor
                    height="330px"
                    language={toMonacoLang(currentCoding.language_used)}
                    theme="vs-dark"
                    value={currentCoding.code_submitted ?? currentCoding.starter_code[currentCoding.language_used] ?? ''}
                    onChange={(val) => handleCodingChange(activeTab.index, val ?? '')}
                    options={{
                      minimap: { enabled: false },
                      fontSize: 13.5,
                      scrollBeyondLastLine: false,
                      automaticLayout: true,
                      padding: { top: 12 },
                    }}
                  />

                  <div className="p-4 border-t border-slate-800 bg-[#090F1D]">
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                      Custom Input (stdin)
                    </label>
                    <textarea
                      rows={2}
                      value={stdinByProblem[currentCoding.problem_id] || ''}
                      onChange={(e) =>
                        setStdinByProblem((prev) => ({ ...prev, [currentCoding.problem_id]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2 font-mono text-xs text-slate-100"
                    />
                  </div>
                </div>

                {compilerError && (
                  <div className="cp-card border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                    <div className="flex items-center gap-2 font-bold">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{compilerError.config ? 'Judge0 Configuration Required' : 'Compiler Error'}</span>
                    </div>
                    <p>{compilerError.message}</p>
                    {compilerError.details && <p className="opacity-85">{compilerError.details}</p>}
                  </div>
                )}

                {runResult && (
                  <div className="cp-card p-4 text-xs space-y-2">
                    <p className="font-bold text-slate-900 dark:text-white">
                      Status: {runResult.status_description}
                    </p>
                    {runResult.stdout && (
                      <pre className="rounded-lg bg-[#0B1120] text-emerald-300 p-3 font-mono">{runResult.stdout}</pre>
                    )}
                    {runResult.stderr && (
                      <pre className="rounded-lg bg-rose-950 text-rose-200 p-3 font-mono">{runResult.stderr}</pre>
                    )}
                  </div>
                )}

                {testCheckResult && (
                  <div className="cp-card p-4 text-xs tabular-nums">
                    <p className="font-bold text-slate-900 dark:text-white">
                      {testCheckResult.status_description} — {testCheckResult.passed_cases}/{testCheckResult.total_cases}{' '}
                      test cases passed ({testCheckResult.score_awarded}/{testCheckResult.max_marks} marks)
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <Modal open={confirmOpen} onClose={() => !submittingExam && setConfirmOpen(false)} title="Submit Examination?">
        {session && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed tabular-nums">
              You have answered <strong>{answeredMcqCount} of {session.mcqs.length}</strong> MCQs and included{' '}
              <strong>{session.coding_problems.length}</strong> coding problems. Final submission evaluates MCQs and
              grades saved coding code against visible and hidden test cases.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={submittingExam}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Continue Editing
              </button>
              <button
                type="button"
                onClick={handleFinalSubmit}
                disabled={submittingExam}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {submittingExam ? 'Grading Exam...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
};
