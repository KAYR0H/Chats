import { Forward, Hash, Send, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ChatMessage, ChatRoom } from '../types/chat';

interface ForwardModalProps {
  message: ChatMessage | null;
  rooms: ChatRoom[];
  currentRoomId: string;
  onClose: () => void;
  onForwardToRoom: (targetRoomId: string, message: ChatMessage) => Promise<void>;
}

export function ForwardModal({
  message,
  rooms,
  currentRoomId,
  onClose,
  onForwardToRoom,
}: ForwardModalProps) {
  const [sendingRoomId, setSendingRoomId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!message) return;
    setError(null);
    setSendingRoomId(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [message, onClose]);

  if (!message) return null;

  const handleSelectRoom = async (roomId: string) => {
    setSendingRoomId(roomId);
    setError(null);
    try {
      await onForwardToRoom(roomId, message);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mesaj iletilemedi.');
      setSendingRoomId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mesajı Başka Odaya İlet"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl glass-panel border border-[var(--border-strong)] shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Forward className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-[family-name:var(--font-display)] text-sm font-semibold text-[var(--text-primary)]">
              Mesajı İlet
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
            <p className="font-semibold text-[var(--text-primary)] mb-0.5 truncate">
              {message.senderName}
            </p>
            <p className="line-clamp-2">
              {message.text || (message.attachment ? `📎 ${message.attachment.fileName}` : '')}
            </p>
          </div>

          {error && (
            <p className="text-xs text-rose-500">{error}</p>
          )}

          <div className="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar">
            {rooms.map((room) => {
              const isCurrent = room.id === currentRoomId;
              const isSending = sendingRoomId === room.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  disabled={sendingRoomId !== null}
                  onClick={() => void handleSelectRoom(room.id)}
                  className="w-full p-2.5 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-left transition-colors disabled:opacity-50"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: room.accentColor || '#00A884' }}
                    >
                      <Hash className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {room.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {isCurrent ? 'Şu anki oda' : room.description}
                      </p>
                    </div>
                  </div>
                  <Send className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
