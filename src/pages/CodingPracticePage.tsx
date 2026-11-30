import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { AlertCircle, CheckCircle2, Clock, Cpu, ListFilter, Play, Send, Terminal, XCircle } from 'lucide-react';
import { SkeletonBlock } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { ApiError, api } from '../services/api';
import {
  CodeLanguage,
  CodingProblemDetail,
  CodingProblemListItem,
  CodingSubmissionHistoryItem,
  CodingSubmissionResult,
  CompilerRunResult,
} from '../types';

function toMonacoLang(lang: CodeLanguage): string {
  if (lang === 'Python') return 'python';
  if (lang === 'C') return 'c';
  return 'cpp';
}

export const CodingPracticePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast } = useAuth();

  const [trackFilter, setTrackFilter] = useState(searchParams.get('track') || '');
  const [difficultyFilter, setDifficultyFilter] = useState(searchParams.get('difficulty') || '');
  const topicIdParam = searchParams.get('topicId') || '';

  const [problems, setProblems] = useState<CodingProblemListItem[]>([]);
  const [selectedProblem, setSelectedProblem] = useState<CodingProblemDetail | null>(null);
  const [language, setLanguage] = useState<CodeLanguage>('Python');
  const [code, setCode] = useState('');
  const [stdin, setStdin] = useState('');
  const [consoleTab, setConsoleTab] = useState<'stdin' | 'output' | 'tests'>('stdin');
  const [runResult, setRunResult] = useState<CompilerRunResult | null>(null);
  const [submitResult, setSubmitResult] = useState<CodingSubmissionResult | null>(null);
  const [compilerError, setCompilerError] = useState<{ message: string; details?: string; config?: boolean } | null>(
    null
  );
  const [history, setHistory] = useState<CodingSubmissionHistoryItem[]>([]);
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [showProblemDrawer, setShowProblemDrawer] = useState(true);

  const loadHistory = () => {
    api
      .get<{ submissions?: CodingSubmissionHistoryItem[] }>('/coding/submissions')
      .then((res) => setHistory(Array.isArray(res.submissions) ? res.submissions : []))
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    const params = new URLSearchParams();
    if (trackFilter) params.set('track', trackFilter);
    if (topicIdParam) params.set('topicId', topicIdParam);
    if (difficultyFilter) params.set('difficulty', difficultyFilter);

    api
      .get<{ problems?: CodingProblemListItem[] }>(`/coding/problems?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.problems) ? res.problems : [];
        setProblems(list);
        const requestedId = Number(searchParams.get('problemId'));
        const initialId = list.find((p) => p.id === requestedId)?.id || list[0]?.id || null;
        if (initialId) {
          loadProblemDetail(initialId);
        } else {
          setSelectedProblem(null);
        }
      })
      .catch((err) => {
        if (active) {
          pushToast({
            type: 'error',
            title: 'Could not load problems',
            message: err instanceof Error ? err.message : 'Server error',
          });
        }
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });

    return () => {
      active = false;
    };
  }, [trackFilter, difficultyFilter, topicIdParam]);

  const loadProblemDetail = async (problemId: number) => {
    setRunResult(null);
    setSubmitResult(null);
    setCompilerError(null);
    setConsoleTab('stdin');
    try {
      const res = await api.get<{ problem: CodingProblemDetail }>(`/coding/problems/${problemId}`);
      setSelectedProblem(res.problem);
      const langs = Array.isArray(res.problem.supported_languages) && res.problem.supported_languages.length > 0
        ? res.problem.supported_languages
        : (['Python'] as CodeLanguage[]);
      const defaultLang = langs[0];
      setLanguage(defaultLang);
      setCode(res.problem.starter_code?.[defaultLang] || '');
      setStdin(res.problem.sample_input || '');
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Unable to open problem',
        message: err instanceof Error ? err.message : 'Error',
      });
    }
  };

  const handleLanguageChange = (nextLang: CodeLanguage) => {
    setLanguage(nextLang);
    if (selectedProblem?.starter_code?.[nextLang]) {
      setCode(selectedProblem.starter_code[nextLang]);
    }
  };

  const handleRun = async () => {
    if (!code.trim()) return;
    setRunning(true);
    setCompilerError(null);
    setRunResult(null);
    setConsoleTab('output');
    try {
      const res = await api.post<CompilerRunResult>('/compiler/run', {
        language,
        sourceCode: code,
        stdin,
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
        setCompilerError({ message: err instanceof Error ? err.message : 'Execution failed.' });
      }
    } finally {
      setRunning(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedProblem || !code.trim()) return;
    setSubmitting(true);
    setCompilerError(null);
    setSubmitResult(null);
    setConsoleTab('tests');
    try {
      const res = await api.post<CodingSubmissionResult>(`/coding/problems/${selectedProblem.id}/submit`, {
        language,
        sourceCode: code,
      });
      setSubmitResult({
        ...res,
        test_results: Array.isArray(res?.test_results) ? res.test_results : [],
      });
      loadHistory();
      if (res.status_description === 'Accepted') {
        setProblems((prev) => prev.map((p) => (p.id === selectedProblem.id ? { ...p, solved: true } : p)));
        pushToast({ type: 'success', title: 'All test cases passed!' });
      } else {
        pushToast({ type: 'info', title: `Submission: ${res.status_description || 'Completed'}` });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setCompilerError({
          message: err.message,
          details: err.details,
          config: err.configurationRequired,
        });
      } else {
        setCompilerError({ message: err instanceof Error ? err.message : 'Submission failed.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      title="Coding Practice IDE"
      breadcrumb="Monaco Dark Editor · Judge0 CE Visible & Hidden Test Grading"
      action={
        <button
          type="button"
          onClick={() => setShowProblemDrawer((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <ListFilter className="w-3.5 h-3.5" />
          <span>{showProblemDrawer ? 'Hide Problem List' : 'Show Problem List'}</span>
        </button>
      }
    >
      <div className="space-y-5">
        {/* IDE Filter Toolbar */}
        <div className="cp-card p-3.5 flex flex-wrap items-center gap-3">
          <select
            value={trackFilter}
            onChange={(e) => {
              setTrackFilter(e.target.value);
              const next = new URLSearchParams(searchParams);
              if (e.target.value) next.set('track', e.target.value);
              else next.delete('track');
              next.delete('topicId');
              next.delete('problemId');
              setSearchParams(next);
            }}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100"
          >
            <option value="">All Learning Tracks</option>
            <option value="python">Python Programming</option>
            <option value="c">C Programming</option>
            <option value="cpp">C++ Programming</option>
            <option value="dsa">DSA Track (Python / C / C++)</option>
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100"
          >
            <option value="">All Difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>

          <span className="ml-auto text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {problems.length} problems available
          </span>
        </div>

        {/* Main Split IDE Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {/* Problem Selector Drawer */}
          {showProblemDrawer && (
            <aside className="xl:col-span-3 cp-card overflow-hidden flex flex-col max-h-[740px]">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090F1D] text-xs font-bold text-slate-900 dark:text-white">
                Problem Explorer
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                {loadingList ? (
                  <div className="p-4 space-y-2">
                    <SkeletonBlock className="h-12" />
                    <SkeletonBlock className="h-12" />
                    <SkeletonBlock className="h-12" />
                  </div>
                ) : problems.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500">No problems match this filter.</div>
                ) : (
                  problems.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => loadProblemDetail(p.id)}
                      className={`w-full text-left px-4 py-3 transition-colors flex items-start justify-between gap-2 ${
                        selectedProblem?.id === p.id
                          ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{p.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate capitalize">
                          {p.track_slug.toUpperCase()} · {p.difficulty} · {p.marks}m
                        </p>
                      </div>
                      {p.solved && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />}
                    </button>
                  ))
                )}
              </div>
            </aside>
          )}

          {/* Problem Description Panel */}
          <section
            className={`${
              showProblemDrawer ? 'xl:col-span-4' : 'xl:col-span-5'
            } cp-card p-5 sm:p-6 overflow-y-auto max-h-[740px] space-y-5`}
          >
            {selectedProblem ? (
              <>
                <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2 text-xs text-indigo-600 dark:text-indigo-400 capitalize">
                    <span className="font-semibold">
                      {selectedProblem.track_title} · {selectedProblem.difficulty}
                    </span>
                    <span className="font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {selectedProblem.marks} Marks
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {selectedProblem.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{selectedProblem.topic_title}</p>
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {selectedProblem.problem_statement}
                </p>

                <div className="space-y-3 text-xs">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] p-3">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">Input Format</p>
                    <p className="mt-1 text-slate-600 dark:text-slate-400">{selectedProblem.input_format}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] p-3">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">Output Format</p>
                    <p className="mt-1 text-slate-600 dark:text-slate-400">{selectedProblem.output_format}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] p-3">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">Constraints</p>
                    <p className="mt-1 text-slate-600 dark:text-slate-400">
                      {selectedProblem.constraints_text} · {selectedProblem.requirements}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                    <p className="font-semibold text-slate-700 dark:text-slate-300">Sample Input</p>
                    <pre className="mt-1 font-mono text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                      {selectedProblem.sample_input}
                    </pre>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                    <p className="font-semibold text-slate-700 dark:text-slate-300">Sample Output</p>
                    <pre className="mt-1 font-mono text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                      {selectedProblem.sample_output}
                    </pre>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-20 text-center text-xs text-slate-500">
                Select a coding problem from the explorer to view specifications.
              </div>
            )}
          </section>

          {/* Dark Monaco Editor + Console Pane */}
          <section
            className={`${
              showProblemDrawer ? 'xl:col-span-5' : 'xl:col-span-7'
            } flex flex-col gap-4 min-w-0`}
          >
            <div className="rounded-xl border border-slate-800 bg-[#0B1120] overflow-hidden flex flex-col">
              {/* Dark IDE Toolbar */}
              <div className="px-4 py-2.5 border-b border-slate-800 bg-[#0F172A] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Terminal className="w-4 h-4 text-indigo-400" />
                  <select
                    value={language}
                    onChange={(e) => handleLanguageChange(e.target.value as CodeLanguage)}
                    disabled={!selectedProblem}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-100"
                  >
                    {(selectedProblem?.supported_languages || ['Python']).map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRun}
                    disabled={!selectedProblem || running || submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-45 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{running ? 'Running...' : 'Run Code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={!selectedProblem || running || submitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-45 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submitting ? 'Grading...' : 'Submit'}</span>
                  </button>
                </div>
              </div>

              <Editor
                height="390px"
                language={toMonacoLang(language)}
                theme="vs-dark"
                value={code}
                onChange={(v) => setCode(v ?? '')}
                options={{
                  minimap: { enabled: false },
                  fontSize: 13.5,
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  padding: { top: 12 },
                }}
              />
            </div>

            {/* Tabbed Bottom IDE Console: Input / Output / Test Results */}
            <div className="cp-card overflow-hidden flex-1 flex flex-col">
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090F1D] flex items-center justify-between gap-3">
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'stdin', label: 'Custom Input' },
                      { id: 'output', label: 'Output Console' },
                      { id: 'tests', label: 'Test Case Results' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setConsoleTab(tab.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                        consoleTab === tab.id
                          ? 'bg-white dark:bg-[#0D1322] text-indigo-600 dark:text-indigo-400 shadow-xs border border-slate-200 dark:border-slate-700'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {runResult && consoleTab === 'output' && (
                  <div className="hidden sm:flex items-center gap-3 text-[11px] font-mono text-slate-500 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {runResult.time || '—'}s
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Cpu className="w-3 h-3" /> {runResult.memory ?? 0} KB
                    </span>
                  </div>
                )}
              </div>

              <div className="p-4 text-xs flex-1">
                {compilerError && (
                  <div className="mb-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-amber-900 dark:text-amber-200 space-y-1">
                    <div className="flex items-center gap-2 font-bold">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>
                        {compilerError.config ? 'Judge0 Configuration Required' : 'Execution Error'}
                      </span>
                    </div>
                    <p>{compilerError.message}</p>
                    {compilerError.details && <p className="opacity-85">{compilerError.details}</p>}
                  </div>
                )}

                {consoleTab === 'stdin' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                      Standard Input (stdin)
                    </label>
                    <textarea
                      rows={5}
                      value={stdin}
                      onChange={(e) => setStdin(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                )}

                {consoleTab === 'output' && (
                  <div className="space-y-2.5">
                    {runResult ? (
                      <>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          Compilation Status: <span className="font-mono">{runResult.status_description}</span>
                        </p>
                        {runResult.stdout && (
                          <pre className="rounded-lg bg-[#0B1120] text-emerald-300 p-3 font-mono overflow-x-auto">
                            {runResult.stdout}
                          </pre>
                        )}
                        {runResult.stderr && (
                          <pre className="rounded-lg bg-rose-950 text-rose-200 p-3 font-mono overflow-x-auto">
                            {runResult.stderr}
                          </pre>
                        )}
                        {!runResult.stdout && !runResult.stderr && (
                          <p className="text-slate-500 font-mono">(empty output)</p>
                        )}
                      </>
                    ) : (
                      <p className="text-slate-500 py-4">Click Run Code to view execution stdout and compilation diagnostics.</p>
                    )}
                  </div>
                )}

                {consoleTab === 'tests' && (
                  <div className="space-y-3 tabular-nums">
                    {submitResult ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                            {submitResult.status_description === 'Accepted' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600" />
                            )}
                            {submitResult.status_description}
                          </span>
                          <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">
                            {submitResult.passed_cases}/{submitResult.total_cases} cases · {submitResult.score_awarded}/
                            {submitResult.max_marks} marks
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(submitResult.test_results ?? []).map((tc) => (
                            <div
                              key={tc.order_index}
                              className={`rounded-lg border p-2.5 ${
                                tc.passed
                                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20'
                                  : 'border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20'
                              }`}
                            >
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                {tc.is_visible ? `Visible #${tc.order_index}` : `Hidden #${tc.order_index}`} · {tc.status}
                              </p>
                              {tc.is_visible && tc.input !== null && (
                                <p className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                  Expected: {tc.expected_output} · Got: {tc.actual_output}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-slate-500 py-4">Click Submit to grade against visible and hidden test cases.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Submission History Table */}
        <section className="cp-card p-6">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mb-3">
            Recent Coding Submissions
          </h3>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No code submissions recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Problem</th>
                    <th className="py-2 pr-3 font-medium">Language</th>
                    <th className="py-2 pr-3 font-medium">Verdict</th>
                    <th className="py-2 pr-3 text-right font-medium">Cases</th>
                    <th className="py-2 text-right font-medium">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {history.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">{s.problem_title}</td>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-400">{s.language}</td>
                      <td
                        className={`py-2.5 pr-3 font-semibold ${
                          s.status_description === 'Accepted'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {s.status_description}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono">
                        {s.passed_cases}/{s.total_cases}
                      </td>
                      <td className="py-2.5 text-right font-mono">
                        {s.score_awarded}/{s.max_marks}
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
