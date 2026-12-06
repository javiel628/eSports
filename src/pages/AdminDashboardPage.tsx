import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Crown,
  Edit,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Send,
  Settings,
  Shield,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, readFileAsDataUrl } from '../lib/api';
import { AppRoute } from '../types';
import { CountrySelect, CustomSelect, SelectOption } from '../components/CustomSelect';
import { CountryFlag } from '../components/CountryFlag';
import { ResilientImage } from '../components/ResilientImage';

type AdminSection =
  | 'overview'
  | 'players'
  | 'tournaments'
  | 'registrations'
  | 'fixtures'
  | 'submissions'
  | 'scores'
  | 'disputes'
  | 'leaderboard'
  | 'hall-of-fame'
  | 'announcements'
  | 'notifications'
  | 'rules'
  | 'whatsapp-bot'
  | 'settings'
  | 'audit-logs';

const ADMIN_NAV: Array<{ id: AdminSection; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'players', label: 'Players', icon: <Users className="w-4 h-4" /> },
  { id: 'tournaments', label: 'Tournaments', icon: <Trophy className="w-4 h-4" /> },
  { id: 'registrations', label: 'Registrations', icon: <UserCheck className="w-4 h-4" /> },
  { id: 'fixtures', label: 'Fixtures', icon: <Calendar className="w-4 h-4" /> },
  { id: 'submissions', label: 'Match Results', icon: <ClipboardCheck className="w-4 h-4" /> },
  { id: 'scores', label: 'Score Management', icon: <Edit className="w-4 h-4" /> },
  { id: 'disputes', label: 'Disputes', icon: <AlertTriangle className="w-4 h-4" /> },
  { id: 'leaderboard', label: 'Leaderboard', icon: <BarChart3 className="w-4 h-4" /> },
  { id: 'hall-of-fame', label: 'Hall of Fame', icon: <Crown className="w-4 h-4" /> },
  { id: 'announcements', label: 'Announcements', icon: <Megaphone className="w-4 h-4" /> },
  { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
  { id: 'rules', label: 'Tournament Rules', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'whatsapp-bot', label: 'WhatsApp Bot', icon: <MessageCircle className="w-4 h-4" /> },
  { id: 'settings', label: 'Website Settings', icon: <Settings className="w-4 h-4" /> },
  { id: 'audit-logs', label: 'Activity Logs', icon: <Activity className="w-4 h-4" /> },
];

export function AdminDashboardPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (route: AppRoute) => void;
  onToast: (title: string, message: string, tone?: 'info' | 'success' | 'gold' | 'error') => void;
}) {
  const { role, admin, logout } = useAuth();
  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<any>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [playerSearch, setPlayerSearch] = useState('');
  const [playerCountryFilter, setPlayerCountryFilter] = useState('');
  const [playerStatusFilter, setPlayerStatusFilter] = useState('all');
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [fixtures, setFixtures] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [scoreTrail, setScoreTrail] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [hallOfFame, setHallOfFame] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [rulesVersions, setRulesVersions] = useState<any[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Form states
  const [newTourney, setNewTourney] = useState({
    name: '',
    description: '',
    format: 'knockout',
    status: 'registration_open',
    maxPlayers: 16,
    startDate: '2026-12-25',
    matchRules: '10-minute Dream Team match. Official admin score review.',
    prizeInfo: 'Championship Gold Trophy',
    bannerDataUrl: '',
  });
  const [newFixture, setNewFixture] = useState({
    tournamentId: '',
    homePlayerId: '',
    awayPlayerId: '',
    stage: 'Matchday 1',
    scheduledDate: '2026-12-15',
    scheduledTime: '19:00 UTC',
  });
  const [scoreForm, setScoreForm] = useState({
    fixtureId: '',
    homeScore: '0',
    awayScore: '0',
    isWalkover: false,
    reason: '',
  });
  const [lbAdjust, setLbAdjust] = useState({ playerId: '', adjustment: '0', reason: '' });
  const [hofForm, setHofForm] = useState({
    tournamentName: '',
    seasonLabel: 'Season 4 · 2026',
    championPlayerId: '',
    runnerUpPlayerId: '',
    trophyTitle: '',
    finalScore: '',
    recordNotes: '',
  });
  const [annForm, setAnnForm] = useState({ title: '', content: '', category: 'announcement', isPinned: true });
  const [notifForm, setNotifForm] = useState({ title: '', message: '', playerId: '' });
  const [rulesForm, setRulesForm] = useState({ version: 'v1.1', title: 'Updated Official Rules', rulesText: '' });
  const [twoFaSecret, setTwoFaSecret] = useState('');
  const [recoveryOutput, setRecoveryOutput] = useState('');
  const [botState, setBotState] = useState<{
    status: string;
    pairingCode: string | null;
    pairingPhone: string | null;
    connectedPhone: string | null;
    connectedName: string | null;
    lastError: string | null;
    updatedAt: string;
    recentDeliveries?: Array<{
      timestamp: string;
      target: string;
      kind: 'dm' | 'group';
      sent: boolean;
      error?: string;
    }>;
  } | null>(null);
  const [botPhoneInput, setBotPhoneInput] = useState('254112167030');
  const [botBusy, setBotBusy] = useState(false);
  const [botTestPhone, setBotTestPhone] = useState('');
  const [botTestMsg, setBotTestMsg] = useState('NEXTGEN ESPORTS WhatsApp Bot check: OTP delivery is active.');
  const [waGroupConfig, setWaGroupConfig] = useState({
    groupJid: '',
    groupName: '',
    inviteUrl: 'https://chat.whatsapp.com/CZn9zoBQemvEAbl5tdRoKg?s=cl&p=a&iam=2',
    autoResults: true,
    autoApprovals: true,
    autoDisputes: true,
    autoFixtures: true,
    autoAnnouncements: true,
  });
  const [joinedGroups, setJoinedGroups] = useState<Array<{ jid: string; subject: string; participantCount: number }>>([]);
  const [groupBusy, setGroupBusy] = useState(false);

  const loadAll = async () => {
    try {
      const [
        ov,
        pl,
        tr,
        reg,
        fx,
        sub,
        sat,
        disp,
        lb,
        hof,
        ann,
        rul,
        setg,
        logs,
        botRes,
        grpRes,
      ] = await Promise.all([
        apiRequest('/admin/overview'),
        apiRequest('/admin/players'),
        apiRequest('/admin/tournaments'),
        apiRequest('/admin/registrations'),
        apiRequest('/admin/fixtures'),
        apiRequest('/admin/submissions'),
        apiRequest('/admin/score-audit-trail'),
        apiRequest('/admin/disputes'),
        apiRequest('/leaderboard'),
        apiRequest('/hall-of-fame'),
        apiRequest('/announcements'),
        apiRequest('/rules'),
        apiRequest('/admin/settings'),
        apiRequest('/admin/audit-logs'),
        apiRequest('/admin/whatsapp-bot/status'),
        apiRequest('/admin/whatsapp-bot/groups'),
      ]);

      setOverview(ov);
      setPlayers(pl.players);
      setTournaments(tr.tournaments);
      setRegistrations(reg.registrations);
      setFixtures(fx.fixtures);
      setSubmissions(sub.submissions);
      setScoreTrail(sat.trail);
      setDisputes(disp.disputes);
      setLeaderboard(lb.leaderboard);
      setHallOfFame(hof.entries);
      setAnnouncements(ann.announcements);
      setRulesVersions(rul.versions);
      setSettings(setg.settings);
      setAuditLogs(logs.logs);
      setBotState(botRes.bot);
      if (grpRes?.config) setWaGroupConfig(grpRes.config);
      if (Array.isArray(grpRes?.groups)) setJoinedGroups(grpRes.groups);

      if (rul.versions.length > 0 && !rulesForm.rulesText) {
        setRulesForm((prev) => ({ ...prev, rulesText: rul.versions[0].rules.join('\n') }));
      }
      if (!newFixture.tournamentId && tr.tournaments.length > 0) {
        setNewFixture((prev) => ({ ...prev, tournamentId: String(tr.tournaments[0].id) }));
      }
      if (!scoreForm.fixtureId && fx.fixtures.length > 0) {
        setScoreForm((prev) => ({ ...prev, fixtureId: String(fx.fixtures[0].id) }));
      }
      if (!lbAdjust.playerId && pl.players.length > 0) {
        setLbAdjust((prev) => ({ ...prev, playerId: String(pl.players[0].player_id) }));
      }
      if (!hofForm.championPlayerId && pl.players.length > 0) {
        setHofForm((prev) => ({ ...prev, championPlayerId: String(pl.players[0].player_id) }));
      }
    } catch (err: any) {
      onToast('Admin Error', err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (role !== 'administrator' || admin?.adminIdentifier !== '254112167030') {
      onNavigate({ view: 'admin-login' });
      return;
    }
    void loadAll();
  }, [role, admin?.adminIdentifier]);

  const botStatusRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    botStatusRef.current = botState?.status;
  }, [botState?.status]);

  useEffect(() => {
    if (section !== 'whatsapp-bot' && botState?.status !== 'connecting' && botState?.status !== 'pairing_ready') {
      return;
    }
    const timer = setInterval(async () => {
      try {
        const res = await apiRequest<{ bot: any }>('/admin/whatsapp-bot/status');
        const wasConnected = botStatusRef.current === 'connected';
        const isNowConnected = res.bot?.status === 'connected';
        botStatusRef.current = res.bot?.status;
        setBotState(res.bot);
        if (!wasConnected && isNowConnected) {
          onToast(
            'WhatsApp Bot Connected',
            `Linked to ${res.bot.connectedPhone || 'WhatsApp'}. Verification OTPs & Group Updates are ready.`,
            'success'
          );
          void apiRequest<{ config: any; groups: any[] }>('/admin/whatsapp-bot/groups')
            .then((g) => {
              if (g?.config) setWaGroupConfig(g.config);
              if (Array.isArray(g?.groups)) setJoinedGroups(g.groups);
            })
            .catch(() => {});
        }
      } catch {
        // ignore transient polling failure
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [section, botState?.status]);

  if (loading || !overview) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="h-96 rounded-2xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
      </div>
    );
  }

  const m = overview.metrics;

  const tournamentFormatOptions: SelectOption[] = [
    { value: 'knockout', label: 'Knockout' },
    { value: 'league', label: 'League' },
    { value: 'group_stage', label: 'Group Stage' },
    { value: 'custom', label: 'Custom' },
  ];

  const tournamentCreateStatusOptions: SelectOption[] = [
    { value: 'upcoming', label: 'Upcoming' },
    { value: 'registration_open', label: 'Registration Open' },
    { value: 'in_progress', label: 'In Progress' },
  ];

  const tournamentStatusOptions: SelectOption[] = [
    { value: 'upcoming', label: 'Upcoming' },
    { value: 'registration_open', label: 'Registration Open' },
    { value: 'registration_closed', label: 'Registration Closed' },
    { value: 'in_progress', label: 'In Progress' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'archived', label: 'Archived' },
  ];

  const fixtureStatusOptions: SelectOption[] = [
    { value: 'scheduled', label: 'Scheduled' },
    { value: 'live', label: 'Live' },
    { value: 'awaiting_result', label: 'Awaiting Result' },
    { value: 'result_submitted', label: 'Result Submitted' },
    { value: 'under_review', label: 'Under Review' },
    { value: 'disputed', label: 'Disputed' },
    { value: 'postponed', label: 'Postponed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'completed', label: 'Completed' },
  ];

  const playerFilterStatusOptions: SelectOption[] = [
    { value: 'all', label: 'All Statuses' },
    { value: 'active', label: 'Active' },
    { value: 'verified', label: 'Verified' },
    { value: 'unverified', label: 'Unverified' },
    { value: 'suspended', label: 'Suspended' },
    { value: 'banned', label: 'Banned' },
  ];

  const tournamentOptions: SelectOption[] = tournaments.map((t) => ({
    value: String(t.id),
    label: t.name,
    description: `${t.format.replace(/_/g, ' ')} · ${t.participant_count}/${t.max_players} Players`,
  }));

  const playerOptions: SelectOption[] = players.map((p) => ({
    value: String(p.player_id),
    label: p.gaming_username,
    countryName: p.country,
    description: `${p.country} · ${p.favourite_club}`,
    keywords: `${p.whatsapp_username} ${p.whatsapp_number}`,
  }));

  const fixtureOptions: SelectOption[] = fixtures.map((f) => ({
    value: String(f.id),
    label: `#${f.id} · ${f.home_username} vs ${f.away_username}`,
    description: `${f.tournament_name} · ${f.stage} (${f.status.replace(/_/g, ' ')})`,
  }));

  const filteredPlayers = players.filter((p) => {
    const q = playerSearch.trim().toLowerCase();
    const matchesSearch = q
      ? p.gaming_username.toLowerCase().includes(q) ||
        p.whatsapp_username.toLowerCase().includes(q) ||
        p.whatsapp_number.includes(q) ||
        p.favourite_club.toLowerCase().includes(q)
      : true;
    const matchesCountry =
      !playerCountryFilter ? true : p.country === playerCountryFilter;
    const matchesStatus =
      playerStatusFilter === 'all'
        ? true
        : playerStatusFilter === 'verified'
        ? p.is_verified === 1
        : playerStatusFilter === 'unverified'
        ? p.is_verified === 0
        : p.account_status === playerStatusFilter;
    return matchesSearch && matchesCountry && matchesStatus;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar Navigation (16 Admin Controls) */}
        <aside className="lg:col-span-3 rounded-2xl bg-[#0A1024] border border-[#EAB308]/30 p-4 space-y-4 h-fit">
          <div className="pb-3 border-b border-[#1E2D52]">
            <div className="flex items-center gap-2 text-xs font-display font-bold text-[#EAB308]">
              <Shield className="w-4 h-4" />
              ADMIN CONSOLE
            </div>
            <div className="text-sm font-bold text-white mt-1">{admin?.displayName}</div>
            <div className="text-xs font-mono text-slate-400">ID: {admin?.adminIdentifier}</div>
          </div>

          <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1">
            {ADMIN_NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2.5 text-left transition-colors ${
                  section === item.id
                    ? 'bg-[#EAB308] text-[#050814] font-bold'
                    : 'text-slate-300 hover:bg-[#0F1730] hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={async () => {
                await logout();
                onNavigate({ view: 'home' });
              }}
              className="px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-2.5 text-rose-400 hover:bg-rose-500/10 text-left mt-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </nav>
        </aside>

        {/* Main Admin Workspace */}
        <div className="lg:col-span-9 space-y-6">
          {section === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-white">Operations Overview</h1>
                <p className="text-sm text-slate-400">
                  Real-time tournament telemetry, pending reviews, and official audit control.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {[
                  ['Registered Players', m.totalPlayers, 'text-white'],
                  ['Verified Players', m.verifiedPlayers, 'text-emerald-400'],
                  ['Suspended/Banned', m.suspendedPlayers, 'text-rose-400'],
                  ['Active Tournaments', m.activeTournaments, 'text-[#00E5FF]'],
                  ['Upcoming Tournaments', m.upcomingTournaments, 'text-slate-200'],
                  ['Completed Tournaments', m.completedTournaments, 'text-[#EAB308]'],
                  ['Pending Registrations', m.pendingRegistrations, 'text-amber-400'],
                  ['Scheduled Matches', m.scheduledMatches, 'text-[#00E5FF]'],
                  ['Pending Results', m.pendingSubmissions, 'text-amber-400'],
                  ['Disputed Matches', m.disputedMatches, 'text-rose-400'],
                  ['Completed Matches', m.completedMatches, 'text-emerald-400'],
                ].map(([label, val, color]) => (
                  <div key={String(label)} className="p-4 rounded-xl bg-[#0A1024] border border-[#1E2D52]">
                    <div className="text-xs text-slate-400">{label}</div>
                    <div className={`font-mono text-2xl font-bold tabular-nums mt-1 ${color}`}>{val}</div>
                  </div>
                ))}
              </div>

              {/* Match Status Bar Breakdown Chart */}
              <div className="p-6 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-4">
                <h2 className="font-display text-base font-bold text-white">Fixture Status Distribution</h2>
                <div className="space-y-2.5">
                  {overview.matchesByStatus.map((row: any) => {
                    const max = Math.max(1, ...overview.matchesByStatus.map((r: any) => r.count));
                    const pct = Math.round((row.count / max) * 100);
                    return (
                      <div key={row.status} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-300 uppercase">{row.status.replace(/_/g, ' ')}</span>
                          <span className="font-mono text-[#00E5FF] tabular-nums">{row.count}</span>
                        </div>
                        <div className="h-2 rounded bg-[#050814] overflow-hidden">
                          <div className="h-full bg-[#1D6FFF]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quick Management Shortcuts */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setSection('submissions')}
                  className="p-4 rounded-xl bg-[#0F1730] border border-[#1E2D52] hover:border-[#00E5FF] text-left"
                >
                  <div className="text-xs text-[#00E5FF] font-bold">Review Submissions</div>
                  <div className="text-xs text-slate-400 mt-1">{m.pendingSubmissions} awaiting action</div>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('scores')}
                  className="p-4 rounded-xl bg-[#0F1730] border border-[#1E2D52] hover:border-[#EAB308] text-left"
                >
                  <div className="text-xs text-[#EAB308] font-bold">Official Score Entry</div>
                  <div className="text-xs text-slate-400 mt-1">Admin-only score console</div>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('registrations')}
                  className="p-4 rounded-xl bg-[#0F1730] border border-[#1E2D52] hover:border-[#00E5FF] text-left"
                >
                  <div className="text-xs text-white font-bold">Approve Entries</div>
                  <div className="text-xs text-slate-400 mt-1">{m.pendingRegistrations} pending</div>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('disputes')}
                  className="p-4 rounded-xl bg-[#0F1730] border border-[#1E2D52] hover:border-rose-400 text-left"
                >
                  <div className="text-xs text-rose-400 font-bold">Resolve Disputes</div>
                  <div className="text-xs text-slate-400 mt-1">{m.disputedMatches} open cases</div>
                </button>
              </div>
            </div>
          )}

          {section === 'players' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display text-2xl font-bold text-white">Player Administration</h2>
                  <span className="text-xs font-mono text-slate-400">
                    Showing {filteredPlayers.length} of {players.length} players
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    placeholder="Search gamertag, club, or WhatsApp..."
                    className="px-3.5 py-2.5 rounded-xl bg-[#0A1024] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm text-white placeholder:text-slate-500"
                  />
                  <CountrySelect
                    value={playerCountryFilter}
                    onChange={setPlayerCountryFilter}
                    includeAllOption
                    allLabel="All Countries"
                    ariaLabel="Filter players by country"
                    placeholder="All Countries"
                  />
                  <CustomSelect
                    value={playerStatusFilter}
                    onChange={setPlayerStatusFilter}
                    options={playerFilterStatusOptions}
                    searchable={false}
                    ariaLabel="Filter players by status"
                    placeholder="All Statuses"
                  />
                </div>
              </div>

              {recoveryOutput && (
                <div className="p-4 rounded-xl bg-[#00E5FF]/10 border border-[#00E5FF] text-sm text-[#00E5FF]">
                  {recoveryOutput}
                </div>
              )}

              <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
                {filteredPlayers.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-400">
                    {players.length === 0
                      ? 'No players registered yet.'
                      : 'No players match your current filters.'}
                  </div>
                ) : (
                  filteredPlayers.map((p) => (
                    <div key={p.player_id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-display font-bold text-white">{p.gaming_username}</span>
                          <span className="text-xs font-mono text-slate-400">({p.account_status})</span>
                          {p.is_verified === 1 && <span className="text-xs text-emerald-400">Verified</span>}
                        </div>
                        <div className="text-xs text-slate-400 font-mono flex items-center gap-1.5 flex-wrap">
                          <span>WA: {p.whatsapp_username} ({p.whatsapp_number})</span>
                          <span>·</span>
                          <CountryFlag country={p.country} className="w-4 h-3 rounded-[2px]" />
                          <span>{p.country}</span>
                          <span>·</span>
                          <span>{p.favourite_club}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {p.is_verified === 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/players/${p.player_id}/status`, {
                                method: 'PATCH',
                                body: { action: 'verify' },
                              });
                              onToast('Verified', `${p.gaming_username} verified.`, 'success');
                              await loadAll();
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 text-xs font-semibold"
                          >
                            Verify
                          </button>
                        )}
                        {p.account_status === 'active' ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/admin/players/${p.player_id}/status`, {
                                  method: 'PATCH',
                                  body: { action: 'suspend', reason: 'Admin suspension' },
                                });
                                await loadAll();
                              }}
                              className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 text-xs font-semibold"
                            >
                              Suspend
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/admin/players/${p.player_id}/status`, {
                                  method: 'PATCH',
                                  body: { action: 'ban', reason: 'Rule violation ban' },
                                });
                                await loadAll();
                              }}
                              className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 text-xs font-semibold"
                            >
                              Ban
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/players/${p.player_id}/status`, {
                                method: 'PATCH',
                                body: { action: 'restore', reason: 'Account restored by administrator' },
                              });
                              await loadAll();
                            }}
                            className="px-2.5 py-1 rounded bg-[#1D6FFF]/30 text-[#00E5FF] text-xs font-semibold"
                          >
                            Restore
                          </button>
                        )}
                        {p.is_verified === 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiRequest<{ verificationCode: string; message: string }>(
                                `/admin/players/${p.player_id}/verification-code`,
                                { method: 'POST' }
                              );
                              setRecoveryOutput(`${res.message} WhatsApp OTP: ${res.verificationCode}`);
                            }}
                            className="px-2.5 py-1 rounded bg-[#00E5FF]/15 text-[#00E5FF] text-xs font-semibold"
                          >
                            Verify OTP
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiRequest<{ recoveryCode: string; message: string }>(
                              `/admin/players/${p.player_id}/reset-password`,
                              { method: 'POST' }
                            );
                            setRecoveryOutput(`${res.message} Code: ${res.recoveryCode}`);
                          }}
                          className="px-2.5 py-1 rounded bg-[#050814] border border-[#1E2D52] text-slate-300 text-xs"
                        >
                          Reset Code
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'tournaments' && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-white">Tournament Administration</h2>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/admin/tournaments', { method: 'POST', body: newTourney });
                    setNewTourney({ ...newTourney, name: '', description: '', bannerDataUrl: '' });
                    onToast('Tournament Created', 'New tournament published.', 'success');
                    await loadAll();
                  } catch (err: any) {
                    onToast('Upload / Creation Error', err.message, 'error');
                  }
                }}
                className="p-6 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-4"
              >
                <h3 className="font-display text-base font-bold text-[#00E5FF]">Create New Tournament</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Tournament Name"
                    value={newTourney.name}
                    onChange={(e) => setNewTourney({ ...newTourney, name: e.target.value })}
                    className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm text-white"
                  />
                  <CustomSelect
                    value={newTourney.format}
                    onChange={(val) => setNewTourney({ ...newTourney, format: val })}
                    options={tournamentFormatOptions}
                    searchable={false}
                    ariaLabel="Tournament format"
                    placeholder="Select Format"
                  />
                </div>
                <textarea
                  required
                  rows={2}
                  placeholder="Tournament Description"
                  value={newTourney.description}
                  onChange={(e) => setNewTourney({ ...newTourney, description: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm text-white"
                />

                {/* Tournament Banner Upload */}
                <div className="p-4 rounded-xl bg-[#050814] border border-[#1E2D52] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    {newTourney.bannerDataUrl ? (
                      <img
                        src={newTourney.bannerDataUrl}
                        alt="Tournament banner preview"
                        className="w-28 h-16 rounded-lg object-cover border border-[#00E5FF]/50 shrink-0"
                      />
                    ) : (
                      <div className="w-28 h-16 rounded-lg bg-[#0A1024] border border-dashed border-[#1E2D52] flex items-center justify-center text-[11px] text-slate-500 shrink-0">
                        16:9 Banner
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">Tournament Banner Image</div>
                      <div className="text-[11px] text-slate-400">
                        Upload your custom PNG, JPG, or WebP cover (up to 2 MB).
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="cursor-pointer px-3.5 py-2 rounded-lg bg-[#0F1730] border border-[#1E2D52] hover:border-[#00E5FF] text-xs font-semibold text-slate-200 flex items-center gap-2 transition-colors">
                      <Upload className="w-3.5 h-3.5 text-[#00E5FF]" />
                      <span>{newTourney.bannerDataUrl ? 'Replace Image' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const dataUrl = await readFileAsDataUrl(file);
                            setNewTourney((prev) => ({ ...prev, bannerDataUrl: dataUrl }));
                          } catch (err: any) {
                            onToast('Invalid Image', err.message, 'error');
                          }
                        }}
                      />
                    </label>
                    {newTourney.bannerDataUrl && (
                      <button
                        type="button"
                        onClick={() => setNewTourney((prev) => ({ ...prev, bannerDataUrl: '' }))}
                        className="px-2.5 py-2 rounded-lg bg-rose-500/15 text-rose-300 text-xs font-semibold hover:bg-rose-500/25"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <CustomSelect
                    value={newTourney.status}
                    onChange={(val) => setNewTourney({ ...newTourney, status: val })}
                    options={tournamentCreateStatusOptions}
                    searchable={false}
                    ariaLabel="Initial tournament status"
                    placeholder="Select Status"
                  />
                  <input
                    type="number"
                    min={2}
                    max={256}
                    value={newTourney.maxPlayers}
                    onChange={(e) => setNewTourney({ ...newTourney, maxPlayers: Number(e.target.value) })}
                    className="px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm font-mono text-white"
                  />
                  <input
                    type="date"
                    value={newTourney.startDate}
                    onChange={(e) => setNewTourney({ ...newTourney, startDate: e.target.value })}
                    className="px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm font-mono text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-[#00E5FF] text-[#050814] font-display text-xs font-extrabold hover:bg-white transition-colors"
                  >
                    Publish Tournament
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                {tournaments.length === 0 ? (
                  <div className="p-8 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-sm text-slate-400 text-center">
                    No tournaments created yet. Publish your first official tournament above.
                  </div>
                ) : (
                  tournaments.map((t) => (
                    <div key={t.id} className="p-4 rounded-xl bg-[#0A1024] border border-[#1E2D52] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <ResilientImage
                          src={t.banner_url}
                          alt={t.name}
                          className="w-20 h-12 rounded-lg object-cover border border-[#1E2D52] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-display font-bold text-white truncate">{t.name}</div>
                          <div className="text-xs text-slate-400 font-mono">
                            {t.format} · {t.status} · {t.participant_count}/{t.max_players} Players
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="cursor-pointer px-3 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] hover:border-[#00E5FF] text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors">
                          <Upload className="w-3.5 h-3.5 text-[#00E5FF]" />
                          <span>Upload Banner</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const bannerDataUrl = await readFileAsDataUrl(file);
                                await apiRequest(`/admin/tournaments/${t.id}`, {
                                  method: 'PATCH',
                                  body: { bannerDataUrl },
                                });
                                onToast('Banner Updated', `Uploaded new cover image for ${t.name}.`, 'success');
                                await loadAll();
                              } catch (err: any) {
                                onToast('Upload Error', err.message, 'error');
                              }
                            }}
                          />
                        </label>
                        <div className="w-48">
                          <CustomSelect
                            size="sm"
                            align="right"
                            value={t.status}
                            searchable={false}
                            ariaLabel={`Status for ${t.name}`}
                            options={tournamentStatusOptions}
                            onChange={async (val) => {
                              await apiRequest(`/admin/tournaments/${t.id}`, {
                                method: 'PATCH',
                                body: { status: val },
                              });
                              onToast('Status Updated', `${t.name} set to ${val.replace(/_/g, ' ')}.`, 'info');
                              await loadAll();
                            }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await apiRequest<{ message: string }>(
                                `/admin/tournaments/${t.id}/generate-fixtures`,
                                { method: 'POST', body: { startDate: t.start_date, stage: 'Round 1' } }
                              );
                              onToast('Fixtures Generated', res.message, 'success');
                              await loadAll();
                            } catch (err: any) {
                              onToast('Cannot Generate', err.message, 'error');
                            }
                          }}
                          className="px-3 py-2 rounded-lg bg-[#1D6FFF] hover:bg-[#00E5FF] hover:text-[#050814] text-white text-xs font-bold transition-colors"
                        >
                          Generate Fixtures
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'registrations' && (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-white">Tournament Registrations</h2>
              <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
                {registrations.length === 0 ? (
                  <div className="p-6 text-sm text-slate-400">No registrations found.</div>
                ) : (
                  registrations.map((reg) => (
                    <div key={reg.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-white">
                          {reg.gaming_username} <span className="text-xs text-slate-400">→ {reg.tournament_name}</span>
                        </div>
                        <div className="text-xs font-mono text-slate-400">
                          Status: {reg.status.toUpperCase()} · Rules {reg.rules_version_accepted} · {reg.country}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {reg.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/registrations/${reg.id}`, {
                                method: 'PATCH',
                                body: { decision: 'approve' },
                              });
                              onToast('Approved', `${reg.gaming_username} added to tournament.`, 'success');
                              await loadAll();
                            }}
                            className="px-3 py-1.5 rounded bg-emerald-500/20 text-emerald-300 text-xs font-bold"
                          >
                            Approve
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/admin/registrations/${reg.id}`, {
                              method: 'PATCH',
                              body: { decision: reg.status === 'approved' ? 'remove' : 'reject' },
                            });
                            await loadAll();
                          }}
                          className="px-3 py-1.5 rounded bg-rose-500/20 text-rose-300 text-xs font-bold"
                        >
                          {reg.status === 'approved' ? 'Remove' : 'Reject'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'fixtures' && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-white">Fixture Management</h2>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newFixture.tournamentId || !newFixture.homePlayerId || !newFixture.awayPlayerId) {
                    onToast('Missing Selection', 'Please select a tournament, home player, and away player.', 'error');
                    return;
                  }
                  if (newFixture.homePlayerId === newFixture.awayPlayerId) {
                    onToast('Invalid Matchup', 'Home player and away player must be different.', 'error');
                    return;
                  }
                  try {
                    await apiRequest('/admin/fixtures', {
                      method: 'POST',
                      body: {
                        tournamentId: Number(newFixture.tournamentId),
                        homePlayerId: Number(newFixture.homePlayerId),
                        awayPlayerId: Number(newFixture.awayPlayerId),
                        stage: newFixture.stage,
                        scheduledDate: newFixture.scheduledDate,
                        scheduledTime: newFixture.scheduledTime,
                      },
                    });
                    onToast('Fixture Created', 'Match scheduled and players notified.', 'success');
                    await loadAll();
                  } catch (err: any) {
                    onToast('Error', err.message, 'error');
                  }
                }}
                className="p-5 rounded-xl bg-[#0A1024] border border-[#1E2D52] grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <CustomSelect
                  value={newFixture.tournamentId}
                  onChange={(val) => setNewFixture({ ...newFixture, tournamentId: val })}
                  options={tournamentOptions}
                  searchable
                  required
                  ariaLabel="Select tournament for fixture"
                  placeholder={tournaments.length === 0 ? 'No tournaments available' : 'Select Tournament'}
                  searchPlaceholder="Search tournament..."
                  disabled={tournaments.length === 0}
                />
                <CustomSelect
                  value={newFixture.homePlayerId}
                  onChange={(val) => setNewFixture({ ...newFixture, homePlayerId: val })}
                  options={playerOptions}
                  searchable
                  required
                  ariaLabel="Select home player"
                  placeholder={players.length === 0 ? 'No players registered' : 'Select Home Player'}
                  searchPlaceholder="Search home player..."
                  disabled={players.length === 0}
                />
                <CustomSelect
                  value={newFixture.awayPlayerId}
                  onChange={(val) => setNewFixture({ ...newFixture, awayPlayerId: val })}
                  options={playerOptions}
                  searchable
                  required
                  ariaLabel="Select away player"
                  placeholder={players.length === 0 ? 'No players registered' : 'Select Away Player'}
                  searchPlaceholder="Search away player..."
                  disabled={players.length === 0}
                />
                <input
                  type="text"
                  value={newFixture.stage}
                  onChange={(e) => setNewFixture({ ...newFixture, stage: e.target.value })}
                  placeholder="Stage (e.g. Semi-Final)"
                  className="px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm text-white"
                />
                <input
                  type="date"
                  value={newFixture.scheduledDate}
                  onChange={(e) => setNewFixture({ ...newFixture, scheduledDate: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm font-mono text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#00E5FF] text-[#050814] font-display text-xs font-extrabold hover:bg-white transition-colors"
                >
                  Create Official Fixture
                </button>
              </form>

              <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
                {fixtures.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-400">
                    No fixtures scheduled yet. Create a tournament and register players to schedule fixtures.
                  </div>
                ) : (
                  fixtures.map((f) => (
                    <div key={f.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs text-[#00E5FF] font-semibold">
                          #{f.id} · {f.tournament_name} · {f.stage}
                        </div>
                        <div className="font-semibold text-white">
                          {f.home_username} vs {f.away_username}
                          {f.official_home_score !== null && (
                            <span className="ml-2 font-mono text-[#EAB308]">
                              ({f.official_home_score} - {f.official_away_score})
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono text-slate-400">
                          {f.scheduled_date} {f.scheduled_time}
                        </div>
                      </div>
                      <div className="w-full sm:w-48">
                        <CustomSelect
                          size="sm"
                          align="right"
                          value={f.status}
                          searchable={false}
                          ariaLabel={`Fixture #${f.id} status`}
                          options={fixtureStatusOptions}
                          onChange={async (val) => {
                            await apiRequest(`/admin/fixtures/${f.id}`, {
                              method: 'PATCH',
                              body: { status: val },
                            });
                            await loadAll();
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'submissions' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Player Result Submissions</h2>
                <p className="text-sm text-slate-400">
                  Compare player-submitted scores and evidence. Official standings update only after your approval.
                </p>
              </div>
              <div className="space-y-3">
                {submissions.length === 0 ? (
                  <div className="p-8 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-slate-400 text-center">
                    No player result submissions yet.
                  </div>
                ) : (
                  submissions.map((sub) => (
                    <div key={sub.id} className="p-5 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-slate-400">
                          Fixture #{sub.fixture_id} · {sub.tournament_name} · Submitted by{' '}
                          <span className="text-white font-semibold">{sub.submitted_by_username}</span>
                        </div>
                        <span className="font-mono text-xs uppercase font-bold text-[#00E5FF]">
                          {sub.status.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="font-display text-lg font-bold text-white">
                          {sub.home_username}{' '}
                          <span className="font-mono text-[#00E5FF] px-2">
                            {sub.home_score} - {sub.away_score}
                          </span>{' '}
                          {sub.away_username}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/submissions/${sub.id}/review`, {
                                method: 'POST',
                                body: { decision: 'approve', reviewNotes: 'Verified by administrator' },
                              });
                              onToast('Result Approved', 'Official score saved and standings updated.', 'success');
                              await loadAll();
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#050814] text-xs font-display font-bold flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve Official Score
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/submissions/${sub.id}/review`, {
                                method: 'POST',
                                body: { decision: 'request_evidence', reviewNotes: 'Upload full-time match screenshot' },
                              });
                              await loadAll();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-semibold"
                          >
                            Request Evidence
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/submissions/${sub.id}/review`, {
                                method: 'POST',
                                body: { decision: 'reject', reviewNotes: 'Score discrepancy rejected by administrator' },
                              });
                              await loadAll();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-semibold"
                          >
                            Reject
                          </button>
                        </div>
                      </div>

                      {sub.comments && <p className="text-xs text-slate-300">Notes: {sub.comments}</p>}
                      {sub.evidence_url && (
                        <a
                          href={sub.evidence_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block text-xs text-[#00E5FF] underline"
                        >
                          Inspect Uploaded Evidence Image
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'scores' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#EAB308]">
                  Official Score Management (Admin Only)
                </h2>
                <p className="text-sm text-slate-400">
                  Enter, edit, correct, or reopen official match results. Every change is permanently recorded in the audit trail.
                </p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!scoreForm.fixtureId) {
                    onToast('Fixture Required', 'Select a match fixture first.', 'error');
                    return;
                  }
                  try {
                    await apiRequest(`/admin/scores/${scoreForm.fixtureId}`, {
                      method: 'POST',
                      body: {
                        homeScore: Number(scoreForm.homeScore),
                        awayScore: Number(scoreForm.awayScore),
                        isWalkover: scoreForm.isWalkover,
                        reason: scoreForm.reason,
                      },
                    });
                    setScoreForm({ ...scoreForm, reason: '' });
                    onToast('Official Score Saved', 'Leaderboards recalculated automatically.', 'gold');
                    await loadAll();
                  } catch (err: any) {
                    onToast('Validation Error', err.message, 'error');
                  }
                }}
                className="p-6 rounded-xl bg-[#0A1024] border border-[#EAB308]/40 space-y-4"
              >
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-300">Select Match Fixture</span>
                  <CustomSelect
                    value={scoreForm.fixtureId}
                    onChange={(val) => setScoreForm({ ...scoreForm, fixtureId: val })}
                    options={fixtureOptions}
                    searchable
                    required
                    ariaLabel="Select match fixture for official score"
                    placeholder={fixtures.length === 0 ? 'No fixtures available' : 'Select Match Fixture'}
                    searchPlaceholder="Search fixture ID, tournament, or player..."
                    disabled={fixtures.length === 0}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Home Score</span>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      required
                      value={scoreForm.homeScore}
                      onChange={(e) => setScoreForm({ ...scoreForm, homeScore: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] font-mono text-lg font-bold text-[#00E5FF]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-400">Away Score</span>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      required
                      value={scoreForm.awayScore}
                      onChange={(e) => setScoreForm({ ...scoreForm, awayScore: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] font-mono text-lg font-bold text-[#00E5FF]"
                    />
                  </label>
                  <label className="flex items-center gap-2 pt-6 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scoreForm.isWalkover}
                      onChange={(e) => setScoreForm({ ...scoreForm, isWalkover: e.target.checked })}
                      className="accent-[#EAB308]"
                    />
                    <span>Assign as Walkover</span>
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-300">Mandatory Audit Reason *</span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={scoreForm.reason}
                    onChange={(e) => setScoreForm({ ...scoreForm, reason: e.target.value })}
                    placeholder="e.g. Official score verified from both player screenshots"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
                  />
                </label>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-[#EAB308] hover:bg-white text-[#050814] font-display text-xs font-extrabold"
                  >
                    Save Official Score & Recalculate
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!scoreForm.fixtureId) return;
                      await apiRequest(`/admin/scores/${scoreForm.fixtureId}/reopen`, {
                        method: 'POST',
                        body: { reason: scoreForm.reason || 'Reopened for review' },
                      });
                      await loadAll();
                    }}
                    className="px-4 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-xs font-semibold text-amber-300"
                  >
                    Reopen Match
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!scoreForm.fixtureId) return;
                      await apiRequest(`/admin/scores/${scoreForm.fixtureId}`, {
                        method: 'DELETE',
                        body: { reason: scoreForm.reason || 'Deleted incorrect official score' },
                      });
                      await loadAll();
                    }}
                    className="px-4 py-2.5 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-semibold flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Official Score
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                <h3 className="font-display text-lg font-bold text-white">Score Change Audit Trail</h3>
                <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs min-w-[640px]">
                    <thead>
                      <tr className="border-b border-[#1E2D52] bg-[#0F1730] text-slate-400">
                        <th className="py-3 px-4">Time</th>
                        <th className="py-3 px-4">Admin</th>
                        <th className="py-3 px-4">Match</th>
                        <th className="py-3 px-4">Previous</th>
                        <th className="py-3 px-4">New</th>
                        <th className="py-3 px-4">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2D52]/70">
                      {scoreTrail.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 px-4 text-center text-slate-400">
                            No score changes recorded yet.
                          </td>
                        </tr>
                      ) : (
                        scoreTrail.map((entry) => (
                          <tr key={entry.id}>
                            <td className="py-2.5 px-4 font-mono text-slate-400 tabular-nums">{entry.created_at}</td>
                            <td className="py-2.5 px-4 font-mono text-[#EAB308]">{entry.admin_identifier}</td>
                            <td className="py-2.5 px-4 text-white">
                              #{entry.fixture_id} {entry.home_username} vs {entry.away_username}
                            </td>
                            <td className="py-2.5 px-4 font-mono tabular-nums text-slate-400">
                              {entry.previous_home_score !== null ? `${entry.previous_home_score}-${entry.previous_away_score}` : '—'}
                            </td>
                            <td className="py-2.5 px-4 font-mono tabular-nums text-[#00E5FF]">
                              {entry.new_home_score !== null ? `${entry.new_home_score}-${entry.new_away_score}` : 'DELETED'}
                            </td>
                            <td className="py-2.5 px-4 text-slate-300">{entry.reason}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === 'disputes' && (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-white">Dispute Management</h2>
              <div className="space-y-3">
                {disputes.length === 0 ? (
                  <div className="p-8 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-slate-400 text-center">
                    No match disputes reported.
                  </div>
                ) : (
                  disputes.map((d) => (
                    <div key={d.id} className="p-5 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-white">
                          #{d.id} · {d.submitted_by_username} vs {d.opponent_username} ({d.tournament_name})
                        </div>
                        <span className="font-mono text-xs text-amber-400 uppercase">{d.status.replace(/_/g, ' ')}</span>
                      </div>
                      <div className="text-xs text-[#00E5FF] font-semibold">{d.reason}</div>
                      <p className="text-sm text-slate-300">{d.description}</p>
                      <div className="flex flex-wrap gap-2 pt-2">
                        {['under_investigation', 'more_evidence_requested', 'resolved', 'rejected'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/disputes/${d.id}`, {
                                method: 'PATCH',
                                body: {
                                  status: st,
                                  adminDecision: `Marked ${st.replace(/_/g, ' ')} by administrator`,
                                },
                              });
                              onToast('Dispute Updated', `Dispute #${d.id} -> ${st}`, 'info');
                              await loadAll();
                            }}
                            className="px-3 py-1.5 rounded bg-[#050814] border border-[#1E2D52] hover:border-[#00E5FF] text-xs text-slate-200 capitalize"
                          >
                            {st.replace(/_/g, ' ')}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'leaderboard' && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-white">Leaderboard Adjustment</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!lbAdjust.playerId) {
                    onToast('Player Required', 'Select a player to adjust points.', 'error');
                    return;
                  }
                  await apiRequest('/admin/leaderboard/adjust', {
                    method: 'POST',
                    body: {
                      playerId: Number(lbAdjust.playerId),
                      adjustment: Number(lbAdjust.adjustment),
                      reason: lbAdjust.reason,
                    },
                  });
                  setLbAdjust({ ...lbAdjust, adjustment: '0', reason: '' });
                  onToast('Standings Updated', 'Authorized adjustment applied.', 'gold');
                  await loadAll();
                }}
                className="p-5 rounded-xl bg-[#0A1024] border border-[#1E2D52] grid grid-cols-1 sm:grid-cols-4 gap-3"
              >
                <CustomSelect
                  value={lbAdjust.playerId}
                  onChange={(val) => setLbAdjust({ ...lbAdjust, playerId: val })}
                  options={playerOptions}
                  searchable
                  required
                  ariaLabel="Select player for leaderboard adjustment"
                  placeholder={players.length === 0 ? 'No players available' : 'Select Player'}
                  searchPlaceholder="Search player..."
                  disabled={players.length === 0}
                />
                <input
                  type="number"
                  required
                  value={lbAdjust.adjustment}
                  onChange={(e) => setLbAdjust({ ...lbAdjust, adjustment: e.target.value })}
                  placeholder="+/- Points"
                  className="px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none font-mono text-sm text-white"
                />
                <input
                  type="text"
                  required
                  value={lbAdjust.reason}
                  onChange={(e) => setLbAdjust({ ...lbAdjust, reason: e.target.value })}
                  placeholder="Adjustment reason"
                  className="px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#EAB308] text-[#050814] font-display text-xs font-extrabold hover:bg-white transition-colors"
                >
                  Apply Adjustment
                </button>
              </form>

              <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#1E2D52] bg-[#0F1730] text-xs text-slate-400">
                      <th className="py-3 px-4">#</th>
                      <th className="py-3 px-4">Player</th>
                      <th className="py-3 px-4 text-right">MP</th>
                      <th className="py-3 px-4 text-right">Base Pts</th>
                      <th className="py-3 px-4 text-right">Adj</th>
                      <th className="py-3 px-4 text-right">Total Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E2D52]/70">
                    {leaderboard.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 px-4 text-center text-slate-400">
                          No leaderboard standings calculated yet.
                        </td>
                      </tr>
                    ) : (
                      leaderboard.map((row) => (
                        <tr key={row.player_id}>
                          <td className="py-2.5 px-4 font-mono text-[#00E5FF]">#{row.position}</td>
                          <td className="py-2.5 px-4 font-semibold text-white">{row.gaming_username}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.matches_played}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.base_points}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-400">{row.manual_adjustment}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-[#EAB308]">{row.total_points}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'hall-of-fame' && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-white">Hall of Fame Management</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!hofForm.championPlayerId) {
                    onToast('Champion Required', 'Select the tournament champion first.', 'error');
                    return;
                  }
                  await apiRequest('/admin/hall-of-fame', {
                    method: 'POST',
                    body: {
                      ...hofForm,
                      championPlayerId: Number(hofForm.championPlayerId),
                      runnerUpPlayerId: hofForm.runnerUpPlayerId ? Number(hofForm.runnerUpPlayerId) : null,
                    },
                  });
                  setHofForm({ ...hofForm, tournamentName: '', trophyTitle: '', finalScore: '', recordNotes: '' });
                  onToast('Inducted', 'Champion added to Hall of Fame.', 'gold');
                  await loadAll();
                }}
                className="p-5 rounded-xl bg-[#0A1024] border border-[#EAB308]/30 grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <input
                  type="text"
                  required
                  placeholder="Tournament Name"
                  value={hofForm.tournamentName}
                  onChange={(e) => setHofForm({ ...hofForm, tournamentName: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Trophy Title"
                  value={hofForm.trophyTitle}
                  onChange={(e) => setHofForm({ ...hofForm, trophyTitle: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm text-white"
                />
                <CustomSelect
                  value={hofForm.championPlayerId}
                  onChange={(val) => setHofForm({ ...hofForm, championPlayerId: val })}
                  options={playerOptions.map((o) => ({ ...o, badge: 'Champion' }))}
                  searchable
                  required
                  ariaLabel="Select tournament champion"
                  placeholder={players.length === 0 ? 'No players registered' : 'Select Champion'}
                  searchPlaceholder="Search champion player..."
                  disabled={players.length === 0}
                />
                <CustomSelect
                  value={hofForm.runnerUpPlayerId}
                  onChange={(val) => setHofForm({ ...hofForm, runnerUpPlayerId: val })}
                  options={[
                    { value: '', label: 'Runner-Up (Optional)', description: 'Leave unassigned' },
                    ...playerOptions,
                  ]}
                  searchable
                  ariaLabel="Select runner-up player"
                  placeholder="Runner-Up (Optional)"
                  searchPlaceholder="Search runner-up..."
                />
                <input
                  type="text"
                  placeholder="Season (e.g. Season 4 · 2026)"
                  value={hofForm.seasonLabel}
                  onChange={(e) => setHofForm({ ...hofForm, seasonLabel: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="Final Score (e.g. 3 - 1)"
                  value={hofForm.finalScore}
                  onChange={(e) => setHofForm({ ...hofForm, finalScore: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm text-white"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 py-2.5 rounded-xl bg-[#EAB308] text-[#050814] font-display text-xs font-extrabold hover:bg-white transition-colors"
                >
                  Record Champion in Hall of Fame
                </button>
              </form>

              <div className="space-y-3">
                {hallOfFame.length === 0 ? (
                  <div className="p-8 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-sm text-slate-400 text-center">
                    No Hall of Fame champions inducted yet.
                  </div>
                ) : (
                  hallOfFame.map((h) => (
                    <div key={h.id} className="p-4 rounded-xl bg-[#0A1024] border border-[#1E2D52] flex items-center justify-between">
                      <div>
                        <div className="font-display font-bold text-[#EAB308]">{h.trophy_title} — {h.champion_username}</div>
                        <div className="text-xs text-slate-400">{h.tournament_name} · {h.season_label}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/admin/hall-of-fame/${h.id}`, { method: 'DELETE' });
                          await loadAll();
                        }}
                        className="text-xs text-rose-400 hover:text-rose-300"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'announcements' && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-white">Announcements & Content</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/admin/announcements', { method: 'POST', body: annForm });
                  setAnnForm({ title: '', content: '', category: 'announcement', isPinned: true });
                  onToast('Published', 'Announcement broadcast to players.', 'success');
                  await loadAll();
                }}
                className="p-5 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Announcement Title"
                    value={annForm.title}
                    onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                    className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm text-white"
                  />
                  <CustomSelect
                    value={annForm.category}
                    onChange={(val) => setAnnForm({ ...annForm, category: val })}
                    searchable={false}
                    ariaLabel="Announcement category"
                    options={[
                      { value: 'announcement', label: 'Announcement' },
                      { value: 'news', label: 'News' },
                      { value: 'notice', label: 'Notice' },
                      { value: 'banner', label: 'Banner' },
                    ]}
                  />
                </div>
                <textarea
                  required
                  rows={3}
                  placeholder="Announcement details..."
                  value={annForm.content}
                  onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] outline-none text-sm text-white"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#00E5FF] text-[#050814] font-display text-xs font-extrabold hover:bg-white transition-colors"
                >
                  Publish Announcement
                </button>
              </form>

              <div className="space-y-3">
                {announcements.length === 0 ? (
                  <div className="p-8 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-sm text-slate-400 text-center">
                    No announcements published yet.
                  </div>
                ) : (
                  announcements.map((a) => (
                    <div key={a.id} className="p-4 rounded-xl bg-[#0A1024] border border-[#1E2D52] flex items-start justify-between gap-4">
                      <div>
                        <div className="font-display font-bold text-white">{a.title}</div>
                        <p className="text-xs text-slate-300 mt-1">{a.content}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/admin/announcements/${a.id}`, { method: 'DELETE' });
                          await loadAll();
                        }}
                        className="text-xs text-rose-400 shrink-0"
                      >
                        Delete
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'notifications' && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-white">Send Official Notifications</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/admin/notifications/broadcast', {
                    method: 'POST',
                    body: {
                      title: notifForm.title,
                      message: notifForm.message,
                      playerId: notifForm.playerId ? Number(notifForm.playerId) : null,
                    },
                  });
                  setNotifForm({ title: '', message: '', playerId: '' });
                  onToast('Notification Sent', 'Players notified immediately.', 'success');
                }}
                className="p-6 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-4"
              >
                <CustomSelect
                  value={notifForm.playerId}
                  onChange={(val) => setNotifForm({ ...notifForm, playerId: val })}
                  searchable
                  ariaLabel="Notification recipient"
                  placeholder="All Active Players (Broadcast)"
                  searchPlaceholder="Search recipient player..."
                  options={[
                    {
                      value: '',
                      label: 'All Active Players (Broadcast)',
                      description: 'Send to every active competitor',
                    },
                    ...playerOptions,
                  ]}
                />
                <input
                  type="text"
                  required
                  placeholder="Notification Title"
                  value={notifForm.title}
                  onChange={(e) => setNotifForm({ ...notifForm, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
                />
                <textarea
                  required
                  rows={3}
                  placeholder="Notification message..."
                  value={notifForm.message}
                  onChange={(e) => setNotifForm({ ...notifForm, message: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#00E5FF] text-[#050814] font-display text-xs font-extrabold"
                >
                  Dispatch Notification
                </button>
              </form>
            </div>
          )}

          {section === 'rules' && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-white">Tournament Rules Versioning</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/admin/rules', {
                      method: 'POST',
                      body: {
                        version: rulesForm.version,
                        title: rulesForm.title,
                        rules: rulesForm.rulesText.split('\n').map((s) => s.trim()).filter(Boolean),
                      },
                    });
                    onToast('Rules Published', `Version ${rulesForm.version} is now active.`, 'success');
                    await loadAll();
                  } catch (err: any) {
                    onToast('Error', err.message, 'error');
                  }
                }}
                className="p-6 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Version (e.g. v1.1)"
                    value={rulesForm.version}
                    onChange={(e) => setRulesForm({ ...rulesForm, version: e.target.value })}
                    className="px-3.5 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] font-mono text-sm text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Rules Title"
                    value={rulesForm.title}
                    onChange={(e) => setRulesForm({ ...rulesForm, title: e.target.value })}
                    className="px-3.5 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
                  />
                </div>
                <textarea
                  rows={10}
                  value={rulesForm.rulesText}
                  onChange={(e) => setRulesForm({ ...rulesForm, rulesText: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#00E5FF] text-[#050814] font-display text-xs font-extrabold"
                >
                  Publish New Rules Version
                </button>
              </form>

              <div className="space-y-2">
                {rulesVersions.map((rv) => (
                  <div key={rv.id} className="p-4 rounded-xl bg-[#0A1024] border border-[#1E2D52] flex justify-between text-xs">
                    <span className="font-bold text-white">{rv.title} ({rv.version})</span>
                    <span className="font-mono text-slate-400">{rv.created_at}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'whatsapp-bot' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">WhatsApp OTP & Alerts Bot (Pairing Code)</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Link your WhatsApp number via 8-character pairing code to automatically send registration OTPs, password recovery codes, fixture alerts, match result updates, and admin notices from Node.js.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                      botState?.status === 'connected'
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                        : botState?.status === 'pairing_ready'
                        ? 'bg-[#00E5FF]/15 border-[#00E5FF]/40 text-[#00E5FF]'
                        : botState?.status === 'connecting'
                        ? 'bg-[#EAB308]/15 border-[#EAB308]/40 text-[#EAB308]'
                        : botState?.status === 'error'
                        ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                        : 'bg-slate-800/80 border-[#1E2D52] text-slate-300'
                    }`}
                  >
                    {botState?.status ? botState.status.replace('_', ' ') : 'disconnected'}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{ bot: any }>('/admin/whatsapp-bot/status');
                      setBotState(res.bot);
                    }}
                    className="p-2 rounded-lg bg-[#0A1024] border border-[#1E2D52] text-slate-300 hover:text-white"
                    title="Refresh bot status"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {botState?.lastError && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/40 text-xs text-rose-300">
                  {botState.lastError}
                </div>
              )}

              {botState?.status === 'connected' ? (
                <div className="p-6 rounded-xl bg-emerald-500/10 border border-emerald-400/35 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                        Active WhatsApp Bot Link
                      </div>
                      <div className="font-display text-xl font-extrabold text-white mt-1">
                        {botState.connectedPhone || botState.pairingPhone || 'Linked WhatsApp'}
                        {botState.connectedName ? ` · ${botState.connectedName}` : ''}
                      </div>
                      <p className="text-xs text-slate-300 mt-1">
                        Registration OTPs, self-service & admin password recovery codes, tournament approvals, fixture schedules, match results, and admin notices are automatically delivered via this WhatsApp link.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={botBusy}
                      onClick={async () => {
                        setBotBusy(true);
                        try {
                          const res = await apiRequest<{ bot: any; message: string }>('/admin/whatsapp-bot/disconnect', {
                            method: 'POST',
                          });
                          setBotState(res.bot);
                          onToast('WhatsApp Bot Unlinked', res.message, 'info');
                        } catch (err: any) {
                          onToast('Error', err.message, 'error');
                        } finally {
                          setBotBusy(false);
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-rose-500/20 border border-rose-400/40 text-xs font-bold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50"
                    >
                      Disconnect / Unlink Bot
                    </button>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setBotBusy(true);
                      try {
                        const res = await apiRequest<{ message: string }>('/admin/whatsapp-bot/test', {
                          method: 'POST',
                          body: { phoneNumber: botTestPhone, message: botTestMsg },
                        });
                        onToast('Test Sent', res.message, 'success');
                      } catch (err: any) {
                        onToast('Delivery Failed', err.message, 'error');
                      } finally {
                        setBotBusy(false);
                      }
                    }}
                    className="pt-4 border-t border-emerald-400/20 grid grid-cols-1 md:grid-cols-3 gap-3 items-end"
                  >
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-300">Test Recipient Number</span>
                      <input
                        type="text"
                        required
                        placeholder="+254712345678"
                        value={botTestPhone}
                        onChange={(e) => setBotTestPhone(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] font-mono text-xs text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-300">Test Message</span>
                      <input
                        type="text"
                        required
                        value={botTestMsg}
                        onChange={(e) => setBotTestMsg(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] text-xs text-white"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={botBusy}
                      className="px-4 py-2 rounded-lg bg-[#00E5FF] text-[#050814] font-display text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send Test WhatsApp
                    </button>
                  </form>
                </div>
              ) : (
                <div className="p-6 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-5">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setBotBusy(true);
                      try {
                        const res = await apiRequest<{ bot: any; message: string }>('/admin/whatsapp-bot/pair', {
                          method: 'POST',
                          body: { phoneNumber: botPhoneInput },
                        });
                        setBotState(res.bot);
                        onToast('Pairing Code Generated', res.message, 'info');
                      } catch (err: any) {
                        onToast('Pairing Error', err.message, 'error');
                      } finally {
                        setBotBusy(false);
                      }
                    }}
                    className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end"
                  >
                    <label className="block space-y-1.5">
                      <span className="text-xs font-semibold text-slate-200">
                        Bot WhatsApp Phone Number (Country Code + Digits, no +)
                      </span>
                      <input
                        type="text"
                        required
                        placeholder="254112167030"
                        value={botPhoneInput}
                        onChange={(e) => setBotPhoneInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] font-mono text-sm text-white focus:border-[#00E5FF] focus:outline-none"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={botBusy}
                      className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#1D6FFF] to-[#00E5FF] text-[#050814] font-display text-xs font-extrabold tracking-wider disabled:opacity-50"
                    >
                      {botBusy ? 'Generating Code...' : 'Generate Pairing Code'}
                    </button>
                  </form>

                  {botState?.pairingCode && (
                    <div className="p-5 rounded-xl bg-[#050814] border border-[#00E5FF]/50 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-mono uppercase tracking-wider text-[#00E5FF]">
                            Enter This Pairing Code on {botState.pairingPhone}
                          </div>
                          <div className="font-display text-3xl sm:text-4xl font-black tracking-[0.22em] text-white mt-1 select-all">
                            {botState.pairingCode}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!botState?.pairingCode) return;
                            try {
                              await navigator.clipboard.writeText(botState.pairingCode.replace('-', ''));
                              onToast('Copied', 'Pairing code copied to clipboard.', 'success');
                            } catch {
                              onToast('Copy Code', `Use pairing code: ${botState.pairingCode}`, 'info');
                            }
                          }}
                          className="px-3.5 py-2 rounded-lg bg-[#0A1024] border border-[#00E5FF]/40 text-xs font-bold text-[#00E5FF] flex items-center gap-1.5"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Copy Code
                        </button>
                      </div>
                      <ol className="text-xs text-slate-300 space-y-1 list-decimal list-inside">
                        <li>Open WhatsApp on your phone ({botState.pairingPhone}).</li>
                        <li>Tap Menu / Settings → <strong className="text-white">Linked Devices</strong> → <strong className="text-white">Link a Device</strong>.</li>
                        <li>Tap <strong className="text-[#00E5FF]">Link with phone number instead</strong> and enter <strong className="font-mono text-white">{botState.pairingCode}</strong>.</li>
                        <li>This dashboard will switch to <strong className="text-emerald-300">CONNECTED</strong> automatically once linked.</li>
                      </ol>
                    </div>
                  )}
                </div>
              )}

              <div className="p-6 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      WhatsApp Group Live Updates & Match Screenshots
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      When players submit results or disputes, the bot posts the uploaded screenshot, scoreline, and both players&apos; WhatsApp numbers directly to your linked group.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={groupBusy}
                    onClick={async () => {
                      setGroupBusy(true);
                      try {
                        const res = await apiRequest<{ config: any; groups: any[] }>('/admin/whatsapp-bot/groups');
                        if (res?.config) setWaGroupConfig(res.config);
                        if (Array.isArray(res?.groups)) setJoinedGroups(res.groups);
                        onToast('Groups Refreshed', `Found ${res.groups?.length || 0} WhatsApp groups.`, 'info');
                      } catch (err: any) {
                        onToast('Error', err.message, 'error');
                      } finally {
                        setGroupBusy(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-xs font-semibold text-slate-200 hover:border-[#00E5FF] flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#00E5FF]" />
                    Load Joined Groups
                  </button>
                </div>

                {waGroupConfig.groupJid && (
                  <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-400/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="text-emerald-300 font-bold uppercase tracking-wider">Target Group Linked:</span>{' '}
                      <span className="text-white font-semibold">{waGroupConfig.groupName || 'WhatsApp Group'}</span>{' '}
                      <span className="font-mono text-slate-400">({waGroupConfig.groupJid})</span>
                    </div>
                    <button
                      type="button"
                      disabled={groupBusy || botState?.status !== 'connected'}
                      onClick={async () => {
                        setGroupBusy(true);
                        try {
                          const res = await apiRequest<{ message: string }>('/admin/whatsapp-bot/group/test', {
                            method: 'POST',
                          });
                          onToast('Group Test Posted', res.message, 'success');
                        } catch (err: any) {
                          onToast('Group Post Failed', err.message, 'error');
                        } finally {
                          setGroupBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#00E5FF] text-[#050814] font-display text-[11px] font-extrabold disabled:opacity-50"
                    >
                      Send Test Update to Group
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-300">
                      Link via Official Group Invite URL (joins & saves automatically)
                    </span>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={waGroupConfig.inviteUrl}
                        onChange={(e) => setWaGroupConfig({ ...waGroupConfig, inviteUrl: e.target.value })}
                        placeholder="https://chat.whatsapp.com/..."
                        className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] font-mono text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={groupBusy || botState?.status !== 'connected'}
                        onClick={async () => {
                          setGroupBusy(true);
                          try {
                            const res = await apiRequest<{ config: any; message: string }>('/admin/whatsapp-bot/group', {
                              method: 'POST',
                              body: { ...waGroupConfig, groupJid: '' },
                            });
                            setWaGroupConfig(res.config);
                            onToast('Group Linked', res.message, 'success');
                          } catch (err: any) {
                            onToast('Link Error', err.message, 'error');
                          } finally {
                            setGroupBusy(false);
                          }
                        }}
                        className="px-3.5 py-2 rounded-lg bg-[#1D6FFF] text-white font-display text-xs font-bold shrink-0 disabled:opacity-50"
                      >
                        Link Invite
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-300">
                      Or Select from Joined WhatsApp Groups
                    </span>
                    <CustomSelect
                      value={waGroupConfig.groupJid}
                      onChange={(val) => {
                        const found = joinedGroups.find((g) => g.jid === val);
                        setWaGroupConfig({
                          ...waGroupConfig,
                          groupJid: val,
                          groupName: found?.subject || waGroupConfig.groupName,
                        });
                      }}
                      searchable
                      ariaLabel="Select target WhatsApp group"
                      placeholder={
                        joinedGroups.length > 0
                          ? 'Choose a joined WhatsApp group...'
                          : 'Connect bot & click Load Joined Groups'
                      }
                      searchPlaceholder="Search WhatsApp groups..."
                      options={joinedGroups.map((g) => ({
                        value: g.jid,
                        label: g.subject,
                        description: `${g.participantCount} members · ${g.jid}`,
                      }))}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2">
                  {[
                    {
                      key: 'autoResults' as const,
                      label: 'Result Uploads (Screenshot + Both Numbers)',
                    },
                    {
                      key: 'autoApprovals' as const,
                      label: 'Official Confirmed Scores',
                    },
                    {
                      key: 'autoDisputes' as const,
                      label: 'Match Disputes + Evidence Image',
                    },
                    {
                      key: 'autoFixtures' as const,
                      label: 'New Tournaments & Fixtures',
                    },
                    {
                      key: 'autoAnnouncements' as const,
                      label: 'Official Announcements',
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2.5 p-3 rounded-lg bg-[#050814] border border-[#1E2D52] cursor-pointer text-xs text-slate-200"
                    >
                      <input
                        type="checkbox"
                        checked={waGroupConfig[item.key]}
                        onChange={(e) => setWaGroupConfig({ ...waGroupConfig, [item.key]: e.target.checked })}
                        className="w-4 h-4 accent-[#00E5FF]"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={groupBusy}
                  onClick={async () => {
                    setGroupBusy(true);
                    try {
                      const res = await apiRequest<{ config: any; message: string }>('/admin/whatsapp-bot/group', {
                        method: 'POST',
                        body: waGroupConfig,
                      });
                      setWaGroupConfig(res.config);
                      onToast('Group Settings Saved', res.message, 'success');
                    } catch (err: any) {
                      onToast('Save Error', err.message, 'error');
                    } finally {
                      setGroupBusy(false);
                    }
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#00E5FF] text-[#050814] font-display text-xs font-extrabold disabled:opacity-50"
                >
                  Save Group Auto-Update Settings
                </button>
              </div>

              <div className="p-6 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-base font-bold text-white">
                    Recent WhatsApp Delivery Log
                  </h3>
                  <span className="text-[11px] font-mono text-slate-400">
                    {botState?.recentDeliveries?.length || 0} recent attempts
                  </span>
                </div>
                {!botState?.recentDeliveries?.length ? (
                  <p className="text-xs text-slate-400">
                    No WhatsApp OTP or group dispatches recorded in this server session yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#1E2D52]/70 rounded-lg border border-[#1E2D52] bg-[#050814] overflow-hidden">
                    {botState.recentDeliveries.map((d, idx) => (
                      <div key={`${d.timestamp}-${idx}`} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                              d.sent
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                                : 'bg-rose-500/15 text-rose-300 border border-rose-400/30'
                            }`}
                          >
                            {d.sent ? 'SENT' : 'FAILED'}
                          </span>
                          <span className="font-mono text-slate-400 uppercase text-[10px]">{d.kind}</span>
                          <span className="font-mono text-white truncate">{d.target}</span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px]">
                          {d.error && <span className="text-rose-300">{d.error}</span>}
                          <span className="font-mono text-slate-500">
                            {new Date(d.timestamp).toLocaleTimeString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'settings' && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-white">Website Settings & Security</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/admin/settings', { method: 'PATCH', body: settings });
                  onToast('Settings Saved', 'Website configuration updated.', 'success');
                }}
                className="p-6 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-4"
              >
                {['site_name', 'slogan', 'hero_headline', 'hero_subheadline', 'contact_whatsapp', 'contact_email', 'whatsapp_group_url'].map(
                  (key) => (
                    <label key={key} className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-300 uppercase">{key.replace(/_/g, ' ')}</span>
                      <input
                        type="text"
                        value={settings[key] || ''}
                        onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
                      />
                    </label>
                  )
                )}
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#1D6FFF] text-white font-display text-xs font-bold"
                >
                  Save Website Settings
                </button>
              </form>

              <div className="p-6 rounded-xl bg-[#0A1024] border border-[#EAB308]/30 space-y-3">
                <h3 className="font-display text-base font-bold text-[#EAB308]">
                  Optional Two-Factor Authentication (2FA)
                </h3>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{ secretHex: string }>('/admin/security/2fa/setup', {
                        method: 'POST',
                      });
                      setTwoFaSecret(res.secretHex);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] text-xs font-semibold text-white"
                  >
                    Generate TOTP Secret
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/admin/security/2fa/toggle', {
                        method: 'POST',
                        body: { enabled: true },
                      });
                      onToast('2FA Enabled', 'TOTP verification required on next admin login.', 'gold');
                    }}
                    className="px-4 py-2 rounded-lg bg-[#EAB308] text-[#050814] text-xs font-bold"
                  >
                    Enable 2FA
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/admin/security/2fa/toggle', {
                        method: 'POST',
                        body: { enabled: false },
                      });
                      onToast('2FA Disabled', 'Standard administrator password authentication active.', 'info');
                    }}
                    className="px-4 py-2 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-semibold"
                  >
                    Disable 2FA
                  </button>
                </div>
                {twoFaSecret && (
                  <div className="p-3 rounded bg-[#050814] border border-[#1E2D52] font-mono text-xs text-[#00E5FF] break-all">
                    TOTP Hex Secret: {twoFaSecret}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'audit-logs' && (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-white">Immutable Activity & Audit Logs</h2>
              <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[680px]">
                  <thead>
                    <tr className="border-b border-[#1E2D52] bg-[#0F1730] text-slate-400">
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4">Actor</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Target</th>
                      <th className="py-3 px-4">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E2D52]/70">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 px-4 font-mono text-slate-400 tabular-nums">{log.created_at}</td>
                        <td className="py-2.5 px-4 font-mono text-[#00E5FF]">
                          {log.actor_identifier} ({log.actor_role})
                        </td>
                        <td className="py-2.5 px-4 font-bold text-white">{log.action}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-300">
                          {log.affected_table}:{log.affected_record_id}
                        </td>
                        <td className="py-2.5 px-4 text-slate-300">{log.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
