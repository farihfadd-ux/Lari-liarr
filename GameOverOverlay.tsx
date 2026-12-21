import { Coins, Home, RotateCcw } from 'lucide-react';
import { formatTime, type RaceFinishResult } from '../game/types';

interface GameOverOverlayProps {
  result: RaceFinishResult;
  bestTimeSec: number | null;
  onBackHome: () => void;
  onRetry: () => void;
}

export function GameOverOverlay({
  result,
  bestTimeSec,
  onBackHome,
  onRetry,
}: GameOverOverlayProps) {
  const isRelay = result.mode === 'relay';
  const headline = isRelay
    ? result.rank === 1
      ? 'Juara Estafet!'
      : `Estafet Posisi ${result.rank}/3`
    : result.rank === 1
      ? 'Juara Sprint!'
      : `Finis Posisi ${result.rank}/3`;

  return (
    <div className="no-touch-select fixed inset-0 z-30 flex items-center justify-center bg-[#0f1328]/58 p-3 safe-top safe-bottom safe-x">
      <div className="animate-fade-in-up hub-glass grid w-full max-w-[540px] grid-cols-1 gap-4 rounded-3xl p-5 text-white sm:grid-cols-2">
        {/* Left Column: Rank, Coin Reward & Core Metrics */}
        <div className="flex flex-col justify-between">
          <div>
            <div className="text-[11px] font-bold text-amber-300">
              {result.isNewBest
                ? isRelay
                  ? 'Rekor Estafet Baru'
                  : 'Rekor Waktu Baru'
                : isRelay
                  ? 'Estafet 3×100m'
                  : 'Finis 300m'}
            </div>
            <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight text-white">
              {headline}
            </h2>
          </div>

          <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-amber-300 tabular-nums">
            <Coins className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="text-base font-extrabold">
              +{result.totalCoins} Koin
            </span>
            {result.bonusCoins > 0 && (
              <span className="text-[11px] font-bold text-amber-200">
                (+{result.bonusCoins})
              </span>
            )}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-white/6 py-2.5 text-center tabular-nums">
            <div>
              <div className="text-[10px] font-bold text-slate-400">Posisi</div>
              <div className="text-lg font-extrabold text-white">
                {result.rank}/3
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400">Waktu</div>
              <div className="text-lg font-extrabold text-amber-300">
                {formatTime(result.finishTime)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400">Top</div>
              <div className="text-base font-extrabold leading-tight text-white">
                {result.topSpeedKmh}
                <span className="ml-0.5 text-[10px] font-semibold text-slate-400">
                  km/h
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Standings + Actions */}
        <div className="flex flex-col justify-between gap-3">
          <div>
            <div className="mb-1 text-[11px] font-bold text-slate-400">
              Hasil Lomba
            </div>
            <div className="divide-y divide-white/10 rounded-xl bg-white/5 px-3">
              {result.standings.map((runner, idx) => (
                <div
                  key={runner.id}
                  className="flex items-center justify-between py-2 text-xs tabular-nums"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-6 font-extrabold text-slate-400">
                      {idx + 1}/3
                    </span>
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: runner.color }}
                    />
                    <span
                      className={
                        runner.id === 'player'
                          ? 'font-extrabold text-white'
                          : 'font-semibold text-slate-300'
                      }
                    >
                      {runner.name}
                    </span>
                  </div>
                  <span className="font-bold text-slate-300">
                    {runner.finishTime !== null
                      ? formatTime(runner.finishTime)
                      : `${Math.floor(runner.distance)}m`}
                  </span>
                </div>
              ))}
            </div>
            {isRelay && (
              <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold text-emerald-300 tabular-nums">
                <span>Oper Sempurna</span>
                <span>
                  {result.perfectHandovers}/{result.totalHandovers}
                </span>
              </div>
            )}
            {bestTimeSec !== null && (
              <div className="mt-1 text-right text-[11px] font-semibold text-slate-400 tabular-nums">
                {isRelay ? 'Rekor Estafet' : 'Rekor Sprint'}: {formatTime(bestTimeSec)}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onBackHome}
              className="no-touch-select flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 text-sm font-extrabold text-slate-950 transition-transform hover:bg-amber-300 active:scale-[0.98]"
            >
              <Home className="h-4 w-4" />
              <span>Kembali ke Beranda</span>
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="no-touch-select flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/10 text-xs font-extrabold text-white transition-colors hover:bg-white/18 active:scale-[0.98]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Tanding Lagi</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
