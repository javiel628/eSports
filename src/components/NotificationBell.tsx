import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  Calendar,
  CheckCircle2,
  Info,
  Megaphone,
  ShieldAlert,
  TrendingUp,
  Trophy,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { playNotificationChime } from '../lib/sound';
import { AppRoute, NotificationItem } from '../types';

export function getCategoryIcon(category: string) {
  switch (category) {
    case 'account':
      return <UserCheck className="w-4 h-4 text-[#00E5FF]" />;
    case 'tournament':
      return <Trophy className="w-4 h-4 text-[#EAB308]" />;
    case 'fixture':
    case 'match_reminder':
      return <Calendar className="w-4 h-4 text-[#1D6FFF]" />;
    case 'result_submitted':
      return <Info className="w-4 h-4 text-[#00E5FF]" />;
    case 'result_approved':
      return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
    case 'result_rejected':
      return <XCircle className="w-4 h-4 text-rose-400" />;
    case 'dispute_update':
      return <AlertTriangle className="w-4 h-4 text-amber-400" />;
    case 'leaderboard':
      return <TrendingUp className="w-4 h-4 text-[#00E5FF]" />;
    case 'achievement':
      return <Award className="w-4 h-4 text-[#EAB308]" />;
    case 'announcement':
      return <Megaphone className="w-4 h-4 text-[#00E5FF]" />;
    default:
      return <ShieldAlert className="w-4 h-4 text-[#1D6FFF]" />;
  }
}

export function NotificationBell({
  onNavigate,
}: {
  onNavigate: (route: AppRoute) => void;
}) {
  const { role, unreadNotifications, setUnreadNotifications } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const prevCountRef = useRef<number>(0);
  const panelRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    if (role !== 'player') return;
    try {
      const data = await apiRequest<{
        notifications: NotificationItem[];
        unreadCount: number;
        preferences: { sound_enabled: number };
      }>('/player/notifications');
      setItems(data.notifications.slice(0, 6));
      setUnreadNotifications(data.unreadCount);
      const sound = Boolean(data.preferences?.sound_enabled ?? 1);
      setSoundEnabled(sound);
      if (data.unreadCount > prevCountRef.current && prevCountRef.current >= 0) {
        playNotificationChime(sound);
      }
      prevCountRef.current = data.unreadCount;
    } catch {
      // ignore polling error
    }
  };

  useEffect(() => {
    if (role !== 'player') {
      prevCountRef.current = 0;
      setItems([]);
      return;
    }
    void fetchNotifications();
    const timer = window.setInterval(() => {
      void fetchNotifications();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [role]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const markRead = async (item: NotificationItem) => {
    try {
      if (!item.is_read) {
        await apiRequest(`/player/notifications/${item.id}/read`, { method: 'PATCH' });
        setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: 1 } : n)));
        setUnreadNotifications(Math.max(0, unreadNotifications - 1));
      }
    } catch {
      // ignore
    }
    setOpen(false);
    if (item.link_view) {
      onNavigate({ view: item.link_view as any, id: item.link_id ?? undefined });
    } else {
      onNavigate({ view: 'notifications' });
    }
  };

  if (role !== 'player') {
    return (
      <button
        type="button"
        onClick={() => onNavigate({ view: 'login' })}
        aria-label="Sign in to view notifications"
        className="relative p-2.5 rounded-lg bg-[#0A1024] border border-[#1E2D52] hover:border-[#00E5FF] text-slate-300 hover:text-[#00E5FF] transition-colors shrink-0"
      >
        <Bell className="w-4 h-4" />
      </button>
    );
  }

  return (
    <div className="relative shrink-0" ref={panelRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          void fetchNotifications();
        }}
        aria-label="Open notifications"
        className={`relative p-2.5 rounded-lg bg-[#0A1024] border transition-colors ${
          unreadNotifications > 0
            ? 'border-[#00E5FF]/60 text-[#00E5FF] shadow-[0_0_16px_rgba(0,229,255,0.2)]'
            : 'border-[#1E2D52] text-slate-300 hover:border-[#00E5FF] hover:text-[#00E5FF]'
        }`}
      >
        <Bell className="w-4 h-4" />
        {unreadNotifications > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded bg-[#00E5FF] text-[#050814] font-mono text-[11px] font-bold flex items-center justify-center tabular-nums">
            {unreadNotifications > 99 ? '99+' : unreadNotifications}
          </span>
        )}
      </button>

      {open && (
        <div className="animate-slide-in absolute right-0 mt-3 w-80 sm:w-96 bg-[#0A1024] border border-[#1E2D52] shadow-[0_18px_48px_rgba(0,0,0,0.65)] rounded-xl overflow-hidden z-50">
          <div className="px-4 py-3 border-b border-[#1E2D52] flex items-center justify-between bg-[#0F1730]">
            <div>
              <h3 className="font-display text-sm font-bold text-white">Notifications</h3>
              <p className="text-xs text-slate-400 tabular-nums">
                {unreadNotifications} unread · {soundEnabled ? 'Sound on' : 'Muted'}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiRequest('/player/notifications/read-all', { method: 'POST' });
                setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
                setUnreadNotifications(0);
              }}
              className="text-xs font-semibold text-[#00E5FF] hover:text-white transition-colors whitespace-nowrap"
            >
              Mark all read
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#1E2D52]/70">
            {items.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-400">
                No notifications yet. Tournament and match updates appear here.
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void markRead(item)}
                  className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-[#0F1730] transition-colors ${
                    item.is_read ? 'opacity-75' : 'bg-[#1D6FFF]/10'
                  }`}
                >
                  <div className="mt-0.5 p-2 rounded-lg bg-[#050814] border border-[#1E2D52] shrink-0">
                    {getCategoryIcon(item.category)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-sm font-semibold truncate ${item.category === 'achievement' ? 'text-[#EAB308]' : 'text-white'}`}>
                        {item.title}
                      </span>
                      {!item.is_read && (
                        <span className="text-[11px] font-mono text-[#00E5FF] shrink-0">NEW</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5 line-clamp-2">{item.message}</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-1 tabular-nums">
                      {item.created_at.replace('T', ' ').slice(0, 16)} UTC
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="px-4 py-2.5 bg-[#0F1730] border-t border-[#1E2D52]">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate({ view: 'notifications' });
              }}
              className="w-full py-2 text-xs font-display font-bold text-center text-[#050814] bg-[#00E5FF] hover:bg-white rounded-lg transition-colors"
            >
              Open Notification Centre
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
