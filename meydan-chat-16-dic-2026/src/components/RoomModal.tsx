import { Check, Hash, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  DEFAULT_ROOM_ID,
  MAX_ROOM_DESC_LENGTH,
  MAX_ROOM_NAME_LENGTH,
} from '../types/chat';
import type { ChatRoom } from '../types/chat';

interface RoomModalProps {
  isOpen: boolean;
  editingRoom: ChatRoom | null;
  clientId: string;
  onClose: () => void;
  onCreateRoom: (payload: {
    name: string;
    description: string;
    accentColor: string;
  }) => Promise<void>;
  onUpdateRoom: (payload: {
    roomId: string;
    name: string;
    description: string;
  }) => Promise<void>;
  onDeleteRoom: (roomId: string) => Promise<void>;
}

const ROOM_SWATCHES = [
  '#00A884',
  '#0EA5E9',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#EF4444',
];

export function RoomModal({
  isOpen,
  editingRoom,
  clientId,
  onClose,
  onCreateRoom,
  onUpdateRoom,
  onDeleteRoom,
}: RoomModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [accentColor, setAccentColor] = useState(ROOM_SWATCHES[0]);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingRoom) {
      setName(editingRoom.name);
      setDescription(editingRoom.description);
      setAccentColor(editingRoom.accentColor || ROOM_SWATCHES[0]);
    } else {
      setName('');
      setDescription('');
      setAccentColor(ROOM_SWATCHES[0]);
    }
    setConfirmDelete(false);
    setError(null);
  }, [isOpen, editingRoom]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isDefaultRoom = editingRoom?.id === DEFAULT_ROOM_ID;
  const canEdit = !editingRoom || (!isDefaultRoom && editingRoom.createdBy === clientId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Oda adı boş bırakılamaz.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (editingRoom) {
        await onUpdateRoom({
          roomId: editingRoom.id,
          name: trimmed,
          description: description.trim(),
        });
      } else {
        await onCreateRoom({
          name: trimmed,
          description: description.trim(),
          accentColor,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingRoom || isDefaultRoom) return;
    setSaving(true);
    setError(null);
    try {
      await onDeleteRoom(editingRoom.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Oda silinemedi.');
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingRoom ? 'Oda Yönetimi' : 'Yeni Sohbet Odası Oluştur'}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl glass-panel border border-[var(--border-strong)] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white"
              style={{ backgroundColor: editingRoom ? editingRoom.accentColor : accentColor }}
            >
              <Hash className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-[var(--text-primary)]">
                {editingRoom ? 'Oda Bilgileri ve Yönetimi' : 'Yeni Oda Oluştur'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {editingRoom
                  ? isDefaultRoom
                    ? 'Kalıcı genel sohbet odası'
                    : canEdit
                      ? 'Odanızı düzenleyebilir veya silebilirsiniz'
                      : 'Bu odayı oluşturan kullanıcı yönetebilir'
                  : 'Herkese açık yeni bir sohbet kanalı açın'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-500 dark:text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Oda Adı
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={MAX_ROOM_NAME_LENGTH}
              disabled={!canEdit || saving}
              placeholder="Örn. Yazılım Paylaşım, Oyun Odası, Proje Ekibi..."
              className="w-full h-10 px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] disabled:opacity-60"
              autoFocus={!editingRoom}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Açıklama (isteğe bağlı)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={MAX_ROOM_DESC_LENGTH}
              disabled={!canEdit || saving}
              placeholder="Bu odada neler paylaşılıyor?"
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] resize-none disabled:opacity-60"
            />
          </div>

          {!editingRoom && (
            <div>
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
                Oda Simge Rengi
              </span>
              <div className="flex items-center gap-2">
                {ROOM_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setAccentColor(swatch)}
                    aria-label={`Renk ${swatch}`}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform ${
                      accentColor === swatch ? 'scale-110 ring-2 ring-offset-2 ring-offset-[var(--bg-panel)] ring-[var(--text-primary)]' : ''
                    }`}
                    style={{ backgroundColor: swatch }}
                  >
                    {accentColor === swatch && <Check className="w-4 h-4 text-white" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {editingRoom && canEdit && !isDefaultRoom && (
            <div className="pt-2 border-t border-[var(--border-subtle)]">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="text-xs font-medium text-rose-500 hover:underline flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Bu odayı ve içindeki tüm mesajları sil
                </button>
              ) : (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-rose-500 dark:text-rose-200">
                    Oda kalıcı olarak silinsin mi?
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      disabled={saving}
                      className="px-2.5 py-1 rounded-lg text-xs hover:bg-black/10"
                    >
                      Vazgeç
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      disabled={saving}
                      className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                    >
                      {saving ? 'Siliniyor...' : 'Evet, Sil'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              {canEdit ? 'İptal' : 'Kapat'}
            </button>
            {canEdit && (
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                {saving
                  ? 'Kaydediliyor...'
                  : editingRoom
                    ? 'Değişiklikleri Kaydet'
                    : 'Odayı Oluştur'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
