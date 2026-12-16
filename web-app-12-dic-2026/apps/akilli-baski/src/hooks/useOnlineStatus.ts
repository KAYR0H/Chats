import { useEffect, useRef, useState } from 'react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justCameOnline, setJustCameOnline] = useState(false);
  const [offlineReadyToast, setOfflineReadyToast] = useState(false);

  const wasOfflineRef = useRef<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const reconnectTimerRef = useRef<number | null>(null);
  const readyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setJustCameOnline(true);
        if (reconnectTimerRef.current) {
          window.clearTimeout(reconnectTimerRef.current);
        }
        reconnectTimerRef.current = window.setTimeout(() => {
          setJustCameOnline(false);
        }, 4200);
      }
    };

    const handleOffline = () => {
      wasOfflineRef.current = true;
      setIsOnline(false);
      setJustCameOnline(false);
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };

    const handleOfflineReady = () => {
      setOfflineReadyToast(true);
      if (readyTimerRef.current) {
        window.clearTimeout(readyTimerRef.current);
      }
      readyTimerRef.current = window.setTimeout(() => {
        setOfflineReadyToast(false);
      }, 4000);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('baskimatik-offline-ready', handleOfflineReady);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('baskimatik-offline-ready', handleOfflineReady);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (readyTimerRef.current) window.clearTimeout(readyTimerRef.current);
    };
  }, []);

  return {
    isOnline,
    justCameOnline,
    offlineReadyToast,
    dismissOnlineToast: () => setJustCameOnline(false),
    dismissOfflineReadyToast: () => setOfflineReadyToast(false),
  };
}
