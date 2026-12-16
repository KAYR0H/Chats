import { Check, Monitor, Moon, Palette, Sun, X } from 'lucide-react';
import { useEffect } from 'react';
import type { AccentTheme, ThemeMode, ThemePreferences, WallpaperStyle } from '../types/chat';

interface ThemeModalProps {
  isOpen: boolean;
  onClose: () => void;
  preferences: ThemePreferences;
  onChange: (next: ThemePreferences) => void;
}

const MODE_OPTIONS: { id: ThemeMode; label: string; icon: typeof Moon }[] = [
  { id: 'dark', label: 'Koyu', icon: Moon },
  { id: 'light', label: 'Açık', icon: Sun },
  { id: 'system', label: 'Sistem', icon: Monitor },
];

const ACCENT_OPTIONS: { id: AccentTheme; label: string; swatch: string }[] = [
  { id: 'emerald', label: 'Zümrüt', swatch: '#00A884' },
  { id: 'ocean', label: 'Okyanus', swatch: '#0284C7' },
  { id: 'violet', label: 'Mor', swatch: '#7C3AED' },
  { id: 'amber', label: 'Kehribar', swatch: '#D97706' },
];

const WALLPAPER_OPTIONS: { id: WallpaperStyle; label: string; description: string }[] = [
  { id: 'aurora', label: 'Aurora Cam', description: 'Yumuşak cam ışık' },
  { id: 'doodle', label: 'WhatsApp Deseni', description: 'Klasik sohbet dokusu' },
  { id: 'dots', label: 'Nokta Izgara', description: 'Minimal noktalı zemin' },
  { id: 'solid', label: 'Düz Zemin', description: 'Sade tek renk' },
];

export function ThemeModal({ isOpen, onClose, preferences, onChange }: ThemeModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="theme-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl glass-panel border border-[var(--border-strong)] shadow-2xl overflow-hidden text-[var(--text-primary)]"
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Palette className="w-5 h-5 text-[var(--accent)]" />
            <h2
              id="theme-modal-title"
              className="font-[family-name:var(--font-display)] text-base font-semibold"
            >
              Tema ve Görünüm Ayarları
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Theme Mode */}
          <section>
            <h3 className="text-xs font-medium text-[var(--text-muted)] mb-2.5">Tema Modu</h3>
            <div className="grid grid-cols-3 gap-2">
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = preferences.mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ ...preferences, mode: opt.id })}
                    className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Accent Color */}
          <section>
            <h3 className="text-xs font-medium text-[var(--text-muted)] mb-2.5">Vurgu ve Balon Rengi</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ACCENT_OPTIONS.map((opt) => {
                const active = preferences.accent === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ ...preferences, accent: opt.id })}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--bg-elevated)] border-[var(--accent)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: opt.swatch }}
                    >
                      {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Wallpaper Pattern */}
          <section>
            <h3 className="text-xs font-medium text-[var(--text-muted)] mb-2.5">Sohbet Arka Planı</h3>
            <div className="grid grid-cols-2 gap-2">
              {WALLPAPER_OPTIONS.map((opt) => {
                const active = preferences.wallpaper === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ ...preferences, wallpaper: opt.id })}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div
                      className={`h-10 w-full rounded-lg border border-[var(--border-subtle)] mb-2 wallpaper-${opt.id}`}
                    />
                    <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {opt.label}
                    </p>
                    <p className="text-[10.5px] text-[var(--text-muted)] truncate">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] text-xs font-semibold transition-colors"
          >
            Tamam
          </button>
        </div>
      </div>
    </div>
  );
}
