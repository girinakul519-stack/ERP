import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Camera, CheckCircle2, LogOut, ShieldAlert, UserCheck } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { uploadLiveSelfieToStorage } from '../lib/storageUpload';
import { EmployeeProfile, Lang } from '../types/rpboy';
import { translations } from '../i18n/translations';
import { CapturedSelfiePayload, LiveSelfieModal } from './LiveSelfieModal';

interface ActivationGateProps {
  employee: EmployeeProfile;
  lang: Lang;
  onLogout: () => Promise<void>;
}

export const ActivationGate: React.FC<ActivationGateProps> = ({
  employee,
  lang,
  onLogout,
}) => {
  const t = translations[lang];
  const [cameraOpen, setCameraOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (employee.accountStatus === 'Suspended') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-7 text-center space-y-4 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">{t.suspendedTitle}</h2>
          <p className="text-sm text-slate-600">{t.suspendedBody}</p>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="w-full min-h-[48px] rounded-2xl bg-slate-900 text-white font-semibold text-sm flex items-center justify-center gap-2"
          >
            <LogOut className="h-4 w-4" />
            <span>{t.logout}</span>
          </button>
        </div>
      </div>
    );
  }

  const handleActivationSelfie = async (payload: CapturedSelfiePayload) => {
    setSubmitting(true);
    setError(null);
    try {
      const { downloadUrl, storagePath } = await uploadLiveSelfieToStorage({
        uid: employee.uid,
        kind: 'activation',
        dataUrl: payload.dataUrl,
        capturedAtMs: payload.capturedAtMs,
      });

      if (!downloadUrl || !storagePath) {
        throw new Error(t.activationFailed);
      }

      try {
        await updateDoc(doc(db, 'employees', employee.uid), {
          accountStatus: 'Active',
          profilePhotoUrl: downloadUrl,
          profilePhotoPath: storagePath,
          activatedAtMs: payload.capturedAtMs,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `employees/${employee.uid}`);
      }

      // Send automatic activation notifications to Admin and Employee
      const nowMs = Date.now();
      await Promise.all([
        setDoc(doc(db, 'notifications', `act_adm_${employee.uid}_${nowMs}`), {
          targetRole: 'admin',
          targetUid: 'ADMIN',
          employeeId: employee.employeeId,
          type: 'ACCOUNT_ACTIVATION',
          title: `Account Activated: ${employee.name} (${employee.employeeId})`,
          message: `${employee.name} (${employee.employeeId}) submitted live activation selfie and is now Active in ${employee.assignedArea}.`,
          read: false,
          createdAt: serverTimestamp(),
        }),
        setDoc(doc(db, 'notifications', `act_emp_${employee.uid}_${nowMs}`), {
          targetRole: 'employee',
          targetUid: employee.uid,
          employeeId: employee.employeeId,
          type: 'ACCOUNT_ACTIVATION',
          title: 'Account Activated',
          titleBn: 'অ্যাকাউন্ট সক্রিয় হয়েছে',
          message: t.activationSuccess,
          messageBn: translations.bn.activationSuccess,
          read: false,
          createdAt: serverTimestamp(),
        }),
      ]);

      setCameraOpen(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${t.activationFailed} (${err.message})`
          : t.activationFailed
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-5">
      <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-7 space-y-6 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-600 text-white">
              <UserCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">{t.activationTitle}</h2>
              <p className="text-xs font-semibold text-amber-700">{t.statusPending}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            title={t.logout}
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">{t.employeeId}</span>
            <span className="font-mono font-bold text-slate-900">{employee.employeeId}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Name</span>
            <span className="font-semibold text-slate-900">{employee.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">{t.assignedArea}</span>
            <span className="font-medium text-slate-800 text-right">{employee.assignedArea}</span>
          </div>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">{t.activationSubtitle}</p>

        <div className="rounded-xl bg-red-50 border border-red-100 p-3.5 text-xs text-red-800 flex items-start gap-2.5">
          <CheckCircle2 className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
          <span>{t.activationNotice}</span>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setError(null);
            setCameraOpen(true);
          }}
          className="w-full min-h-[54px] rounded-2xl bg-red-600 text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-lg shadow-red-600/20 hover:bg-red-700 transition-colors"
        >
          <Camera className="h-5 w-5" />
          <span>{t.captureActivationSelfie}</span>
        </button>
      </div>

      <LiveSelfieModal
        open={cameraOpen}
        title={t.cameraActivationTitle}
        requireGps={false}
        lang={lang}
        submitting={submitting}
        externalError={error}
        onClose={() => setCameraOpen(false)}
        onSubmit={handleActivationSelfie}
      />
    </div>
  );
};
