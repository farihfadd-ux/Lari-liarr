import {
  Coins,
  Dumbbell,
  Play,
  Sparkles,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getAuraDef, type PlayerProgressData } from '../game/progression';
import { formatTime, type RaceMode } from '../game/types';

interface HomeHubProps {
  progress: PlayerProgressData;
  raceMode: RaceMode;
  muted: boolean;
  onSelectMode: (mode: RaceMode) => void;
  onStartRace: () => void;
  onEnterGym: () => void;
  onEnterShop: () => void;
  onToggleMute: () => void;
}

export function HomeHub({
  progress,
  raceMode,
  muted,
  onSelectMode,
  onStartRace,
  onEnterGym,
  onEnterShop,
  onToggleMute,
}: HomeHubProps) {
  const activeAura = getAuraDef(progress.activeAura);
  const modeBestTime =
    raceMode === 'relay' ? progress.bestRelayTimeSec : progress.bestTimeSec;

  return (
    <div className="no-touch-select pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-x">
      {/* Top Floating Strip: Minimal Title + Mode Switch + Compact Stats + Mute */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline gap-2">
            <h1 className="text-xl font-extrabold tracking-tight text-white drop-shadow sm:text-2xl leading-none">
              Lari Liar
            </h1>
            <span className="text-[11px] font-semibold text-amber-300/90">
              {raceMode === 'relay' ? 'Estafet 3×100m' : 'Sprint 300m'}
            </span>
          </div>

          {/* Mode Selector (Sprint Lurus vs Estafet) */}
          <div
            role="group"
            aria-label="Pilih mode balapan"
            className="pointer-events-auto hub-chip inline-flex w-fit items-center gap-1 rounded-xl p-1"
          >
            <button
              type="button"
              onClick={() => onSelectMode('sprint')}
              className={`no-touch-select rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                raceMode === 'sprint'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Sprint Lurus
            </button>
            <button
              type="button"
              onClick={() => onSelectMode('relay')}
              className={`no-touch-select rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                raceMode === 'relay'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Estafet
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="hub-chip flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-white tabular-nums">
            <Coins className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="text-xs font-extrabold sm:text-sm">
              {progress.coins}
            </span>
          </div>

          <div className="hub-chip flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-white tabular-nums">
            <Trophy className="h-3.5 w-3.5 shrink-0 text-orange-400" />
            <span className="hidden text-[11px] font-semibold text-slate-300 sm:inline">
              Best
            </span>
            <span className="text-xs font-extrabold sm:text-sm">
              {progress.bestDistance}m
            </span>
          </div>

          {modeBestTime !== null && (
            <div className="hub-chip flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-white tabular-nums">
              <Timer className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span className="hidden text-[11px] font-semibold text-slate-300 sm:inline">
                {raceMode === 'relay' ? 'Estafet' : 'Sprint'}
              </span>
              <span className="text-xs font-extrabold sm:text-sm">
                {formatTime(modeBestTime)}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
            className="no-touch-select pointer-events-auto hub-chip flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white transition-transform active:scale-95 sm:h-10 sm:w-10"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Slim Bottom Edge Bar: Compact Stat Summary + Enter 3D Gym / 3D Toko Aura / Start Race */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="hub-chip flex items-center gap-2.5 rounded-2xl px-3.5 py-2 text-xs text-white tabular-nums">
          <div className="flex items-center gap-1.5 font-bold text-slate-200">
            <span>Spd {progress.skills.speed}</span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span>Sta {progress.skills.stamina}</span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span>Acc {progress.skills.acceleration}</span>
          </div>
          <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />
          <div className="flex items-center gap-1.5 font-bold">
            <span
              className="h-2.5 w-2.5 rounded-full border border-white/80"
              style={{
                background: `linear-gradient(135deg, ${activeAura.hex} 0%, ${activeAura.secondaryHex} 100%)`,
              }}
            />
            <span className="text-white">{activeAura.name}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onEnterGym}
            className="no-touch-select hub-chip flex min-h-[46px] items-center gap-1.5 rounded-2xl px-3.5 text-xs font-extrabold text-white transition-transform hover:bg-white/15 active:scale-95"
          >
            <Dumbbell className="h-4 w-4 text-amber-400" />
            <span>Gym</span>
          </button>

          <button
            type="button"
            onClick={onEnterShop}
            className="no-touch-select hub-chip flex min-h-[46px] items-center gap-1.5 rounded-2xl px-3.5 text-xs font-extrabold text-white transition-transform hover:bg-white/15 active:scale-95"
          >
            <Sparkles className="h-4 w-4 text-cyan-300" />
            <span>Toko Aura</span>
          </button>

          <button
            type="button"
            onClick={onStartRace}
            className="no-touch-select flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-amber-400 px-5 text-sm font-extrabold text-slate-950 shadow-lg transition-transform hover:bg-amber-300 active:scale-[0.97]"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{raceMode === 'relay' ? 'Start Estafet' : 'Start Race'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
