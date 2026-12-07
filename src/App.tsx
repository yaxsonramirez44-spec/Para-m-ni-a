import { useCallback, useEffect, useRef, useState } from 'react';
import { BirthdayAudioEngine } from './audio/birthdayAudio';
import { BirthdayLetter } from './components/BirthdayLetter';
import { ControlDock } from './components/ControlDock';
import { StartOverlay } from './components/StartOverlay';
import { BirthdaySceneController } from './scene/BirthdayScene';
import { ScenePhase } from './scene/cinematics';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<BirthdaySceneController | null>(null);
  const audioRef = useRef<BirthdayAudioEngine | null>(null);

  const [started, setStarted] = useState(false);
  const [phase, setPhase] = useState<ScenePhase>('waiting');
  const [letterOpen, setLetterOpen] = useState(false);
  const [letterUnlocked, setLetterUnlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [webglFallback, setWebglFallback] = useState(false);

  const callbacksRef = useRef({
    onPhaseChange: (nextPhase: ScenePhase) => {
      setPhase(nextPhase);
      if (nextPhase === 'letter') {
        setLetterUnlocked(true);
      }
    },
    onLetterReady: () => {
      setLetterUnlocked(true);
      setLetterOpen(true);
    },
    onWebGLFallback: () => {
      setWebglFallback(true);
    },
  });

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const audio = new BirthdayAudioEngine();
    audioRef.current = audio;

    const sceneController = new BirthdaySceneController(mountEl, audio, {
      onPhaseChange: (p) => callbacksRef.current.onPhaseChange(p),
      onLetterReady: () => callbacksRef.current.onLetterReady(),
      onWebGLFallback: () => callbacksRef.current.onWebGLFallback(),
    });
    controllerRef.current = sceneController;

    // Support ?autostart=1 for immediate inspection and testing
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setStarted(true);
      sceneController.startSequence();
    }

    return () => {
      sceneController.dispose();
      controllerRef.current = null;
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    audioRef.current?.init();
    setStarted(true);
    controllerRef.current?.startSequence();
  }, []);

  const handleOpenGift = useCallback(() => {
    audioRef.current?.init();
    controllerRef.current?.triggerGiftOpen();
  }, []);

  const handleOpenLetter = useCallback(() => {
    audioRef.current?.playLetterRevealChime();
    setLetterOpen(true);
  }, []);

  const handleCloseLetter = useCallback(() => {
    setLetterOpen(false);
  }, []);

  const handleResetCamera = useCallback(() => {
    controllerRef.current?.resetCamera();
  }, []);

  const handleReplay = useCallback(() => {
    audioRef.current?.init();
    setLetterOpen(false);
    setLetterUnlocked(false);
    controllerRef.current?.replaySequence();
  }, []);

  const handleToggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const nextMuted = !audio.isMuted();
    audio.setMuted(nextMuted);
    if (!nextMuted) {
      audio.startAmbient();
    }
    setMuted(nextMuted);
  }, []);

  const handleReplayLetterChime = useCallback(() => {
    audioRef.current?.playLetterRevealChime();
  }, []);

  return (
    <main
      className="relative h-full w-full overflow-hidden bg-[#fde8ef]"
      data-phase={phase}
      data-letter-open={String(letterOpen)}
      data-letter-unlocked={String(letterUnlocked)}
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={canvasMountRef}
        data-testid="birthday-canvas-container"
        className="absolute inset-0 h-full w-full"
      />

      {/* Graceful fallback if WebGL is unavailable */}
      {webglFallback && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-gradient-to-b from-[#fce7f3] to-[#fef3c7] p-6 text-center">
          <p className="font-calligraphy text-4xl text-[#9f1239]">
            Para Arlet · Felices 17
          </p>
          <p className="mt-2 text-sm text-[#6b2135]">
            Tu tarjeta especial está lista para abrirse.
          </p>
          <button
            type="button"
            onClick={() => {
              setLetterUnlocked(true);
              setLetterOpen(true);
            }}
            className="mt-5 rounded-xl bg-[#be123c] px-6 py-3 text-sm font-semibold text-white cursor-pointer"
          >
            Abrir Carta
          </button>
        </div>
      )}

      {/* Subtle top-left minimal title crest when active */}
      {started && (
        <header className="pointer-events-none fixed top-4 left-4 z-10 hidden sm:block">
          <p className="font-calligraphy text-2xl text-[#881337]/90 drop-shadow-[0_1px_2px_rgba(255,255,255,0.85)]">
            Para Arlet · 17
          </p>
        </header>
      )}

      <StartOverlay visible={!started} onStart={handleStart} />

      <ControlDock
        phase={phase}
        letterUnlocked={letterUnlocked}
        muted={muted}
        onOpenGift={handleOpenGift}
        onOpenLetter={handleOpenLetter}
        onResetCamera={handleResetCamera}
        onReplay={handleReplay}
        onToggleMute={handleToggleMute}
      />

      <BirthdayLetter
        open={letterOpen}
        onClose={handleCloseLetter}
        onReplayChime={handleReplayLetterChime}
      />
    </main>
  );
}
