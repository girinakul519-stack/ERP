import React from 'react';
import { BellRing, Globe, Lock, LogOut, MapPin, Phone, ShieldCheck, User } from 'lucide-react';
import { EmployeeProfile, Lang } from '../types/rpboy';
import { translations } from '../i18n/translations';

interface ProfileViewProps {
  employee: EmployeeProfile;
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onLogout: () => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  employee,
  lang,
  onChangeLang,
  onLogout,
}) => {
  const t = translations[lang];

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-5 sm:p-7 shadow-sm space-y-6">
        <div className="flex items-center gap-4">
          <div className="h-20 w-20 rounded-2xl overflow-hidden bg-red-50 border border-slate-200 shrink-0 flex items-center justify-center">
            {employee.profilePhotoUrl ? (
              <img
                src={employee.profilePhotoUrl}
                alt={employee.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-9 w-9 text-red-600" />
            )}
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">{employee.name}</h2>
            <p className="font-mono text-sm font-bold text-red-600 mt-0.5">{employee.employeeId}</p>
            <p className="text-xs text-slate-500 mt-1">
              {t.accountStatus}: <strong className="text-emerald-700">{employee.accountStatus}</strong>
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600 flex items-start gap-2.5">
          <Lock className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
          <span>{t.profileLockedNote}</span>
        </div>

        <div className="divide-y divide-slate-100 text-sm">
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-slate-500 flex items-center gap-2">
              <User className="h-4 w-4 text-slate-400" />
              <span>Employee Name</span>
            </span>
            <span className="font-semibold text-slate-900">{employee.name}</span>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-slate-500 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-slate-400" />
              <span>{t.employeeId}</span>
            </span>
            <span className="font-mono font-bold text-slate-900">{employee.employeeId}</span>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-slate-500 flex items-center gap-2">
              <Phone className="h-4 w-4 text-slate-400" />
              <span>{t.mobileNumber}</span>
            </span>
            <span className="font-mono font-semibold text-slate-900">{employee.mobile}</span>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-slate-500 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-slate-400" />
              <span>{t.assignedArea}</span>
            </span>
            <span className="font-semibold text-slate-900 text-right">{employee.assignedArea}</span>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <span className="text-slate-500">{t.routeColorLabel}</span>
            <span className="flex items-center gap-2 font-mono text-xs font-semibold text-slate-900">
              <span
                className="h-4 w-4 rounded-full border border-slate-200 inline-block"
                style={{ backgroundColor: employee.routeColor }}
              />
              {employee.routeColor}
            </span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 space-y-5">
        <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Globe className="h-5 w-5 text-red-600" />
            <span>{t.languagePreference}</span>
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`min-h-[48px] rounded-xl border text-sm font-bold transition-colors ${
                lang === 'en'
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('bn')}
              className={`min-h-[48px] rounded-xl border text-sm font-bold transition-colors ${
                lang === 'bn'
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              বাংলা (Bengali)
            </button>
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <BellRing className="h-4 w-4 text-red-600" />
            <span>{t.androidLimitationsTitle}</span>
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">{t.androidLimitationsBody}</p>
        </div>

        <button
          type="button"
          onClick={() => void onLogout()}
          className="w-full min-h-[52px] rounded-2xl bg-slate-900 text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          <span>{t.logout}</span>
        </button>
      </div>
    </div>
  );
};
