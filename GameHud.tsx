import { Pause, Play, Volume2, VolumeX, Zap } from 'lucide-react';
import { formatTime, type HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onSprintStart: () => void;
  onSprintEnd: () => void;
}

const RANK_ACCENT: Record<1 | 2 | 3, string> = {
  1: 'text-amber-600',
  2: 'text-slate-700',
  3: 'text-orange-700',
};

export function GameHud({
  hud,
  onTogglePause,
  onToggleMute,
  onSprintStart,
  onSprintEnd,
}: GameHudProps) {
  const staminaColor = hud.isFatigued
    ? 'bg-red-600'
    : hud.isBursting
      ? 'bg-amber-500'
      : hud.isSprinting
        ? 'bg-emerald-600'
        : hud.stamina >= 35
          ? 'bg-teal-600'
          : 'bg-orange-500';

  const buttonActive = hud.isSprinting && !hud.isFatigued;
  const buttonDisabled = hud.phase !== 'playing';
  const isRelay = hud.mode === 'relay';
  const hoPhase = isRelay ? hud.handover.phase : 'inactive';
  const sweetLeftPct =
    ((hud.handover.sweetStart - hud.handover.zoneStart) /
      Math.max(1, hud.handover.zoneEnd - hud.handover.zoneStart)) *
    100;
  const sweetWidthPct =
    ((hud.handover.sweetEnd - hud.handover.sweetStart) /
      Math.max(1, hud.handover.zoneEnd - hud.handover.zoneStart)) *
    100;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (buttonDisabled) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Some older Android WebViews ignore capture on synthetic events
    }
    onSprintStart();
  };

  const handlePointerRelease = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    onSprintEnd();
  };

  return (
    <div className="no-touch-select pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-top safe-bottom safe-x">
      {/* Top Bar: Position (1/3, 2/3, 3/3) + Distance Progress + Mute/Pause */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-stretch gap-2">
          {/* Position Card */}
          <div className="game-card flex min-w-[70px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 py-1.5">
            <span className="text-[10px] font-bold text-slate-500">Posisi</span>
            <div
              className={`flex items-baseline font-extrabold leading-none tabular-nums ${RANK_ACCENT[hud.rank]}`}
            >
              <span className="text-2xl">{hud.rank}</span>
              <span className="text-sm font-bold text-slate-400">/3</span>
            </div>
          </div>

          {/* Distance & Live 3-Runner Track Progress Card */}
          <div className="game-card flex min-w-0 flex-1 max-w-[260px] flex-col justify-center rounded-2xl px-3.5 py-2">
            <div className="flex items-baseline justify-between gap-2 leading-none tabular-nums">
              <div className="flex items-baseline gap-1">
                <span className="text-lg font-extrabold text-slate-900">
                  {hud.distance}
                </span>
                <span className="text-xs font-bold text-slate-500">
                  / {hud.raceDistance}m
                </span>
              </div>
              <span className="text-[11px] font-bold text-slate-500">
                {formatTime(hud.elapsedTime)}
              </span>
            </div>

            {/* 3-Lane Race Progress Track */}
            <div className="relative mt-2 h-2.5 w-full rounded-full bg-slate-200">
              {isRelay && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-1/3 z-0 w-0.5 -translate-x-1/2 bg-amber-500/80"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-2/3 z-0 w-0.5 -translate-x-1/2 bg-amber-500/80"
                  />
                </>
              )}
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-slate-900/20"
                style={{ width: `${Math.round(hud.progress * 100)}%` }}
              />
              {hud.runners.map((runner) => {
                const isPlayer = runner.id === 'player';
                return (
                  <span
                    key={runner.id}
                    aria-label={`${runner.name} ${Math.floor(runner.distance)}m`}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm ${
                      isPlayer ? 'z-20 h-4 w-4' : 'z-10 h-3 w-3'
                    }`}
                    style={{
                      left: `${Math.min(100, Math.max(0, runner.progress * 100))}%`,
                      backgroundColor: runner.color,
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Active Relay Leg & Runner Indicator */}
          {isRelay && (
            <div className="game-card flex shrink-0 flex-col justify-center rounded-2xl px-3 py-1.5">
              <span className="text-[10px] font-bold text-slate-500">
                Leg {hud.leg}/3
              </span>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: hud.activeRunnerColor }}
                />
                <span className="text-sm font-extrabold leading-none text-slate-900">
                  {hud.activeRunnerName}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Utility Buttons (>= 44x44px hitboxes) */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Nyalakan suara' : 'Matikan suara'}
            className="no-touch-select game-card flex h-11 w-11 items-center justify-center rounded-2xl text-slate-800 transition-transform active:scale-95"
          >
            {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={hud.phase === 'paused' ? 'Lanjutkan lomba' : 'Jeda lomba'}
            className="no-touch-select game-card flex h-11 w-11 items-center justify-center rounded-2xl text-slate-900 transition-transform active:scale-95"
          >
            {hud.phase === 'paused' ? (
              <Play className="h-5 w-5 fill-current" />
            ) : (
              <Pause className="h-5 w-5 fill-current" />
            )}
          </button>
        </div>
      </div>

      {/* Countdown Banner (3 - 2 - 1 - GAS!) */}
      {hud.countdown && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div
            key={hud.countdown}
            className="animate-countdown-pop game-card rounded-3xl px-10 py-5 text-center"
          >
            <div
              className={`font-extrabold tracking-tight tabular-nums ${
                hud.countdown === 'GAS!'
                  ? 'text-5xl text-orange-600 sm:text-6xl'
                  : 'text-6xl text-slate-900 sm:text-7xl'
              }`}
            >
              {hud.countdown}
            </div>
          </div>
        </div>
      )}

      {/* Relay Handover Zone Timing Gauge (100m / 200m) */}
      {isRelay && hud.phase === 'playing' && hoPhase !== 'inactive' && (
        <div className="pointer-events-none fixed left-1/2 bottom-[106px] z-20 flex w-[min(92vw,340px)] -translate-x-1/2 flex-col items-center gap-1.5 rounded-2xl border border-amber-400/70 bg-[#121629]/92 px-4 py-2.5 text-white shadow-2xl sm:bottom-[102px]">
          <div className="flex w-full items-center justify-between text-xs font-extrabold">
            <span
              className={
                hoPhase === 'ready_rehold' ? 'text-emerald-300' : 'text-amber-300'
              }
            >
              {hoPhase === 'ready_rehold' ? 'TAHAN LAGI!' : 'LEPAS!'}
            </span>
            <span className="text-[11px] font-bold text-slate-300">
              Zona Oper {hud.leg * 100}m
            </span>
          </div>
          <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-slate-700/80">
            <div
              className="absolute inset-y-0 bg-amber-400/85"
              style={{
                left: `${sweetLeftPct}%`,
                width: `${sweetWidthPct}%`,
              }}
            />
            <span
              className={`absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow ${
                hoPhase === 'ready_rehold' ? 'ring-2 ring-emerald-400' : ''
              }`}
              style={{ left: `${Math.round(hud.handover.progress * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Brief Handover Feedback Banner */}
      {isRelay && hud.handover.feedbackTimer > 0 && hud.handover.lastRating && (
        <div className="pointer-events-none fixed left-1/2 top-[76px] z-20 -translate-x-1/2">
          <div
            className={`animate-countdown-pop rounded-2xl border px-4 py-1.5 text-xs font-extrabold shadow-lg sm:text-sm ${
              hud.handover.lastRating === 'perfect'
                ? 'border-amber-300 bg-amber-400 text-slate-950'
                : hud.handover.lastRating === 'good'
                  ? 'border-emerald-300 bg-emerald-500 text-white'
                  : 'border-red-300 bg-red-600 text-white'
            }`}
          >
            {hud.handover.lastRating === 'perfect'
              ? `Oper Sempurna! +${hud.handover.lastStaminaGain}% STA`
              : hud.handover.lastRating === 'good'
                ? `Oper Bagus! +${hud.handover.lastStaminaGain}% STA`
                : `Telat! +${hud.handover.lastStaminaGain}% STA`}
          </div>
        </div>
      )}

      {/* Bottom Landscape Thumb Zone: Left Speed/Stamina | Right HOLD SPRINT / BURST */}
      <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        {/* Compact Stamina & Speed Bar */}
        <div className="game-card w-full rounded-2xl px-4 py-2 sm:max-w-[260px]">
          <div className="flex items-baseline justify-between gap-2 tabular-nums leading-none">
            <div className="flex items-baseline gap-1">
              <span className="text-lg font-extrabold text-slate-900">
                {hud.speedKmh}
              </span>
              <span className="text-[11px] font-bold text-slate-500">km/h</span>
            </div>
            <span
              className={`text-xs font-extrabold ${
                hud.isFatigued
                  ? 'text-red-600'
                  : hud.isBursting
                    ? 'text-amber-600'
                    : 'text-slate-600'
              }`}
            >
              {hud.isFatigued
                ? 'Lelah · Lepas'
                : hud.isBursting
                  ? 'Burst!'
                  : `Stamina ${hud.stamina}%`}
            </span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-[width,background-color] duration-75 ${staminaColor}`}
              style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
            />
          </div>
        </div>

        {/* Big Android-Optimized HOLD SPRINT / BURST Button */}
        <button
          type="button"
          disabled={buttonDisabled}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerRelease}
          onPointerCancel={handlePointerRelease}
          onLostPointerCapture={onSprintEnd}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Tahan untuk sprint dan burst"
          className={`no-touch-select pointer-events-auto flex min-h-[70px] w-full flex-col items-center justify-center rounded-2xl border px-5 transition-transform duration-75 sm:min-h-[76px] sm:w-[270px] sm:shrink-0 ${
            hoPhase === 'ready_rehold'
              ? 'scale-[1.01] border-emerald-200 bg-emerald-500 text-white shadow-2xl'
              : hoPhase === 'armed'
                ? 'border-amber-200 bg-amber-400 text-slate-950 shadow-2xl'
                : hud.isFatigued
                  ? 'border-red-300 bg-red-600 text-white shadow-lg'
                  : hud.isBursting
                    ? 'scale-[0.97] border-amber-300 bg-amber-500 text-white shadow-xl'
                    : buttonActive
                      ? 'scale-[0.98] border-orange-300 bg-orange-600 text-white shadow-lg'
                      : buttonDisabled
                        ? 'border-white/70 bg-white/75 text-slate-400'
                        : 'border-white bg-slate-900 text-white shadow-xl active:scale-[0.97]'
          }`}
        >
          <div className="flex items-center gap-2">
            <Zap
              className={`h-5 w-5 ${
                hoPhase === 'armed'
                  ? 'fill-slate-950 text-slate-950'
                  : hoPhase === 'ready_rehold' || hud.isBursting || buttonActive
                    ? 'fill-white'
                    : 'fill-amber-400 text-amber-400'
              }`}
            />
            <span className="text-base font-extrabold tracking-wide sm:text-lg">
              {hoPhase === 'ready_rehold'
                ? 'TAHAN LAGI!'
                : hoPhase === 'armed'
                  ? 'LEPAS!'
                  : hud.isFatigued
                    ? 'LELAH'
                    : hud.isBursting
                      ? 'BURST!'
                      : 'HOLD SPRINT'}
            </span>
          </div>
          <span
            className={`mt-0.5 text-[11px] font-semibold ${
              hoPhase === 'armed'
                ? 'text-slate-900/85'
                : hoPhase === 'ready_rehold' ||
                    hud.isFatigued ||
                    hud.isBursting ||
                    buttonActive
                  ? 'text-white/90'
                  : buttonDisabled
                    ? 'text-slate-400'
                    : 'text-slate-300'
            }`}
          >
            {hoPhase === 'ready_rehold'
              ? 'Tekan & tahan untuk oper boost'
              : hoPhase === 'armed'
                ? 'Lepas sejenak di zona emas'
                : hud.isFatigued
                  ? 'Lepas tombol untuk pulih'
                  : 'Tahan atau Space'}
          </span>
        </button>
      </div>
    </div>
  );
}
