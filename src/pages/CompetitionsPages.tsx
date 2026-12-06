import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Filter, Layers, Search, ShieldCheck, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { AppRoute } from '../types';
import { CountryFlag } from '../components/CountryFlag';
import { CustomSelect } from '../components/CustomSelect';
import { ResilientImage } from '../components/ResilientImage';

export function TournamentsPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [formatFilter, setFormatFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ tournaments: any[] }>('/tournaments')
      .then((res) => setTournaments(res.tournaments))
      .finally(() => setLoading(false));
  }, []);

  const visible = tournaments.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (formatFilter !== 'all' && t.format !== formatFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Tournaments</h1>
          <p className="text-sm text-slate-400 mt-1">
            Browse active leagues, open knockout cups, and completed championships.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full lg:w-auto lg:min-w-[540px]">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tournaments..."
              className="w-full min-h-[44px] pl-9 pr-3.5 py-2.5 rounded-xl bg-[#050814]/90 border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm text-white"
            />
          </div>

          <CustomSelect
            value={statusFilter}
            onChange={setStatusFilter}
            ariaLabel="Filter by tournament status"
            prefixIcon={<Filter className="w-4 h-4" />}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'registration_open', label: 'Registration Open' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'upcoming', label: 'Upcoming' },
              { value: 'registration_closed', label: 'Registration Closed' },
              { value: 'completed', label: 'Completed' },
            ]}
          />

          <CustomSelect
            value={formatFilter}
            onChange={setFormatFilter}
            ariaLabel="Filter by tournament format"
            prefixIcon={<Layers className="w-4 h-4" />}
            options={[
              { value: 'all', label: 'All Formats' },
              { value: 'knockout', label: 'Knockout' },
              { value: 'league', label: 'League' },
              { value: 'group_stage', label: 'Group Stage' },
              { value: 'custom', label: 'Custom' },
            ]}
          />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-72 rounded-xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="p-12 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-center space-y-3">
          <Trophy className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-slate-300 font-semibold">No tournaments match this status filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visible.map((t) => (
            <div
              key={t.id}
              className="rounded-xl bg-[#0A1024] border border-[#1E2D52] hover:border-[#00E5FF]/60 overflow-hidden flex flex-col transition-colors"
            >
              <div className="aspect-[16/9] bg-[#050814] relative">
                <ResilientImage src={t.banner_url} alt={t.name} className="w-full h-full object-cover" />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span className="text-[#00E5FF] font-semibold uppercase">{t.status.replace(/_/g, ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{t.format.replace(/_/g, ' ')}</span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-white">{t.name}</h2>
                  <p className="text-sm text-slate-300 line-clamp-2">{t.description}</p>
                </div>

                <div className="space-y-3 pt-3 border-t border-[#1E2D52]">
                  <div className="flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
                    <span>Reg: {t.registration_start} → {t.registration_end}</span>
                    <span>{t.participant_count}/{t.max_players}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'tournament', id: t.id })}
                    className="w-full py-2.5 rounded-lg bg-[#1D6FFF] hover:bg-[#00E5FF] hover:text-[#050814] text-white text-xs font-display font-bold transition-colors"
                  >
                    View Tournament Details
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function TournamentDetailPage({
  tournamentId,
  onNavigate,
  onToast,
}: {
  tournamentId: number;
  onNavigate: (route: AppRoute) => void;
  onToast: (title: string, message: string, tone?: 'info' | 'success' | 'gold' | 'error') => void;
}) {
  const { role } = useAuth();
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'overview' | 'participants' | 'fixtures' | 'standings'>('overview');
  const [acceptRules, setAcceptRules] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  const load = () => {
    setLoading(true);
    apiRequest(`/tournaments/${tournamentId}`)
      .then(setData)
      .catch((err) => setActionErr(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [tournamentId]);

  if (loading || !data) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-64 rounded-2xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
      </div>
    );
  }

  const t = data.tournament;

  const handleRegister = async () => {
    setActionErr('');
    setActionMsg('');
    if (role !== 'player') {
      onNavigate({ view: 'login' });
      return;
    }
    try {
      const res = await apiRequest<{ message: string }>(`/player/tournaments/${t.id}/register`, {
        method: 'POST',
        body: { acceptRules },
      });
      setActionMsg(res.message);
      onToast('Registration Submitted', 'Your tournament registration has been submitted.', 'success');
      load();
    } catch (err: any) {
      setActionErr(err.message);
    }
  };

  const handleWithdraw = async () => {
    setActionErr('');
    setActionMsg('');
    try {
      const res = await apiRequest<{ message: string }>(`/player/tournaments/${t.id}/withdraw`, {
        method: 'POST',
      });
      setActionMsg(res.message);
      load();
    } catch (err: any) {
      setActionErr(err.message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="rounded-2xl overflow-hidden bg-[#0A1024] border border-[#1E2D52]">
        <div className="h-56 sm:h-72 relative bg-[#050814]">
          <ResilientImage src={t.banner_url} alt={t.name} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A1024] via-[#0A1024]/50 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs text-[#00E5FF] font-semibold uppercase">
                {t.status.replace(/_/g, ' ')} · {t.format.replace(/_/g, ' ')}
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-white">{t.name}</h1>
            </div>
            <div className="font-mono text-sm text-slate-200 tabular-nums bg-[#050814]/90 border border-[#1E2D52] px-4 py-2 rounded-lg">
              {data.participants.length}/{t.max_players} Competitors
            </div>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="px-6 py-3 border-t border-[#1E2D52] flex flex-wrap gap-2 bg-[#0F1730]">
          {[
            ['overview', 'Overview & Entry'],
            ['participants', `Players (${data.participants.length})`],
            ['fixtures', `Fixtures (${data.fixtures.length})`],
            ['standings', 'Official Standings'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k as any)}
              className={`px-4 py-2 text-xs font-display font-bold rounded-lg transition-colors whitespace-nowrap ${
                tab === k ? 'bg-[#00E5FF] text-[#050814]' : 'text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {actionMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-sm text-emerald-300">
          {actionMsg}
        </div>
      )}
      {actionErr && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/40 text-sm text-rose-300">
          {actionErr}
        </div>
      )}

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-6">
            <div className="p-6 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-4">
              <h2 className="font-display text-xl font-bold text-white">Competition Brief</h2>
              <p className="text-slate-300 leading-relaxed">{t.description}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#1E2D52] text-sm">
                <div>
                  <div className="text-xs text-slate-400">Match Rules</div>
                  <div className="text-slate-200 mt-1">{t.match_rules}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Qualification Rules</div>
                  <div className="text-slate-200 mt-1">{t.qualification_rules}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Schedule</div>
                  <div className="text-slate-200 mt-1">{t.schedule_notes}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Scoring System</div>
                  <div className="text-slate-200 font-mono tabular-nums mt-1">
                    Win: {t.win_points} pts · Draw: {t.draw_points} pt · Loss: {t.loss_points} pts
                  </div>
                </div>
              </div>
              {t.prize_info && (
                <div className="pt-4 border-t border-[#1E2D52]">
                  <div className="text-xs text-[#EAB308] font-semibold">Honours & Awards</div>
                  <div className="text-white font-semibold mt-1">{t.prize_info}</div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="p-6 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-4">
              <h3 className="font-display text-lg font-bold text-white">Registration Status</h3>
              <div className="space-y-2 text-xs text-slate-300 font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Opens</span>
                  <span>{t.registration_start}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Closes</span>
                  <span>{t.registration_end}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Kickoff</span>
                  <span>{t.start_date}</span>
                </div>
              </div>
              <p className="text-xs text-slate-400">{t.entry_requirements}</p>

              {t.status === 'registration_open' && (
                <div className="space-y-3 pt-2 border-t border-[#1E2D52]">
                  <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptRules}
                      onChange={(e) => setAcceptRules(e.target.checked)}
                      className="mt-0.5 accent-[#00E5FF]"
                    />
                    <span>
                      I accept the official{' '}
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: 'rules' })}
                        className="text-[#00E5FF] underline"
                      >
                        Tournament Rules
                      </button>
                      .
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={handleRegister}
                    className="w-full py-2.5 rounded-lg bg-[#00E5FF] hover:bg-white text-[#050814] font-display text-xs font-extrabold transition-colors"
                  >
                    {role === 'player' ? 'Submit Tournament Entry' : 'Login to Register'}
                  </button>
                </div>
              )}

              {role === 'player' && ['upcoming', 'registration_open', 'registration_closed'].includes(t.status) && (
                <button
                  type="button"
                  onClick={handleWithdraw}
                  className="w-full py-2 rounded-lg bg-[#050814] border border-[#1E2D52] hover:border-rose-400 text-xs text-slate-300 hover:text-rose-300 transition-colors"
                >
                  Withdraw Entry
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'participants' && (
        data.participants.length === 0 ? (
          <div className="p-10 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-center text-sm text-slate-400">
            No approved competitors have joined this tournament yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.participants.map((p: any) => (
              <button
                key={p.player_id}
                type="button"
                onClick={() => onNavigate({ view: 'player', id: p.player_id })}
                className="p-4 rounded-xl bg-[#0A1024] border border-[#1E2D52] hover:border-[#00E5FF] flex items-center gap-3 text-left transition-colors"
              >
                <ResilientImage
                  src={p.avatar_url}
                  alt={p.gaming_username}
                  variant="avatar"
                  fallbackLabel={p.gaming_username}
                  className="w-11 h-11 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-white truncate">{p.gaming_username}</div>
                  <div className="text-xs text-slate-400 truncate flex items-center gap-1.5 mt-0.5">
                    <CountryFlag country={p.country} className="w-4 h-3" />
                    <span className="truncate">{p.country} · {p.favourite_club}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#00E5FF] mt-0.5">
                    {p.group_name || 'Main Pool'} · {p.qualification_status}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )
      )}

      {tab === 'fixtures' && (
        <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
          {data.fixtures.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">No fixtures generated yet.</div>
          ) : (
            data.fixtures.map((f: any) => (
              <div key={f.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[#00E5FF] font-semibold uppercase">
                    {f.stage} · {f.status.replace(/_/g, ' ')}
                  </div>
                  <div className="font-semibold text-white mt-0.5">
                    {f.home_username} <span className="text-slate-500 text-xs">vs</span> {f.away_username}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {f.scheduled_date} {f.scheduled_time}
                  </span>
                  {f.status === 'completed' && (
                    <span className="px-3 py-1 rounded bg-[#050814] border border-[#1E2D52] font-mono font-bold text-[#00E5FF] tabular-nums">
                      {f.home_score} - {f.away_score}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'standings' && (
        <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-[#1E2D52] bg-[#0F1730] text-xs text-slate-400">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Player</th>
                <th className="py-3 px-4 text-right">MP</th>
                <th className="py-3 px-4 text-right">W</th>
                <th className="py-3 px-4 text-right">D</th>
                <th className="py-3 px-4 text-right">L</th>
                <th className="py-3 px-4 text-right">GF</th>
                <th className="py-3 px-4 text-right">GA</th>
                <th className="py-3 px-4 text-right">GD</th>
                <th className="py-3 px-4 text-right">PTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2D52]/70 text-sm">
              {data.standings.map((s: any) => (
                <tr key={s.player_id} className="hover:bg-[#0F1730]">
                  <td className="py-3 px-4 font-mono font-bold text-[#00E5FF] tabular-nums">#{s.position}</td>
                  <td className="py-3 px-4 font-semibold text-white">{s.gaming_username}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{s.matches_played}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-400">{s.wins}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{s.draws}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-400">{s.losses}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{s.goals_scored}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{s.goals_conceded}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{s.goal_difference}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-[#EAB308] tabular-nums">{s.total_points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function FixturesPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [fixtures, setFixtures] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [tournamentFilter, setTournamentFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ fixtures: any[] }>('/fixtures')
      .then((res) => setFixtures(res.fixtures))
      .finally(() => setLoading(false));
  }, []);

  const tournamentOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of fixtures) {
      map.set(String(f.tournament_id), f.tournament_name);
    }
    return [
      { value: 'all', label: 'All Tournaments' },
      ...Array.from(map.entries()).map(([id, name]) => ({ value: id, label: name })),
    ];
  }, [fixtures]);

  const visible = fixtures.filter((f) => {
    if (statusFilter !== 'all' && f.status !== statusFilter) return false;
    if (tournamentFilter !== 'all' && String(f.tournament_id) !== tournamentFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        f.home_username.toLowerCase().includes(q) ||
        f.away_username.toLowerCase().includes(q) ||
        f.tournament_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Match Centre</h1>
          <p className="text-sm text-slate-400 mt-1">
            Official tournament schedule, live fixtures, review status, and certified scores.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full lg:w-auto lg:min-w-[600px]">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player or tournament..."
              className="w-full min-h-[44px] pl-9 pr-3.5 py-2.5 rounded-xl bg-[#050814]/90 border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm text-white"
            />
          </div>

          <CustomSelect
            value={tournamentFilter}
            onChange={setTournamentFilter}
            ariaLabel="Filter fixtures by tournament"
            prefixIcon={<Trophy className="w-4 h-4" />}
            options={tournamentOptions}
            searchable={tournamentOptions.length > 6}
            searchPlaceholder="Search tournaments..."
          />

          <CustomSelect
            value={statusFilter}
            onChange={setStatusFilter}
            ariaLabel="Filter fixtures by match status"
            prefixIcon={<Filter className="w-4 h-4" />}
            options={[
              { value: 'all', label: 'All Match Statuses' },
              { value: 'live', label: 'Live' },
              { value: 'scheduled', label: 'Scheduled' },
              { value: 'awaiting_result', label: 'Awaiting Result' },
              { value: 'result_submitted', label: 'Result Submitted' },
              { value: 'under_review', label: 'Under Review' },
              { value: 'disputed', label: 'Disputed' },
              { value: 'completed', label: 'Completed' },
              { value: 'postponed', label: 'Postponed' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
            searchable
            searchPlaceholder="Filter match status..."
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="p-12 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-center text-slate-400">
          No fixtures match your filter.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((f) => (
            <div
              key={f.id}
              className="p-5 rounded-xl bg-[#0A1024] border border-[#1E2D52] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className={f.status === 'live' ? 'text-[#EAB308] font-bold uppercase' : 'text-[#00E5FF] font-semibold uppercase'}>
                    {f.status.replace(/_/g, ' ')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'tournament', id: f.tournament_id })}
                    className="hover:text-white"
                  >
                    {f.tournament_name}
                  </button>
                  <span aria-hidden="true">·</span>
                  <span>{f.stage}</span>
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'player', id: f.home_player_id })}
                    className="flex items-center gap-2 hover:text-[#00E5FF]"
                  >
                    <ResilientImage
                      src={f.home_avatar}
                      alt={f.home_username}
                      variant="avatar"
                      fallbackLabel={f.home_username}
                      className="w-8 h-8 rounded-lg object-cover"
                    />
                    <span className="font-display text-sm font-bold text-white">{f.home_username}</span>
                  </button>

                  {f.status === 'completed' ? (
                    <span className="px-3 py-1 rounded bg-[#050814] border border-[#1E2D52] font-mono text-base font-bold text-[#00E5FF] tabular-nums">
                      {f.home_score} - {f.away_score}
                    </span>
                  ) : (
                    <span className="font-mono text-xs text-slate-500">VS</span>
                  )}

                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'player', id: f.away_player_id })}
                    className="flex items-center gap-2 hover:text-[#00E5FF]"
                  >
                    <ResilientImage
                      src={f.away_avatar}
                      alt={f.away_username}
                      variant="avatar"
                      fallbackLabel={f.away_username}
                      className="w-8 h-8 rounded-lg object-cover"
                    />
                    <span className="font-display text-sm font-bold text-white">{f.away_username}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono text-slate-400 tabular-nums">
                <Calendar className="w-4 h-4 text-[#1D6FFF]" />
                <span>{f.scheduled_date} · {f.scheduled_time}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ResultsPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ results: any[] }>('/results')
      .then((res) => setResults(res.results))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-white">Official Match Results</h1>
        <p className="text-sm text-slate-400 mt-1">
          Every score published below has been reviewed and approved by the NEXTGEN ESPORTS administrator.
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
          ))}
        </div>
      ) : results.length === 0 ? (
        <div className="p-12 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-center text-slate-400">
          No official match results have been finalized yet.
        </div>
      ) : (
        <div className="space-y-3">
          {results.map((r) => (
            <div
              key={r.fixture_id}
              className="p-5 rounded-xl bg-[#0A1024] border border-[#1E2D52] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="text-emerald-400 font-semibold flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Administrator Approved
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{r.tournament_name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{r.stage}</span>
                  {r.is_walkover === 1 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-400">Walkover</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-3 text-base font-bold text-white">
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'player', id: r.home_player_id })}
                    className="hover:text-[#00E5FF]"
                  >
                    {r.home_username}
                  </button>
                  <span className="px-3 py-1 rounded bg-[#050814] border border-[#1E2D52] font-mono text-[#00E5FF] tabular-nums">
                    {r.home_score} - {r.away_score}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'player', id: r.away_player_id })}
                    className="hover:text-[#00E5FF]"
                  >
                    {r.away_username}
                  </button>
                </div>
              </div>
              <div className="text-xs font-mono text-slate-400 tabular-nums">
                Approved {r.approved_at.slice(0, 16)} UTC
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
