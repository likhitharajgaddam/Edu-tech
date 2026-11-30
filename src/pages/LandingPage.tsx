import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Code2,
  Cpu,
  Layers,
  Moon,
  ShieldCheck,
  Sun,
  Terminal,
  Trophy,
} from 'lucide-react';
import { CodePathLogo } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';

const HERO_SNIPPETS: Record<
  'Python' | 'C++' | 'DSA',
  { filename: string; code: string; testLabel: string }
> = {
  Python: {
    filename: 'two_sum.py',
    code: `def two_sum(nums: list[int], target: int) -> tuple[int, int]:
    seen: dict[int, int] = {}
    for idx, val in enumerate(nums):
        need = target - val
        if need in seen:
            return seen[need], idx
        seen[val] = idx
    raise ValueError("No valid pair found")`,
    testLabel: '5/5 visible & hidden test cases · O(n) time',
  },
  'C++': {
    filename: 'binary_search.cpp',
    code: `#include <vector>
using namespace std;

int lowerBoundIdx(const vector<int>& arr, int target) {
    int lo = 0, hi = static_cast<int>(arr.size());
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        if (arr[mid] < target) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}`,
    testLabel: '5/5 visible & hidden test cases · O(log n) time',
  },
  DSA: {
    filename: 'topological_sort.py',
    code: `from collections import deque

def topo_order(n: int, edges: list[tuple[int, int]]) -> list[int]:
    indeg = [0] * n
    adj = [[] for _ in range(n)]
    for u, v in edges:
        adj[u].append(v)
        indeg[v] += 1
    q = deque(i for i in range(n) if indeg[i] == 0)
    order = []
    while q:
        u = q.popleft()
        order.append(u)
        for v in adj[u]:
            indeg[v] -= 1
            if indeg[v] == 0:
                q.append(v)
    return order`,
    testLabel: 'Python / C / C++ multi-language track support',
  },
};

export const LandingPage: React.FC = () => {
  const { user, isDark, toggleTheme } = useAuth();
  const [activeTab, setActiveTab] = useState<'Python' | 'C++' | 'DSA'>('Python');

  if (user) return <Navigate to="/dashboard" replace />;

  const snippet = HERO_SNIPPETS[activeTab];

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#070B14] text-[#0F172A] dark:text-[#F8FAFC]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#070B14]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <CodePathLogo />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#tracks" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0">
              Courses
            </a>
            <a href="#how-it-works" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#features" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0">
              Compiler
            </a>
            <a href="#stats" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0">
              Curriculum
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/login"
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-indigo-500 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              Structured Programming Education &amp; Assessment
            </p>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
              Master Programming. Practice with Purpose. Track Your Growth.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              One platform to learn programming, solve coding challenges, take assessments and measure your progress.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-blue-500 transition-all whitespace-nowrap shrink-0"
              >
                <span>Start Learning</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#tracks"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] px-6 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Explore Courses</span>
              </a>
            </div>

            <div className="mt-10 pt-6 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-3 gap-6 tabular-nums">
              <div>
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">107</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Structured Topics</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">6,420+</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Non-Repeating MCQs</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">2,354+</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Coding Challenges</p>
              </div>
            </div>
          </div>

          {/* Code-Editor-Inspired Visual */}
          <div className="lg:col-span-6 flex">
            <div className="w-full rounded-2xl border border-slate-800 bg-[#0B1120] text-slate-100 shadow-2xl overflow-hidden flex flex-col justify-between">
              <div>
                <div className="px-4 py-3 border-b border-slate-800 bg-[#0F172A] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                    <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{snippet.filename}</span>
                  </div>
                  <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-800">
                    {(['Python', 'C++', 'DSA'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setActiveTab(tab)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          activeTab === tab
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                <pre className="p-5 sm:p-6 font-mono text-[12.5px] leading-relaxed text-slate-100 overflow-x-auto">
                  <code>{snippet.code}</code>
                </pre>
              </div>

              <div className="px-5 py-4 border-t border-slate-800 bg-[#080D1A] flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{snippet.testLabel}</span>
                </span>
                <span className="font-mono text-slate-400">Judge0 CE · 50% Pass Gate</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Four Learning Tracks Showcase */}
      <section id="tracks" className="border-t border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0A0F1C]">
        <div className="max-w-7xl mx-auto px-6 py-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">Four Independent Syllabi</p>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                Complete Language &amp; Algorithm Tracks
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
              Every track isolates its own syllabus, locked topic progression, milestone Grand Tests, and Final Certificate.
            </p>
          </div>

          <div className="mt-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: Code2,
                title: 'Python Programming',
                meta: '24 Topics · Python 3',
                desc: 'Syntax, data collections, recursion, file handling, exception design, and object-oriented Python.',
              },
              {
                icon: Cpu,
                title: 'C Programming',
                meta: '23 Topics · GCC C',
                desc: 'Memory models, pointers, pointer arithmetic, structs, dynamic allocation, and C file streams.',
              },
              {
                icon: Terminal,
                title: 'C++ Programming',
                meta: '25 Topics · Modern C++ STL',
                desc: 'Classes, templates, RAII, operator overloading, STL containers, iterators, and standard algorithms.',
              },
              {
                icon: Layers,
                title: 'Data Structures & Algorithms',
                meta: '35 Topics · Python / C / C++',
                desc: 'Arrays, linked lists, stacks, trees, heaps, graphs, greedy strategies, and dynamic programming.',
              },
            ].map((track) => {
              const Icon = track.icon;
              return (
                <div key={track.title} className="cp-card-interactive p-6 flex flex-col justify-between">
                  <div>
                    <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/70 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                      <Icon className="w-4 h-4" />
                    </div>
                    <p className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400">{track.meta}</p>
                    <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
                      {track.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{track.desc}</p>
                  </div>
                  <Link
                    to="/register"
                    className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    <span>Start track</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Platform Features */}
      <section id="features" className="border-t border-slate-200 dark:border-slate-800/90">
        <div className="max-w-7xl mx-auto px-6 py-16">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">Built for Mastery</p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Everything Required to Learn, Compile, and Prove Competence
            </h2>
          </div>

          <div className="mt-9 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="cp-card p-6">
              <Terminal className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h3 className="mt-3.5 font-display text-base font-bold text-slate-900 dark:text-white">
                Monaco IDE &amp; Judge0 CE Execution
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Write solutions in a full dark-theme Monaco editor and run them securely through our backend Judge0 proxy against visible and hidden test cases.
              </p>
            </div>

            <div className="cp-card p-6">
              <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <h3 className="mt-3.5 font-display text-base font-bold text-slate-900 dark:text-white">
                Zero Question Repetition
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Every MCQ and coding problem issued is fingerprinted in your permanent exposure log so retakes always test fresh scenarios.
              </p>
            </div>

            <div className="cp-card p-6">
              <BarChart3 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <h3 className="mt-3.5 font-display text-base font-bold text-slate-900 dark:text-white">
                Rule-Based Adaptive Analytics
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Identify strong and weak topics instantly with transparent scoring thresholds guiding lesson revision, practice sets, and harder challenges.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0A0F1C]">
        <div className="max-w-7xl mx-auto px-6 py-16">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">Progression Architecture</p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              How CodePath Unlocks Your Growth
            </h2>
          </div>

          <div className="mt-9 grid grid-cols-1 md:grid-cols-4 gap-5">
            {[
              {
                step: '01',
                icon: BookOpen,
                title: 'Study Documentation',
                desc: 'Read structured concepts, syntax rules, worked code blocks, and common pitfalls.',
              },
              {
                step: '02',
                icon: Code2,
                title: 'Practice in the IDE',
                desc: 'Solve topic-level coding drills and take unlimited Practice Tests without risk.',
              },
              {
                step: '03',
                icon: Trophy,
                title: 'Pass Topic & Grand Exams',
                desc: 'Score 50%+ on 30-mark Topic Exams and 60-mark Grand Tests every 5 topics.',
              },
              {
                step: '04',
                icon: Award,
                title: 'Earn Final Certificate',
                desc: 'Complete the 100-mark Full-Syllabus Exam to generate your verified track certificate.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="cp-card p-6">
                  <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                    <span>{item.step}</span>
                    <Icon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Curriculum Scale Stats */}
      <section id="stats" className="border-t border-slate-200 dark:border-slate-800/90">
        <div className="max-w-7xl mx-auto px-6 py-14 grid grid-cols-2 lg:grid-cols-4 gap-6 tabular-nums">
          <div className="cp-card p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Learning Tracks</p>
            <p className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">4</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Python, C, C++ &amp; DSA</p>
          </div>
          <div className="cp-card p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Syllabus Modules</p>
            <p className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">107</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Sequential mastery units</p>
          </div>
          <div className="cp-card p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Test Case Bank</p>
            <p className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">11,770</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Visible &amp; hidden validation</p>
          </div>
          <div className="cp-card p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Exam Threshold</p>
            <p className="mt-1 font-display text-3xl font-bold text-indigo-600 dark:text-indigo-400">50%</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Required to unlock next stage</p>
          </div>
        </div>
      </section>

      {/* Professional Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0A0F1C]">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <CodePathLogo />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Programming Learning, Coding Practice &amp; Adaptive Assessment
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <Link to="/login" className="text-slate-600 dark:text-slate-300 hover:text-indigo-600">
              Student Login
            </Link>
            <Link to="/register" className="text-slate-600 dark:text-slate-300 hover:text-indigo-600">
              Create Account
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
