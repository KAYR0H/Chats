import React from 'react';
import { Settings, Info, Check, HelpCircle } from 'lucide-react';
import { PrintSettings } from '../types';

interface SettingsPanelProps {
  settings: PrintSettings;
  onUpdateSettings: (settings: PrintSettings) => void;
  isOpen: boolean;
  onToggle: () => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  onUpdateSettings,
  isOpen,
  onToggle,
}) => {
  return (
    <div className="w-full min-w-0 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden transition-all">
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-800/40 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Settings className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-200 truncate">
            Yazıcı ve Sıralama Ayarları (Canon G3030)
          </span>
        </div>
        <span className="text-[11px] text-blue-400 font-medium shrink-0 whitespace-nowrap">
          {isOpen ? 'Gizle' : 'Özelleştir'}
        </span>
      </button>

      {isOpen && (
        <div className="p-3.5 sm:p-4 border-t border-slate-800/80 bg-slate-950/40 space-y-3 text-xs text-slate-300">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Reverse Odd */}
            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="font-semibold text-slate-200 cursor-pointer">
                  Tek Sayfaları Ters Sırala
                </label>
                <input
                  type="checkbox"
                  checked={settings.reverseOdd}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, reverseOdd: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 bg-slate-800 border-slate-700 cursor-pointer shrink-0"
                />
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed font-mono">
                {settings.reverseOdd
                  ? 'Aktif: 21 → 19 → 17 ... 1 (Canon G3030 için önerilen)'
                  : 'Düz: 1 → 3 → 5 ... 21'}
              </p>
            </div>

            {/* Reverse Even */}
            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="font-semibold text-slate-200 cursor-pointer">
                  Çift Sayfaları Ters Sırala
                </label>
                <input
                  type="checkbox"
                  checked={settings.reverseEven}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, reverseEven: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 bg-slate-800 border-slate-700 cursor-pointer shrink-0"
                />
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed font-mono">
                {settings.reverseEven
                  ? 'Aktif: 22 → 20 → 18 ... 2 (Canon G3030 için önerilen)'
                  : 'Düz: 2 → 4 → 6 ... 22'}
              </p>
            </div>
          </div>

          {/* Odd Total Blank Page */}
          <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <label className="font-semibold text-slate-200 cursor-pointer">
                  Tek Sayıda Toplam Sayfa İçin Boş Sayfa Ekle
                </label>
                <div className="text-[11px] text-slate-400">
                  Örn. 7 veya 21 sayfalık belgelerde çift sayfaların sonuna 1 boş sayfa ekleyerek deste senkronunu korur.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.addBlankIfOdd}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, addBlankIfOdd: e.target.checked })
                }
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 bg-slate-800 border-slate-700 cursor-pointer shrink-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
