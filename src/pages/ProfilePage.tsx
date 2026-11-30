import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, CheckCircle2, Flame, Monitor, Moon, Save, Settings as SettingsIcon, Sun, User as UserIcon } from 'lucide-react';
import { Button, ProgressRing, SkeletonBlock } from '../components/ui/Primitives';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { api } from '../services/api';
import { DashboardPayload, UserProfile } from '../types';

const AVAILABLE_TRACKS = [
  { slug: 'python', label: 'Python Programming (24 Topics)' },
  { slug: 'c', label: 'C Programming (23 Topics)' },
  { slug: 'cpp', label: 'C++ Programming (25 Topics)' },
  { slug: 'dsa', label: 'Data Structures & Algorithms (35 Topics)' },
];

export const ProfilePage: React.FC = () => {
  const { user, isDark, toggleTheme, updateProfileState, pushToast } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'settings' ? 'settings' : 'profile';

  const [name, setName] = useState(user?.name || '');
  const [selectedTracks, setSelectedTracks] = useState<string[]>(user?.selected_tracks || []);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get<DashboardPayload>('/dashboard')
      .then((res) => {
        setDashboard(res);
        setName(res.profile.name);
        setSelectedTracks(res.profile.selected_tracks);
      })
      .catch(() => {});
  }, []);

  const switchTab = (tab: 'profile' | 'settings') => {
    if (tab === 'settings') {
      setSearchParams({ tab: 'settings' });
    } else {
      setSearchParams({});
    }
  };

  const toggleTrack = (slug: string) => {
    setSelectedTracks((prev) =>
      prev.includes(slug) ? (prev.length > 1 ? prev.filter((s) => s !== slug) : prev) : [...prev, slug]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put<{ user: UserProfile }>('/profile', {
        name,
        selected_tracks: selectedTracks,
      });
      updateProfileState(res.user);
      pushToast({ type: 'success', title: 'Profile updated' });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Update failed',
        message: err instanceof Error ? err.message : 'Unable to save profile',
      });
    } finally {
      setSaving(false);
    }
  };

  const setColorTheme = (targetDark: boolean) => {
    if (isDark !== targetDark) {
      toggleTheme();
    }
  };

  return (
    <DashboardLayout
      title={activeTab === 'settings' ? 'Workspace Settings' : 'Student Profile'}
      breadcrumb="Account Preferences & Cumulative Academic Record"
      action={
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0D1322] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => switchTab('profile')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'profile'
                ? 'bg-white dark:bg-[#162036] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span>Profile</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab('settings')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'settings'
                ? 'bg-white dark:bg-[#162036] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <SettingsIcon className="w-3.5 h-3.5" />
            <span>Settings</span>
          </button>
        </div>
      }
    >
      {activeTab === 'settings' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 cp-card p-6 space-y-6">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Appearance &amp; Theme
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Choose the interface appearance for CodePath across lessons, analytics, and assessments. The code editor
                remains tuned for high contrast.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setColorTheme(false)}
                className={`text-left rounded-xl border p-4 transition-all space-y-3 ${
                  !isDark
                    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/30 ring-2 ring-indigo-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Sun className="w-4 h-4 text-amber-500" />
                    Light Mode
                  </span>
                  {!isDark && <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
                </div>
                <div className="h-14 rounded-lg border border-slate-200 bg-[#F8FAFC] p-2.5 flex flex-col justify-between">
                  <div className="h-2 w-16 rounded-sm bg-slate-900/80" />
                  <div className="flex gap-1.5">
                    <div className="h-2 flex-1 rounded-sm bg-white border border-slate-200" />
                    <div className="h-2 w-8 rounded-sm bg-indigo-600" />
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setColorTheme(true)}
                className={`text-left rounded-xl border p-4 transition-all space-y-3 ${
                  isDark
                    ? 'border-indigo-500 bg-indigo-950/40 ring-2 ring-indigo-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Moon className="w-4 h-4 text-indigo-400" />
                    Dark Mode
                  </span>
                  {isDark && <CheckCircle2 className="w-4 h-4 text-indigo-400" />}
                </div>
                <div className="h-14 rounded-lg border border-slate-800 bg-[#070B14] p-2.5 flex flex-col justify-between">
                  <div className="h-2 w-16 rounded-sm bg-slate-100/85" />
                  <div className="flex gap-1.5">
                    <div className="h-2 flex-1 rounded-sm bg-[#0D1322] border border-slate-800" />
                    <div className="h-2 w-8 rounded-sm bg-indigo-500" />
                  </div>
                </div>
              </button>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Monitor className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Assessment &amp; IDE Defaults</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] p-3.5">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Passing Standard</p>
                  <p className="mt-1 text-slate-500 dark:text-slate-400">
                    50% aggregate score required on Topic Exams, Grand Tests, and Final Exams.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B14] p-3.5">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Active Tracks</p>
                  <p className="mt-1 text-slate-500 dark:text-slate-400">
                    {selectedTracks.length} selected ({selectedTracks.map((t) => t.toUpperCase()).join(', ')})
                  </p>
                </div>
              </div>
            </div>
          </section>

          <aside className="lg:col-span-5 cp-card p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Account Shortcuts</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Manage your full name and enrolled learning tracks from the Profile tab, or review your assessment ledger
              and performance insights below.
            </p>
            <div className="flex flex-col gap-2.5 pt-1">
              <Button type="button" variant="secondary" onClick={() => switchTab('profile')} className="justify-start">
                <UserIcon className="w-3.5 h-3.5" />
                <span>Edit Name &amp; Enrolled Tracks</span>
              </Button>
              <Link
                to="/exam-history"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
              >
                <Award className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>View Examination History</span>
              </Link>
            </div>
          </aside>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSave} className="lg:col-span-7 cp-card p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Account Information</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Update your student display name and preferred learning tracks.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                value={user?.email || ''}
                disabled
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#070B14]/60 px-3.5 py-2.5 text-sm text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Selected Learning Tracks
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {AVAILABLE_TRACKS.map((tr) => {
                  const active = selectedTracks.includes(tr.slug);
                  return (
                    <button
                      key={tr.slug}
                      type="button"
                      onClick={() => toggleTrack(tr.slug)}
                      className={`text-left rounded-xl border p-3.5 text-xs font-semibold transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span>{tr.label}</span>
                      {active && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <Button type="submit" variant="indigo" size="lg" disabled={saving}>
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </Button>
          </form>

          <div className="lg:col-span-5 space-y-4">
            <div className="cp-card p-6 space-y-5 tabular-nums">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Academic Snapshot
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Verified cumulative progress
                  </p>
                </div>
                {dashboard && (
                  <ProgressRing
                    value={dashboard.stats.overall_percentage}
                    size={80}
                    strokeWidth={7}
                    label="Avg"
                    tone="indigo"
                  />
                )}
              </div>

              {dashboard ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Registration Date</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {new Date(dashboard.profile.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Learning Streak</span>
                    <span className="font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5" /> {dashboard.stats.streak_days} days
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Topics Completed</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {dashboard.stats.topics_completed} / {dashboard.stats.total_topics}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Coding Problems Solved</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {dashboard.stats.coding_solved}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Examinations Passed</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      {dashboard.stats.exam_pass_count} / {dashboard.stats.exams_attempted}
                    </span>
                  </div>
                  <div className="pt-2.5 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Overall Average</span>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {dashboard.stats.overall_percentage}%
                    </span>
                  </div>
                </div>
              ) : (
                <SkeletonBlock className="h-44" />
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};
