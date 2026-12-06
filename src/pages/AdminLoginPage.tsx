import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, Shield, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { AppRoute } from '../types';

export function AdminLoginPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (route: AppRoute) => void;
  onToast: (title: string, message: string, tone?: 'info' | 'success' | 'gold' | 'error') => void;
}) {
  const { loginAdmin } = useAuth();
  const [needsClaim, setNeedsClaim] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [adminIdentifier, setAdminIdentifier] = useState('254112167030');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const checkBootstrap = async () => {
    try {
      const res = await apiRequest<{ needsClaim: boolean; adminIdentifier: string }>('/admin/bootstrap-status');
      setNeedsClaim(res.needsClaim);
      if (res.adminIdentifier) setAdminIdentifier(res.adminIdentifier);
    } catch {
      // ignore
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    void checkBootstrap();
  }, []);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiRequest('/admin/bootstrap', {
        method: 'POST',
        body: { adminIdentifier, password, confirmPassword },
      });
      setNeedsClaim(false);
      setConfirmPassword('');
      const loginRes = await apiRequest<{ token?: string; admin?: any }>('/admin/login', {
        method: 'POST',
        body: { adminIdentifier, password },
      });
      if (loginRes.token && loginRes.admin) {
        loginAdmin(loginRes.token, loginRes.admin);
        onToast('Administrator Setup Complete', 'Private operations console unlocked.', 'gold');
        onNavigate({ view: 'admin-dashboard' });
      } else {
        onToast('Administrator Setup Complete', 'Credentials secured. Sign in with your new password.', 'gold');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        requiresTwoFactor?: boolean;
        token?: string;
        admin?: any;
      }>('/admin/login', {
        method: 'POST',
        body: { adminIdentifier, password, totpCode: requiresTwoFactor ? totpCode : undefined },
      });
      if (res.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        setSubmitting(false);
        return;
      }
      if (res.token && res.admin) {
        loginAdmin(res.token, res.admin);
        onToast('Administrator Authenticated', 'Private operations console unlocked.', 'gold');
        onNavigate({ view: 'admin-dashboard' });
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingStatus) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="h-64 rounded-2xl bg-[#0A1024] border border-[#1E2D52] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-12">
      <div className="rounded-2xl bg-[#0A1024] border border-[#EAB308]/40 p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-display font-bold tracking-widest text-[#EAB308]">
            <Shield className="w-4 h-4" />
            RESTRICTED OPERATIONS PORTAL
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            {needsClaim ? 'Initialize Administrator Access' : 'Administrator Login'}
          </h1>
          <p className="text-sm text-slate-400">
            {needsClaim
              ? 'First-run security setup: claim your private password for administrator identifier 254112167030. This setup locks permanently once completed.'
              : 'Private authentication for official score approval and tournament governance.'}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/40 text-sm text-rose-300">
            {error}
          </div>
        )}

        {needsClaim ? (
          <form onSubmit={handleClaim} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Administrator Identifier</span>
              <input
                type="text"
                readOnly
                value={adminIdentifier}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] font-mono text-sm text-[#EAB308]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Choose Administrator Password (min 10 chars)</span>
              <input
                type="password"
                required
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#EAB308] focus:outline-none text-sm text-white"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Confirm Administrator Password</span>
              <input
                type="password"
                required
                minLength={10}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#EAB308] focus:outline-none text-sm text-white"
              />
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-lg bg-[#EAB308] hover:bg-white text-[#050814] font-display text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              {submitting ? 'Securing Account...' : 'Claim & Lock Administrator Account'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Administrator Identifier</span>
              <input
                type="text"
                required
                value={adminIdentifier}
                onChange={(e) => setAdminIdentifier(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#EAB308] focus:outline-none font-mono text-sm text-white"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Password</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#EAB308] focus:outline-none text-sm text-white"
              />
            </label>

            {requiresTwoFactor && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#00E5FF]">6-Digit Two-Factor Code</span>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#00E5FF] absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="123456"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#00E5FF] font-mono text-sm text-white"
                  />
                </div>
              </label>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-lg bg-[#EAB308] hover:bg-white text-[#050814] font-display text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
            >
              <Lock className="w-4 h-4" />
              {submitting ? 'Verifying...' : 'Sign In to Admin Console'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
