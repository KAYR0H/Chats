import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/15 backdrop-blur-xl px-3.5 py-2 text-xs font-medium text-amber-200 shadow-xl">
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Çevrimdışı Mod — Önbellekteki uygulama kullanılıyor.</span>
    </div>
  );
};
