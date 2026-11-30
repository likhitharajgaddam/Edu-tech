import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Moon, Sun } from 'lucide-react';
import { CodePathLogo } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import { ApiError } from '../services/api';

export const LoginPage: React.FC = () => {
  const { user, login, loading, isDark, toggleTheme, pushToast } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (user) return <Navigate to="/dashboard" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(email.trim(), password);
      pushToast({ type: 'success', title: 'Signed in to CodePath' });
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to reach server.');
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F8FAFC] dark:bg-[#070B14]">
      {/* Left Brand Showcase Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#0B1120] text-slate-100 p-12 flex-col justify-between border-r border-slate-800">
        <div>
          <Link to="/" className="inline-flex">
            <CodePathLogo light />
          </Link>
          <h2 className="mt-12 font-display text-3xl font-bold leading-tight text-white">
            Structured mastery across Python, C, C++, and DSA.
          </h2>
          <p className="mt-4 text-sm text-slate-400 leading-relaxed max-w-md">
            Continue your sequential learning modules, compile solutions in the Monaco IDE, and track every exam score in one place.
          </p>
        </div>

        <div className="space-y-3 text-xs text-slate-300">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>107 curriculum modules with locked mastery milestones</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>Strict no-repetition fingerprinted question engine</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>Verified certificates on Final Examination pass</span>
          </div>
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="lg:col-span-7 flex flex-col justify-center items-center p-6 sm:p-10 relative">
        <button
          type="button"
          onClick={toggleTheme}
          className="absolute top-6 right-6 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Toggle theme"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <div className="w-full max-w-md cp-card p-8 cp-page-enter">
          <div className="lg:hidden mb-6">
            <Link to="/">
              <CodePathLogo />
            </Link>
          </div>

          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Sign in to CodePath</h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Access your personal dashboard, compiler workspace, and exam records.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@codepath.edu"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              <span>{loading ? 'Signing in...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Demo Student Account</p>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                alex@codepath.edu · CodePath123!
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEmail('alex@codepath.edu');
                setPassword('CodePath123!');
                setError('');
              }}
              className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1322] px-3 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors"
            >
              Use Demo
            </button>
          </div>

          <p className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">
            New to CodePath?{' '}
            <Link to="/register" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
              Create student account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
