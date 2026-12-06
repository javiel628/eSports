import React, { useCallback, useState } from 'react';
import { Award, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './context/AuthContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { LoginPage, RecoverPage, RegisterPage } from './pages/AuthPages';
import {
  HallOfFamePage,
  LeaderboardPage,
  PlayerProfilePage,
  PlayersPage,
  RulesPage,
} from './pages/CommunityPages';
import {
  FixturesPage,
  ResultsPage,
  TournamentDetailPage,
  TournamentsPage,
} from './pages/CompetitionsPages';
import { HomePage } from './pages/HomePage';
import { NotificationCentrePage } from './pages/NotificationCentrePage';
import { PlayerDashboardPage } from './pages/PlayerDashboardPage';
import { AppRoute, ToastNotice } from './types';

function MainShell() {
  const [route, setRoute] = useState<AppRoute>({ view: 'home' });
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const pushToast = useCallback(
    (title: string, message: string, tone: 'info' | 'success' | 'gold' | 'error' = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, title, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    []
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#050814] text-slate-100">
      <Navbar currentView={route.view} onNavigate={navigate} />

      {/* Stylish Futuristic Notification Toast Stack */}
      <div className="fixed top-20 right-4 z-50 space-y-2.5 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-slide-in pointer-events-auto p-4 rounded-xl bg-[#0A1024]/95 backdrop-blur-md border shadow-[0_14px_36px_rgba(0,0,0,0.65)] flex items-start gap-3 ${
              t.tone === 'gold'
                ? 'border-[#EAB308]/70'
                : t.tone === 'error'
                ? 'border-rose-500/70'
                : t.tone === 'success'
                ? 'border-emerald-400/70'
                : 'border-[#00E5FF]/70'
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {t.tone === 'gold' ? (
                <Award className="w-5 h-5 text-[#EAB308]" />
              ) : t.tone === 'error' ? (
                <XCircle className="w-5 h-5 text-rose-400" />
              ) : t.tone === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : (
                <Info className="w-5 h-5 text-[#00E5FF]" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-display text-xs font-bold text-white">{t.title}</div>
              <div className="text-xs text-slate-300 mt-0.5 leading-relaxed">{t.message}</div>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              aria-label="Dismiss notification"
              className="text-slate-500 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <main className="flex-1">
        {route.view === 'home' && <HomePage onNavigate={navigate} />}
        {route.view === 'tournaments' && <TournamentsPage onNavigate={navigate} />}
        {route.view === 'tournament' && route.id && (
          <TournamentDetailPage tournamentId={route.id} onNavigate={navigate} onToast={pushToast} />
        )}
        {route.view === 'fixtures' && <FixturesPage onNavigate={navigate} />}
        {route.view === 'results' && <ResultsPage onNavigate={navigate} />}
        {route.view === 'leaderboard' && <LeaderboardPage onNavigate={navigate} />}
        {route.view === 'players' && <PlayersPage onNavigate={navigate} />}
        {route.view === 'player' && route.id && (
          <PlayerProfilePage playerId={route.id} onNavigate={navigate} />
        )}
        {route.view === 'hall-of-fame' && <HallOfFamePage onNavigate={navigate} />}
        {route.view === 'rules' && <RulesPage />}
        {route.view === 'login' && <LoginPage onNavigate={navigate} onToast={pushToast} />}
        {route.view === 'register' && <RegisterPage onNavigate={navigate} onToast={pushToast} />}
        {route.view === 'recover' && <RecoverPage onNavigate={navigate} />}
        {route.view === 'dashboard' && (
          <PlayerDashboardPage onNavigate={navigate} onToast={pushToast} />
        )}
        {route.view === 'notifications' && <NotificationCentrePage onNavigate={navigate} />}
        {route.view === 'admin-login' && (
          <AdminLoginPage onNavigate={navigate} onToast={pushToast} />
        )}
        {route.view === 'admin-dashboard' && (
          <AdminDashboardPage onNavigate={navigate} onToast={pushToast} />
        )}
      </main>

      <Footer onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <MainShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
