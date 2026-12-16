import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Wifi, WifiOff, CheckCircle2, Sparkles, HardDrive } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const ConnectivityToast: React.FC = () => {
  const {
    isOnline,
    justCameOnline,
    offlineReadyToast,
    dismissOnlineToast,
    dismissOfflineReadyToast,
  } = useOnlineStatus();

  return (
    <div className="fixed bottom-3 left-3 right-3 z-50 flex flex-col items-center gap-2 pointer-events-none">
      <AnimatePresence mode="popLayout">
        {/* Back Online Celebration Animation */}
        {isOnline && justCameOnline && (
          <motion.div
            key="back-online"
            initial={{ opacity: 0, y: 28, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 420, damping: 26 }}
            onClick={dismissOnlineToast}
            className="pointer-events-auto cursor-pointer relative overflow-hidden flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900/95 backdrop-blur-md border border-emerald-500/45 shadow-2xl shadow-emerald-950/60 max-w-sm w-full"
          >
            {/* Subtle sliding shimmer sweep */}
            <motion.div
              initial={{ x: '-120%' }}
              animate={{ x: '220%' }}
              transition={{ duration: 1.4, ease: 'easeInOut' }}
              className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-emerald-400/15 to-transparent skew-x-12 pointer-events-none"
            />

            {/* Animated pulsing Wifi signal rings */}
            <div className="relative w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <motion.span
                initial={{ scale: 0.7, opacity: 0.8 }}
                animate={{ scale: 1.65, opacity: 0 }}
                transition={{ duration: 1.3, repeat: 2, ease: 'easeOut' }}
                className="absolute inset-0 rounded-xl border border-emerald-400/60"
              />
              <motion.div
                initial={{ rotate: -20, scale: 0.6 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 500, damping: 18, delay: 0.08 }}
              >
                <Wifi className="w-5 h-5 text-emerald-400" />
              </motion.div>
            </div>

            <div className="min-w-0 flex-1 pr-1">
              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-300">
                <span>Çevrimiçi Oldunuz</span>
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.15, type: 'spring', stiffness: 500 }}
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                </motion.span>
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                İnternet bağlantısı yeniden kuruldu.
              </p>
            </div>

            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          </motion.div>
        )}

        {/* Offline Mode Floating Pill */}
        {!isOnline && (
          <motion.div
            key="offline-pill"
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-900/95 backdrop-blur-md border border-amber-500/40 shadow-xl text-xs"
          >
            <div className="relative flex items-center justify-center w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 shrink-0">
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div>
              <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                <span>Çevrimdışı Mod</span>
              </div>
              <div className="text-[11px] text-slate-400">
                İnternet olmadan tüm PDF işlemleri aktif
              </div>
            </div>
          </motion.div>
        )}

        {/* Offline Ready Cache Notification */}
        {isOnline && !justCameOnline && offlineReadyToast && (
          <motion.div
            key="offline-ready"
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            onClick={dismissOfflineReadyToast}
            className="pointer-events-auto cursor-pointer flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-900/95 backdrop-blur-md border border-blue-500/35 shadow-xl text-xs"
          >
            <div className="w-7 h-7 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0">
              <HardDrive className="w-3.5 h-3.5 text-blue-400" />
            </div>
            <div>
              <div className="font-semibold text-blue-300">Çevrimdışı Kullanıma Hazır</div>
              <div className="text-[11px] text-slate-400">
                Uygulama artık internet olmadan da çalışır
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
