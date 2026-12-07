import { AnimatePresence, motion } from 'motion/react';
import { DEDICATION_INTRO } from '../scene/cinematics';

interface StartOverlayProps {
  visible: boolean;
  onStart: () => void;
}

export function StartOverlay({ visible, onStart }: StartOverlayProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="start-overlay"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.65, ease: [0.16, 1, 0.3, 1] } }}
          className="fixed inset-0 z-50 flex items-center justify-center p-5 sm:p-8"
          style={{
            background:
              'radial-gradient(circle at 30% 20%, #fff5f7 0%, #fde2ea 48%, #fef3dc 100%)',
          }}
        >
          {/* Delicate botanical SVG corners */}
          <svg
            aria-hidden="true"
            className="pointer-events-none fixed top-6 left-6 w-20 h-20 text-rose-400/40 hidden sm:block"
            viewBox="0 0 100 100"
            fill="none"
          >
            <path
              d="M8 92 C8 42, 42 8, 92 8"
              stroke="currentColor"
              strokeWidth="1.25"
            />
            <path
              d="M20 72 C24 44, 44 24, 72 20"
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
          </svg>
          <svg
            aria-hidden="true"
            className="pointer-events-none fixed bottom-6 right-6 w-20 h-20 text-rose-400/40 rotate-180 hidden sm:block"
            viewBox="0 0 100 100"
            fill="none"
          >
            <path
              d="M8 92 C8 42, 42 8, 92 8"
              stroke="currentColor"
              strokeWidth="1.25"
            />
            <path
              d="M20 72 C24 44, 44 24, 72 20"
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
          </svg>

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.97 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="stationery-paper relative w-full max-w-md rounded-2xl border border-[#e7c6b8] px-7 py-9 sm:px-10 sm:py-11 text-center shadow-[0_24px_64px_rgba(136,19,55,0.14)]"
          >
            {/* Inner champagne hairline frame */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-3 rounded-xl border border-[#d4a359]/35"
            />

            {/* Wax seal emblem */}
            <div className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#be123c] to-[#881337] text-[#fff8f1] shadow-[0_10px_24px_rgba(136,19,55,0.28)] ring-4 ring-[#f5d0c5]/60">
              <svg
                aria-hidden="true"
                className="h-7 w-7"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            </div>

            <p className="text-xs font-semibold tracking-[0.18em] text-[#9f1239]/80 uppercase">
              {DEDICATION_INTRO.subtitle}
            </p>

            <h1 className="font-calligraphy mt-2 text-4xl sm:text-5xl text-[#9f1239] [text-wrap:balance]">
              {DEDICATION_INTRO.title}
            </h1>

            <div className="mx-auto my-5 h-px w-20 bg-gradient-to-r from-transparent via-[#d4a359]/70 to-transparent" />

            <p className="font-editorial mx-auto max-w-sm text-lg sm:text-[19px] leading-relaxed text-[#4a1c28]">
              “{DEDICATION_INTRO.message}”
            </p>

            <div className="mt-8">
              <button
                type="button"
                onClick={onStart}
                className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#be123c] to-[#9f1239] px-6 py-3.5 text-base font-semibold text-[#fffbf7] shadow-[0_12px_28px_rgba(159,18,57,0.3)] transition-transform duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#be123c] cursor-pointer whitespace-nowrap"
              >
                <span>{DEDICATION_INTRO.ctaLabel}</span>
                <svg
                  aria-hidden="true"
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
