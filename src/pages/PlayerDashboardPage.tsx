import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  CheckCircle2,
  Edit3,
  MessageCircle,
  Send,
  ShieldCheck,
  Trophy,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, readFileAsDataUrl } from '../lib/api';
import { AppRoute } from '../types';
import { CountryFlag } from '../components/CountryFlag';
import { CountrySelect, CustomSelect } from '../components/CustomSelect';
import { ResilientImage } from '../components/ResilientImage';

export function PlayerDashboardPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (route: AppRoute) => void;
  onToast: (title: string, message: string, tone?: 'info' | 'success' | 'gold' | 'error') => void;
}) {
  const { role, refreshPlayerSession, setUnreadNotifications } = useAuth();
  const [data, setData] = useState<any>(null);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'submit-result' | 'disputes' | 'edit-profile'>('overview');

  // Result submission state
  const [selectedFixtureId, setSelectedFixtureId] = useState('');
  const [homeScore, setHomeScore] = useState('0');
  const [awayScore, setAwayScore] = useState('0');
  const [comments, setComments] = useState('');
  const [evidenceDataUrl, setEvidenceDataUrl] = useState('');
  const [submissionBanner, setSubmissionBanner] = useState('');
  const [submittingResult, setSubmittingResult] = useState(false);

  // Dispute form state
  const [disputeFixtureId, setDisputeFixtureId] = useState('');
  const [disputeReason, setDisputeReason] = useState('Incorrect score reported');
  const [disputeDescription, setDisputeDescription] = useState('');
  const [disputeEvidenceUrl, setDisputeEvidenceUrl] = useState('');

  // Profile edit state
  const [editWaUser, setEditWaUser] = useState('');
  const [editCountry, setEditCountry] = useState('');
  const [editClub, setEditClub] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');

  // WhatsApp verification state
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyMessage, setVerifyMessage] = useState('');

  const [error, setError] = useState('');

  const loadDashboard = async () => {
    try {
      const [dash, disp] = await Promise.all([
        apiRequest<any>('/player/dashboard'),
        apiRequest<{ disputes: any[] }>('/player/disputes'),
      ]);
      setData(dash);
      setDisputes(disp.disputes);
      setUnreadNotifications(dash.unreadNotifications || 0);
      setEditWaUser(dash.profile.whatsapp_username);
      setEditCountry(dash.profile.country);
      setEditClub(dash.profile.favourite_club);
      if (!selectedFixtureId && dash.upcomingFixtures.length > 0) {
        setSelectedFixtureId(String(dash.upcomingFixtures[0].id));
      }
      if (!disputeFixtureId && (dash.upcomingFixtures.length > 0 || dash.recentMatches.length > 0)) {
        const firstId = dash.upcomingFixtures[0]?.id ?? dash.recentMatches[0]?.fixture_id;
        if (firstId) setDisputeFixtureId(String(firstId));
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load player dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (role !== 'player') {
      onNavigate({ view: 'login' });
      return;
    }
    void loadDashboard();
  }, [role]);

  if (loading || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 space-y-6">
        <div className="h-44 rounded-2xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
        <div className="h-72 rounded-2xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
      </div>
    );
  }

  const p = data.profile;
  const s = data.stats;

  const selectedFixture = data.upcomingFixtures.find((f: any) => String(f.id) === selectedFixtureId);
  const allMatchOptions = [
    ...data.upcomingFixtures.map((f: any) => ({
      id: f.id,
      label: `${f.tournament_name} · ${f.home_username} vs ${f.away_username} (${f.stage})`,
      opponent: f.home_player_id === p.player_id ? f.away_username : f.home_username,
    })),
    ...data.recentMatches.map((m: any) => ({
      id: m.fixture_id,
      label: `${m.tournament_name} · ${m.home_username} ${m.home_score}-${m.away_score} ${m.away_username}`,
      opponent: m.home_player_id === p.player_id ? m.away_username : m.home_username,
    })),
  ];
  const selectedDisputeMatch = allMatchOptions.find((m) => String(m.id) === disputeFixtureId);

  const handleResultSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmissionBanner('');
    setSubmittingResult(true);
    try {
      const res = await apiRequest<{ banner: string }>('/player/results/submit', {
        method: 'POST',
        body: {
          fixtureId: Number(selectedFixtureId),
          homeScore: Number(homeScore),
          awayScore: Number(awayScore),
          comments,
          evidenceDataUrl,
        },
      });
      setSubmissionBanner(res.banner);
      setComments('');
      setEvidenceDataUrl('');
      onToast('Result Submitted', 'Your match result is awaiting administrator review.', 'info');
      await loadDashboard();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmittingResult(false);
    }
  };

  const handleDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/player/disputes', {
        method: 'POST',
        body: {
          fixtureId: Number(disputeFixtureId),
          reason: disputeReason,
          description: disputeDescription,
          evidenceDataUrl: disputeEvidenceUrl,
        },
      });
      setDisputeDescription('');
      setDisputeEvidenceUrl('');
      onToast('Dispute Logged', 'Your match dispute has been submitted for administrator review.', 'info');
      await loadDashboard();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/player/profile', {
        method: 'PATCH',
        body: {
          whatsappUsername: editWaUser,
          country: editCountry,
          favouriteClub: editClub,
          avatarDataUrl: editAvatarUrl,
        },
      });
      setEditAvatarUrl('');
      await refreshPlayerSession();
      await loadDashboard();
      onToast('Profile Saved', 'Your player profile details have been updated.', 'success');
      setActiveTab('overview');
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Player Header Summary */}
      <div className="rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <ResilientImage
            src={p.avatar_url}
            alt={p.gaming_username}
            variant="avatar"
            fallbackLabel={p.gaming_username}
            className="w-20 h-20 rounded-2xl object-cover shrink-0"
          />
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                {p.gaming_username}
              </h1>
              {p.is_verified ? (
                <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" />
                  Verified
                </span>
              ) : (
                <span className="text-xs text-amber-400 font-semibold">Unverified WhatsApp</span>
              )}
            </div>
            <div className="text-sm text-slate-300 flex items-center gap-2 flex-wrap">
              <span>WhatsApp: {p.whatsapp_username} ({p.whatsapp_number})</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <CountryFlag country={p.country} className="w-4 h-3" />
                <span>{p.country}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>Club: {p.favourite_club}</span>
            </div>
            <div className="text-xs font-mono text-slate-500">
              Rules Accepted: {p.rules_version_accepted} · Official scores are administrator-controlled
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'notifications' })}
            className="px-4 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] hover:border-[#00E5FF] text-xs font-display font-bold text-[#00E5FF] flex items-center gap-2"
          >
            <Bell className="w-4 h-4" />
            Notifications ({data.unreadNotifications})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('submit-result')}
            className="px-4 py-2.5 rounded-lg bg-[#00E5FF] hover:bg-white text-[#050814] text-xs font-display font-extrabold"
          >
            Submit Match Result
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          ['Rank', `#${s.rank ?? '—'}`, 'text-[#EAB308]'],
          ['Tournaments', s.tournamentsEntered, 'text-white'],
          ['Played', s.matchesPlayed, 'text-white'],
          ['Wins', s.wins, 'text-emerald-400'],
          ['Draws', s.draws, 'text-slate-300'],
          ['Losses', s.losses, 'text-rose-400'],
          ['GF / GA', `${s.goalsScored}/${s.goalsConceded}`, 'text-slate-200'],
          ['Points', s.points, 'text-[#00E5FF]'],
        ].map(([label, val, color]) => (
          <div key={String(label)} className="p-4 rounded-xl bg-[#0A1024] border border-[#1E2D52]">
            <div className="text-xs text-slate-400">{label}</div>
            <div className={`font-mono text-xl font-bold tabular-nums mt-1 ${color}`}>{val}</div>
          </div>
        ))}
      </div>

      {/* Dashboard Navigation Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 rounded-xl bg-[#0A1024] border border-[#1E2D52]">
        {[
          ['overview', 'Overview & Matches'],
          ['submit-result', 'Submit Result'],
          ['disputes', `Disputes (${disputes.length})`],
          ['edit-profile', 'Profile & Verification'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key as any)}
            className={`px-4 py-2 text-xs font-display font-bold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === key ? 'bg-[#1D6FFF] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/40 text-sm text-rose-300">
          {error}
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <h2 className="font-display text-xl font-bold text-white">Upcoming & Active Fixtures</h2>
              <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
                {data.upcomingFixtures.length === 0 ? (
                  <div className="p-6 text-sm text-slate-400">
                    No active fixtures scheduled.{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'tournaments' })}
                      className="text-[#00E5FF] underline"
                    >
                      Browse open tournaments
                    </button>
                  </div>
                ) : (
                  data.upcomingFixtures.map((f: any) => (
                    <div key={f.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs text-[#00E5FF] font-semibold uppercase">
                          {f.tournament_name} · {f.stage} · {f.status.replace(/_/g, ' ')}
                        </div>
                        <div className="font-semibold text-white mt-0.5">
                          {f.home_username} <span className="text-slate-500 text-xs">vs</span> {f.away_username}
                        </div>
                        <div className="text-xs font-mono text-slate-400 mt-1">
                          {f.scheduled_date} {f.scheduled_time}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFixtureId(String(f.id));
                          setActiveTab('submit-result');
                        }}
                        className="px-3.5 py-2 rounded-lg bg-[#1D6FFF] hover:bg-[#00E5FF] hover:text-[#050814] text-white text-xs font-display font-bold whitespace-nowrap"
                      >
                        Submit Score
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="font-display text-xl font-bold text-white">Official Recent Matches</h2>
              <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
                {data.recentMatches.length === 0 ? (
                  <div className="p-6 text-sm text-slate-400">No approved official matches yet.</div>
                ) : (
                  data.recentMatches.map((m: any) => (
                    <div key={m.fixture_id} className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-400">{m.tournament_name} · {m.stage}</div>
                        <div className="font-semibold text-white">
                          {m.home_username} vs {m.away_username}
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded bg-[#050814] border border-[#1E2D52] font-mono font-bold text-[#00E5FF] tabular-nums">
                        {m.home_score} - {m.away_score}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <h2 className="font-display text-xl font-bold text-white">Tournament Participation</h2>
              <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
                {data.registrations.length === 0 ? (
                  <div className="p-6 text-sm text-slate-400">No tournament entries yet.</div>
                ) : (
                  data.registrations.map((reg: any) => (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => onNavigate({ view: 'tournament', id: reg.tournament_id })}
                      className="w-full p-4 text-left hover:bg-[#0F1730] flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-semibold text-sm text-white">{reg.tournament_name}</div>
                        <div className="text-xs text-slate-400 capitalize">
                          {reg.format.replace(/_/g, ' ')} · Rules {reg.rules_version_accepted}
                        </div>
                      </div>
                      <span className="text-xs font-mono text-[#00E5FF] uppercase">{reg.status}</span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="font-display text-xl font-bold text-white">Trophies & Achievements</h2>
              <div className="rounded-xl bg-[#0A1024] border border-[#EAB308]/30 p-5 space-y-3">
                {data.trophies.length === 0 && data.achievements.length === 0 ? (
                  <p className="text-sm text-slate-400">Win official competitions to unlock trophies and honours.</p>
                ) : (
                  <>
                    {data.trophies.map((t: any) => (
                      <div key={t.id} className="flex items-center gap-3">
                        <Trophy className="w-5 h-5 text-[#EAB308] shrink-0" />
                        <div>
                          <div className="text-sm font-bold text-[#EAB308]">{t.trophy_title}</div>
                          <div className="text-xs text-slate-300">{t.tournament_name}</div>
                        </div>
                      </div>
                    ))}
                    {data.achievements.map((a: any) => (
                      <div key={a.id} className="flex items-center gap-3">
                        <Award className="w-5 h-5 text-[#00E5FF] shrink-0" />
                        <div>
                          <div className="text-sm font-semibold text-white">{a.title}</div>
                          <div className="text-xs text-slate-400">{a.description}</div>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'submit-result' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 sm:p-8 space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-white">Submit Match Result</h2>
              <p className="text-sm text-slate-400 mt-1">
                Submitted scores remain pending until verified and approved by the Tournament Administrator.
              </p>
            </div>

            {submissionBanner && (
              <div className="p-4 rounded-xl bg-[#00E5FF]/10 border border-[#00E5FF] text-[#00E5FF] font-display text-sm font-bold flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>{submissionBanner}</span>
              </div>
            )}

            {data.upcomingFixtures.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#050814] border border-[#1E2D52] text-sm text-slate-400">
                You have no active scheduled fixtures awaiting result submission.
              </div>
            ) : (
              <form onSubmit={handleResultSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-300 block">Tournament & Fixture</span>
                  <CustomSelect
                    value={selectedFixtureId}
                    onChange={setSelectedFixtureId}
                    ariaLabel="Select tournament and fixture"
                    placeholder="Select match fixture"
                    searchPlaceholder="Search fixture..."
                    searchable={data.upcomingFixtures.length > 5}
                    required
                    options={data.upcomingFixtures.map((f: any) => ({
                      value: String(f.id),
                      label: `${f.home_username} vs ${f.away_username}`,
                      description: `${f.tournament_name} · ${f.stage}`,
                      badge: `${f.scheduled_date}`,
                    }))}
                  />
                </div>

                {selectedFixture && (
                  <div className="p-4 rounded-xl bg-[#050814] border border-[#1E2D52] grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                    <div>
                      <div className="text-xs text-slate-400">Home Player</div>
                      <div className="font-display font-bold text-white">{selectedFixture.home_username}</div>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        required
                        value={homeScore}
                        onChange={(e) => setHomeScore(e.target.value)}
                        className="mt-2 w-full px-3 py-2 rounded-lg bg-[#0A1024] border border-[#1E2D52] font-mono text-lg font-bold text-[#00E5FF] tabular-nums"
                      />
                    </div>
                    <div className="text-center font-mono text-xs text-slate-500">VS</div>
                    <div>
                      <div className="text-xs text-slate-400">Away Player</div>
                      <div className="font-display font-bold text-white">{selectedFixture.away_username}</div>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        required
                        value={awayScore}
                        onChange={(e) => setAwayScore(e.target.value)}
                        className="mt-2 w-full px-3 py-2 rounded-lg bg-[#0A1024] border border-[#1E2D52] font-mono text-lg font-bold text-[#00E5FF] tabular-nums"
                      />
                    </div>
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-300">Match Screenshot / Evidence (Optional)</span>
                  <div className="flex items-center gap-3">
                    <label className="cursor-pointer px-4 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] hover:border-[#00E5FF] text-xs font-semibold text-slate-200 flex items-center gap-2">
                      <Upload className="w-4 h-4 text-[#00E5FF]" />
                      <span>{evidenceDataUrl ? 'Screenshot Attached' : 'Upload Screenshot'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            setEvidenceDataUrl(await readFileAsDataUrl(file));
                          } catch (err: any) {
                            setError(err.message);
                          }
                        }}
                      />
                    </label>
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-300">Additional Comments</span>
                  <textarea
                    rows={3}
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Optional match notes for administrator verification..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submittingResult}
                  className="w-full py-3 rounded-lg bg-[#00E5FF] hover:bg-white text-[#050814] font-display text-sm font-extrabold flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  {submittingResult ? 'Submitting...' : 'Submit Match Result'}
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">Your Submission History</h3>
            <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
              {data.submissions.length === 0 ? (
                <div className="p-6 text-sm text-slate-400">No result submissions yet.</div>
              ) : (
                data.submissions.map((sub: any) => (
                  <div key={sub.id} className="p-4 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">{sub.tournament_name}</span>
                      <span
                        className={`font-mono uppercase font-bold ${
                          sub.status === 'approved'
                            ? 'text-emerald-400'
                            : sub.status === 'rejected'
                            ? 'text-rose-400'
                            : 'text-[#00E5FF]'
                        }`}
                      >
                        {sub.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="font-semibold text-white text-sm">
                      {sub.home_username} <span className="font-mono text-[#00E5FF]">{sub.home_score} - {sub.away_score}</span> {sub.away_username}
                    </div>
                    {sub.review_notes && <div className="text-xs text-slate-400">Review: {sub.review_notes}</div>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'disputes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
              Report a Match Dispute
            </h2>
            {allMatchOptions.length === 0 ? (
              <p className="text-sm text-slate-400">No matches available to dispute.</p>
            ) : (
              <form onSubmit={handleDisputeSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-300 block">Match</span>
                  <CustomSelect
                    value={disputeFixtureId}
                    onChange={setDisputeFixtureId}
                    ariaLabel="Select match to dispute"
                    placeholder="Select match"
                    searchPlaceholder="Search match..."
                    searchable={allMatchOptions.length > 5}
                    required
                    options={allMatchOptions.map((m) => ({
                      value: String(m.id),
                      label: m.label,
                    }))}
                  />
                </div>

                {selectedDisputeMatch && (
                  <div className="text-xs text-slate-400">
                    Opponent: <span className="text-white font-semibold">{selectedDisputeMatch.opponent}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-300 block">Reason</span>
                  <CustomSelect
                    value={disputeReason}
                    onChange={setDisputeReason}
                    ariaLabel="Dispute reason"
                    options={[
                      { value: 'Incorrect score reported', label: 'Incorrect score reported' },
                      { value: 'Opponent no-show', label: 'Opponent no-show' },
                      { value: 'Disconnection / lag exploit', label: 'Disconnection / lag exploit' },
                      { value: 'Rule violation', label: 'Rule violation' },
                    ]}
                  />
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-300">Detailed Description</span>
                  <textarea
                    required
                    rows={4}
                    minLength={10}
                    value={disputeDescription}
                    onChange={(e) => setDisputeDescription(e.target.value)}
                    placeholder="Explain what happened clearly with match minute and evidence details..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
                  />
                </label>

                <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] text-xs font-semibold text-slate-200">
                  <Upload className="w-4 h-4 text-[#00E5FF]" />
                  <span>{disputeEvidenceUrl ? 'Evidence Attached' : 'Attach Evidence Image'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        setDisputeEvidenceUrl(await readFileAsDataUrl(file));
                      } catch (err: any) {
                        setError(err.message);
                      }
                    }}
                  />
                </label>

                <button
                  type="submit"
                  className="w-full py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#050814] font-display text-sm font-extrabold"
                >
                  Submit Official Dispute
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-6 space-y-3">
            <h3 className="font-display text-xl font-bold text-white">Dispute Tracker</h3>
            <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
              {disputes.length === 0 ? (
                <div className="p-6 text-sm text-slate-400">No disputes filed.</div>
              ) : (
                disputes.map((d) => (
                  <div key={d.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">{d.tournament_name} · vs {d.opponent_username}</span>
                      <span className="font-mono uppercase font-bold text-amber-400">
                        {d.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="font-semibold text-white text-sm">{d.reason}</div>
                    <p className="text-xs text-slate-300">{d.description}</p>
                    {d.admin_decision && (
                      <div className="text-xs text-[#00E5FF] pt-1">Admin Decision: {d.admin_decision}</div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'edit-profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form onSubmit={handleProfileSave} className="lg:col-span-7 rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-[#00E5FF]" />
              Edit Permitted Profile Information
            </h2>
            <p className="text-xs text-slate-400">
              Official scores, leaderboard rank, points, and verification badges are protected and managed exclusively by administrators.
            </p>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">WhatsApp Username</span>
              <input
                type="text"
                required
                value={editWaUser}
                onChange={(e) => setEditWaUser(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-300 block">Country</span>
                <CountrySelect
                  value={editCountry}
                  onChange={setEditCountry}
                  required
                  placeholder="Select country"
                />
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-300">Favourite Football Club</span>
                <input
                  type="text"
                  required
                  value={editClub}
                  onChange={(e) => setEditClub(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
                />
              </label>
            </div>

            <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] text-xs font-semibold text-slate-200">
              <Upload className="w-4 h-4 text-[#00E5FF]" />
              <span>{editAvatarUrl ? 'New Profile Picture Ready' : 'Change Profile Picture'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    setEditAvatarUrl(await readFileAsDataUrl(file));
                  } catch (err: any) {
                    setError(err.message);
                  }
                }}
              />
            </label>

            <button
              type="submit"
              className="w-full py-3 rounded-lg bg-[#1D6FFF] hover:bg-[#00E5FF] hover:text-[#050814] text-white font-display text-sm font-bold transition-colors"
            >
              Save Profile Changes
            </button>
          </form>

          <div className="lg:col-span-5 rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">WhatsApp Account Verification</h3>
            {p.is_verified ? (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-sm text-emerald-300">
                Your WhatsApp account ({p.whatsapp_number}) is verified.
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">
                  Request a 6-digit verification code via the official WhatsApp provider or administrator approval.
                </p>
                {verifyMessage && (
                  <div className="p-3 rounded-lg bg-[#050814] border border-[#1E2D52] text-xs text-[#00E5FF]">
                    {verifyMessage}
                  </div>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest<{ message: string }>('/auth/whatsapp-verify/request', {
                      method: 'POST',
                    });
                    setVerifyMessage(res.message);
                  }}
                  className="w-full py-2.5 rounded-lg bg-[#00E5FF] text-[#050814] font-display text-xs font-extrabold"
                >
                  Request WhatsApp Verification
                </button>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    placeholder="6-digit code"
                    className="flex-1 px-3 py-2 rounded-lg bg-[#050814] border border-[#1E2D52] font-mono text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await apiRequest<{ message: string }>('/auth/whatsapp-verify/confirm', {
                          method: 'POST',
                          body: { code: verifyCode },
                        });
                        setVerifyMessage(res.message);
                        await refreshPlayerSession();
                        await loadDashboard();
                        onToast('WhatsApp Verified', res.message, 'success');
                      } catch (err: any) {
                        setError(err.message);
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-[#1D6FFF] text-white text-xs font-bold"
                  >
                    Verify
                  </button>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-[#1E2D52] space-y-2">
              <div className="text-xs font-semibold text-slate-300">Official Player Community</div>
              <a
                href="https://chat.whatsapp.com/CZn9zoBQemvEAbl5tdRoKg?s=cl&p=a&iam=2"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-500/15 border border-emerald-400/50 hover:bg-emerald-500/25 text-emerald-300 font-display text-xs font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Join Official WhatsApp Group
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
