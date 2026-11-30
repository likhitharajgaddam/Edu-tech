import React, { useState } from 'react';
import Editor from '@monaco-editor/react';
import { AlertCircle, Clock, Cpu, Play, RotateCcw, Terminal } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { ApiError, api } from '../services/api';
import { CodeLanguage, CompilerRunResult } from '../types';

const STARTER_SNIPPETS: Record<CodeLanguage, string> = {
  Python: `# CodePath Online Compiler (Python 3)\nname = input().strip() or "Learner"\nnums = [x * x for x in range(1, 6)]\nprint(f"Hello, {name}! Squares:", nums)\n`,
  C: `// CodePath Online Compiler (GCC C)\n#include <stdio.h>\n\nint main(void) {\n    char name[64] = "Learner";\n    if (scanf("%63s", name) != 1) {\n        snprintf(name, sizeof(name), "Learner");\n    }\n    printf("Hello, %s!\\n", name);\n    return 0;\n}\n`,
  'C++': `// CodePath Online Compiler (G++ C++)\n#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {\n    string name = "Learner";\n    if (!(cin >> name)) name = "Learner";\n    cout << "Hello, " << name << "!" << endl;\n    return 0;\n}\n`,
};

function toMonacoLang(lang: CodeLanguage): string {
  if (lang === 'Python') return 'python';
  if (lang === 'C') return 'c';
  return 'cpp';
}

export const CompilerPage: React.FC = () => {
  const [language, setLanguage] = useState<CodeLanguage>('Python');
  const [code, setCode] = useState(STARTER_SNIPPETS.Python);
  const [stdin, setStdin] = useState('Alex');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<CompilerRunResult | null>(null);
  const [errorBox, setErrorBox] = useState<{ message: string; details?: string; config?: boolean } | null>(null);

  const handleLanguageChange = (nextLang: CodeLanguage) => {
    setLanguage(nextLang);
    setCode(STARTER_SNIPPETS[nextLang]);
    setResult(null);
    setErrorBox(null);
  };

  const handleRun = async () => {
    setRunning(true);
    setErrorBox(null);
    setResult(null);
    try {
      const res = await api.post<CompilerRunResult>('/compiler/run', {
        language,
        sourceCode: code,
        stdin,
      });
      setResult(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorBox({
          message: err.message,
          details: err.details,
          config: err.configurationRequired,
        });
      } else {
        setErrorBox({ message: err instanceof Error ? err.message : 'Compiler execution failed.' });
      }
    } finally {
      setRunning(false);
    }
  };

  return (
    <DashboardLayout
      title="Online Compiler"
      breadcrumb="Dark Monaco Sandbox · Judge0 CE Backend Execution"
    >
      <div className="space-y-5">
        <div className="rounded-xl border border-slate-800 bg-[#0B1120] overflow-hidden shadow-lg">
          <div className="px-4 py-3 border-b border-slate-800 bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-400 mr-1" />
              <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                {(['Python', 'C', 'C++'] as CodeLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => handleLanguageChange(lang)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      language === lang
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCode(STARTER_SNIPPETS[language])}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={handleRun}
                disabled={running}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{running ? 'Running...' : 'Run Code'}</span>
              </button>
            </div>
          </div>

          <Editor
            height="460px"
            language={toMonacoLang(language)}
            theme="vs-dark"
            value={code}
            onChange={(val) => setCode(val ?? '')}
            options={{
              minimap: { enabled: false },
              fontSize: 13.5,
              scrollBeyondLastLine: false,
              automaticLayout: true,
              padding: { top: 14 },
            }}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 cp-card p-5">
            <label className="block text-xs font-bold text-slate-900 dark:text-white mb-2">
              Custom Input (stdin)
            </label>
            <textarea
              rows={6}
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              placeholder="Enter program stdin..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3 py-2.5 font-mono text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="lg:col-span-8 cp-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">Output Console</h3>
              {result && (
                <div className="flex items-center gap-4 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>Status: {result.status_description}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {result.time || '—'}s
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Cpu className="w-3 h-3" /> {result.memory ?? 0} KB
                  </span>
                </div>
              )}
            </div>

            {errorBox ? (
              <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
                <div className="flex items-center gap-2 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    {errorBox.config ? 'Judge0 Compiler Credentials Missing' : 'Compiler Execution Error'}
                  </span>
                </div>
                <p>{errorBox.message}</p>
                {errorBox.details && <p className="opacity-85">{errorBox.details}</p>}
              </div>
            ) : result ? (
              <div className="space-y-3">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">stdout</p>
                  <pre className="min-h-[96px] rounded-lg bg-[#0B1120] text-emerald-300 p-3.5 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                    {result.stdout || '(empty output)'}
                  </pre>
                </div>
                {result.stderr && (
                  <div>
                    <p className="text-[11px] font-semibold text-rose-500 mb-1">stderr / compiler output</p>
                    <pre className="rounded-lg bg-rose-950 text-rose-200 p-3.5 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                      {result.stderr}
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              <div className="h-[136px] rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                Execute your code to inspect stdout, stderr, runtime, and memory usage.
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};
