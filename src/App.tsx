import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  ClipboardList,
  Clock,
  Home,
  LogOut,
  MapPin,
  Navigation,
  Play,
  RefreshCw,
  Route as RouteIcon,
  ShieldAlert,
  Square,
  User as UserIcon,
  WifiOff,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType, testConnection } from './lib/firebase';
import { formatDateKey, formatDuration, reverseGeocodeAddress } from './lib/geo';
import { unlockAudioContext } from './lib/alarm';
import { uploadLiveSelfieToStorage } from './lib/storageUpload';
import {
  getPendingDutyEnds,
  removePendingDutyEnd,
  savePendingDutyEnd,
} from './lib/offlineQueue';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useEmployeeTracker } from './hooks/useEmployeeTracker';
import {
  AppNotification,
  AttendanceRecord,
  DailyWorkReport,
  EmployeeProfile,
  Lang,
  PendingDutyEndSubmission,
  RoutePoint,
} from './types/rpboy';
import { translations } from './i18n/translations';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { SetupAndApkModal } from './components/SetupAndApkModal';
import { ActivationGate } from './components/ActivationGate';
import { CapturedSelfiePayload, LiveSelfieModal } from './components/LiveSelfieModal';
import { LiveRouteMap } from './components/LiveRouteMap';
import { WorkReportView } from './components/WorkReportView';
import { AttendanceHistoryView } from './components/AttendanceHistoryView';
import { ProfileView } from './components/ProfileView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { PWAInstallButton } from './components/PWAInstallButton';

type ActiveTab = 'home' | 'route' | 'report' | 'attendance' | 'profile';

function RPBOYApp() {
  const isOnline = useOnlineStatus();
  const [lang, setLang] = useState<Lang>('en');
  const t = translations[lang];

  // Google Maps Case A Quota state
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Auth & Profile state
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [employee, setEmployee] = useState<EmployeeProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileMissing, setProfileMissing] = useState(false);

  // Collections
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [todayRoutePoints, setTodayRoutePoints] = useState<RoutePoint[]>([]);
  const [workReports, setWorkReports] = useState<DailyWorkReport[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Navigation & Modals
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [gpsConsentModalOpen, setGpsConsentModalOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<'duty_start' | 'duty_end' | null>(null);
  const [dutySubmitting, setDutySubmitting] = useState(false);
  const [dutyError, setDutyError] = useState<string | null>(null);

  // Offline Pending Duty End
  const [pendingDutyEnd, setPendingDutyEnd] = useState<PendingDutyEndSubmission | null>(null);
  const [retryingPendingEnd, setRetryingPendingEnd] = useState(false);

  const activeAttendance = attendanceRecords.find((r) => r.status === 'On Duty') ?? null;

  useEffect(() => {
    void testConnection();
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (!user) {
        setEmployee(null);
        setProfileLoading(false);
        setProfileMissing(false);
      }
    });
    return unsub;
  }, []);

  // Employee Profile listener
  useEffect(() => {
    if (!authReady || !fbUser) return;
    setProfileLoading(true);
    const empRef = doc(db, 'employees', fbUser.uid);
    const unsub = onSnapshot(
      empRef,
      (snap) => {
        if (!snap.exists()) {
          setEmployee(null);
          setProfileMissing(true);
        } else {
          const data = snap.data() as EmployeeProfile;
          setEmployee(data);
          setProfileMissing(false);
          if (data.preferredLang === 'bn' || data.preferredLang === 'en') {
            setLang(data.preferredLang);
          }
        }
        setProfileLoading(false);
      },
      (err) => {
        setProfileLoading(false);
        handleFirestoreError(err, OperationType.GET, `employees/${fbUser.uid}`);
      }
    );
    return unsub;
  }, [authReady, fbUser]);

  // Scoped Employee Collections (only active when employee is authenticated & active)
  const uid = fbUser?.uid || '';
  const todayKey = formatDateKey();

  useEffect(() => {
    if (!authReady || !uid || employee?.accountStatus !== 'Active') return;

    const attQ = query(
      collection(db, 'attendance'),
      where('uid', '==', uid),
      limit(50)
    );
    const unsubAtt = onSnapshot(
      attQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }))
          .sort((a, b) => b.startTimeMs - a.startTimeMs);
        setAttendanceRecords(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
    );

    const routeQ = query(
      collection(db, 'routePoints'),
      where('uid', '==', uid),
      where('dateKey', '==', todayKey),
      limit(400)
    );
    const unsubRoute = onSnapshot(
      routeQ,
      (snap) => {
        const pts = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<RoutePoint, 'id'>) }))
          .sort((a, b) => a.recordedAtMs - b.recordedAtMs);
        setTodayRoutePoints(pts);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'routePoints')
    );

    const reportQ = query(
      collection(db, 'workReports'),
      where('uid', '==', uid),
      limit(30)
    );
    const unsubReports = onSnapshot(
      reportQ,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const raw = d.data() as Omit<DailyWorkReport, 'id'> & {
              createdAt?: { toMillis?: () => number };
            };
            return {
              id: d.id,
              ...raw,
              createdAtMs: raw.createdAt?.toMillis ? raw.createdAt.toMillis() : 0,
            };
          })
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setWorkReports(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'workReports')
    );

    const notifQ = query(
      collection(db, 'notifications'),
      where('targetRole', '==', 'employee'),
      where('targetUid', '==', uid),
      limit(40)
    );
    const unsubNotif = onSnapshot(
      notifQ,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const raw = d.data() as Omit<AppNotification, 'id'> & {
              createdAt?: { toMillis?: () => number };
            };
            return {
              id: d.id,
              ...raw,
              createdAtMs: raw.createdAt?.toMillis ? raw.createdAt.toMillis() : 0,
            };
          })
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    return () => {
      unsubAtt();
      unsubRoute();
      unsubReports();
      unsubNotif();
    };
  }, [authReady, uid, employee?.accountStatus, todayKey]);

  // Live Active-Duty GPS + Long Stay Engine
  const { gpsState, acknowledgeLongStayAlert } = useEmployeeTracker({
    employee,
    activeAttendanceId: activeAttendance?.id ?? null,
    isOnline,
    lang,
  });

  // Check IndexedDB for pending Duty End selfie submissions & auto-retry when back online
  const submitPendingDutyEnd = useCallback(
    async (pending: PendingDutyEndSubmission) => {
      if (!isOnline) return;
      setRetryingPendingEnd(true);
      try {
        const { downloadUrl, storagePath } = await uploadLiveSelfieToStorage({
          uid: pending.uid,
          kind: 'duty_end',
          dataUrl: pending.selfieDataUrl,
          capturedAtMs: pending.capturedAtMs,
        });

        await updateDoc(doc(db, 'attendance', pending.attendanceId), {
          status: 'Completed',
          endTimeMs: pending.capturedAtMs,
          endLat: pending.lat,
          endLng: pending.lng,
          endAccuracy: pending.accuracy,
          endAddress: pending.address,
          endSelfieUrl: downloadUrl,
          endSelfiePath: storagePath,
          workingMinutes: pending.workingMinutes,
          updatedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'employees', pending.uid), {
          dutyStatus: 'Off Duty',
          lastDutyEndAtMs: pending.capturedAtMs,
          lastLocation: {
            lat: pending.lat,
            lng: pending.lng,
            accuracy: pending.accuracy,
            updatedAtMs: pending.capturedAtMs,
            address: pending.address,
          },
          updatedAt: serverTimestamp(),
        });

        await removePendingDutyEnd(pending.id);
        setPendingDutyEnd(null);
      } catch (err) {
        const updated: PendingDutyEndSubmission = {
          ...pending,
          attempts: pending.attempts + 1,
          lastError: err instanceof Error ? err.message : 'Retry failed',
        };
        await savePendingDutyEnd(updated);
        setPendingDutyEnd(updated);
      } finally {
        setRetryingPendingEnd(false);
      }
    },
    [isOnline]
  );

  useEffect(() => {
    if (!uid) return;
    void (async () => {
      const items = await getPendingDutyEnds(uid).catch(() => []);
      if (items.length > 0) {
        setPendingDutyEnd(items[0]);
        if (isOnline) {
          void submitPendingDutyEnd(items[0]);
        }
      }
    })();
  }, [uid, isOnline, submitPendingDutyEnd]);

  const handleChangeLang = async (nextLang: Lang) => {
    setLang(nextLang);
    if (employee && isOnline) {
      await updateDoc(doc(db, 'employees', employee.uid), {
        preferredLang: nextLang,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  const handleStartDutyPress = () => {
    setDutyError(null);
    if (employee?.dutyStatus === 'On Duty') return;
    unlockAudioContext();
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => {});
    }
    setGpsConsentModalOpen(true);
  };

  const handleDutyCameraSubmit = async (payload: CapturedSelfiePayload) => {
    if (!employee || payload.lat === null || payload.lng === null) return;
    const capturedLat = payload.lat;
    const capturedLng = payload.lng;
    const capturedAcc = payload.accuracy ?? 0;

    setDutySubmitting(true);
    setDutyError(null);

    if (cameraMode === 'duty_start') {
      if (!isOnline) {
        setDutyError('Internet connection is required to upload Duty Start selfie.');
        setDutySubmitting(false);
        return;
      }

      try {
        const address = await reverseGeocodeAddress(capturedLat, capturedLng, lang);
        const { downloadUrl, storagePath } = await uploadLiveSelfieToStorage({
          uid: employee.uid,
          kind: 'duty_start',
          dataUrl: payload.dataUrl,
          capturedAtMs: payload.capturedAtMs,
        });

        const attId = `att_${employee.uid}_${payload.capturedAtMs}`;
        const dateKey = formatDateKey(new Date(payload.capturedAtMs));

        try {
          await setDoc(doc(db, 'attendance', attId), {
            uid: employee.uid,
            employeeId: employee.employeeId,
            employeeName: employee.name,
            dateKey,
            status: 'On Duty',
            startTimeMs: payload.capturedAtMs,
            startLat: capturedLat,
            startLng: capturedLng,
            startAccuracy: capturedAcc,
            startAddress: address,
            startSelfieUrl: downloadUrl,
            startSelfiePath: storagePath,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await updateDoc(doc(db, 'employees', employee.uid), {
            dutyStatus: 'On Duty',
            lastDutyStartAtMs: payload.capturedAtMs,
            lastLocation: {
              lat: capturedLat,
              lng: capturedLng,
              accuracy: capturedAcc,
              updatedAtMs: payload.capturedAtMs,
              address,
            },
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `attendance/${attId}`);
        }

        setCameraMode(null);
      } catch (err) {
        setDutyError(
          err instanceof Error
            ? `Duty Start blocked: ${err.message}`
            : 'Duty Start failed. Selfie submission is mandatory.'
        );
      } finally {
        setDutySubmitting(false);
      }
      return;
    }

    // DUTY END
    if (cameraMode === 'duty_end') {
      if (!activeAttendance) {
        setDutyError('No active duty session found.');
        setDutySubmitting(false);
        return;
      }

      const workingMinutes = Math.max(
        1,
        Math.round((payload.capturedAtMs - activeAttendance.startTimeMs) / 60000)
      );

      if (!isOnline) {
        const queuedItem: PendingDutyEndSubmission = {
          id: `pending_end_${activeAttendance.id}`,
          uid: employee.uid,
          employeeId: employee.employeeId,
          attendanceId: activeAttendance.id,
          capturedAtMs: payload.capturedAtMs,
          lat: capturedLat,
          lng: capturedLng,
          accuracy: capturedAcc,
          address: `${capturedLat.toFixed(5)}, ${capturedLng.toFixed(5)}`,
          workingMinutes,
          selfieDataUrl: payload.dataUrl,
          attempts: 0,
        };
        await savePendingDutyEnd(queuedItem);
        setPendingDutyEnd(queuedItem);
        setCameraMode(null);
        setDutySubmitting(false);
        return;
      }

      try {
        const address = await reverseGeocodeAddress(capturedLat, capturedLng, lang);
        const { downloadUrl, storagePath } = await uploadLiveSelfieToStorage({
          uid: employee.uid,
          kind: 'duty_end',
          dataUrl: payload.dataUrl,
          capturedAtMs: payload.capturedAtMs,
        });

        await updateDoc(doc(db, 'attendance', activeAttendance.id), {
          status: 'Completed',
          endTimeMs: payload.capturedAtMs,
          endLat: capturedLat,
          endLng: capturedLng,
          endAccuracy: capturedAcc,
          endAddress: address,
          endSelfieUrl: downloadUrl,
          endSelfiePath: storagePath,
          workingMinutes,
          updatedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'employees', employee.uid), {
          dutyStatus: 'Off Duty',
          lastDutyEndAtMs: payload.capturedAtMs,
          lastLocation: {
            lat: capturedLat,
            lng: capturedLng,
            accuracy: capturedAcc,
            updatedAtMs: payload.capturedAtMs,
            address,
          },
          updatedAt: serverTimestamp(),
        });

        setCameraMode(null);
      } catch (err) {
        // Save locally for safe retry if network dropped mid-upload
        const queuedItem: PendingDutyEndSubmission = {
          id: `pending_end_${activeAttendance.id}`,
          uid: employee.uid,
          employeeId: employee.employeeId,
          attendanceId: activeAttendance.id,
          capturedAtMs: payload.capturedAtMs,
          lat: capturedLat,
          lng: capturedLng,
          accuracy: capturedAcc,
          address: `${capturedLat.toFixed(5)}, ${capturedLng.toFixed(5)}`,
          workingMinutes,
          selfieDataUrl: payload.dataUrl,
          attempts: 1,
          lastError: err instanceof Error ? err.message : 'Upload interrupted',
        };
        await savePendingDutyEnd(queuedItem);
        setPendingDutyEnd(queuedItem);
        setCameraMode(null);
      } finally {
        setDutySubmitting(false);
      }
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Render Quota Banner (Case A Demo Key)
  const quotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="h-10 w-10 rounded-full border-4 border-red-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  // Unauthenticated -> Login Screen
  if (!fbUser) {
    return (
      <>
        {quotaBanner}
        <LoginScreen
          lang={lang}
          onChangeLang={setLang}
          onOpenSetupGuide={() => setSetupModalOpen(true)}
        />
        <SetupAndApkModal open={setupModalOpen} onClose={() => setSetupModalOpen(false)} />
      </>
    );
  }

  // Wait for Employee record
  if (profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="h-10 w-10 rounded-full border-4 border-red-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  // Signed in user without an employee doc (e.g. Admin accidentally still signed in or unprovisioned user)
  if (profileMissing || !employee) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-7 text-center space-y-4 shadow-sm">
          <ShieldAlert className="h-10 w-10 text-red-600 mx-auto" />
          <h2 className="text-lg font-extrabold text-slate-900">Employee Record Not Found</h2>
          <p className="text-sm text-slate-600">
            This account ({fbUser.email}) does not have an active RP BOY Employee profile. Ask your Airtel Distributor Admin to create your Employee ID, or sign out to log in with your Employee ID.
          </p>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full min-h-[48px] rounded-2xl bg-red-600 text-white font-bold text-sm hover:bg-red-700"
          >
            {t.logout}
          </button>
        </div>
      </div>
    );
  }

  // Account Activation / Suspended Gate
  if (employee.accountStatus !== 'Active') {
    return (
      <>
        {quotaBanner}
        <ActivationGate employee={employee} lang={lang} onLogout={handleLogout} />
      </>
    );
  }

  const isOnDuty = employee.dutyStatus === 'On Duty';
  const todayAtt = attendanceRecords.find((r) => r.dateKey === todayKey) ?? null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-20 lg:pb-8">
      {quotaBanner}

      {/* Top Navigation Bar (Desktop 3-Zone Contract / Compact Mobile App Bar) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <img
              src="/src/assets/images/rp_boy_emblem_1796580794113.jpg"
              alt="RP BOY"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover"
            />
            <span className="font-display font-extrabold text-lg text-slate-900 tracking-tight">
              {t.appName}
            </span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold">
            {(
              [
                ['home', t.navHome],
                ['route', t.navRoute],
                ['report', t.navReport],
                ['attendance', t.navAttendance],
                ['profile', t.navProfile],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === key
                    ? 'border-red-600 text-red-600'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Controls (Notifications & Install/Logout) */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton label={t.installApp} />
            <button
              type="button"
              onClick={() => setNotifDrawerOpen(true)}
              aria-label={t.notifications}
              className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-red-600 text-[10px] font-bold text-white flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t.logout}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
        {/* Offline Connectivity Banner */}
        {!isOnline && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm font-medium text-amber-900 flex items-center gap-2.5">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>{t.offlineBanner}</span>
          </div>
        )}

        {/* Pending Duty End Offline Banner */}
        {pendingDutyEnd && (
          <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-extrabold text-amber-950 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                <span>{t.pendingEndDutyTitle}</span>
              </p>
              <p className="text-xs text-amber-900">{t.pendingEndDutyBody}</p>
            </div>
            <button
              type="button"
              disabled={!isOnline || retryingPendingEnd}
              onClick={() => void submitPendingDutyEnd(pendingDutyEnd)}
              className="min-h-[44px] px-4 rounded-xl bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-2 hover:bg-amber-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${retryingPendingEnd ? 'animate-spin' : ''}`} />
              <span>{t.retryNow}</span>
            </button>
          </div>
        )}

        {/* Active Long Stay Alarm Alert Banner */}
        {gpsState.longStayActiveAlert && (
          <div className="rounded-3xl bg-red-600 text-white p-5 shadow-lg shadow-red-600/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-base font-extrabold flex items-center gap-2">
                <ShieldAlert className="h-5 w-5" />
                <span>{t.longStayAlarmTitle}</span>
              </p>
              <p className="text-sm text-red-50">{t.longStayAlarmDesc}</p>
              <p className="text-xs font-mono text-red-100">
                {gpsState.longStayActiveAlert.address} · {gpsState.longStayActiveAlert.minutes}m
              </p>
            </div>
            <button
              type="button"
              onClick={acknowledgeLongStayAlert}
              className="min-h-[44px] px-5 rounded-xl bg-white text-red-600 font-bold text-sm hover:bg-red-50 whitespace-nowrap shrink-0"
            >
              {t.acknowledgeAlarm}
            </button>
          </div>
        )}

        {/* TAB 1: HOME DASHBOARD */}
        {activeTab === 'home' && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Left / Top Identity + 4 Big Action Buttons */}
            <div className="lg:col-span-7 space-y-5">
              {/* Employee Summary Card */}
              <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-sm space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-16 w-16 rounded-2xl overflow-hidden bg-red-50 border border-slate-200 shrink-0 flex items-center justify-center">
                      {employee.profilePhotoUrl ? (
                        <img
                          src={employee.profilePhotoUrl}
                          alt={employee.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <UserIcon className="h-7 w-7 text-red-600" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
                        {employee.name}
                      </h1>
                      <div className="flex items-center gap-2 text-xs text-slate-600 mt-0.5">
                        <span className="font-mono font-bold text-red-600">{employee.employeeId}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{employee.assignedArea}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Clean Unboxed Status Metrics Row (No pill clutter) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-500 block">{t.accountStatus}</span>
                    <span className="font-bold text-emerald-700 mt-0.5 block">
                      {t.statusActive}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{t.dutyStatus}</span>
                    <span
                      className={`font-bold mt-0.5 block ${
                        isOnDuty ? 'text-red-600' : 'text-slate-800'
                      }`}
                    >
                      {isOnDuty ? t.dutyOn : t.dutyOff}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{t.gpsStatus}</span>
                    <span
                      className={`font-bold mt-0.5 block ${
                        isOnDuty
                          ? gpsState.permissionState === 'denied'
                            ? 'text-red-600'
                            : 'text-emerald-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {!isOnDuty
                        ? t.gpsStandby
                        : gpsState.permissionState === 'denied'
                        ? t.gpsDenied
                        : t.gpsActive}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{t.todayAttendance}</span>
                    <span className="font-mono font-bold text-slate-900 mt-0.5 block">
                      {todayAtt
                        ? new Date(todayAtt.startTimeMs).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : t.notStartedYet}
                    </span>
                  </div>
                </div>
              </div>

              {/* 4 Prominent Easy-Access Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  disabled={isOnDuty || Boolean(pendingDutyEnd)}
                  onClick={handleStartDutyPress}
                  className="min-h-[84px] rounded-3xl bg-red-600 text-white p-5 flex items-center justify-between shadow-lg shadow-red-600/20 hover:bg-red-700 active:scale-[0.99] transition-all disabled:opacity-40 disabled:shadow-none"
                >
                  <div className="text-left">
                    <span className="block text-base font-extrabold tracking-tight">
                      {t.startDuty}
                    </span>
                    <span className="text-xs text-red-100 mt-0.5 block">
                      Front Camera Selfie + GPS
                    </span>
                  </div>
                  <div className="h-12 w-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                    <Play className="h-6 w-6 fill-current" />
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!isOnDuty || Boolean(pendingDutyEnd)}
                  onClick={() => {
                    setDutyError(null);
                    setCameraMode('duty_end');
                  }}
                  className="min-h-[84px] rounded-3xl bg-slate-900 text-white p-5 flex items-center justify-between shadow-sm hover:bg-slate-800 active:scale-[0.99] transition-all disabled:opacity-35"
                >
                  <div className="text-left">
                    <span className="block text-base font-extrabold tracking-tight">
                      {t.endDuty}
                    </span>
                    <span className="text-xs text-slate-300 mt-0.5 block">
                      Selfie + Stop Tracking
                    </span>
                  </div>
                  <div className="h-12 w-12 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
                    <Square className="h-5 w-5 fill-current" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('report')}
                  className="min-h-[80px] rounded-3xl bg-white border border-slate-200 text-slate-900 p-5 flex items-center justify-between hover:border-red-300 hover:bg-red-50/30 transition-colors"
                >
                  <div className="text-left">
                    <span className="block text-base font-extrabold tracking-tight">
                      {t.dailyWorkReport}
                    </span>
                    <span className="text-xs text-slate-500 mt-0.5 block">
                      SIM Port / MNP &amp; Visits
                    </span>
                  </div>
                  <div className="h-11 w-11 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                    <ClipboardList className="h-5 w-5" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('attendance')}
                  className="min-h-[80px] rounded-3xl bg-white border border-slate-200 text-slate-900 p-5 flex items-center justify-between hover:border-red-300 hover:bg-red-50/30 transition-colors"
                >
                  <div className="text-left">
                    <span className="block text-base font-extrabold tracking-tight">
                      {t.myAttendance}
                    </span>
                    <span className="text-xs text-slate-500 mt-0.5 block">
                      Selfies &amp; Working Hours
                    </span>
                  </div>
                  <div className="h-11 w-11 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                    <CalendarCheck className="h-5 w-5" />
                  </div>
                </button>
              </div>
            </div>

            {/* Right Column: Stop Duration Monitor + Notifications */}
            <div className="lg:col-span-5 space-y-5">
              {/* Stop Duration & Location Monitor */}
              <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <Navigation className="h-5 w-5 text-red-600" />
                    <span>{t.stopDurationCard}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('route')}
                    className="text-xs font-bold text-red-600 hover:text-red-700"
                  >
                    {t.navRoute} →
                  </button>
                </div>

                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-500 block">{t.stopDuration}</span>
                    <span className="text-2xl font-mono font-extrabold text-slate-900 mt-0.5 block">
                      {isOnDuty ? formatDuration(gpsState.stopDurationMs) : '0m 00s'}
                    </span>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">
                      {t.longStayThreshold}
                    </span>
                  </div>
                  <Clock className={`h-8 w-8 ${isOnDuty ? 'text-red-600' : 'text-slate-300'}`} />
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-slate-500 shrink-0">{t.currentAddress}</span>
                    <span className="font-medium text-slate-900 text-right">
                      {gpsState.address || (isOnDuty ? t.addressResolving : t.gpsStandby)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">{t.currentLocation}</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {gpsState.lat !== null && gpsState.lng !== null
                        ? `${gpsState.lat.toFixed(5)}, ${gpsState.lng.toFixed(5)}`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">{t.gpsAccuracy}</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {gpsState.accuracy !== null ? `±${gpsState.accuracy} m` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">{t.lastGpsUpdate}</span>
                    <span className="font-mono text-slate-900">
                      {gpsState.lastUpdateMs
                        ? new Date(gpsState.lastUpdateMs).toLocaleTimeString()
                        : '—'}
                    </span>
                  </div>
                </div>

                {gpsState.gpsError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                    {gpsState.gpsError}
                  </div>
                )}
              </div>

              {/* Recent Notifications Summary */}
              <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Bell className="h-4 w-4 text-red-600" />
                    <span>{t.notifications}</span>
                    {unreadCount > 0 && (
                      <span className="text-xs font-semibold text-red-600">
                        ({unreadCount} {t.unreadCount})
                      </span>
                    )}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setNotifDrawerOpen(true)}
                    className="text-xs font-bold text-red-600 hover:text-red-700"
                  >
                    {t.viewAll}
                  </button>
                </div>

                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">No notifications yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {notifications.slice(0, 3).map((n) => (
                      <div key={n.id} className="py-2.5">
                        <p className="text-xs font-bold text-slate-900">
                          {lang === 'bn' && n.titleBn ? n.titleBn : n.title}
                        </p>
                        <p className="text-xs text-slate-600 truncate mt-0.5">
                          {lang === 'bn' && n.messageBn ? n.messageBn : n.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: LIVE ROUTE */}
        {activeTab === 'route' && (
          <LiveRouteMap
            employee={employee}
            routePoints={todayRoutePoints}
            liveLat={gpsState.lat}
            liveLng={gpsState.lng}
            liveAccuracy={gpsState.accuracy}
            liveAddress={gpsState.address}
            lang={lang}
          />
        )}

        {/* TAB 3: DAILY WORK REPORT */}
        {activeTab === 'report' && (
          <WorkReportView
            employee={employee}
            reports={workReports}
            lang={lang}
            isOnline={isOnline}
          />
        )}

        {/* TAB 4: MY ATTENDANCE */}
        {activeTab === 'attendance' && (
          <AttendanceHistoryView records={attendanceRecords} lang={lang} />
        )}

        {/* TAB 5: PROFILE */}
        {activeTab === 'profile' && (
          <ProfileView
            employee={employee}
            lang={lang}
            onChangeLang={(next) => void handleChangeLang(next)}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb Navigation Bar (compact <= 15% viewport height) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe">
        <div className="grid grid-cols-5 h-14 items-center">
          {(
            [
              ['home', t.navHome, Home],
              ['route', t.navRoute, RouteIcon],
              ['report', t.navReport, ClipboardList],
              ['attendance', t.navAttendance, CalendarCheck],
              ['profile', t.navProfile, UserIcon],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`flex flex-col items-center justify-center min-h-[44px] ${
                  active ? 'text-red-600' : 'text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-semibold mt-0.5 truncate max-w-[64px]">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* GPS Consent Modal before Duty Start */}
      {gpsConsentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <MapPin className="h-6 w-6" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">{t.gpsConsentTitle}</h3>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">{t.gpsConsentBody}</p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setGpsConsentModalOpen(false)}
                className="min-h-[48px] rounded-2xl border border-slate-200 text-slate-700 font-semibold text-sm"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setGpsConsentModalOpen(false);
                  setCameraMode('duty_start');
                }}
                className="min-h-[48px] rounded-2xl bg-red-600 text-white font-bold text-sm hover:bg-red-700"
              >
                {t.grantConsent}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Live Front Camera Modal for Duty Start / Duty End */}
      <LiveSelfieModal
        open={cameraMode !== null}
        title={cameraMode === 'duty_start' ? t.cameraStartTitle : t.cameraEndTitle}
        requireGps={true}
        lang={lang}
        submitting={dutySubmitting}
        externalError={dutyError}
        onClose={() => {
          setDutyError(null);
          setCameraMode(null);
        }}
        onSubmit={handleDutyCameraSubmit}
      />

      <NotificationsDrawer
        open={notifDrawerOpen}
        notifications={notifications}
        lang={lang}
        onClose={() => setNotifDrawerOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RPBOYApp />
    </ErrorBoundary>
  );
}
