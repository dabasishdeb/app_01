import { useCallback, useEffect, useState } from 'react';

export interface OnlineStatusState {
  isOnline: boolean;
  isChecking: boolean;
  lastVerifiedAt: string | null;
  verifyNow: () => Promise<boolean>;
}

export function useOnlineStatus(): OnlineStatusState {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [lastVerifiedAt, setLastVerifiedAt] = useState<string | null>(() =>
    typeof navigator !== 'undefined' && navigator.onLine ? new Date().toISOString() : null,
  );

  const verifyNow = useCallback(async (): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      return false;
    }
    setIsChecking(true);
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${window.location.origin}/?online_check=${Date.now()}`, {
        method: 'HEAD',
        cache: 'no-store',
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      const ok = res.ok || res.status < 500;
      setIsOnline(ok);
      if (ok) {
        setLastVerifiedAt(new Date().toISOString());
      }
      return ok;
    } catch {
      const browserOnline = typeof navigator !== 'undefined' ? navigator.onLine : false;
      setIsOnline(browserOnline);
      return browserOnline;
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setLastVerifiedAt(new Date().toISOString());
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return { isOnline, isChecking, lastVerifiedAt, verifyNow };
}
