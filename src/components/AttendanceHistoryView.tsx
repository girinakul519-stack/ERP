import React, { useState } from 'react';
import { Calendar, Clock, MapPin, X } from 'lucide-react';
import { formatDateKey, formatWorkingHours } from '../lib/geo';
import { AttendanceRecord, Lang } from '../types/rpboy';
import { translations } from '../i18n/translations';

interface AttendanceHistoryViewProps {
  records: AttendanceRecord[];
  lang: Lang;
}

export const AttendanceHistoryView: React.FC<AttendanceHistoryViewProps> = ({
  records,
  lang,
}) => {
  const t = translations[lang];
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; label: string } | null>(null);
  const todayKey = formatDateKey();
  const todayRecord = records.find((r) => r.dateKey === todayKey) || null;

  return (
    <div className="space-y-6">
      {/* Today's Highlight */}
      <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Calendar className="h-5 w-5 text-red-600" />
            <span>{t.todayAttendance}</span>
          </h2>
          <span className="font-mono text-xs text-slate-500">{todayKey}</span>
        </div>

        {todayRecord ? (
          <div className="mt-4 grid sm:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-xs text-slate-500 block">{t.dutyStartTime}</span>
              <span className="font-mono font-bold text-slate-900">
                {new Date(todayRecord.startTimeMs).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">{t.dutyEndTime}</span>
              <span className="font-mono font-bold text-slate-900">
                {todayRecord.endTimeMs
                  ? new Date(todayRecord.endTimeMs).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : t.dutyOn}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">{t.workingHours}</span>
              <span className="font-mono font-bold text-slate-900">
                {todayRecord.endTimeMs
                  ? formatWorkingHours(todayRecord.workingMinutes)
                  : formatWorkingHours((Date.now() - todayRecord.startTimeMs) / 60000)}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Status</span>
              <span className="font-semibold text-red-600">{todayRecord.status}</span>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-500">{t.notStartedYet}</p>
        )}
      </div>

      {/* Full Attendance List */}
      <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
        <h3 className="text-base font-extrabold text-slate-900">{t.attendanceHistoryTitle}</h3>

        {records.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">{t.noAttendanceYet}</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {records.map((rec) => (
              <div key={rec.id} className="py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-mono font-bold text-slate-900">{rec.dateKey}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span
                      className={`text-xs font-semibold ${
                        rec.status === 'On Duty' ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {rec.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-slate-700">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {rec.endTimeMs
                        ? formatWorkingHours(rec.workingMinutes)
                        : formatWorkingHours((Date.now() - rec.startTimeMs) / 60000)}
                    </span>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewPhoto({
                          url: rec.startSelfieUrl,
                          label: `${rec.dateKey} · ${t.startSelfie}`,
                        })
                      }
                      className="h-14 w-14 rounded-xl overflow-hidden bg-slate-200 shrink-0 border border-slate-200"
                    >
                      <img
                        src={rec.startSelfieUrl}
                        alt={t.startSelfie}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                    <div className="min-w-0">
                      <span className="text-slate-500 block">{t.startSelfie}</span>
                      <span className="font-mono font-semibold text-slate-900 block">
                        {new Date(rec.startTimeMs).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="text-slate-600 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="h-3 w-3 shrink-0 text-red-600" />
                        <span className="truncate">{rec.startAddress}</span>
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 flex items-center gap-3">
                    {rec.endSelfieUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewPhoto({
                            url: rec.endSelfieUrl!,
                            label: `${rec.dateKey} · ${t.endSelfie}`,
                          })
                        }
                        className="h-14 w-14 rounded-xl overflow-hidden bg-slate-200 shrink-0 border border-slate-200"
                      >
                        <img
                          src={rec.endSelfieUrl}
                          alt={t.endSelfie}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="h-14 w-14 rounded-xl bg-slate-200/70 shrink-0 flex items-center justify-center text-[10px] text-slate-500 text-center px-1">
                        Active
                      </div>
                    )}
                    <div className="min-w-0">
                      <span className="text-slate-500 block">{t.endSelfie}</span>
                      <span className="font-mono font-semibold text-slate-900 block">
                        {rec.endTimeMs
                          ? new Date(rec.endTimeMs).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </span>
                      <span className="text-slate-600 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                        <span className="truncate">{rec.endAddress || 'Duty in progress'}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Selfie Lightbox */}
      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <span className="text-sm font-bold text-slate-900">{previewPhoto.label}</span>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewPhoto.url}
              alt={previewPhoto.label}
              referrerPolicy="no-referrer"
              className="w-full aspect-[3/4] object-cover"
            />
          </div>
        </div>
      )}
    </div>
  );
};
