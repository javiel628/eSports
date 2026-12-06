import React from 'react';
import { AppRoute } from '../types';
import { BrandLogo } from './BrandLogo';

export function Footer({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <footer className="bg-[#050814] border-t border-[#1E2D52] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="md:col-span-2 space-y-3">
          <div className="flex items-center gap-3">
            <BrandLogo size={34} />
            <div>
              <div className="font-display text-lg font-extrabold text-white">NEXTGEN ESPORTS</div>
              <div className="text-xs font-display tracking-widest text-[#EAB308]">
                COMPETE. PLAY. DOMINATE.
              </div>
            </div>
          </div>
          <p className="text-sm text-slate-400 max-w-md leading-relaxed">
            International eFootball competitive league and knockout platform featuring administrator-verified match results, transparent audit logs, and automated global standings.
          </p>
        </div>

        <div className="space-y-2.5">
          <h4 className="font-display text-sm font-bold text-white">Competitions</h4>
          <div className="flex flex-col items-start gap-2 text-sm text-slate-400">
            <button type="button" onClick={() => onNavigate({ view: 'tournaments' })} className="hover:text-[#00E5FF] transition-colors">
              Tournaments
            </button>
            <button type="button" onClick={() => onNavigate({ view: 'fixtures' })} className="hover:text-[#00E5FF] transition-colors">
              Match Centre
            </button>
            <button type="button" onClick={() => onNavigate({ view: 'leaderboard' })} className="hover:text-[#00E5FF] transition-colors">
              Global Leaderboard
            </button>
            <button type="button" onClick={() => onNavigate({ view: 'hall-of-fame' })} className="hover:text-[#EAB308] transition-colors">
              Hall of Fame
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <h4 className="font-display text-sm font-bold text-white">Governance</h4>
          <div className="flex flex-col items-start gap-2 text-sm text-slate-400">
            <button type="button" onClick={() => onNavigate({ view: 'rules' })} className="hover:text-[#00E5FF] transition-colors">
              Tournament Rules
            </button>
            <button type="button" onClick={() => onNavigate({ view: 'register' })} className="hover:text-[#00E5FF] transition-colors">
              Player Registration
            </button>
            <button type="button" onClick={() => onNavigate({ view: 'recover' })} className="hover:text-[#00E5FF] transition-colors">
              Account Recovery
            </button>
            <a
              href="https://chat.whatsapp.com/CZn9zoBQemvEAbl5tdRoKg?s=cl&p=a&iam=2"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-400 hover:text-emerald-300 font-semibold transition-colors"
            >
              Join WhatsApp Group
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-[#1E2D52]/70 py-5 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} NEXTGEN ESPORTS. All official match scores require administrator approval.</span>
          <span className="font-mono">Official Support · WhatsApp +254112167030</span>
        </div>
      </div>
    </footer>
  );
}
