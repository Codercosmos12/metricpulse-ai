import React, { useCallback, useEffect, useRef, useState } from 'react';

interface CyberBootLoaderProps {
  onComplete: () => void;
}

interface BootLogEntry {
  id: string;
  triggerMs: number;
  timestampLabel: string;
  text: string;
  statusTag?: '[OK]' | '[ACTIVE]' | '[READY]';
}

const TOTAL_BOOT_DURATION_MS = 6000;
const EXIT_TRANSITION_MS = 550;
const CHAR_INTERVAL_MS = 14;

const BOOT_LOGS: BootLogEntry[] = [
  {
    id: 'core',
    triggerMs: 0,
    timestampLabel: '[0.0s]',
    text: 'INITIALIZING METRICPULSE NEURAL TELEMETRY CORE...',
  },
  {
    id: 'idb',
    triggerMs: 1200,
    timestampLabel: '[1.2s]',
    text: 'MOUNTING CLIENT-SIDE INDEXEDDB STORAGE VAULT... ',
    statusTag: '[OK]',
  },
  {
    id: 'fx',
    triggerMs: 2500,
    timestampLabel: '[2.5s]',
    text: 'CALIBRATING MULTI-CURRENCY EXCHANGE ENGINE (USD / EUR / GBP / PKR)... ',
    statusTag: '[OK]',
  },
  {
    id: 'gemini',
    triggerMs: 3800,
    timestampLabel: '[3.8s]',
    text: 'ESTABLISHING ENCRYPTED GEMINI 3.5 FLASH-LITE PIPELINE... ',
    statusTag: '[ACTIVE]',
  },
  {
    id: 'kpi',
    triggerMs: 5000,
    timestampLabel: '[5.0s]',
    text: 'SYNTHESIZING EXECUTIVE KPI MATRIX & ANOMALY DETECTORS... ',
    statusTag: '[READY]',
  },
];

const RING_RADIUS = 104;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const CyberBootLoader: React.FC<CyberBootLoaderProps> = ({
  onComplete,
}) => {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isExiting, setIsExiting] = useState(false);

  const startedAtRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const hasTriggeredExitRef = useRef(false);

  const triggerExit = useCallback(() => {
    if (hasTriggeredExitRef.current) return;
    hasTriggeredExitRef.current = true;
    setElapsedMs(TOTAL_BOOT_DURATION_MS);
    setIsExiting(true);

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    exitTimerRef.current = window.setTimeout(() => {
      onComplete();
    }, EXIT_TRANSITION_MS);
  }, [onComplete]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setElapsedMs(TOTAL_BOOT_DURATION_MS);
      const quickTimer = window.setTimeout(triggerExit, 350);
      return () => window.clearTimeout(quickTimer);
    }

    const tick = (now: number) => {
      if (startedAtRef.current === null) {
        startedAtRef.current = now;
      }
      const nextElapsed = Math.min(
        TOTAL_BOOT_DURATION_MS,
        now - startedAtRef.current
      );
      setElapsedMs(nextElapsed);

      if (nextElapsed >= TOTAL_BOOT_DURATION_MS) {
        triggerExit();
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, [triggerExit]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        triggerExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerExit]);

  const progressRatio = Math.min(1, elapsedMs / TOTAL_BOOT_DURATION_MS);
  const progressPercent = Math.round(progressRatio * 100);
  const formattedPercent = `${String(progressPercent).padStart(3, '0')}%`;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progressRatio);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="MetricPulse AI initialization sequence"
      className="fixed inset-0 z-50 overflow-hidden select-none"
    >
      {/* Split-Shutter Upper Blade */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-[#070510] border-b border-[#7C3AED]/30 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isExiting ? '-translate-y-full' : 'translate-y-0'
        }`}
      />

      {/* Split-Shutter Lower Blade */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-[#070510] border-t border-cyan-400/20 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isExiting ? 'translate-y-full' : 'translate-y-0'
        }`}
      />

      {/* Holographic Backdrop, Radial Auras & CRT Scanlines */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          isExiting ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="absolute inset-0 cyber-grid-bg opacity-65" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(124,58,237,0.28),rgba(168,85,247,0.1)_34%,rgba(7,5,16,0.92)_74%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_80%,rgba(34,211,238,0.12),transparent_42%),radial-gradient(circle_at_82%_22%,rgba(16,185,129,0.1),transparent_40%)]" />
        <div className="absolute inset-0 cyber-scanlines opacity-75" />
        <div className="absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-cyan-400/[0.06] to-transparent cyber-scan-beam" />
      </div>

      {/* Corner HUD Brackets */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-4 sm:inset-7 transition-all duration-500 ${
          isExiting ? 'opacity-0 scale-105' : 'opacity-100 scale-100'
        }`}
      >
        <div className="absolute top-0 left-0 h-7 w-7 border-t-2 border-l-2 border-[#A855F7]/65" />
        <div className="absolute top-0 right-0 h-7 w-7 border-t-2 border-r-2 border-cyan-400/60" />
        <div className="absolute bottom-0 left-0 h-7 w-7 border-b-2 border-l-2 border-cyan-400/50" />
        <div className="absolute bottom-0 right-0 h-7 w-7 border-b-2 border-r-2 border-[#A855F7]/65" />
      </div>

      {/* Main Content Stage */}
      <div
        className={`relative z-10 flex h-full w-full flex-col items-center justify-center px-4 py-8 sm:px-8 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isExiting ? 'opacity-0 scale-105' : 'opacity-100 scale-100'
        }`}
      >
        {/* Centerpiece Animated HUD Core */}
        <div className="relative flex flex-col items-center">
          <div className="relative flex h-56 w-56 sm:h-64 sm:w-64 items-center justify-center">
            {/* Ambient Glow Halo */}
            <div
              aria-hidden="true"
              className="absolute inset-4 rounded-full bg-[#7C3AED]/20 blur-2xl cyber-hud-pulse"
            />

            {/* Multi-Layered Rotating Geometric SVG Reticle */}
            <svg
              viewBox="0 0 280 280"
              className="h-full w-full drop-shadow-[0_0_24px_rgba(124,58,237,0.4)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="cyberProgressGrad"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#A855F7" />
                  <stop offset="55%" stopColor="#22D3EE" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
              </defs>

              {/* Outer Fine Calibration Ring */}
              <g className="origin-center animate-[spin_24s_linear_infinite]">
                <circle
                  cx="140"
                  cy="140"
                  r="130"
                  fill="none"
                  stroke="rgba(168,85,247,0.3)"
                  strokeWidth="1"
                  strokeDasharray="3 9"
                />
                <circle
                  cx="140"
                  cy="140"
                  r="124"
                  fill="none"
                  stroke="rgba(34,211,238,0.22)"
                  strokeWidth="1"
                  strokeDasharray="24 14 6 14"
                />
              </g>

              {/* Counter-Rotating Segmented Telemetry Ring */}
              <g className="origin-center animate-[spin_10s_linear_infinite_reverse]">
                <circle
                  cx="140"
                  cy="140"
                  r="114"
                  fill="none"
                  stroke="rgba(124,58,237,0.45)"
                  strokeWidth="2"
                  strokeDasharray="46 28 14 28"
                  strokeLinecap="round"
                />
                <circle
                  cx="140"
                  cy="140"
                  r="90"
                  fill="none"
                  stroke="rgba(34,211,238,0.32)"
                  strokeWidth="1.25"
                  strokeDasharray="10 12"
                />
              </g>

              {/* Static Track Ring */}
              <circle
                cx="140"
                cy="140"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(148,163,184,0.14)"
                strokeWidth="4"
              />

              {/* Live Progress Ring */}
              <circle
                cx="140"
                cy="140"
                r={RING_RADIUS}
                fill="none"
                stroke="url(#cyberProgressGrad)"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                transform="rotate(-90 140 140)"
              />

              {/* Inner Hexagonal / Reticle Framing */}
              <g className="origin-center animate-[spin_16s_linear_infinite]">
                <polygon
                  points="140,62 208,101 208,179 140,218 72,179 72,101"
                  fill="none"
                  stroke="rgba(168,85,247,0.28)"
                  strokeWidth="1"
                />
                <line
                  x1="140"
                  y1="52"
                  x2="140"
                  y2="68"
                  stroke="#22D3EE"
                  strokeWidth="2"
                />
                <line
                  x1="140"
                  y1="212"
                  x2="140"
                  y2="228"
                  stroke="#22D3EE"
                  strokeWidth="2"
                />
                <line
                  x1="52"
                  y1="140"
                  x2="68"
                  y2="140"
                  stroke="#A855F7"
                  strokeWidth="2"
                />
                <line
                  x1="212"
                  y1="140"
                  x2="228"
                  y2="140"
                  stroke="#A855F7"
                  strokeWidth="2"
                />
              </g>
            </svg>

            {/* Central Emblem + Monospace Percentage Counter */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <div className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-lg border border-[#A855F7]/45 bg-[#7C3AED]/20 shadow-[0_0_20px_rgba(124,58,237,0.5)]">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 13h4l2.5-6 4 10 2.5-6h5"
                    stroke="#22D3EE"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div
                aria-live="polite"
                className="font-mono text-3xl sm:text-4xl font-bold tracking-wider text-white tabular-nums drop-shadow-[0_0_14px_rgba(168,85,247,0.6)]"
              >
                {formattedPercent}
              </div>
              <span className="mt-1 font-mono text-[10px] tracking-[0.26em] text-cyan-300/90 uppercase">
                Boot Sequence
              </span>
            </div>
          </div>

          {/* MetricPulse AI Title */}
          <div className="mt-3 text-center">
            <div className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              MetricPulse{' '}
              <span className="bg-gradient-to-r from-[#A855F7] via-[#C4B5FD] to-[#22D3EE] bg-clip-text text-transparent">
                AI
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              Executive Telemetry &amp; Autonomous Analytics Workspace
            </p>
          </div>
        </div>

        {/* Live Terminal Boot Logs & Progress Track */}
        <div className="mt-7 w-full max-w-2xl rounded-xl border border-[#7C3AED]/30 bg-[#0B0818]/90 backdrop-blur-md p-4 sm:p-5 shadow-[0_0_40px_rgba(124,58,237,0.16)]">
          {/* Linear Progress Track (SVG rect avoids inline styles) */}
          <div className="mb-3.5">
            <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-slate-400 tabular-nums">
              <span className="text-[#C4B5FD]">SYSTEM INITIALIZATION</span>
              <span className="text-cyan-300">
                {(elapsedMs / 1000).toFixed(1)}s / 6.0s
              </span>
            </div>
            <svg
              viewBox="0 0 100 3"
              preserveAspectRatio="none"
              className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="bootBarGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#7C3AED" />
                  <stop offset="65%" stopColor="#A855F7" />
                  <stop offset="100%" stopColor="#22D3EE" />
                </linearGradient>
              </defs>
              <rect
                x="0"
                y="0"
                width={progressRatio * 100}
                height="3"
                rx="1.5"
                fill="url(#bootBarGrad)"
              />
            </svg>
          </div>

          {/* Timed Streaming Log Lines */}
          <div className="space-y-2 font-mono text-[11px] sm:text-xs leading-relaxed min-h-[126px]">
            {BOOT_LOGS.map((entry, idx) => {
              if (elapsedMs < entry.triggerMs) return null;

              const fullBody = `${entry.text}${entry.statusTag ?? ''}`;
              const charsVisible = Math.min(
                fullBody.length,
                Math.floor((elapsedMs - entry.triggerMs) / CHAR_INTERVAL_MS) + 1
              );
              const visibleBody = fullBody.slice(0, charsVisible);
              const isTypingComplete = charsVisible >= fullBody.length;
              const isLatestVisible =
                idx === BOOT_LOGS.length - 1 ||
                elapsedMs < BOOT_LOGS[idx + 1].triggerMs;

              const bodyLen = entry.text.length;
              const mainTextSlice = visibleBody.slice(0, bodyLen);
              const tagSlice =
                visibleBody.length > bodyLen
                  ? visibleBody.slice(bodyLen)
                  : '';

              const tagColorClass =
                entry.statusTag === '[READY]'
                  ? 'text-emerald-400 font-semibold'
                  : entry.statusTag === '[ACTIVE]'
                  ? 'text-cyan-300 font-semibold'
                  : 'text-emerald-400 font-semibold';

              return (
                <div
                  key={entry.id}
                  className="flex items-start gap-2 text-slate-300 break-words"
                >
                  <span className="shrink-0 text-[#A855F7] tabular-nums">
                    {entry.timestampLabel}
                  </span>
                  <span className="min-w-0">
                    <span className="text-slate-200">{mainTextSlice}</span>
                    {tagSlice && (
                      <span className={tagColorClass}>{tagSlice}</span>
                    )}
                    {isLatestVisible && !isTypingComplete && (
                      <span
                        aria-hidden="true"
                        className="ml-0.5 inline-block h-3.5 w-1.5 translate-y-0.5 bg-cyan-300 animate-pulse"
                      />
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom-Right Skip Sequence Control */}
      <button
        type="button"
        onClick={triggerExit}
        className={`fixed bottom-5 right-5 sm:bottom-7 sm:right-7 z-20 inline-flex h-10 items-center gap-2 rounded-lg border border-[#7C3AED]/45 bg-[#0F0B1F]/90 px-4 font-mono text-xs font-medium tracking-wider text-slate-200 hover:border-cyan-400/70 hover:text-cyan-300 hover:bg-[#171130] transition-all cursor-pointer shadow-[0_0_20px_rgba(124,58,237,0.22)] ${
          isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <span>[ SKIP SEQUENCE &gt;&gt; ]</span>
      </button>
    </div>
  );
};
