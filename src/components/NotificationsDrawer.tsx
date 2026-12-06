import React from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { Bell, Check, Megaphone, ShieldAlert, Timer, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { AppNotification, Lang } from '../types/rpboy';
import { translations } from '../i18n/translations';

interface NotificationsDrawerProps {
  open: boolean;
  notifications: AppNotification[];
  lang: Lang;
  onClose: () => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  notifications,
  lang,
  onClose,
}) => {
  const t = translations[lang];
  if (!open) return null;

  const markRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const renderIcon = (type: AppNotification['type']) => {
    switch (type) {
      case 'LONG_STAY_ALARM':
        return <ShieldAlert className="h-4 w-4 text-red-600" />;
      case 'ADMIN_ANNOUNCEMENT':
        return <Megaphone className="h-4 w-4 text-slate-700" />;
      case 'DUTY_REMINDER':
        return <Timer className="h-4 w-4 text-amber-600" />;
      default:
        return <Bell className="h-4 w-4 text-red-600" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Bell className="h-5 w-5 text-red-600" />
            <span>{t.notifications}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-4">
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-12">No notifications yet.</p>
          ) : (
            notifications.map((n) => {
              const title = lang === 'bn' && n.titleBn ? n.titleBn : n.title;
              const message = lang === 'bn' && n.messageBn ? n.messageBn : n.message;
              return (
                <div
                  key={n.id}
                  className={`py-3.5 px-2 rounded-xl transition-colors ${
                    n.read ? 'bg-white' : 'bg-red-50/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5 shrink-0">{renderIcon(n.type)}</div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">{title}</p>
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{message}</p>
                        {n.createdAtMs && (
                          <span className="text-[11px] font-mono text-slate-400 mt-1 block">
                            {new Date(n.createdAtMs).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => void markRead(n.id)}
                        title="Mark as read"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-red-600"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
