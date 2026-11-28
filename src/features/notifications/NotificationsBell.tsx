import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, Settings2, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import {
  fetchNotificationPreferences,
  formatNotificationText,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  saveNotificationPreferences,
  subscribeMyNotificationsRealtime,
  type NotificationItem,
  type NotificationPreferences,
} from '../../services/notificationsRepository';

interface NotificationsBellProps {
  userId: string;
}

export function NotificationsBell({ userId }: NotificationsBellProps) {
  const { locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    inAppEnabled: true,
    pushOptIn: false,
  });
  const [showPrefs, setShowPrefs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const [nRes, pRes] = await Promise.all([
        listMyNotifications(25),
        fetchNotificationPreferences(),
      ]);
      if (nRes.ok && nRes.data) setItems(nRes.data);
      if (pRes.ok && pRes.data) setPrefs(pRes.data);
    } catch {
      // ignore transient realtime refresh errors
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    void loadNotifications();
    return subscribeMyNotificationsRealtime(userId, () => {
      void loadNotifications();
    });
  }, [loadNotifications, userId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  const unreadCount = items.filter((n) => !n.readAt).length;

  const handleMarkRead = async (id: string) => {
    setError(null);
    const snapshot = items;
    const nowIso = new Date().toISOString();
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? nowIso } : n)));
    const res = await markNotificationRead(id);
    if (!res.ok) {
      setItems(snapshot);
      setError(res.error ?? 'Could not mark notification as read.');
    }
  };

  const handleMarkAllRead = async () => {
    setError(null);
    const snapshot = items;
    const nowIso = new Date().toISOString();
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? nowIso })));
    const res = await markAllNotificationsRead();
    if (!res.ok) {
      setItems(snapshot);
      setError(res.error ?? 'Could not mark all notifications as read.');
    }
  };

  const handleTogglePref = async (field: 'inAppEnabled' | 'pushOptIn') => {
    setError(null);
    const previous = prefs;
    const next: NotificationPreferences = {
      ...prefs,
      [field]: !prefs[field],
    };
    setPrefs(next);
    const res = await saveNotificationPreferences(next);
    if (!res.ok) {
      setPrefs(previous);
      setError(res.error ?? 'Could not update notification preferences.');
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={locale === 'bn' ? 'বিজ্ঞপ্তি দেখুন' : 'View notifications'}
        className="relative inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-medium bg-surface border border-line rounded-lg hover:border-burgundy text-ink cursor-pointer"
      >
        <Bell className="w-3.5 h-3.5 text-burgundy shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">{locale === 'bn' ? 'নোটিফিকেশন' : 'Alerts'}</span>
        {unreadCount > 0 && (
          <span className="font-mono font-semibold text-burgundy tabular-nums-data">
            ({unreadCount})
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[92vw] bg-surface border border-line rounded-xl shadow-xl z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-line bg-canvas flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink">
              {locale === 'bn' ? 'সিস্টেম বিজ্ঞপ্তি (NOTIFY-01)' : 'Notifications (NOTIFY-01)'}
            </span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-burgundy hover:underline cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{locale === 'bn' ? 'সব পঠিত' : 'Mark all read'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowPrefs((p) => !p)}
                aria-label="Notification preferences"
                className="p-1 rounded hover:bg-parchment-card text-muted hover:text-ink cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="p-1 rounded hover:bg-parchment-card text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="px-4 py-2 bg-rose-card border-b border-line text-[11px] text-burgundy font-medium">
              {error}
            </div>
          )}

          {showPrefs && (
            <div className="px-4 py-3 border-b border-line bg-parchment-card/50 space-y-2 text-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>{locale === 'bn' ? 'ইন-অ্যাপ বিজ্ঞপ্তি চালু' : 'In-App Notifications'}</span>
                <input
                  type="checkbox"
                  checked={prefs.inAppEnabled}
                  onChange={() => void handleTogglePref('inAppEnabled')}
                  className="accent-[#74283F]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer text-muted">
                <span>{locale === 'bn' ? 'ব্রাউজার পুশ অনুমতি (ঐচ্ছিক)' : 'Optional Push Opt-In'}</span>
                <input
                  type="checkbox"
                  checked={prefs.pushOptIn}
                  onChange={() => void handleTogglePref('pushOptIn')}
                  className="accent-[#74283F]"
                />
              </label>
            </div>
          )}

          <div className="max-h-80 overflow-y-auto divide-y divide-line">
            {items.length === 0 ? (
              <div className="p-5 text-center text-xs text-muted">
                {locale === 'bn'
                  ? 'এখনো কোনো বিজ্ঞপ্তি নেই।'
                  : 'No notifications yet.'}
              </div>
            ) : (
              items.map((item) => {
                const formatted = formatNotificationText(item, locale);
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 text-xs flex items-start justify-between gap-3 ${
                      item.readAt ? 'bg-surface' : 'bg-parchment-card/60'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="font-semibold text-ink">{formatted.title}</div>
                      <div className="text-muted">{formatted.subtitle}</div>
                      <div className="text-[11px] font-mono text-muted tabular-nums-data">
                        {new Date(item.createdAt).toLocaleString()}
                      </div>
                    </div>
                    {!item.readAt && (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(item.id)}
                        aria-label="Mark as read"
                        className="p-1.5 rounded-lg border border-line bg-surface hover:border-burgundy text-burgundy cursor-pointer shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
