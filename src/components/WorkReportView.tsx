import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2, ClipboardList, Send } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDateKey } from '../lib/geo';
import {
  DailyWorkReport,
  EmployeeProfile,
  Lang,
  MAX_NOTES_LEN,
  MAX_WORK_COMPLETED_LEN,
} from '../types/rpboy';
import { translations } from '../i18n/translations';

interface WorkReportViewProps {
  employee: EmployeeProfile;
  reports: DailyWorkReport[];
  lang: Lang;
  isOnline: boolean;
}

export const WorkReportView: React.FC<WorkReportViewProps> = ({
  employee,
  reports,
  lang,
  isOnline,
}) => {
  const t = translations[lang];
  const [simPortCount, setSimPortCount] = useState('0');
  const [customerVisits, setCustomerVisits] = useState('0');
  const [workCompleted, setWorkCompleted] = useState('');
  const [pendingWork, setPendingWork] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!isOnline) {
      setError('Internet connection required to sync Daily Work Report with Admin App.');
      return;
    }

    const simCount = Math.max(0, Math.min(10000, Number(simPortCount) || 0));
    const visitsCount = Math.max(0, Math.min(10000, Number(customerVisits) || 0));
    const completed = workCompleted.trim().slice(0, MAX_WORK_COMPLETED_LEN);
    const pending = pendingWork.trim().slice(0, MAX_NOTES_LEN);
    const notes = additionalNotes.trim().slice(0, MAX_NOTES_LEN);

    if (!completed) {
      setError('Please enter Work Completed details before submitting.');
      return;
    }

    setSubmitting(true);
    const nowMs = Date.now();
    const dateKey = formatDateKey(new Date(nowMs));
    const reportId = `wr_${employee.uid}_${nowMs}`;

    try {
      await setDoc(doc(db, 'workReports', reportId), {
        uid: employee.uid,
        employeeId: employee.employeeId,
        employeeName: employee.name,
        dateKey,
        simPortCount: simCount,
        customerVisits: visitsCount,
        workCompleted: completed,
        pendingWork: pending,
        additionalNotes: notes,
        syncStatus: 'Synced',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'notifications', `wr_emp_${employee.uid}_${nowMs}`), {
        targetRole: 'employee',
        targetUid: employee.uid,
        employeeId: employee.employeeId,
        type: 'WORK_REPORT_STATUS',
        title: `Work Report Synced (${dateKey})`,
        titleBn: `কাজের রিপোর্ট সিঙ্ক হয়েছে (${dateKey})`,
        message: `SIM/MNP: ${simCount}, Visits: ${visitsCount}. Synced with Distributor Admin.`,
        messageBn: `সিম পোর্ট/MNP: ${simCount}, ভিজিট: ${visitsCount}। অ্যাডমিন অ্যাপে সিঙ্ক হয়েছে।`,
        read: false,
        createdAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'notifications', `wr_adm_${employee.uid}_${nowMs}`), {
        targetRole: 'admin',
        targetUid: 'ADMIN',
        employeeId: employee.employeeId,
        type: 'WORK_REPORT_STATUS',
        title: `Work Report: ${employee.name} (${employee.employeeId})`,
        message: `Date ${dateKey} · SIM/MNP: ${simCount} · Visits: ${visitsCount}.`,
        read: false,
        createdAt: serverTimestamp(),
      });

      setSimPortCount('0');
      setCustomerVisits('0');
      setWorkCompleted('');
      setPendingWork('');
      setAdditionalNotes('');
      setSuccess(t.reportSuccess);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workReports/${reportId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <ClipboardList className="h-6 w-6 text-red-600" />
            <span>{t.workReportTitle}</span>
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">{t.workReportSubtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                {t.simPortCount}
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                required
                value={simPortCount}
                onChange={(e) => setSimPortCount(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-lg font-mono font-bold text-slate-900 focus:border-red-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                {t.customerVisits}
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                required
                value={customerVisits}
                onChange={(e) => setCustomerVisits(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-lg font-mono font-bold text-slate-900 focus:border-red-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {t.workCompleted} *
            </label>
            <textarea
              required
              rows={4}
              maxLength={MAX_WORK_COMPLETED_LEN}
              value={workCompleted}
              onChange={(e) => setWorkCompleted(e.target.value)}
              placeholder={t.workCompletedPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {t.pendingWork}
            </label>
            <textarea
              rows={2}
              maxLength={MAX_NOTES_LEN}
              value={pendingWork}
              onChange={(e) => setPendingWork(e.target.value)}
              placeholder={t.pendingWorkPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {t.additionalNotes}
            </label>
            <textarea
              rows={2}
              maxLength={MAX_NOTES_LEN}
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              placeholder={t.additionalNotesPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {success && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[52px] rounded-2xl bg-red-600 text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-lg shadow-red-600/20 hover:bg-red-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? t.submitting : t.submitReport}</span>
          </button>
        </form>
      </div>

      {/* Submitted Reports History */}
      <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
        <h3 className="text-base font-extrabold text-slate-900">{t.recentReports}</h3>
        {reports.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No reports submitted yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {reports.map((rep) => (
              <div key={rep.id} className="py-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-900">{rep.dateKey}</span>
                  <span className="font-semibold text-emerald-700">{rep.syncStatus}</span>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-700">
                  <span>
                    SIM/MNP: <strong className="font-mono">{rep.simPortCount}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Visits: <strong className="font-mono">{rep.customerVisits}</strong>
                  </span>
                </div>
                <p className="text-sm text-slate-800 leading-snug">{rep.workCompleted}</p>
                {rep.pendingWork && (
                  <p className="text-xs text-slate-500">Pending: {rep.pendingWork}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
