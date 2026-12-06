import React, { useEffect, useState } from 'react';
import { ArrowRight, Bell, BookOpen, Calendar, ChevronRight, Crown, Megaphone, MessageCircle, ShieldCheck, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { AppRoute } from '../types';
import { ResilientImage } from '../components/ResilientImage';
import { CountryFlag } from '../components/CountryFlag';

interface OverviewData {
  settings: Record<string, string>;
  stats: {
    totalPlayers: number;
    activeTournaments: number;
    completedMatches: number;
  };
  activeTournaments: any[];
  upcomingTournaments: any[];
  latestFixtures: any[];
  recentResults: any[];
  leaderboardPreview: any[];
  announcements: any[];
  hallOfFamePreview: any[];
}

export function HomePage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const { role } = useAuth();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<OverviewData>('/overview')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load platform overview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="h-[420px] rounded-2xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-rose-400 font-semibold">{error || 'Unable to load homepage data.'}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-5 py-2.5 rounded-lg bg-[#1D6FFF] text-white font-semibold text-sm"
        >
          Retry
        </button>
      </div>
    );
  }

  const slogan = data.settings.slogan || 'COMPETE. PLAY. DOMINATE.';
  const headline = data.settings.hero_headline || 'International eFootball Competitive Circuit';
  const subheadline =
    data.settings.hero_subheadline ||
    'Verified brackets, administrator-certified match scores, and live global rankings.';
  const heroImage =
    data.settings.hero_banner_url || '/src/assets/images/hero_esports_arena_1796588483445.jpg';
  const whatsappGroupUrl =
    data.settings.whatsapp_group_url || 'https://chat.whatsapp.com/CZn9zoBQemvEAbl5tdRoKg?s=cl&p=a&iam=2';

  return (
    <div className="space-y-16">
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10">
        <div className="relative rounded-2xl overflow-hidden border border-[#1E2D52] bg-[#0A1024]">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-center space-y-6">
              <div className="text-xs font-display font-bold tracking-[0.2em] text-[#EAB308]">
                {slogan}
              </div>

              <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white leading-[1.12] tracking-tight">
                {headline}
              </h1>

              <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
                {subheadline}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {role === 'guest' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'register' })}
                      className="px-6 py-3 rounded-lg bg-[#00E5FF] hover:bg-white text-[#050814] font-display text-sm font-extrabold shadow-[0_0_24px_rgba(0,229,255,0.3)] transition-colors flex items-center gap-2 whitespace-nowrap"
                    >
                      Register Now
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'login' })}
                      className="px-6 py-3 rounded-lg bg-[#0F1730] hover:bg-[#151F3D] text-white border border-[#1E2D52] hover:border-[#00E5FF] font-display text-sm font-bold transition-colors whitespace-nowrap"
                    >
                      Player Login
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ view: role === 'administrator' ? 'admin-dashboard' : 'dashboard' })
                    }
                    className="px-6 py-3 rounded-lg bg-[#00E5FF] hover:bg-white text-[#050814] font-display text-sm font-extrabold shadow-[0_0_24px_rgba(0,229,255,0.3)] transition-colors flex items-center gap-2 whitespace-nowrap"
                  >
                    {role === 'administrator' ? 'Open Admin Console' : 'Open Player Dashboard'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                <a
                  href={whatsappGroupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-3 rounded-lg bg-emerald-500/15 border border-emerald-400/50 hover:bg-emerald-500/25 text-emerald-300 font-display text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  Join WhatsApp Group
                </a>

                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'rules' })}
                  className="px-4 py-3 text-sm font-semibold text-slate-300 hover:text-[#00E5FF] flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4" />
                  Tournament Rules
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[430px]">
              <ResilientImage
                src={heroImage}
                alt="NEXTGEN ESPORTS Championship Arena"
                className="w-full h-full object-cover lg:h-full"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/25 to-transparent lg:bg-gradient-to-r lg:from-[#0A1024] lg:via-transparent lg:to-transparent" />
            </div>
          </div>

          {/* 4-column Platform Proof Strip directly below Hero split */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-[#1E2D52] bg-[#050814]/80 divide-y sm:divide-y-0 sm:divide-x divide-[#1E2D52]">
            <div className="p-5">
              <div className="text-xs text-slate-400">Registered Competitors</div>
              <div className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
                {data.stats.totalPlayers}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-400">Active & Open Tournaments</div>
              <div className="font-mono text-2xl font-bold text-[#00E5FF] tabular-nums mt-1">
                {data.stats.activeTournaments}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-400">Certified Official Matches</div>
              <div className="font-mono text-2xl font-bold text-[#EAB308] tabular-nums mt-1">
                {data.stats.completedMatches}
              </div>
            </div>
            <div className="p-5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-400">Alerts & Updates</div>
                <div className="text-sm font-semibold text-white mt-1">
                  {role === 'player' ? 'Notification Centre' : 'Real-Time Match Feed'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ view: role === 'player' ? 'notifications' : 'fixtures' })}
                className="p-2.5 rounded-lg bg-[#0F1730] border border-[#1E2D52] hover:border-[#00E5FF] text-[#00E5FF] transition-colors"
                aria-label="Open alerts"
              >
                <Bell className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Active & Upcoming Tournaments */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Active & Upcoming Tournaments
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Official competitions managed with strict administrator score certification.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'tournaments' })}
            className="text-sm font-semibold text-[#00E5FF] hover:text-white flex items-center gap-1 whitespace-nowrap"
          >
            View All Tournaments
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {(() => {
          const homeTournaments = [...data.activeTournaments, ...data.upcomingTournaments]
            .filter((t, idx, arr) => arr.findIndex((x) => x.id === t.id) === idx)
            .slice(0, 3);

          if (homeTournaments.length === 0) {
            return (
              <div className="p-8 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-center space-y-2">
                <Trophy className="w-8 h-8 text-[#1D6FFF] mx-auto" />
                <div className="font-display text-base font-bold text-white">
                  No active or upcoming tournaments scheduled yet
                </div>
                <p className="text-sm text-slate-400">
                  Official competitions published by the administrator will appear here automatically.
                </p>
              </div>
            );
          }

          return (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {homeTournaments.map((t) => (
                <div
                  key={t.id}
                  className="group rounded-xl bg-[#0A1024] border border-[#1E2D52] hover:border-[#00E5FF]/60 overflow-hidden flex flex-col transition-colors"
                >
                  <div className="aspect-[16/9] relative overflow-hidden bg-[#050814]">
                    <ResilientImage
                      src={t.banner_url}
                      alt={t.name}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A1024] via-transparent to-transparent" />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span className="text-[#00E5FF] font-semibold uppercase">
                          {t.status.replace(/_/g, ' ')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{t.format.replace(/_/g, ' ')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {t.participant_count}/{t.max_players} Players
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-white">{t.name}</h3>
                      <p className="text-sm text-slate-300 line-clamp-2">{t.description}</p>
                    </div>

                    <div className="pt-4 border-t border-[#1E2D52] flex items-center justify-between gap-3">
                      <span className="text-xs font-mono text-slate-400 tabular-nums">
                        Kickoff {t.start_date}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate({ view: 'tournament', id: t.id })}
                        className="px-4 py-2 rounded-lg bg-[#1D6FFF] hover:bg-[#00E5FF] hover:text-[#050814] text-white text-xs font-display font-bold transition-colors whitespace-nowrap"
                      >
                        Open Bracket
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </section>

      {/* Latest Fixtures + Recent Official Results */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Latest Fixtures */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Latest Fixtures
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'fixtures' })}
              className="text-sm font-semibold text-[#00E5FF] hover:text-white flex items-center gap-1"
            >
              Match Centre
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
            {data.latestFixtures.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No upcoming fixtures scheduled at this moment.
              </div>
            ) : (
              data.latestFixtures.slice(0, 5).map((f) => (
                <div key={f.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className={f.status === 'live' ? 'text-[#EAB308] font-bold uppercase' : 'text-[#00E5FF] font-semibold uppercase'}>
                        {f.status.replace(/_/g, ' ')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{f.tournament_name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{f.stage}</span>
                    </div>
                    <div className="font-semibold text-white text-base flex items-center gap-2 flex-wrap">
                      <span>{f.home_username}</span>
                      <span className="text-xs font-mono text-slate-500">VS</span>
                      <span>{f.away_username}</span>
                    </div>
                  </div>
                  <div className="text-xs font-mono text-slate-400 tabular-nums shrink-0 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#1D6FFF]" />
                    {f.scheduled_date} · {f.scheduled_time}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Official Results */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Recent Official Results
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'results' })}
              className="text-sm font-semibold text-[#00E5FF] hover:text-white flex items-center gap-1"
            >
              All Results
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] divide-y divide-[#1E2D52]">
            {data.recentResults.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No completed matches recorded yet.
              </div>
            ) : (
              data.recentResults.slice(0, 5).map((r) => (
                <div key={r.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="text-emerald-400 font-semibold flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Official
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{r.tournament_name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{r.stage}</span>
                    </div>
                    <div className="font-semibold text-white text-base truncate">
                      {r.home_username} <span className="text-slate-500 text-xs">vs</span> {r.away_username}
                    </div>
                  </div>
                  <div className="px-3.5 py-1.5 rounded-lg bg-[#050814] border border-[#1E2D52] font-mono text-base font-bold text-[#00E5FF] tabular-nums shrink-0">
                    {r.home_score} - {r.away_score}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Top Ranked Players & Leaderboard Preview */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Global Leaderboard Preview
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Calculated automatically from administrator-approved official match results.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'leaderboard' })}
            className="text-sm font-semibold text-[#00E5FF] hover:text-white flex items-center gap-1"
          >
            Full Standings
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-[#0A1024] border border-[#1E2D52] overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-[#1E2D52] text-xs text-slate-400 bg-[#0F1730]">
                <th className="py-3.5 px-4 font-semibold">Rank</th>
                <th className="py-3.5 px-4 font-semibold">Player</th>
                <th className="py-3.5 px-4 font-semibold">Country</th>
                <th className="py-3.5 px-4 font-semibold text-right">MP</th>
                <th className="py-3.5 px-4 font-semibold text-right">W</th>
                <th className="py-3.5 px-4 font-semibold text-right">D</th>
                <th className="py-3.5 px-4 font-semibold text-right">L</th>
                <th className="py-3.5 px-4 font-semibold text-right">GD</th>
                <th className="py-3.5 px-4 font-semibold text-right">PTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2D52]/70 text-sm">
              {data.leaderboardPreview.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 px-4 text-center text-slate-400">
                    No ranked competitors yet. Register to compete in official tournaments.
                  </td>
                </tr>
              ) : (
                data.leaderboardPreview.map((row) => (
                  <tr
                    key={row.player_id}
                    onClick={() => onNavigate({ view: 'player', id: row.player_id })}
                    className="hover:bg-[#0F1730]/80 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold tabular-nums">
                      <span className={row.position === 1 ? 'text-[#EAB308]' : row.position <= 3 ? 'text-[#00E5FF]' : 'text-slate-300'}>
                        #{row.position}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <ResilientImage
                          src={row.avatar_url}
                          alt={row.gaming_username}
                          variant="avatar"
                          fallbackLabel={row.gaming_username}
                          className="w-8 h-8 rounded-lg object-cover shrink-0"
                        />
                        <span className="font-semibold text-white">{row.gaming_username}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      <div className="flex items-center gap-2">
                        <CountryFlag country={row.country} className="w-4 h-3 rounded-[2px] shrink-0" />
                        <span>{row.country}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">{row.matches_played}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-400">{row.wins}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-400">{row.draws}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-400">{row.losses}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                      {row.goal_difference > 0 ? `+${row.goal_difference}` : row.goal_difference}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#00E5FF]">
                      {row.total_points}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Latest Announcements + Hall of Fame Preview */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Announcements */}
        <div className="lg:col-span-6 space-y-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
            Latest Announcements
          </h2>
          <div className="space-y-3">
            {data.announcements.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#0A1024] border border-[#1E2D52] text-center text-sm text-slate-400">
                No official announcements published yet.
              </div>
            ) : (
              data.announcements.slice(0, 4).map((a) => (
                <div
                  key={a.id}
                  className="p-5 rounded-xl bg-[#0A1024] border border-[#1E2D52] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="flex items-center gap-1.5 text-[#00E5FF] font-semibold uppercase">
                      <Megaphone className="w-3.5 h-3.5" />
                      {a.category}
                    </span>
                    <span className="font-mono tabular-nums">{a.created_at.slice(0, 10)}</span>
                  </div>
                  <h3 className="font-display text-base font-bold text-white">{a.title}</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{a.content}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Hall of Fame Preview */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#EAB308]" />
              Hall of Fame
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'hall-of-fame' })}
              className="text-sm font-semibold text-[#EAB308] hover:text-white flex items-center gap-1"
            >
              View Champions
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-xl bg-[#0A1024] border border-[#EAB308]/40 overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-5 bg-[#050814] min-h-[200px]">
                <ResilientImage
                  src="/src/assets/images/trophy_hall_of_fame_1796588484520.jpg"
                  alt="NEXTGEN ESPORTS Championship Trophy"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-7 p-6 space-y-4 flex flex-col justify-center">
                {data.hallOfFamePreview.length === 0 ? (
                  <div className="text-sm text-slate-400 py-4">
                    No tournament champions inducted yet. Compete in official cups to claim the first trophy.
                  </div>
                ) : (
                  data.hallOfFamePreview.map((h) => (
                    <div
                      key={h.id}
                      className="pb-4 last:pb-0 border-b last:border-b-0 border-[#1E2D52] space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#EAB308] font-semibold flex items-center gap-1">
                          <Trophy className="w-3.5 h-3.5" />
                          {h.trophy_title}
                        </span>
                        <span className="text-slate-400 font-mono">{h.season_label}</span>
                      </div>
                      <div className="font-display text-base font-bold text-white">
                        {h.champion_username}
                      </div>
                      <div className="text-xs text-slate-400">
                        {h.tournament_name}
                        {h.final_score ? ` · Final ${h.final_score}` : ''}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
