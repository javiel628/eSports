import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, Volume2, VolumeX } from 'lucide-react';
import { getCategoryIcon } from '../components/NotificationBell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { playNotificationChime } from '../lib/sound';
import { AppRoute, NotificationItem } from '../types';

export function NotificationCentrePage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const { role, setUnreadNotifications } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [muteAnnouncements, setMuteAnnouncements] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const data = await apiRequest<{
        notifications: NotificationItem[];
        unreadCount: number;
        preferences: { sound_enabled: number; mute_announcements: number };
      }>('/player/notifications');
      setItems(data.notifications);
      setUnreadCount(data.unreadCount);
      setUnreadNotifications(data.unreadCount);
      setSoundEnabled(Boolean(data.preferences?.sound_enabled ?? 1));
      setMuteAnnouncements(Boolean(data.preferences?.mute_announcements ?? 0));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (role !== 'player') {
      onNavigate({ view: 'login' });
      return;
    }
    void load();
  }, [role]);

  const updatePrefs = async (nextSound: boolean, nextMuteAnn: boolean) => {
    setSoundEnabled(nextSound);
    setMuteAnnouncements(nextMuteAnn);
    await apiRequest('/player/notifications/preferences', {
      method: 'PATCH',
      body: { soundEnabled: nextSound, muteAnnouncements: nextMuteAnn, inAppAlerts: true },
    });
    if (nextSound) playNotificationChime(true);
  };

  const visible = items.filter((n) => {
    if (filter === 'unread') return n.is_read === 0;
    if (filter === 'read') return n.is_read === 1;
    return true;
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-display font-bold text-[#00E5FF]">
            <Bell className="w-4 h-4" />
            NOTIFICATION CENTRE
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            Alerts & Match Updates
          </h1>
          <p className="text-sm text-slate-400 mt-1 tabular-nums">
            {unreadCount} unread notifications across tournaments, fixtures, results, and achievements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void updatePrefs(!soundEnabled, muteAnnouncements)}
            className="px-3.5 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] hover:border-[#00E5FF] text-xs font-semibold text-slate-200 flex items-center gap-2"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-[#00E5FF]" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
            {soundEnabled ? 'Sound On' : 'Muted'}
          </button>

          <button
            type="button"
            onClick={() => void updatePrefs(soundEnabled, !muteAnnouncements)}
            className={`px-3.5 py-2 rounded-lg border text-xs font-semibold ${
              muteAnnouncements
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-300'
                : 'bg-[#050814] border-[#1E2D52] text-slate-300'
            }`}
          >
            {muteAnnouncements ? 'Announcements Muted' : 'Announcements Active'}
          </button>

          <button
            type="button"
            onClick={async () => {
              await apiRequest('/player/notifications/read-all', { method: 'POST' });
              await load();
            }}
            className="px-4 py-2 rounded-lg bg-[#1D6FFF] hover:bg-[#00E5FF] hover:text-[#050814] text-white text-xs font-display font-bold flex items-center gap-1.5 transition-colors"
          >
            <CheckCheck className="w-4 h-4" />
            Mark All Read
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 p-1 rounded-lg bg-[#0A1024] border border-[#1E2D52] w-fit">
        {[
          ['all', `All (${items.length})`],
          ['unread', `Unread (${unreadCount})`],
          ['read', `Read (${items.length - unreadCount})`],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k as any)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              filter === k ? 'bg-[#00E5FF] text-[#050814]' : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="p-12 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-center text-slate-400">
          No notifications in this view.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((n) => (
            <div
              key={n.id}
              className={`p-5 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                n.is_read
                  ? 'bg-[#0A1024] border-[#1E2D52] opacity-85'
                  : 'bg-[#0F1730] border-[#00E5FF]/50 shadow-[0_0_24px_rgba(0,229,255,0.08)]'
              }`}
            >
              <div className="flex items-start gap-4">
                <div className="p-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] shrink-0">
                  {getCategoryIcon(n.category)}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`font-display text-sm font-bold ${n.category === 'achievement' ? 'text-[#EAB308]' : 'text-white'}`}>
                      {n.title}
                    </span>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      {n.created_at.replace('T', ' ').slice(0, 16)} UTC
                    </span>
                    {!n.is_read && <span className="text-xs font-mono text-[#00E5FF] font-bold">UNREAD</span>}
                  </div>
                  <p className="text-sm text-slate-300">{n.message}</p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/player/notifications/${n.id}/read`, { method: 'PATCH' });
                      await load();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#050814] border border-[#1E2D52] hover:border-[#00E5FF] text-xs font-semibold text-slate-300"
                  >
                    Mark Read
                  </button>
                )}
                {n.link_view && (
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: n.link_view as any, id: n.link_id ?? undefined })}
                    className="px-3.5 py-1.5 rounded-lg bg-[#1D6FFF] hover:bg-[#00E5FF] hover:text-[#050814] text-white text-xs font-display font-bold"
                  >
                    Open
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
