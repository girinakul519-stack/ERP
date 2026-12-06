import React, { useState } from 'react';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { auth, db, mapEmployeeIdToEmail } from '../lib/firebase';
import { EMPLOYEE_ID_REGEX, Lang } from '../types/rpboy';
import { translations } from '../i18n/translations';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onOpenSetupGuide: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  lang,
  onChangeLang,
  onOpenSetupGuide,
}) => {
  const t = translations[lang];
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerDisabledHint, setProviderDisabledHint] = useState(false);

  // Forgot password state
  const [recoveryEmpId, setRecoveryEmpId] = useState('');
  const [mobileLast4, setMobileLast4] = useState('');
  const [recoveryReason, setRecoveryReason] = useState('Forgot field login password');
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setProviderDisabledHint(false);

    const normalizedId = employeeId.trim().toUpperCase();
    if (!normalizedId || (!normalizedId.includes('@') && !EMPLOYEE_ID_REGEX.test(normalizedId))) {
      setError('Enter a valid Employee ID (3–32 letters, numbers, - or _).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const authEmail = mapEmployeeIdToEmail(normalizedId);
      await signInWithEmailAndPassword(auth, authEmail, password);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setProviderDisabledHint(true);
        setError(
          'Email/Password sign-in is not yet enabled in Firebase Console for this project. Open the Setup Guide below to enable it.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Invalid Employee ID or Password. Please verify with your Distributor Admin.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many failed attempts. Please wait a few minutes or use Forgot Password.');
      } else {
        setError(err instanceof Error ? err.message : 'Sign-in failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRecoverySuccess(null);

    const normalizedId = recoveryEmpId.trim().toUpperCase();
    if (!EMPLOYEE_ID_REGEX.test(normalizedId)) {
      setError('Enter a valid Employee ID (e.g. RPB101).');
      return;
    }
    if (!/^\d{4}$/.test(mobileLast4.trim())) {
      setError('Enter the exact last 4 digits of your registered mobile number.');
      return;
    }

    setLoading(true);
    try {
      const reqId = `pwr_${normalizedId}_${Date.now()}`;
      await setDoc(doc(db, 'passwordResetRequests', reqId), {
        employeeId: normalizedId,
        mobileLast4: mobileLast4.trim(),
        reason: recoveryReason.trim().slice(0, 250) || 'Password reset requested',
        status: 'Pending',
        createdAt: serverTimestamp(),
      });

      // Also attempt Firebase reset email if recoveryEmpId happened to be a real email
      if (recoveryEmpId.includes('@')) {
        await sendPasswordResetEmail(auth, recoveryEmpId.trim()).catch(() => {});
      }
      setRecoverySuccess(t.recoverySubmitted);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit recovery request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Desktop Editorial Hero Panel */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative bg-red-700 text-white flex-col justify-between p-12 overflow-hidden">
        <img
          src="/src/assets/images/field_ops_backdrop_1796580793667.jpg"
          alt="Airtel distributor field operations hub"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-luminosity"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-red-800/95 via-red-700/88 to-red-900/95" />

        <div className="relative z-10 flex items-center gap-4">
          <div className="h-14 w-14 rounded-2xl overflow-hidden bg-white p-0.5 shadow-lg">
            <img
              src="/src/assets/images/rp_boy_emblem_1796580794113.jpg"
              alt="RP BOY emblem"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover rounded-[14px]"
            />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{t.appName}</h1>
            <p className="text-sm text-red-100">{t.distributorTag}</p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight [text-wrap:balance]">
            Verified Field Attendance, Live Route & Daily Work Sync
          </h2>
          <p className="text-base text-red-100 leading-relaxed">
            Built for Airtel Distributor field representatives. Start and end duty with live front-camera selfies, record accurate active-duty routes, receive 5-minute long-stay alarms, and sync daily MNP &amp; SIM port reports automatically.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-2 border-t border-white/15 text-sm">
            <div>
              <p className="font-bold text-white">Live Camera Only</p>
              <p className="text-xs text-red-100 mt-0.5">No gallery uploads for duty selfies</p>
            </div>
            <div>
              <p className="font-bold text-white">Duty-Only GPS</p>
              <p className="text-xs text-red-100 mt-0.5">Strict consent &amp; off-duty privacy</p>
            </div>
            <div>
              <p className="font-bold text-white">100m / 5m Guard</p>
              <p className="text-xs text-red-100 mt-0.5">Audible stop alarm &amp; Admin sync</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-red-200">
          RP BOY Employee Application · Shared Firebase Backend with RP BOY ADMIN
        </div>
      </div>

      {/* Right Auth Column */}
      <div className="flex-1 lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-5 sm:p-8 lg:p-12 bg-white">
        {/* Top Utility Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 lg:hidden">
            <img
              src="/src/assets/images/rp_boy_emblem_1796580794113.jpg"
              alt="RP BOY"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-xl object-cover shadow-sm"
            />
            <div>
              <span className="font-display font-extrabold text-lg text-slate-900 block leading-none">
                {t.appName}
              </span>
              <span className="text-[11px] text-slate-500">Airtel Field App</span>
            </div>
          </div>

          <div className="hidden lg:block text-xs font-medium text-slate-500">
            Field Employee Portal
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton label={t.installApp} />
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                  lang === 'en' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-600'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('bn')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                  lang === 'bn' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-600'
                }`}
              >
                বাংলা
              </button>
            </div>
          </div>
        </div>

        {/* Center Auth Form */}
        <div className="w-full max-w-md mx-auto my-8">
          {mode === 'login' ? (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {t.loginTitle}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">{t.loginSubtitle}</p>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {t.employeeId}
                  </label>
                  <div className="relative">
                    <UserCheck className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value.toUpperCase())}
                      placeholder={t.employeeIdPlaceholder}
                      className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-base font-medium text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-sm font-semibold text-slate-700">
                      {t.password}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setMode('forgot');
                      }}
                      className="text-xs font-semibold text-red-600 hover:text-red-700 py-1"
                    >
                      {t.forgotPassword}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t.passwordPlaceholder}
                      className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-12 text-base text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label="Toggle password visibility"
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 flex items-start gap-2.5">
                    <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                    <div className="space-y-1.5">
                      <p>{error}</p>
                      {providerDisabledHint && (
                        <button
                          type="button"
                          onClick={onOpenSetupGuide}
                          className="text-xs font-bold underline text-red-800 hover:text-red-900"
                        >
                          Open Firebase Console Setup Instructions
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[52px] rounded-2xl bg-red-600 text-white font-bold text-base shadow-lg shadow-red-600/20 hover:bg-red-700 active:scale-[0.99] transition-all disabled:opacity-60"
                >
                  {loading ? t.signingIn : t.signIn}
                </button>
              </form>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex items-start gap-2.5 text-xs text-slate-600">
                <ShieldCheck className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <span>{t.noPublicSignup}</span>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setRecoverySuccess(null);
                  setMode('login');
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{t.backToLogin}</span>
              </button>

              <div>
                <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                  <KeyRound className="h-6 w-6 text-red-600" />
                  <span>{t.forgotTitle}</span>
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">{t.forgotSubtitle}</p>
              </div>

              <form onSubmit={handleRecovery} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {t.employeeId}
                  </label>
                  <input
                    type="text"
                    required
                    value={recoveryEmpId}
                    onChange={(e) => setRecoveryEmpId(e.target.value.toUpperCase())}
                    placeholder={t.employeeIdPlaceholder}
                    className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-base font-medium text-slate-900 focus:border-red-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {t.mobileLast4}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={mobileLast4}
                    onChange={(e) => setMobileLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="e.g. 4821"
                    className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-base font-mono text-slate-900 focus:border-red-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    {t.recoveryReason}
                  </label>
                  <input
                    type="text"
                    required
                    value={recoveryReason}
                    onChange={(e) => setRecoveryReason(e.target.value)}
                    className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 focus:border-red-500 focus:bg-white focus:outline-none"
                  />
                </div>

                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </div>
                )}

                {recoverySuccess && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 flex items-start gap-2">
                    <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
                    <span>{recoverySuccess}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] rounded-2xl bg-red-600 text-white font-bold text-sm hover:bg-red-700 disabled:opacity-50"
                >
                  {loading ? t.submitting : t.submitRecovery}
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Bottom Setup & APK Guide Trigger */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
          <span>RP BOY v1.0 · Airtel Field Ops</span>
          <button
            type="button"
            onClick={onOpenSetupGuide}
            className="inline-flex min-h-[36px] items-center gap-1.5 font-semibold text-slate-700 hover:text-red-600 transition-colors"
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>{t.setupGuideBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
