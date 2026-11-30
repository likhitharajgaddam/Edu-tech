import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, CheckCircle2, Lock, Trophy } from 'lucide-react';
import { ProgressBar, SkeletonBlock } from '../components/ui/Primitives';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { api } from '../services/api';
import { TrackSummary } from '../types';

export const TracksPage: React.FC = () => {
  const [tracks, setTracks] = useState<TrackSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<{ tracks: TrackSummary[] }>('/tracks')
      .then((res) => setTracks(res.tracks))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout title="My Learning Tracks" breadcrumb="Curriculum · Four Independent Mastery Paths">
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <SkeletonBlock key={i} className="h-56" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {tracks.map((tr) => {
            const pct = tr.total_topics ? Math.round((tr.completed_topics / tr.total_topics) * 100) : 0;
            return (
              <div key={tr.id} className="cp-card-interactive p-6 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    Languages: {(tr.supported_languages || []).join(' / ')} · {tr.total_topics} Topics
                  </p>
                  <h2 className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-white">{tr.title}</h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{tr.description}</p>

                  <div className="mt-5">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>Topic Exams Passed</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {tr.completed_topics} / {tr.total_topics} ({pct}%)
                      </span>
                    </div>
                    <ProgressBar value={pct} className="mt-2" />
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      Grand Tests: {tr.grand_tests_passed}/{tr.grand_tests_total}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      {tr.final_exam_passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : tr.final_exam_unlocked ? (
                        <Award className="w-3.5 h-3.5 text-blue-600" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      Final Exam: {tr.final_exam_passed ? 'Certified' : tr.final_exam_unlocked ? 'Unlocked' : 'Locked'}
                    </span>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {tr.unlocked_topics} of {tr.total_topics} unlocked
                  </span>
                  <Link
                    to={`/tracks/${tr.slug}`}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
                  >
                    <span>Open Syllabus</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
};
