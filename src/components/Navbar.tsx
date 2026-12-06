import React, { useState } from 'react';
import { LogOut, Menu, Shield, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppRoute, AppView } from '../types';
import { BrandLogo } from './BrandLogo';
import { NotificationBell } from './NotificationBell';

const NAV_ITEMS: Array<{ label: string; view: AppView }> = [
  { label: 'Home', view: 'home' },
  { label: 'Tournaments', view: 'tournaments' },
  { label: 'Fixtures', view: 'fixtures' },
  { label: 'Results', view: 'results' },
  { label: 'Leaderboard', view: 'leaderboard' },
  { label: 'Players', view: 'players' },
  { label: 'Hall of Fame', view: 'hall-of-fame' },
  { label: 'Rules', view: 'rules' },
];

export function Navbar({
  currentView,
  onNavigate,
}: {
  currentView: AppView;
  onNavigate: (route: AppRoute) => void;
}) {
  const { role, player, admin, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (view: AppView) => {
    setMobileOpen(false);
    onNavigate({ view });
  };

  return (
    <header className="sticky top-0 z-40 bg-[#050814]/95 backdrop-blur-md border-b border-[#1E2D52]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Crest + Single-Line Wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] rounded-lg"
        >
          <BrandLogo size={34} />
          <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white">
            NEXTGEN <span className="text-[#00E5FF]">ESPORTS</span>
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav className="hidden lg:flex items-center gap-5 text-sm font-semibold">
          {NAV_ITEMS.map((item) => {
            const active = currentView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => go(item.view)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  active
                    ? 'text-[#00E5FF] border-[#00E5FF]'
                    : 'text-slate-300 border-transparent hover:text-white hover:border-[#1D6FFF]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Notification Bell + Account / Auth Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          <NotificationBell onNavigate={onNavigate} />

          {role === 'guest' && (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => go('login')}
                className="px-3.5 py-2 text-xs font-display font-bold text-slate-200 hover:text-[#00E5FF] border border-[#1E2D52] hover:border-[#00E5FF] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => go('register')}
                className="px-4 py-2 text-xs font-display font-bold text-[#050814] bg-[#00E5FF] hover:bg-white rounded-lg shadow-[0_0_18px_rgba(0,229,255,0.28)] transition-colors whitespace-nowrap shrink-0"
              >
                Register
              </button>
            </div>
          )}

          {role === 'player' && player && (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => go('dashboard')}
                className="flex items-center gap-2 px-3.5 py-2 text-xs font-display font-bold text-white bg-[#1D6FFF] hover:bg-[#00E5FF] hover:text-[#050814] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5" />
                <span className="max-w-[110px] truncate">{player.gamingUsername}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  go('home');
                }}
                aria-label="Logout"
                className="p-2 text-slate-400 hover:text-rose-400 border border-[#1E2D52] rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}

          {role === 'administrator' && admin?.adminIdentifier === '254112167030' && (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => go('admin-dashboard')}
                className="flex items-center gap-2 px-3.5 py-2 text-xs font-display font-bold text-[#050814] bg-[#EAB308] hover:bg-white rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Admin Panel</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  go('home');
                }}
                aria-label="Admin Logout"
                className="p-2 text-slate-400 hover:text-rose-400 border border-[#1E2D52] rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-2.5 rounded-lg bg-[#0A1024] border border-[#1E2D52] text-slate-200 hover:text-[#00E5FF]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-[#0A1024] border-b border-[#1E2D52] px-4 py-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.view}
                type="button"
                onClick={() => go(item.view)}
                className={`px-3 py-2.5 text-sm font-semibold rounded-lg text-left border transition-colors ${
                  currentView === item.view
                    ? 'bg-[#1D6FFF]/20 border-[#00E5FF] text-[#00E5FF]'
                    : 'bg-[#050814] border-[#1E2D52] text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-[#1E2D52] flex flex-wrap gap-2">
            {role === 'guest' && (
              <>
                <button
                  type="button"
                  onClick={() => go('login')}
                  className="flex-1 py-2.5 text-sm font-display font-bold text-white bg-[#0F1730] border border-[#1E2D52] rounded-lg"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => go('register')}
                  className="flex-1 py-2.5 text-sm font-display font-bold text-[#050814] bg-[#00E5FF] rounded-lg"
                >
                  Register
                </button>
              </>
            )}
            {role === 'player' && (
              <>
                <button
                  type="button"
                  onClick={() => go('dashboard')}
                  className="flex-1 py-2.5 text-sm font-display font-bold text-white bg-[#1D6FFF] rounded-lg"
                >
                  Player Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => go('notifications')}
                  className="px-4 py-2.5 text-sm font-semibold text-[#00E5FF] bg-[#0F1730] border border-[#1E2D52] rounded-lg"
                >
                  Alerts
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    go('home');
                  }}
                  className="px-4 py-2.5 text-sm font-semibold text-rose-400 bg-[#0F1730] border border-[#1E2D52] rounded-lg"
                >
                  Logout
                </button>
              </>
            )}
            {role === 'administrator' && admin?.adminIdentifier === '254112167030' && (
              <>
                <button
                  type="button"
                  onClick={() => go('admin-dashboard')}
                  className="flex-1 py-2.5 text-sm font-display font-bold text-[#050814] bg-[#EAB308] rounded-lg"
                >
                  Admin Console
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    go('home');
                  }}
                  className="px-4 py-2.5 text-sm font-semibold text-rose-400 bg-[#0F1730] border border-[#1E2D52] rounded-lg"
                >
                  Logout
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
