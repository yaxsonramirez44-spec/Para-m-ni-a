import { useState } from 'react';
import { ChevronDown, ChevronUp, Compass, Gift, MailOpen, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { ScenePhase, canTriggerGiftOpen, getPhaseHintText } from '../scene/cinematics';

interface ControlDockProps {
  phase: ScenePhase;
  letterUnlocked: boolean;
  muted: boolean;
  onOpenGift: () => void;
  onOpenLetter: () => void;
  onResetCamera: () => void;
  onReplay: () => void;
  onToggleMute: () => void;
}

export function ControlDock({
  phase,
  letterUnlocked,
  muted,
  onOpenGift,
  onOpenLetter,
  onResetCamera,
  onReplay,
  onToggleMute,
}: ControlDockProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (phase === 'waiting') return null;

  const hintText = getPhaseHintText(phase, letterUnlocked);
  const showOpenGift = canTriggerGiftOpen(phase) && !letterUnlocked;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center px-3">
      {/* Collapse/Expand toggle attached cleanly above dock */}
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        aria-expanded={!collapsed}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-[#e7c6b8] bg-[#fffbf7]/95 px-3 py-1 text-[11px] font-semibold text-[#881337] shadow-sm transition-colors hover:bg-rose-50 cursor-pointer whitespace-nowrap"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" />
            <span>Controles</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" />
            <span>Ocultar</span>
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto flex max-w-[94vw] flex-col items-center gap-2 rounded-2xl border border-[#e7c6b8] bg-[#fffbf7]/95 px-4 py-2.5 shadow-[0_14px_36px_rgba(136,19,55,0.16)] sm:flex-row sm:gap-3">
          {hintText && (
            <p className="text-center text-xs font-medium text-[#6b2135] sm:text-left">
              {hintText}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-1.5 shrink-0">
            {showOpenGift && (
              <button
                type="button"
                onClick={onOpenGift}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#be123c] to-[#9f1239] px-3.5 py-2 text-xs font-semibold text-[#fffbf7] shadow-sm transition-transform duration-150 hover:brightness-110 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Gift className="h-3.5 w-3.5" />
                <span>Abrir Regalo</span>
              </button>
            )}

            {letterUnlocked && (
              <button
                type="button"
                onClick={onOpenLetter}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#be123c] to-[#9f1239] px-3.5 py-2 text-xs font-semibold text-[#fffbf7] shadow-sm transition-transform duration-150 hover:brightness-110 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0"
              >
                <MailOpen className="h-3.5 w-3.5" />
                <span>Leer Carta</span>
              </button>
            )}

            <button
              type="button"
              onClick={onResetCamera}
              aria-label="Centrar vista"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e7c6b8] bg-white/80 px-3 py-2 text-xs font-semibold text-[#881337] transition-colors hover:bg-rose-50 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Compass className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Centrar Vista</span>
            </button>

            <button
              type="button"
              onClick={onReplay}
              aria-label="Repetir animación"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e7c6b8] bg-white/80 px-3 py-2 text-xs font-semibold text-[#881337] transition-colors hover:bg-rose-50 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Repetir</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Activar música' : 'Silenciar música'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#e7c6b8] bg-white/80 text-[#881337] transition-colors hover:bg-rose-50 active:scale-[0.97] cursor-pointer shrink-0"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
