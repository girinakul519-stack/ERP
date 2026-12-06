import { useCallback, useEffect, useRef, useState } from 'react';
import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  formatDateKey,
  haversineDistanceMeters,
  reverseGeocodeAddress,
} from '../lib/geo';
import {
  enqueueRoutePoint,
  getPendingRoutePoints,
  removePendingRoutePoint,
} from '../lib/offlineQueue';
import {
  playLongStayAlarmSound,
  triggerBrowserLongStayNotification,
} from '../lib/alarm';
import {
  EmployeeProfile,
  Lang,
  LONG_STAY_DURATION_MS,
  LONG_STAY_RADIUS_M,
  MAX_ACCEPTABLE_GPS_ACCURACY_M,
  PendingRoutePoint,
} from '../types/rpboy';

export interface LiveGpsState {
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  address: string;
  lastUpdateMs: number | null;
  permissionState: 'prompt' | 'granted' | 'denied' | 'unavailable';
  gpsError: string | null;
  stopDurationMs: number;
  longStayActiveAlert: {
    lat: number;
    lng: number;
    address: string;
    minutes: number;
    triggeredAtMs: number;
  } | null;
  pendingRouteCount: number;
}

export function useEmployeeTracker(params: {
  employee: EmployeeProfile | null;
  activeAttendanceId: string | null;
  isOnline: boolean;
  lang: Lang;
}) {
  const { employee, activeAttendanceId, isOnline, lang } = params;
  const isOnDuty = Boolean(
    employee &&
      employee.accountStatus === 'Active' &&
      employee.dutyStatus === 'On Duty' &&
      activeAttendanceId
  );

  const [state, setState] = useState<LiveGpsState>({
    lat: employee?.lastLocation?.lat ?? null,
    lng: employee?.lastLocation?.lng ?? null,
    accuracy: employee?.lastLocation?.accuracy ?? null,
    address: employee?.lastLocation?.address ?? '',
    lastUpdateMs: employee?.lastLocation?.updatedAtMs ?? null,
    permissionState: 'prompt',
    gpsError: null,
    stopDurationMs: 0,
    longStayActiveAlert: null,
    pendingRouteCount: 0,
  });

  const stopAnchorRef = useRef<{
    lat: number;
    lng: number;
    startedAtMs: number;
    alerted: boolean;
  } | null>(null);
  const lastUploadedPointRef = useRef<{
    lat: number;
    lng: number;
    recordedAtMs: number;
  } | null>(null);
  const employeeRef = useRef(employee);
  const attendanceIdRef = useRef(activeAttendanceId);
  const langRef = useRef(lang);
  const onlineRef = useRef(isOnline);

  useEffect(() => {
    employeeRef.current = employee;
  }, [employee]);

  useEffect(() => {
    attendanceIdRef.current = activeAttendanceId;
  }, [activeAttendanceId]);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    onlineRef.current = isOnline;
  }, [isOnline]);

  const flushPendingRoutePoints = useCallback(async () => {
    const emp = employeeRef.current;
    if (!emp || !onlineRef.current) return;
    try {
      const queued = await getPendingRoutePoints(emp.uid);
      setState((prev) => ({ ...prev, pendingRouteCount: queued.length }));
      if (queued.length === 0) return;

      for (const pt of queued) {
        try {
          await setDoc(doc(db, 'routePoints', pt.id), {
            uid: pt.uid,
            employeeId: pt.employeeId,
            attendanceId: pt.attendanceId,
            dateKey: pt.dateKey,
            routeColor: pt.routeColor,
            lat: pt.lat,
            lng: pt.lng,
            accuracy: pt.accuracy,
            recordedAtMs: pt.recordedAtMs,
            address: pt.address || '',
            createdAt: serverTimestamp(),
          });
          await removePendingRoutePoint(pt.id);
        } catch {
          // Stop flushing if connectivity drops again
          break;
        }
      }
      const remaining = await getPendingRoutePoints(emp.uid);
      setState((prev) => ({ ...prev, pendingRouteCount: remaining.length }));
    } catch {
      // Ignore IDB errors
    }
  }, []);

  useEffect(() => {
    if (isOnline && employee?.uid) {
      void flushPendingRoutePoints();
    }
  }, [isOnline, employee?.uid, flushPendingRoutePoints]);

  const triggerLongStayAlert = useCallback(
    async (lat: number, lng: number, address: string, elapsedMs: number) => {
      const emp = employeeRef.current;
      if (!emp) return;
      const minutes = Math.max(5, Math.round(elapsedMs / 60000));
      const nowMs = Date.now();

      playLongStayAlarmSound();
      const titleEn = 'Long Stay Alert (5+ Min)';
      const bodyEn = `${emp.employeeId} stayed within 100m at ${address} for ${minutes} min.`;
      const titleBn = 'দীর্ঘ অবস্থান সতর্কতা (৫+ মিনিট)';
      const bodyBn = `${emp.employeeId} একই স্থানে (${address}) ${minutes} মিনিট ধরে অবস্থান করছেন।`;

      void triggerBrowserLongStayNotification(
        langRef.current === 'bn' ? titleBn : titleEn,
        langRef.current === 'bn' ? bodyBn : bodyEn
      );

      setState((prev) => ({
        ...prev,
        longStayActiveAlert: {
          lat,
          lng,
          address,
          minutes,
          triggeredAtMs: nowMs,
        },
      }));

      if (onlineRef.current) {
        const empNotifId = `lsa_emp_${emp.uid}_${nowMs}`;
        const admNotifId = `lsa_adm_${emp.uid}_${nowMs}`;
        try {
          await setDoc(doc(db, 'notifications', empNotifId), {
            targetRole: 'employee',
            targetUid: emp.uid,
            employeeId: emp.employeeId,
            type: 'LONG_STAY_ALARM',
            title: titleEn,
            titleBn,
            message: bodyEn,
            messageBn: bodyBn,
            lat,
            lng,
            address,
            durationMinutes: minutes,
            read: false,
            createdAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'notifications', admNotifId), {
            targetRole: 'admin',
            targetUid: 'ADMIN',
            employeeId: emp.employeeId,
            type: 'LONG_STAY_ALARM',
            title: `Long Stay: ${emp.name} (${emp.employeeId})`,
            message: bodyEn,
            lat,
            lng,
            address,
            durationMinutes: minutes,
            read: false,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, 'notifications');
        }
      }
    },
    []
  );

  // Active-Duty Only GPS Watcher
  useEffect(() => {
    if (!isOnDuty) {
      stopAnchorRef.current = null;
      lastUploadedPointRef.current = null;
      setState((prev) => ({
        ...prev,
        stopDurationMs: 0,
        longStayActiveAlert: null,
        gpsError: null,
      }));
      return;
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setState((prev) => ({
        ...prev,
        permissionState: 'unavailable',
        gpsError: 'Geolocation not supported on this device.',
      }));
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        const emp = employeeRef.current;
        const attId = attendanceIdRef.current;
        if (!emp || !attId) return;

        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy || 0);
        const nowMs = Date.now();

        const resolvedAddress = onlineRef.current
          ? await reverseGeocodeAddress(lat, lng, langRef.current)
          : `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

        setState((prev) => ({
          ...prev,
          lat,
          lng,
          accuracy,
          address: resolvedAddress,
          lastUpdateMs: nowMs,
          permissionState: 'granted',
          gpsError: null,
        }));

        // Accuracy validation to reduce false Long Stay Alerts
        if (accuracy <= MAX_ACCEPTABLE_GPS_ACCURACY_M) {
          const anchor = stopAnchorRef.current;
          if (!anchor) {
            stopAnchorRef.current = { lat, lng, startedAtMs: nowMs, alerted: false };
          } else {
            const distFromAnchor = haversineDistanceMeters(anchor.lat, anchor.lng, lat, lng);
            if (distFromAnchor > LONG_STAY_RADIUS_M) {
              stopAnchorRef.current = { lat, lng, startedAtMs: nowMs, alerted: false };
              setState((prev) => ({
                ...prev,
                stopDurationMs: 0,
                longStayActiveAlert: null,
              }));
            } else {
              const elapsed = nowMs - anchor.startedAtMs;
              setState((prev) => ({ ...prev, stopDurationMs: elapsed }));
              if (elapsed >= LONG_STAY_DURATION_MS && !anchor.alerted) {
                anchor.alerted = true;
                void triggerLongStayAlert(lat, lng, resolvedAddress, elapsed);
              }
            }
          }
        }

        // Throttle route breadcrumb writes (>= 25m moved OR >= 20s elapsed)
        const lastPt = lastUploadedPointRef.current;
        const movedMeters = lastPt
          ? haversineDistanceMeters(lastPt.lat, lastPt.lng, lat, lng)
          : 999;
        const elapsedSincePt = lastPt ? nowMs - lastPt.recordedAtMs : 999_999;

        if (movedMeters >= 25 || elapsedSincePt >= 20_000) {
          lastUploadedPointRef.current = { lat, lng, recordedAtMs: nowMs };
          const ptId = `pt_${emp.uid}_${nowMs}`;
          const dateKey = formatDateKey(new Date(nowMs));
          const pointPayload: PendingRoutePoint = {
            id: ptId,
            uid: emp.uid,
            employeeId: emp.employeeId,
            attendanceId: attId,
            dateKey,
            routeColor: emp.routeColor,
            lat,
            lng,
            accuracy,
            recordedAtMs: nowMs,
            address: resolvedAddress,
          };

          if (onlineRef.current) {
            try {
              await setDoc(doc(db, 'routePoints', ptId), {
                uid: pointPayload.uid,
                employeeId: pointPayload.employeeId,
                attendanceId: pointPayload.attendanceId,
                dateKey: pointPayload.dateKey,
                routeColor: pointPayload.routeColor,
                lat: pointPayload.lat,
                lng: pointPayload.lng,
                accuracy: pointPayload.accuracy,
                recordedAtMs: pointPayload.recordedAtMs,
                address: pointPayload.address || '',
                createdAt: serverTimestamp(),
              });
              await updateDoc(doc(db, 'employees', emp.uid), {
                lastLocation: {
                  lat,
                  lng,
                  accuracy,
                  updatedAtMs: nowMs,
                  address: resolvedAddress,
                },
                updatedAt: serverTimestamp(),
              });
            } catch {
              await enqueueRoutePoint(pointPayload);
              const queued = await getPendingRoutePoints(emp.uid);
              setState((prev) => ({ ...prev, pendingRouteCount: queued.length }));
            }
          } else {
            await enqueueRoutePoint(pointPayload);
            const queued = await getPendingRoutePoints(emp.uid);
            setState((prev) => ({ ...prev, pendingRouteCount: queued.length }));
          }
        }
      },
      (err) => {
        setState((prev) => ({
          ...prev,
          permissionState: err.code === 1 ? 'denied' : prev.permissionState,
          gpsError: err.message || 'Unable to acquire GPS fix.',
        }));
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );

    // Live 1-second stop timer ticker while stationary
    const stopTicker = window.setInterval(() => {
      const anchor = stopAnchorRef.current;
      if (!anchor) return;
      const elapsed = Date.now() - anchor.startedAtMs;
      setState((prev) => ({ ...prev, stopDurationMs: elapsed }));
      if (elapsed >= LONG_STAY_DURATION_MS && !anchor.alerted) {
        anchor.alerted = true;
        setState((prev) => {
          void triggerLongStayAlert(
            prev.lat ?? anchor.lat,
            prev.lng ?? anchor.lng,
            prev.address || `${anchor.lat.toFixed(5)}, ${anchor.lng.toFixed(5)}`,
            elapsed
          );
          return prev;
        });
      }
    }, 1000);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(stopTicker);
    };
  }, [isOnDuty, triggerLongStayAlert]);

  const acknowledgeLongStayAlert = useCallback(() => {
    setState((prev) => ({ ...prev, longStayActiveAlert: null }));
  }, []);

  return {
    gpsState: state,
    acknowledgeLongStayAlert,
    flushPendingRoutePoints,
  };
}
