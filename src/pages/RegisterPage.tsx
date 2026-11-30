import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Moon, Sun } from 'lucide-react';
import { CodePathLogo } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import { ApiError } from '../services/api';

const TRACK_OPTIONS = [
  { slug: 'python', label: 'Python Programming' },
  { slug: 'c', label: 'C Programming' },
  { slug: 'cpp', label: 'C++ Programming' },
  { slug: 'dsa', label: 'Data Structures & Algorithms' },
];

export const RegisterPage: React.FC = () => {
  const { user, register, loading, isDark, toggleTheme, pushToast } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedTracks, setSelectedTracks] = useState<string[]>(['python', 'c', 'cpp', 'dsa']);
  const [error, setError] = useState('');

  if (user) return <Navigate to="/dashboard" replace />;

  const toggleTrack = (slug: string) => {
    setSelectedTracks((prev) => {
      if (prev.includes(slug)) {
        return prev.length > 1 ? prev.filter((s) => s !== slug) : prev;
      }
      return [...prev, slug];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await register(name.trim(), email.trim(), password, selectedTracks);
      pushToast({ type: 'success', title: 'Welcome to CodePath! Topic 1 is unlocked across your tracks.' });
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to register right now.');
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F8FAFC] dark:bg-[#070B14]">
      <div className="hidden lg:flex lg:col-span-5 bg-[#0B1120] text-slate-100 p-12 flex-col justify-between border-r border-slate-800">
        <div>
          <Link to="/" className="inline-flex">
            <CodePathLogo light />
          </Link>
          <h2 className="mt-12 font-display text-3xl font-bold leading-tight text-white">
            Start building verifiable engineering skills.
          </h2>
          <p className="mt-4 text-sm text-slate-400 leading-relaxed max-w-md">
            Create your student account to unlock Topic 1 in all four learning tracks and persist every submission and examination attempt.
          </p>
        </div>

        <div className="space-y-3 text-xs text-slate-300">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>Topic Exams, Practice Tests, Grand Tests &amp; Final Exams</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>Personal analytics &amp; adaptive recommendations</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>Private account isolation for all student records</span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 flex flex-col justify-center items-center p-6 sm:p-10 relative">
        <button
          type="button"
          onClick={toggleTheme}
          className="absolute top-6 right-6 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Toggle theme"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <div className="w-full max-w-lg cp-card p-8 cp-page-enter">
          <div className="lg:hidden mb-6">
            <Link to="/">
              <CodePathLogo />
            </Link>
          </div>

          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Create Student Account</h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Select your primary tracks and begin Topic 1 right away.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Maya Lin"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="maya@codepath.edu"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Selected Learning Tracks
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TRACK_OPTIONS.map((t) => {
                  const active = selectedTracks.includes(t.slug);
                  return (
                    <button
                      key={t.slug}
                      type="button"
                      onClick={() => toggleTrack(t.slug)}
                      className={`text-left rounded-lg border px-3 py-2 text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <span>{t.label}</span>
                      {active && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              <span>{loading ? 'Creating account...' : 'Start Learning'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
