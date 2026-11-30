import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastContainer } from './components/ToastContainer';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AssessmentCatalogPage } from './pages/AssessmentCatalogPage';
import { CodingPracticePage } from './pages/CodingPracticePage';
import { CompilerPage } from './pages/CompilerPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExamHistoryPage } from './pages/ExamHistoryPage';
import { ExamResultPage } from './pages/ExamResultPage';
import { ExamRunnerPage } from './pages/ExamRunnerPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { McqPracticePage } from './pages/McqPracticePage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { TopicLearningPage } from './pages/TopicLearningPage';
import { TrackSyllabusPage } from './pages/TrackSyllabusPage';
import { TracksPage } from './pages/TracksPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ToastContainer />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tracks"
            element={
              <ProtectedRoute>
                <TracksPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tracks/:trackSlug"
            element={
              <ProtectedRoute>
                <TrackSyllabusPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tracks/:trackSlug/topics/:topicSlug"
            element={
              <ProtectedRoute>
                <TopicLearningPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/coding-practice"
            element={
              <ProtectedRoute>
                <CodingPracticePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/compiler"
            element={
              <ProtectedRoute>
                <CompilerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mcq-practice"
            element={
              <ProtectedRoute>
                <McqPracticePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/practice-tests"
            element={
              <ProtectedRoute>
                <AssessmentCatalogPage mode="practice" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/grand-tests"
            element={
              <ProtectedRoute>
                <AssessmentCatalogPage mode="grand" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/final-exam"
            element={
              <ProtectedRoute>
                <AssessmentCatalogPage mode="final" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/exam/:examType/:examDefinitionId"
            element={
              <ProtectedRoute>
                <ExamRunnerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/exam-results/:resultId"
            element={
              <ProtectedRoute>
                <ExamResultPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/exam-history"
            element={
              <ProtectedRoute>
                <ExamHistoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/analytics"
            element={
              <ProtectedRoute>
                <AnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
