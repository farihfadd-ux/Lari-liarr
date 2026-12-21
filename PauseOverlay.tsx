import { Home, Play, RotateCcw } from 'lucide-react';

interface PauseOverlayProps {
  distance: number;
  raceDistance: number;
  rank: 1 | 2 | 3;
  legLabel?: string;
  onResume: () => void;
  onRestart: () => void;
  onHome: () => void;
}

export function PauseOverlay({
  distance,
  raceDistance,
  rank,
  legLabel,
  onResume,
  onRestart,
  onHome,
}: PauseOverlayProps) {
  return (
    <div className="no-touch-select fixed inset-0 z-30 flex items-center justify-center bg-[#0f1328]/52 p-4">
      <div className="animate-fade-in-up hub-glass w-full max-w-[320px] rounded-3xl p-5 text-center text-white">
        <h2 className="text-xl font-extrabold tracking-tight text-white">
          Jeda
        </h2>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-300 tabular-nums">
          <span>Posisi {rank}/3</span>
          <span aria-hidden="true">·</span>
          <span>
            {distance}/{raceDistance}m
          </span>
          {legLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">{legLabel}</span>
            </>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="no-touch-select flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 text-sm font-extrabold text-slate-950 transition-transform hover:bg-amber-300 active:scale-[0.98]"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Lanjut</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="no-touch-select flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/10 text-xs font-extrabold text-white transition-colors hover:bg-white/18 active:scale-[0.98]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Ulangi</span>
          </button>
          <button
            type="button"
            onClick={onHome}
            className="no-touch-select flex h-10 w-full items-center justify-center gap-2 rounded-xl text-xs font-bold text-slate-300 transition-colors hover:text-white"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Beranda</span>
          </button>
        </div>
      </div>
    </div>
  );
}
