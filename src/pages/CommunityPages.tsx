import React, { useEffect, useState } from 'react';
import { Award, BookOpen, Crown, Search, ShieldCheck, Trophy } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AppRoute } from '../types';
import { CountryFlag } from '../components/CountryFlag';
import { CountrySelect, CustomSelect } from '../components/CustomSelect';
import { ResilientImage } from '../components/ResilientImage';

export function LeaderboardPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [selectedTournament, setSelectedTournament] = useState<string>('');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ tournaments: any[] }>('/tournaments').then((res) => setTournaments(res.tournaments));
  }, []);

  useEffect(() => {
    setLoading(true);
    const qs = selectedTournament ? `?tournamentId=${selectedTournament}` : '';
    apiRequest<{ leaderboard: any[] }>(`/leaderboard${qs}`)
      .then((res) => setRows(res.leaderboard))
      .finally(() => setLoading(false));
  }, [selectedTournament]);

  const tournamentScopeOptions = [
    {
      value: '',
      label: 'Global Overall Standings',
      icon: <Trophy className="w-4 h-4 text-[#EAB308]" />,
    },
    ...tournaments.map((t) => ({
      value: String(t.id),
      label: t.name,
      badge: t.format.replace(/_/g, ' '),
    })),
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Leaderboard</h1>
          <p className="text-sm text-slate-400 mt-1">
            Ranked by Total Points, Goal Difference, Goals Scored, and Head-to-Head official results.
          </p>
        </div>

        <CustomSelect
          value={selectedTournament}
          onChange={setSelectedTournament}
          options={tournamentScopeOptions}
          ariaLabel="Select tournament standings scope"
          searchable={tournamentScopeOptions.length > 5}
          searchPlaceholder="Search competition..."
          className="w-full md:w-72"
          align="right"
        />
      </div>

      <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] overflow-x-auto">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 rounded bg-[#0F1730] animate-pulse" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center text-slate-400">No standings recorded yet for this scope.</div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#1E2D52] bg-[#0F1730] text-xs text-slate-400">
                <th className="py-3.5 px-4">Pos</th>
                <th className="py-3.5 px-4">Player</th>
                <th className="py-3.5 px-4">Country</th>
                <th className="py-3.5 px-4 text-right">MP</th>
                <th className="py-3.5 px-4 text-right">W</th>
                <th className="py-3.5 px-4 text-right">D</th>
                <th className="py-3.5 px-4 text-right">L</th>
                <th className="py-3.5 px-4 text-right">GF</th>
                <th className="py-3.5 px-4 text-right">GA</th>
                <th className="py-3.5 px-4 text-right">GD</th>
                <th className="py-3.5 px-4 text-right">PTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2D52]/70 text-sm">
              {rows.map((r) => (
                <tr
                  key={r.player_id}
                  onClick={() => onNavigate({ view: 'player', id: r.player_id })}
                  className="hover:bg-[#0F1730] cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4 font-mono font-bold tabular-nums">
                    <span className={r.position === 1 ? 'text-[#EAB308]' : r.position <= 3 ? 'text-[#00E5FF]' : 'text-slate-300'}>
                      #{r.position}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <ResilientImage
                        src={r.avatar_url}
                        alt={r.gaming_username}
                        variant="avatar"
                        fallbackLabel={r.gaming_username}
                        className="w-8 h-8 rounded-lg object-cover"
                      />
                      <span className="font-semibold text-white">{r.gaming_username}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-300">
                    <span className="inline-flex items-center gap-2">
                      <CountryFlag country={r.country} className="w-4 h-3" />
                      <span>{r.country}</span>
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{r.matches_played}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-400">{r.wins}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-400">{r.draws}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-400">{r.losses}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{r.goals_scored}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{r.goals_conceded}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {r.goal_difference > 0 ? `+${r.goal_difference}` : r.goal_difference}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#00E5FF]">
                    {r.total_points}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function PlayersPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [players, setPlayers] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ players: any[] }>('/players')
      .then((res) => setPlayers(res.players))
      .finally(() => setLoading(false));
  }, []);

  const countries = Array.from(new Set(players.map((p) => p.country))).sort();
  const visible = players.filter((p) => {
    if (country && p.country !== country) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return p.gaming_username.toLowerCase().includes(q) || p.favourite_club.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Competitor Profiles</h1>
          <p className="text-sm text-slate-400 mt-1">
            Official player directory, club affiliations, and verified competition statistics.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full md:w-auto md:min-w-[460px]">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search gamertag or club..."
              className="w-full min-h-[44px] pl-9 pr-3.5 py-2.5 rounded-xl bg-[#050814]/90 border border-[#1E2D52] text-sm text-white focus:border-[#00E5FF] focus:outline-none"
            />
          </div>
          <CountrySelect
            value={country}
            onChange={setCountry}
            includeAllOption
            allLabel="All Countries"
            availableCountries={countries}
            placeholder="All Countries"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="p-12 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-center text-slate-400">
          No registered competitors match the current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visible.map((p) => (
            <button
              key={p.player_id}
              type="button"
              onClick={() => onNavigate({ view: 'player', id: p.player_id })}
              className="p-5 rounded-xl bg-[#0A1024] border border-[#1E2D52] hover:border-[#00E5FF] text-left space-y-4 transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <ResilientImage
                  src={p.avatar_url}
                  alt={p.gaming_username}
                  variant="avatar"
                  fallbackLabel={p.gaming_username}
                  className="w-14 h-14 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-base font-bold text-white truncate">
                      {p.gaming_username}
                    </span>
                    {p.is_verified && <ShieldCheck className="w-4 h-4 text-[#00E5FF] shrink-0" />}
                  </div>
                  <div className="text-xs text-slate-400 truncate flex items-center gap-1.5 mt-0.5">
                    <CountryFlag country={p.country} className="w-4 h-3" />
                    <span className="truncate">{p.country} · {p.favourite_club}</span>
                  </div>
                </div>
              </div>
              <div className="pt-3 border-t border-[#1E2D52] flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-slate-400">Rank #{p.rank ?? '—'}</span>
                <span className="text-slate-300">{p.wins}W-{p.draws}D-{p.losses}L</span>
                <span className="text-[#00E5FF] font-bold">{p.points} PTS</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PlayerProfilePage({
  playerId,
  onNavigate,
}: {
  playerId: number;
  onNavigate: (route: AppRoute) => void;
}) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiRequest(`/players/${playerId}`)
      .then(setData)
      .finally(() => setLoading(false));
  }, [playerId]);

  if (loading || !data) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="h-60 rounded-2xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
      </div>
    );
  }

  const p = data.player;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <ResilientImage
            src={p.avatar_url}
            alt={p.gaming_username}
            variant="avatar"
            fallbackLabel={p.gaming_username}
            className="w-20 h-20 rounded-2xl object-cover shrink-0"
          />
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                {p.gaming_username}
              </h1>
              {p.is_verified && <ShieldCheck className="w-5 h-5 text-[#00E5FF]" />}
            </div>
            <div className="text-sm text-slate-300 flex items-center gap-2 flex-wrap">
              <CountryFlag country={p.country} className="w-5 h-3.5" />
              <span>{p.country} · Club: {p.favourite_club}</span>
            </div>
            <div className="text-xs font-mono text-slate-500">
              Member since {p.created_at.slice(0, 10)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 sm:text-right font-mono tabular-nums">
          <div>
            <div className="text-xs text-slate-400">Rank</div>
            <div className="text-xl font-bold text-[#EAB308]">#{p.rank ?? '—'}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Record</div>
            <div className="text-xl font-bold text-white">
              {p.wins}-{p.draws}-{p.losses}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Points</div>
            <div className="text-xl font-bold text-[#00E5FF]">{p.points}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Recent Official Results</h2>
          <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
            {data.recentResults.length === 0 ? (
              <div className="p-6 text-sm text-slate-400">No official matches recorded yet.</div>
            ) : (
              data.recentResults.map((r: any) => (
                <div key={r.fixture_id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-400">{r.tournament_name} · {r.stage}</div>
                    <div className="font-semibold text-white mt-0.5">
                      {r.home_username} vs {r.away_username}
                    </div>
                  </div>
                  <div className="px-3 py-1 rounded bg-[#050814] border border-[#1E2D52] font-mono font-bold text-[#00E5FF] tabular-nums">
                    {r.home_score} - {r.away_score}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <h2 className="font-display text-xl font-bold text-white">Trophies & Achievements</h2>
            <div className="rounded-xl bg-[#0A1024] border border-[#EAB308]/30 p-5 space-y-3">
              {data.trophies.length === 0 && data.achievements.length === 0 ? (
                <p className="text-sm text-slate-400">No trophies or honours awarded yet.</p>
              ) : (
                <>
                  {data.trophies.map((t: any) => (
                    <div key={`tr-${t.id}`} className="flex items-start gap-3 pb-3 border-b border-[#1E2D52] last:border-none last:pb-0">
                      <Trophy className="w-5 h-5 text-[#EAB308] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-display text-sm font-bold text-[#EAB308]">{t.trophy_title}</div>
                        <div className="text-xs text-slate-300">{t.tournament_name} · {t.season_label}</div>
                      </div>
                    </div>
                  ))}
                  {data.achievements.map((a: any) => (
                    <div key={`ach-${a.id}`} className="flex items-start gap-3">
                      <Award className="w-5 h-5 text-[#00E5FF] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-sm text-white">{a.title}</div>
                        <div className="text-xs text-slate-400">{a.description}</div>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-xl font-bold text-white">Tournament History</h2>
            <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
              {data.tournamentHistory.length === 0 ? (
                <div className="p-6 text-sm text-slate-400">No tournament participations yet.</div>
              ) : (
                data.tournamentHistory.map((th: any) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => onNavigate({ view: 'tournament', id: th.id })}
                    className="w-full p-4 text-left hover:bg-[#0F1730] flex items-center justify-between"
                  >
                    <div>
                      <div className="font-semibold text-sm text-white">{th.name}</div>
                      <div className="text-xs text-slate-400">{th.group_name} · {th.qualification_status}</div>
                    </div>
                    <span className="text-xs font-mono text-[#00E5FF] uppercase">{th.status.replace(/_/g, ' ')}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function HallOfFamePage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ entries: any[] }>('/hall-of-fame')
      .then((res) => setEntries(res.entries))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="rounded-2xl bg-gradient-to-r from-[#0A1024] via-[#121A36] to-[#0A1024] border border-[#EAB308]/40 p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center gap-2 text-xs font-display font-bold tracking-widest text-[#EAB308]">
            <Crown className="w-4 h-4" />
            OFFICIAL ARCHIVE OF CHAMPIONS
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
            NEXTGEN ESPORTS Hall of Fame
          </h1>
          <p className="text-slate-300 max-w-2xl">
            Honouring verified tournament champions, championship finalists, and historic competitive records certified by platform administration.
          </p>
        </div>
        <div className="lg:col-span-4 flex justify-center">
          <ResilientImage
            src="/src/assets/images/trophy_hall_of_fame_1796588484520.jpg"
            alt="Supremacy Championship Trophy"
            className="w-48 h-48 rounded-xl object-cover border border-[#EAB308]/40"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="p-12 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-center space-y-2">
          <Trophy className="w-8 h-8 text-[#EAB308]/60 mx-auto" />
          <p className="text-slate-300 font-semibold">No Hall of Fame champions inducted yet.</p>
          <p className="text-xs text-slate-400">Official tournament winners are recorded here by administration.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {entries.map((h) => (
            <div key={h.id} className="p-6 rounded-xl bg-[#0A1024] border border-[#EAB308]/40 space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#EAB308] font-display font-bold flex items-center gap-1.5">
                  <Trophy className="w-4 h-4" />
                  {h.trophy_title}
                </span>
                <span className="font-mono text-slate-400">{h.season_label}</span>
              </div>

              <div className="flex items-center gap-4">
                <ResilientImage
                  src={h.champion_avatar}
                  alt={h.champion_username}
                  variant="avatar"
                  fallbackLabel={h.champion_username}
                  className="w-16 h-16 rounded-xl object-cover border border-[#EAB308]/60"
                />
                <div>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'player', id: h.champion_player_id })}
                    className="font-display text-xl font-bold text-white hover:text-[#EAB308]"
                  >
                    {h.champion_username}
                  </button>
                  <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                    <CountryFlag country={h.champion_country} className="w-4 h-3" />
                    <span>{h.champion_country} · {h.champion_club}</span>
                  </div>
                  <div className="text-sm text-[#00E5FF] mt-1">{h.tournament_name}</div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#1E2D52] text-sm text-slate-300 space-y-1">
                {h.runner_up_username && (
                  <div className="text-xs text-slate-400">
                    Runner-Up: <span className="text-white font-semibold">{h.runner_up_username}</span>
                    {h.final_score ? ` · Final Score ${h.final_score}` : ''}
                  </div>
                )}
                {h.record_notes && <p className="text-xs text-slate-400 leading-relaxed">{h.record_notes}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RulesPage() {
  const [versions, setVersions] = useState<any[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ versions: any[] }>('/rules')
      .then((res) => setVersions(res.versions))
      .finally(() => setLoading(false));
  }, []);

  const current = versions[selectedIdx];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-display font-bold tracking-widest text-[#00E5FF] flex items-center gap-1.5">
            <BookOpen className="w-4 h-4" />
            COMPETITION GOVERNANCE
          </div>
          <h1 className="font-display text-3xl font-bold text-white mt-1">Official Tournament Rules</h1>
        </div>

        {versions.length > 0 && (
          <CustomSelect
            value={String(selectedIdx)}
            onChange={(val) => setSelectedIdx(Number(val))}
            ariaLabel="Select tournament rules version"
            prefixIcon={<BookOpen className="w-4 h-4" />}
            options={versions.map((v, i) => ({
              value: String(i),
              label: `${v.version} — ${v.tournament_name || 'General Rules'}`,
              badge: v.created_at.slice(0, 10),
            }))}
            searchable={versions.length > 6}
            className="w-full sm:w-72"
            align="right"
          />
        )}
      </div>

      {loading || !current ? (
        <div className="h-72 rounded-xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
      ) : (
        <div className="rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 sm:p-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#1E2D52]">
            <h2 className="font-display text-xl font-bold text-white">{current.title}</h2>
            <span className="font-mono text-xs text-[#00E5FF]">
              Version {current.version} · Published {current.created_at.slice(0, 10)}
            </span>
          </div>

          <ol className="space-y-4">
            {current.rules.map((rule: string, idx: number) => (
              <li key={idx} className="flex items-start gap-4 text-slate-200 leading-relaxed">
                <span className="font-mono text-sm font-bold text-[#00E5FF] tabular-nums w-7 shrink-0 pt-0.5">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span>{rule}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
