import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  CheckCircle2,
  Database,
  KeyRound,
  LogOut,
  Shield,
  Smartphone,
  UserPlus,
  X,
} from 'lucide-react';
import { adminCreateEmployeeAccount, auth, firebaseConfig } from '../lib/firebase';
import { EMPLOYEE_ID_REGEX } from '../types/rpboy';

interface SetupAndApkModalProps {
  open: boolean;
  onClose: () => void;
}

const ADMIN_EMAIL = 'girinakul519@gmail.com';

export const SetupAndApkModal: React.FC<SetupAndApkModalProps> = ({ open, onClose }) => {
  const [tab, setTab] = useState<'firebase' | 'provision' | 'android'>('firebase');
  const [adminUser, setAdminUser] = useState<{ email: string; name: string } | null>(
    auth.currentUser?.email === ADMIN_EMAIL
      ? { email: auth.currentUser.email, name: auth.currentUser.displayName || 'Admin' }
      : null
  );

  // Employee provisioning form (Admin only)
  const [empId, setEmpId] = useState('RPB101');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [area, setArea] = useState('');
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (!open) return null;

  const handleAdminGoogleLogin = async () => {
    setMsg(null);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      if (result.user.email !== ADMIN_EMAIL) {
        await signOut(auth);
        setMsg({
          ok: false,
          text: `Access denied: Only Distributor Admin (${ADMIN_EMAIL}) can provision employee accounts.`,
        });
        return;
      }
      setAdminUser({
        email: result.user.email,
        name: result.user.displayName || 'Distributor Admin',
      });
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Admin sign-in failed.',
      });
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const normalizedId = empId.trim().toUpperCase();
    if (!EMPLOYEE_ID_REGEX.test(normalizedId)) {
      setMsg({ ok: false, text: 'Employee ID must be 3–32 characters (A-Z, 0-9, _, -).' });
      return;
    }
    if (password.length < 6) {
      setMsg({ ok: false, text: 'Initial password must be at least 6 characters.' });
      return;
    }
    setCreating(true);
    try {
      const res = await adminCreateEmployeeAccount({
        employeeId: normalizedId,
        password,
        name,
        mobile,
        assignedArea: area,
      });
      setMsg({
        ok: true,
        text: `Employee ${res.employeeId} created in shared Firebase Auth & Firestore (Status: Pending Activation). Sign out of Admin below and test Employee Login with ${res.employeeId}.`,
      });
      setPassword('');
      setName('');
      setMobile('');
      setArea('');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setMsg({
          ok: false,
          text: 'Enable Email/Password sign-in in Firebase Console -> Authentication -> Sign-in method first.',
        });
      } else {
        setMsg({
          ok: false,
          text: err instanceof Error ? err.message : 'Failed to create employee account.',
        });
      }
    } finally {
      setCreating(false);
    }
  };

  const handleClose = async () => {
    if (auth.currentUser?.email === ADMIN_EMAIL) {
      await signOut(auth).catch(() => {});
      setAdminUser(null);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-3xl max-h-[90vh] rounded-3xl bg-white shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">
              RP BOY · Firebase Sync &amp; Signed Android APK Guide
            </h3>
            <p className="text-xs text-slate-500">
              Shared backend setup for RP BOY Employee &amp; RP BOY Admin apps
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleClose()}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1.5 border-b border-slate-100 px-6 py-2.5 bg-slate-50 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('firebase')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
              tab === 'firebase' ? 'bg-red-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>Firebase Config</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('provision')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
              tab === 'provision' ? 'bg-red-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Admin Provisioner</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('android')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
              tab === 'android' ? 'bg-red-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>Android Signed APK</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-sm text-slate-700">
          {tab === 'firebase' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <p className="font-bold text-slate-900">1. Shared Firebase Project Coordinates</p>
                <p className="text-xs text-slate-600">
                  Configure <strong>RP BOY ADMIN</strong> to connect to this exact Firebase project and named Firestore database:
                </p>
                <div className="grid sm:grid-cols-2 gap-2 text-xs font-mono bg-white p-3 rounded-xl border border-slate-200">
                  <div>Project ID: <strong>{firebaseConfig.projectId}</strong></div>
                  <div>Database ID: <strong>{firebaseConfig.firestoreDatabaseId}</strong></div>
                  <div>Storage Bucket: <strong>{firebaseConfig.storageBucket}</strong></div>
                  <div>Sender ID: <strong>{firebaseConfig.messagingSenderId}</strong></div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                <p className="font-bold text-slate-900">2. Required Firebase Console Actions</p>
                <ol className="list-decimal pl-5 space-y-2 text-xs leading-relaxed">
                  <li>
                    <strong>Enable Email/Password Auth</strong>: In Firebase Console → Authentication → Sign-in method, enable <strong>Email/Password</strong> (Employee IDs map deterministically to <code>{'{employeeId}@rpboy.app'}</code>).
                  </li>
                  <li>
                    <strong>Enable Firebase Storage &amp; Rules</strong>: Open Firebase Console → Storage → Get Started, then deploy the included <code>storage.rules</code> file so selfies are isolated under <code>/selfies/{'{userId}'}/</code>.
                  </li>
                  <li>
                    <strong>Enable Cloud Messaging (FCM)</strong>: In Project Settings → Cloud Messaging, generate a Web Push certificate (VAPID key) and download <code>google-services.json</code> for Android APK packaging.
                  </li>
                  <li>
                    <strong>Shared Collections</strong>: <code>employees</code>, <code>attendance</code>, <code>routePoints</code>, <code>workReports</code>, <code>notifications</code>, <code>passwordResetRequests</code>.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {tab === 'provision' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2.5">
                <Shield className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Public registration is disabled. Only the verified Distributor Admin (<strong>{ADMIN_EMAIL}</strong>) may sign in here to provision initial employee accounts for testing or onboarding when the separate RP BOY ADMIN app is offline.
                </span>
              </div>

              {!adminUser ? (
                <button
                  type="button"
                  onClick={() => void handleAdminGoogleLogin()}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>Sign In as Distributor Admin (Google)</span>
                </button>
              ) : (
                <form onSubmit={handleCreateEmployee} className="space-y-4 rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="text-xs">
                      <span className="text-slate-500">Authenticated Admin: </span>
                      <strong className="text-slate-900">{adminUser.email}</strong>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await signOut(auth);
                        setAdminUser(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-600"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out Admin
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Employee ID</label>
                      <input
                        type="text"
                        required
                        value={empId}
                        onChange={(e) => setEmpId(e.target.value.toUpperCase())}
                        placeholder="RPB101"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Password</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Sourav Das"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                      <input
                        type="tel"
                        required
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="+91 98300 12345"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Working Area</label>
                    <input
                      type="text"
                      required
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      placeholder="e.g. Salt Lake Sector V · Zone B"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={creating}
                    className="w-full min-h-[48px] rounded-xl bg-red-600 text-white font-bold text-sm hover:bg-red-700 disabled:opacity-50"
                  >
                    {creating ? 'Creating Employee...' : 'Create Employee Account (Pending Activation)'}
                  </button>
                </form>
              )}

              {msg && (
                <div
                  className={`rounded-xl p-3.5 text-xs flex items-start gap-2 ${
                    msg.ok
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border border-red-200 text-red-700'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{msg.text}</span>
                </div>
              )}
            </div>
          )}

          {tab === 'android' && (
            <div className="space-y-4 text-xs leading-relaxed">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <p className="font-bold text-slate-900 text-sm">1. Package RP BOY as Native Android APK (Capacitor)</p>
                <pre className="bg-slate-900 text-slate-100 p-3 rounded-xl overflow-x-auto font-mono text-[11px]">
{`npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "RP BOY" "com.airtel.rpboy.employee" --web-dir=dist
npx cap add android
npx cap sync android`}
                </pre>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
                <p className="font-bold text-slate-900 text-sm">2. AndroidManifest.xml Permissions &amp; Foreground Service</p>
                <pre className="bg-slate-900 text-slate-100 p-3 rounded-xl overflow-x-auto font-mono text-[11px]">
{`<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />`}
                </pre>
                <p className="text-slate-600">
                  For native Maps SDK in Android, register attribution in <code>Application.onCreate()</code>:<br />
                  <code>MapsApiSettings.addInternalUsageAttributionId(context, "gmp_mcp_codeassist_v1_aistudio")</code>
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
                <p className="font-bold text-slate-900 text-sm">3. Generate Keystore &amp; Signed Release APK</p>
                <pre className="bg-slate-900 text-slate-100 p-3 rounded-xl overflow-x-auto font-mono text-[11px]">
{`keytool -genkey -v -keystore rpboy-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias rpboy
# Add signingConfigs.release in android/app/build.gradle, then:
cd android && ./gradlew assembleRelease
# Output: android/app/build/outputs/apk/release/app-release.apk`}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
