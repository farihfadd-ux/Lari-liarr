import { useCallback, useEffect, useRef, useState } from 'react';
import { Coins, Flame } from 'lucide-react';

interface GymDrillPanelProps {
  onEarnCoins: (amount: number) => void;
  onPulse: (success: boolean, chargeStep: number, isSetBonus: boolean) => void;
}

const SWEET_START = 38;
const SWEET_END = 62;
const REPS_PER_SET = 5;

export function GymDrillPanel({ onEarnCoins, onPulse }: GymDrillPanelProps) {
  const [markerPos, setMarkerPos] = useState(50);
  const [streak, setStreak] = useState(0);
  const [repsInSet, setRepsInSet] = useState(0);
  const [sessionCoins, setSessionCoins] = useState(0);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'hit' | 'bonus' | 'miss' } | null>(null);

  const markerRef = useRef(15);
  const dirRef = useRef<1 | -1>(1);
  const speedRef = useRef(92); // % per second, scales gently with streak
  const cooldownRef = useRef(0);
  const streakRef = useRef(0);
  const repsRef = useRef(0);
  const feedbackTimerRef = useRef<number>(0);

  const showFeedback = useCallback(
    (text: string, tone: 'hit' | 'bonus' | 'miss') => {
      setFeedback({ text, tone });
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = window.setTimeout(() => {
        setFeedback(null);
      }, 650);
    },
    []
  );

  const triggerPump = useCallback(() => {
    if (cooldownRef.current > 0) return;
    cooldownRef.current = 0.14;

    const pos = markerRef.current;
    const isPerfect = pos >= 45 && pos <= 55;
    const isHit = pos >= SWEET_START && pos <= SWEET_END;

    if (isHit) {
      const nextStreak = streakRef.current + 1;
      const nextReps = repsRef.current + 1;
      streakRef.current = nextStreak;
      setStreak(nextStreak);

      const baseCoin = isPerfect ? 6 : 4;
      const streakBonus = nextStreak >= 3 ? 2 : 0;
      let total = baseCoin + streakBonus;
      const isSetBonus = nextReps >= REPS_PER_SET;

      if (isSetBonus) {
        total += 15;
        repsRef.current = 0;
        setRepsInSet(0);
        speedRef.current = Math.min(138, speedRef.current + 6);
        showFeedback(`Set selesai! +${total} Koin`, 'bonus');
      } else {
        repsRef.current = nextReps;
        setRepsInSet(nextReps);
        showFeedback(
          isPerfect ? `Pas banget! +${total}` : `Mantap! +${total}`,
          'hit'
        );
      }

      setSessionCoins((prev) => prev + total);
      onEarnCoins(total);
      onPulse(true, nextStreak, isSetBonus);
    } else {
      streakRef.current = 0;
      setStreak(0);
      speedRef.current = Math.max(88, speedRef.current - 4);
      showFeedback('Meleset · Ikuti zona hijau', 'miss');
      onPulse(false, 0, false);
    }
  }, [onEarnCoins, onPulse, showFeedback]);

  useEffect(() => {
    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (cooldownRef.current > 0) {
        cooldownRef.current = Math.max(0, cooldownRef.current - dt);
      }

      let next = markerRef.current + dirRef.current * speedRef.current * dt;
      if (next >= 96) {
        next = 96;
        dirRef.current = -1;
      } else if (next <= 4) {
        next = 4;
        dirRef.current = 1;
      }
      markerRef.current = next;
      setMarkerPos(next);
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        triggerPump();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerPump]);

  const inZone = markerPos >= SWEET_START && markerPos <= SWEET_END;

  return (
    <div className="flex flex-col gap-2.5">
      {/* Compact Stats Row */}
      <div className="flex items-center justify-between text-xs font-bold tabular-nums">
        <div className="flex items-center gap-2 text-slate-200">
          <span className="flex items-center gap-1">
            <Flame className="h-3.5 w-3.5 text-orange-400" />
            Streak {streak}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span>
            Set {repsInSet}/{REPS_PER_SET}
          </span>
        </div>
        <div className="flex items-center gap-1 text-amber-300">
          <Coins className="h-3.5 w-3.5 text-amber-400" />
          <span>+{sessionCoins}</span>
        </div>
      </div>

      {/* Rhythm Timing Bar */}
      <div className="relative h-9 w-full overflow-hidden rounded-xl border border-white/15 bg-slate-900">
        {/* Sweet Spot Zone */}
        <div
          className="absolute inset-y-0 border-x-2 border-emerald-400 bg-emerald-500/30"
          style={{
            left: `${SWEET_START}%`,
            width: `${SWEET_END - SWEET_START}%`,
          }}
        />
        {/* Perfect Center Line */}
        <div className="absolute inset-y-1.5 left-1/2 w-0.5 -translate-x-1/2 bg-emerald-300/80" />

        {/* Gliding Rhythm Marker */}
        <div
          className={`absolute top-1 bottom-1 w-3.5 -translate-x-1/2 rounded-md shadow-md ${
            inZone ? 'bg-emerald-400' : 'bg-white'
          }`}
          style={{ left: `${markerPos}%` }}
        />
      </div>

      {/* Live Feedback */}
      <div className="min-h-[16px] text-center text-[11px] font-extrabold">
        {feedback ? (
          <span
            className={
              feedback.tone === 'bonus'
                ? 'text-amber-300'
                : feedback.tone === 'hit'
                  ? 'text-emerald-400'
                  : 'text-orange-400'
            }
          >
            {feedback.text}
          </span>
        ) : (
          <span className="font-semibold text-slate-400">
            Tap PUMP saat indikator di zona hijau
          </span>
        )}
      </div>

      {/* Big Thumb-Friendly PUMP Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          triggerPump();
        }}
        onContextMenu={(e) => e.preventDefault()}
        className={`no-touch-select flex min-h-[48px] w-full items-center justify-center rounded-xl text-sm font-extrabold tracking-wide text-slate-950 shadow-md transition-transform active:scale-[0.96] ${
          inZone ? 'bg-emerald-400' : 'bg-amber-400'
        }`}
      >
        PUMP!
      </button>
    </div>
  );
}
