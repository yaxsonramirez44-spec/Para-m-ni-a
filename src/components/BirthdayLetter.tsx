import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { RotateCcw, X } from 'lucide-react';
import { LETTER_CONTENT } from '../scene/cinematics';

interface BirthdayLetterProps {
  open: boolean;
  onClose: () => void;
  onReplayChime?: () => void;
}

interface PetalSpec {
  id: number;
  left: string;
  delay: string;
  size: number;
}

const PETAL_SPECS: PetalSpec[] = [
  { id: 1, left: '10%', delay: '0.2s', size: 14 },
  { id: 2, left: '26%', delay: '1.1s', size: 11 },
  { id: 3, left: '52%', delay: '0.6s', size: 13 },
  { id: 4, left: '74%', delay: '1.6s', size: 12 },
  { id: 5, left: '88%', delay: '0.4s', size: 15 },
];

function BotanicalCorner({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 80 80"
      fill="none"
    >
      <path
        d="M6 74 C6 36, 36 6, 74 6"
        stroke="#c89b5e"
        strokeWidth="1.25"
        strokeOpacity="0.65"
      />
      <path
        d="M14 58 C18 36, 36 18, 58 14"
        stroke="#e11d48"
        strokeWidth="0.9"
        strokeOpacity="0.35"
      />
      {/* Delicate leaf buds */}
      <path
        d="M18 32 C12 28, 12 20, 20 20 C24 26, 22 30, 18 32 Z"
        fill="#d4a359"
        fillOpacity="0.32"
      />
      <path
        d="M32 18 C28 12, 20 12, 20 20 C26 24, 30 22, 32 18 Z"
        fill="#fb7185"
        fillOpacity="0.28"
      />
      <circle cx="14" cy="14" r="2.2" fill="#c89b5e" fillOpacity="0.55" />
    </svg>
  );
}

export function BirthdayLetter({ open, onClose, onReplayChime }: BirthdayLetterProps) {
  const [stage, setStage] = useState<'envelope' | 'reading'>('envelope');
  const [revealKey, setRevealKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStage('envelope');
    const timer = window.setTimeout(() => {
      setStage('reading');
    }, 620);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleReplay = () => {
    setRevealKey((k) => k + 1);
    onReplayChime?.();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="letter-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="birthday-letter-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-[#240a12]/55"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          {/* Ambient envelope seal flash before unfolding */}
          <AnimatePresence mode="wait">
            {stage === 'envelope' ? (
              <motion.div
                key="envelope-unfold"
                initial={{ opacity: 0, scale: 0.84, y: 24 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 1.06, y: -12 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="relative flex flex-col items-center justify-center"
              >
                <div className="relative h-44 w-68 sm:h-52 sm:w-80 rounded-2xl border border-[#e7c6b8] bg-[#fff8f1] shadow-[0_24px_60px_rgba(0,0,0,0.35)] overflow-hidden">
                  {/* Envelope flap animating open */}
                  <motion.div
                    initial={{ rotateX: 0 }}
                    animate={{ rotateX: 165 }}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                    style={{ transformOrigin: 'top center', transformStyle: 'preserve-3d' }}
                    className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#ffe4e6] to-[#fecdd3] border-b border-[#e7c6b8]/80 [clip-path:polygon(0_0,100%_0,50%_100%)]"
                  />
                  {/* Rising inner letter preview */}
                  <motion.div
                    initial={{ y: 26, opacity: 0.7 }}
                    animate={{ y: -14, opacity: 1 }}
                    transition={{ delay: 0.18, duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                    className="mx-auto mt-6 h-32 w-56 rounded-lg border border-[#d4a359]/45 bg-[#fffbf5] flex flex-col items-center justify-center shadow-sm"
                  >
                    <span className="font-calligraphy text-2xl text-[#9f1239]">
                      Para Arlet ♥
                    </span>
                    <span className="mt-1 text-[11px] tracking-[0.2em] uppercase text-[#a16207]">
                      17 Añitos
                    </span>
                  </motion.div>
                </div>
              </motion.div>
            ) : (
              <motion.article
                key="stationery-sheet"
                initial={{ opacity: 0, scale: 0.92, y: 24, rotateX: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0, rotateX: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 16 }}
                transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
                className="stationery-paper relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#e3c4b4] shadow-[0_28px_80px_rgba(24,5,12,0.45)] px-5 py-5 sm:px-9 sm:py-7"
              >
                {/* Delicate double gold hairline frame */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2.5 sm:inset-3 rounded-xl border border-[#d4a359]/40"
                />

                {/* Botanical corner ornaments */}
                <BotanicalCorner className="pointer-events-none absolute top-3 left-3 h-11 w-11 sm:h-13 sm:w-13" />
                <BotanicalCorner className="pointer-events-none absolute top-3 right-3 h-11 w-11 sm:h-13 sm:w-13 scale-x-[-1]" />
                <BotanicalCorner className="pointer-events-none absolute bottom-3 left-3 h-11 w-11 sm:h-13 sm:w-13 scale-y-[-1]" />
                <BotanicalCorner className="pointer-events-none absolute bottom-3 right-3 h-11 w-11 sm:h-13 sm:w-13 rotate-180" />

                {/* Subtle drifting rose petals */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                  {PETAL_SPECS.map((petal) => (
                    <svg
                      key={`${revealKey}-${petal.id}`}
                      style={{
                        left: petal.left,
                        animationDelay: petal.delay,
                        width: petal.size,
                        height: petal.size,
                      }}
                      className="petal-particle absolute top-8 text-rose-400/50"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M12 2C9 6 5 10 5 15a7 7 0 0 0 14 0c0-5-4-9-7-13z" />
                    </svg>
                  ))}
                </div>

                {/* Top bar: unboxed metadata + accessible close button */}
                <div className="relative z-10 flex items-center justify-between pb-2.5 border-b border-[#e7cfc4]/80">
                  <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#9f1239]/80">
                    {LETTER_CONTENT.eyebrow}
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Cerrar carta"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#881337]/75 transition-colors duration-150 hover:bg-rose-100/80 hover:text-[#881337] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#be123c] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Wax seal & calligraphic title */}
                <div className="relative z-10 mt-3.5 text-center">
                  <motion.div
                    initial={{ scale: 0.75, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.08, duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                    className="mx-auto mb-2 flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#be123c] to-[#881337] text-[#fff8f1] shadow-[0_8px_18px_rgba(136,19,55,0.26)] ring-2 ring-[#d4a359]/60"
                  >
                    <span className="font-editorial text-base font-bold tracking-tight">17</span>
                  </motion.div>

                  <h2
                    id="birthday-letter-title"
                    className="font-calligraphy text-3xl sm:text-[38px] leading-tight text-[#9f1239] [text-wrap:balance]"
                  >
                    {LETTER_CONTENT.title}
                  </h2>

                  <div className="mx-auto mt-2.5 flex items-center justify-center gap-3">
                    <span className="h-px w-11 bg-gradient-to-r from-transparent to-[#d4a359]/70" />
                    <svg
                      aria-hidden="true"
                      className="h-3 w-3 text-[#be123c]/75"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                    </svg>
                    <span className="h-px w-11 bg-gradient-to-l from-transparent to-[#d4a359]/70" />
                  </div>
                </div>

                {/* Editorial letter body — clean breathable prose without nested card boxes */}
                <div
                  key={revealKey}
                  className="relative z-10 mt-4 space-y-3 sm:space-y-3.5 text-center px-1 sm:px-3"
                >
                  {LETTER_CONTENT.paragraphs.map((paragraph, idx) => (
                    <motion.p
                      key={idx}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        delay: 0.18 + idx * 0.34,
                        duration: 0.55,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="font-editorial text-[16.5px] sm:text-[18.5px] leading-[1.58] text-[#3a1621]"
                    >
                      “{paragraph}”
                    </motion.p>
                  ))}
                </div>

                {/* Calligraphic Signature & Actions */}
                <motion.div
                  key={`sig-${revealKey}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 1.25, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 mt-5 pt-3.5 border-t border-[#e7cfc4]/80 text-center"
                >
                  <p className="font-calligraphy text-[28px] sm:text-[32px] text-[#9f1239] leading-tight">
                    {LETTER_CONTENT.signature} ❤️
                  </p>
                  <p className="mt-1 text-[11px] font-medium tracking-[0.14em] uppercase text-[#a16207]">
                    {LETTER_CONTENT.postscript}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-xl bg-gradient-to-r from-[#be123c] to-[#9f1239] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#fffbf7] shadow-[0_8px_20px_rgba(159,18,57,0.24)] transition-transform duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#be123c] cursor-pointer whitespace-nowrap"
                    >
                      Volver al Jardín
                    </button>
                    <button
                      type="button"
                      onClick={handleReplay}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#d4a359]/50 bg-[#fff8f1] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#881337] transition-colors duration-150 hover:bg-rose-50 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#be123c] cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Leer de nuevo</span>
                    </button>
                  </div>
                </motion.div>
              </motion.article>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
