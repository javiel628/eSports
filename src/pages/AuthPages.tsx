import React, { useState } from 'react';
import { CheckCircle2, KeyRound, Lock, MessageCircle, Phone, ShieldCheck, Upload, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, readFileAsDataUrl } from '../lib/api';
import { AppRoute } from '../types';
import { CountrySelect } from '../components/CustomSelect';
import { ResilientImage } from '../components/ResilientImage';

const WHATSAPP_GROUP_URL = 'https://chat.whatsapp.com/CZn9zoBQemvEAbl5tdRoKg?s=cl&p=a&iam=2';

export function RegisterPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (route: AppRoute) => void;
  onToast: (title: string, message: string, tone?: 'info' | 'success' | 'gold' | 'error') => void;
}) {
  const { loginPlayer, refreshPlayerSession } = useAuth();
  const [whatsappUsername, setWhatsappUsername] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [gamingUsername, setGamingUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [country, setCountry] = useState('Kenya');
  const [favouriteClub, setFavouriteClub] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState('');
  const [acceptRules, setAcceptRules] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [verificationStep, setVerificationStep] = useState<{
    whatsappNumber: string;
    delivered: boolean;
    message: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setAvatarDataUrl(dataUrl);
      setError('');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!country) {
      setError('Please select your country.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and confirm password must match.');
      return;
    }
    if (!acceptRules) {
      setError('You must accept the official tournament rules and terms before registering.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: any;
        verification?: { delivered: boolean; whatsappNumber: string; message: string };
      }>('/auth/register', {
        method: 'POST',
        body: {
          whatsappUsername,
          whatsappNumber,
          gamingUsername,
          password,
          confirmPassword,
          country,
          favouriteClub,
          avatarDataUrl,
          acceptRules,
        },
      });
      loginPlayer(res.token, res.user);
      onToast(
        'Welcome to NEXTGEN ESPORTS',
        res.verification?.delivered
          ? `Verification code sent to ${res.verification.whatsappNumber}.`
          : 'Account created! Complete your WhatsApp verification below.',
        'success'
      );
      setVerificationStep({
        whatsappNumber: res.verification?.whatsappNumber || whatsappNumber,
        delivered: Boolean(res.verification?.delivered),
        message:
          res.verification?.message ||
          `Enter the 6-digit verification code for ${whatsappNumber}.`,
      });
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setVerifyingOtp(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/whatsapp-verify/confirm', {
        method: 'POST',
        body: { code: otpCode },
      });
      await refreshPlayerSession();
      setVerifiedSuccess(true);
      onToast('WhatsApp Verified', res.message, 'success');
    } catch (err: any) {
      setError(err.message || 'Verification failed.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    setError('');
    setResendingOtp(true);
    try {
      const res = await apiRequest<{ delivered?: boolean; message: string }>('/auth/whatsapp-verify/request', {
        method: 'POST',
      });
      setVerificationStep((prev) =>
        prev
          ? {
              ...prev,
              delivered: Boolean(res.delivered),
              message: res.message,
            }
          : null
      );
      onToast('Verification Code', res.message, res.delivered ? 'success' : 'info');
    } catch (err: any) {
      setError(err.message || 'Unable to resend code.');
    } finally {
      setResendingOtp(false);
    }
  };

  if (verificationStep) {
    return (
      <div className="max-w-lg mx-auto px-4 sm:px-6 py-10">
        <div className="rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="text-xs font-display font-bold tracking-widest text-[#00E5FF]">
              STEP 2 OF 2 · WHATSAPP VERIFICATION
            </div>
            <h1 className="font-display text-2xl font-bold text-white">
              {verifiedSuccess ? 'WhatsApp Number Verified!' : 'Verify Your WhatsApp Number'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {verificationStep.message}
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/40 text-sm text-rose-300">
              {error}
            </div>
          )}

          {verifiedSuccess ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/40 flex items-center gap-3 text-sm text-emerald-300">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>
                  Your WhatsApp number <span className="font-mono font-bold">{verificationStep.whatsappNumber}</span> is verified.
                </span>
              </div>

              <a
                href={WHATSAPP_GROUP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 px-4 rounded-lg bg-emerald-500/20 border border-emerald-400/50 hover:bg-emerald-500/30 text-emerald-300 font-display text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Join Official WhatsApp Group
              </a>

              <button
                type="button"
                onClick={() => onNavigate({ view: 'dashboard' })}
                className="w-full py-3 rounded-lg bg-[#00E5FF] hover:bg-white text-[#050814] font-display text-sm font-extrabold transition-colors"
              >
                Open Player Dashboard
              </button>
            </div>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#050814] border border-[#1E2D52] flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Registered Number</span>
                <span className="font-mono font-bold text-[#00E5FF]">{verificationStep.whatsappNumber}</span>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-300">6-Digit WhatsApp Verification Code *</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none font-mono text-lg tracking-[0.25em] text-center text-white"
                />
              </label>

              <button
                type="submit"
                disabled={verifyingOtp || otpCode.length !== 6}
                className="w-full py-3 rounded-lg bg-[#00E5FF] hover:bg-white disabled:opacity-60 text-[#050814] font-display text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                {verifyingOtp ? 'Verifying...' : 'Verify WhatsApp Number'}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={resendingOtp}
                  onClick={handleResendOtp}
                  className="text-xs font-semibold text-[#00E5FF] hover:text-white disabled:opacity-50"
                >
                  {resendingOtp ? 'Sending Code...' : 'Resend Verification Code'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'dashboard' })}
                  className="text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Verify Later in Dashboard →
                </button>
              </div>

              <div className="pt-4 border-t border-[#1E2D52]">
                <a
                  href={WHATSAPP_GROUP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-500/15 border border-emerald-400/40 hover:bg-emerald-500/25 text-emerald-300 font-display text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Join Official NEXTGEN ESPORTS WhatsApp Group
                </a>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10">
      <div className="rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 sm:p-10 space-y-6">
        <div className="space-y-2">
          <div className="text-xs font-display font-bold tracking-widest text-[#00E5FF]">
            PLAYER REGISTRATION
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Create Your Competitor Account
          </h1>
          <p className="text-sm text-slate-400">
            Register using your WhatsApp contact and unique gaming username. A 6-digit verification code is sent to your WhatsApp number upon signup.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/40 text-sm text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">WhatsApp Username *</span>
              <input
                type="text"
                required
                value={whatsappUsername}
                onChange={(e) => setWhatsappUsername(e.target.value)}
                placeholder="e.g. Alex Mwangi"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm text-white"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">WhatsApp Number *</span>
              <input
                type="tel"
                required
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="+254712345678"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm font-mono text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Gaming Username *</span>
              <input
                type="text"
                required
                value={gamingUsername}
                onChange={(e) => setGamingUsername(e.target.value)}
                placeholder="Unique eFootball gamertag"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm text-white"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-300 block">Country *</span>
              <CountrySelect
                value={country}
                onChange={setCountry}
                required
                placeholder="Select your country"
              />
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-300">Favourite Football Club *</span>
            <input
              type="text"
              required
              value={favouriteClub}
              onChange={(e) => setFavouriteClub(e.target.value)}
              placeholder="e.g. Arsenal, Real Madrid, FC Barcelona"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm text-white"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Password (min 8 chars) *</span>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm text-white"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Confirm Password *</span>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm text-white"
              />
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-300 block">
              Profile Picture (Optional, PNG/JPG/WebP up to 2 MB)
            </span>
            <div className="flex items-center gap-4">
              <ResilientImage
                src={avatarDataUrl}
                alt="Profile preview"
                variant="avatar"
                fallbackLabel={gamingUsername || 'NG'}
                className="w-14 h-14 rounded-xl object-cover shrink-0"
              />
              <label className="cursor-pointer px-4 py-2 rounded-lg bg-[#0F1730] border border-[#1E2D52] hover:border-[#00E5FF] text-xs font-semibold text-slate-200 flex items-center gap-2 transition-colors">
                <Upload className="w-4 h-4 text-[#00E5FF]" />
                <span>Upload Avatar</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleAvatarChange} />
              </label>
            </div>
          </div>

          <label className="flex items-start gap-3 p-4 rounded-xl bg-[#050814] border border-[#1E2D52] cursor-pointer">
            <input
              type="checkbox"
              checked={acceptRules}
              onChange={(e) => setAcceptRules(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#00E5FF]"
            />
            <span className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              I accept the official{' '}
              <button
                type="button"
                onClick={() => onNavigate({ view: 'rules' })}
                className="text-[#00E5FF] underline hover:text-white"
              >
                NEXTGEN ESPORTS Tournament Rules & Terms
              </button>{' '}
              and acknowledge that only administrator-approved scores determine official standings.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-[#00E5FF] hover:bg-white disabled:opacity-60 text-[#050814] font-display text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#1E2D52] flex items-center justify-between text-xs text-slate-400">
          <span>Already registered?</span>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'login' })}
            className="text-[#00E5FF] font-semibold hover:text-white"
          >
            Sign In Instead
          </button>
        </div>
      </div>
    </div>
  );
}

export function LoginPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (route: AppRoute) => void;
  onToast: (title: string, message: string, tone?: 'info' | 'success' | 'gold' | 'error') => void;
}) {
  const { loginPlayer, loginAdmin } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        role?: string;
        token?: string;
        user?: any;
        admin?: any;
        message?: string;
      }>('/auth/login', {
        method: 'POST',
        body: { identifier, password },
      });

      if (res.role === 'admin_setup_required') {
        onToast(
          'Admin Setup Required',
          res.message || 'Complete one-time password setup for account 254112167030.',
          'gold'
        );
        onNavigate({ view: 'admin-login' });
        return;
      }

      if (res.role === 'admin_2fa_required') {
        onToast('2FA Required', 'Enter your 6-digit code in the Administrator Portal.', 'gold');
        onNavigate({ view: 'admin-login' });
        return;
      }

      if (res.role === 'administrator' && res.token && res.admin) {
        loginAdmin(res.token, res.admin);
        onToast('Administrator Authenticated', 'Private operations console unlocked.', 'gold');
        onNavigate({ view: 'admin-dashboard' });
        return;
      }

      if (res.token && res.user) {
        loginPlayer(res.token, res.user);
        onToast('Signed In', `Welcome back, ${res.user.gamingUsername}.`, 'success');
        onNavigate({ view: 'dashboard' });
      }
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-12">
      <div className="rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="text-xs font-display font-bold tracking-widest text-[#00E5FF]">
            PLAYER PORTAL
          </div>
          <h1 className="font-display text-2xl font-bold text-white">Player Login</h1>
          <p className="text-sm text-slate-400">
            Access your fixtures, result submissions, and standings.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/40 text-sm text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-300">Gaming Username or WhatsApp Number</span>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Your gaming username or +254712345678"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm text-white"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-300">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm text-white"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-[#1D6FFF] hover:bg-[#00E5FF] hover:text-[#050814] disabled:opacity-60 text-white font-display text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Lock className="w-4 h-4" />
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="pt-4 border-t border-[#1E2D52] flex flex-col gap-2 text-xs text-slate-400">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'recover' })}
              className="text-[#00E5FF] hover:text-white"
            >
              Forgot Password?
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'register' })}
              className="text-white font-semibold hover:text-[#00E5FF]"
            >
              Create Account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RecoverPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [gamingUsername, setGamingUsername] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [warning, setWarning] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setWarning('');
    setLoading(true);
    try {
      const res = await apiRequest<{
        message: string;
        delivered?: boolean;
        reason?: string;
        whatsappNumber?: string;
      }>('/auth/recover/request', {
        method: 'POST',
        body: { whatsappNumber, gamingUsername },
      });
      if (res.delivered === false) {
        setWarning(res.message);
      } else {
        setMessage(res.message);
      }
      setStep('confirm');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!whatsappNumber) {
      setStep('request');
      return;
    }
    setError('');
    setMessage('');
    setWarning('');
    setResending(true);
    try {
      const res = await apiRequest<{ message: string; delivered?: boolean }>('/auth/recover/request', {
        method: 'POST',
        body: { whatsappNumber, gamingUsername },
      });
      if (res.delivered === false) {
        setWarning(res.message);
      } else {
        setMessage(res.message);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setResending(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setWarning('');
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/recover/confirm', {
        method: 'POST',
        body: { whatsappNumber, code, newPassword, confirmPassword },
      });
      setMessage(res.message);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-12">
      <div className="rounded-2xl bg-[#0A1024] border border-[#1E2D52] p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <div className="text-xs font-display font-bold tracking-widest text-[#00E5FF]">
            ACCOUNT RECOVERY
          </div>
          <h1 className="font-display text-2xl font-bold text-white">Reset Player Password</h1>
          <p className="text-sm text-slate-400">
            Enter your registered WhatsApp number (with or without +) to receive a 6-digit recovery code via WhatsApp.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/40 text-sm text-rose-300">
            {error}
          </div>
        )}
        {warning && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 text-sm text-amber-200">
            {warning}
          </div>
        )}
        {message && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/40 text-sm text-emerald-300">
            {message}
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequest} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Registered WhatsApp Number</span>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="tel"
                  required
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="254712345678 or +254712345678"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm font-mono text-white"
                />
              </div>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Gaming Username (optional)</span>
              <input
                type="text"
                value={gamingUsername}
                onChange={(e) => setGamingUsername(e.target.value)}
                placeholder="e.g. Hulk"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] focus:border-[#00E5FF] focus:outline-none text-sm text-white"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-lg bg-[#00E5FF] text-[#050814] font-display text-sm font-bold flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              {loading ? 'Sending...' : 'Send Recovery Code to WhatsApp'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Registered WhatsApp Number</span>
              <input
                type="tel"
                required
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="254712345678 or +254712345678"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm font-mono text-white"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">6-Digit Verification Code</span>
              <input
                type="text"
                required
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm font-mono tracking-widest text-white"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">New Password</span>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300">Confirm New Password</span>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] text-sm text-white"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-lg bg-[#1D6FFF] text-white font-display text-sm font-bold flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              {loading ? 'Updating...' : 'Reset Password'}
            </button>
            {whatsappNumber && (
              <button
                type="button"
                disabled={resending}
                onClick={handleResend}
                className="w-full py-2.5 rounded-lg bg-[#050814] border border-[#1E2D52] hover:border-[#00E5FF] text-xs font-semibold text-slate-300"
              >
                {resending ? 'Resending...' : 'Resend Recovery Code'}
              </button>
            )}
          </form>
        )}

        <div className="pt-3 border-t border-[#1E2D52] flex justify-between text-xs text-slate-400">
          <button type="button" onClick={() => setStep(step === 'request' ? 'confirm' : 'request')} className="hover:text-[#00E5FF]">
            {step === 'request' ? 'Already have a code?' : 'Request new code'}
          </button>
          <button type="button" onClick={() => onNavigate({ view: 'login' })} className="text-[#00E5FF] font-semibold">
            Back to Login
          </button>
        </div>
      </div>
    </div>
  );
}
