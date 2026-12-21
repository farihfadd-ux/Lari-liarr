import { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Coins,
  Dumbbell,
  Flame,
  Gauge,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { GymStationId } from '../game/gymRoom';
import {
  MAX_SKILL_LEVEL,
  SKILL_DEFS,
  getSkillUpgradeCost,
  type PlayerProgressData,
  type SkillKey,
} from '../game/progression';
import { GymDrillPanel } from './GymDrillPanel';

interface MarkerCoord {
  x: number;
  y: number;
  visible: boolean;
}

interface GymRoomOverlayProps {
  progress: PlayerProgressData;
  muted: boolean;
  selectedStation: GymStationId | null;
  onSelectStation: (station: GymStationId | null) => void;
  onBackHome: () => void;
  onToggleMute: () => void;
  onUpgradeSkill: (skill: SkillKey) => void;
  onEarnDrillCoins: (amount: number) => void;
  onDrillPulse: (success: boolean, chargeStep: number, isSetBonus: boolean) => void;
  onRegisterMarkerUpdater: (
    updater: (positions: Record<GymStationId, MarkerCoord>) => void
  ) => void;
}

const STATION_META: Record<
  GymStationId,
  { name: string; tag: string; accent: string }
> = {
  speed: { name: 'Treadmill', tag: 'Speed', accent: '#22d3ee' },
  stamina: { name: 'Rak Beban', tag: 'Stamina', accent: '#10b981' },
  acceleration: { name: 'Bench', tag: 'Accel', accent: '#f97316' },
  drill: { name: 'Matras Pump', tag: 'Drill', accent: '#4ade80' },
};

const STATION_ORDER: GymStationId[] = ['speed', 'stamina', 'acceleration', 'drill'];

export function GymRoomOverlay({
  progress,
  muted,
  selectedStation,
  onSelectStation,
  onBackHome,
  onToggleMute,
  onUpgradeSkill,
  onEarnDrillCoins,
  onDrillPulse,
  onRegisterMarkerUpdater,
}: GymRoomOverlayProps) {
  const markerRefs = useRef<Record<GymStationId, HTMLButtonElement | null>>({
    speed: null,
    stamina: null,
    acceleration: null,
    drill: null,
  });

  useEffect(() => {
    onRegisterMarkerUpdater((positions) => {
      for (const id of STATION_ORDER) {
        const el = markerRefs.current[id];
        if (!el) continue;
        const pos = positions[id];
        if (!pos || !pos.visible) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
        } else {
          el.style.opacity = '1';
          el.style.pointerEvents = 'auto';
          el.style.transform = `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0) translate(-50%, -100%)`;
        }
      }
    });
  }, [onRegisterMarkerUpdater]);

  const activeSkillDef =
    selectedStation && selectedStation !== 'drill'
      ? SKILL_DEFS.find((s) => s.key === selectedStation) ?? null
      : null;

  const activeSkillLevel = activeSkillDef ? progress.skills[activeSkillDef.key] : 1;
  const activeSkillCost = activeSkillDef ? getSkillUpgradeCost(activeSkillLevel) : null;
  const activeSkillMaxed = activeSkillCost === null;
  const activeSkillAffordable =
    activeSkillCost !== null && progress.coins >= activeSkillCost;

  const renderStationIcon = (id: GymStationId) => {
    if (id === 'speed') return <Gauge className="h-3.5 w-3.5 text-cyan-300" />;
    if (id === 'stamina') return <Dumbbell className="h-3.5 w-3.5 text-emerald-400" />;
    if (id === 'acceleration') return <Zap className="h-3.5 w-3.5 text-orange-400" />;
    return <Flame className="h-3.5 w-3.5 text-green-400" />;
  };

  return (
    <div className="no-touch-select pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-x">
      {/* Projected 3D Floating Equipment Labels (zero React re-renders per frame) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {STATION_ORDER.map((id) => {
          const meta = STATION_META[id];
          const isSelected = selectedStation === id;
          return (
            <button
              key={id}
              ref={(el) => {
                markerRefs.current[id] = el;
              }}
              type="button"
              onClick={() => onSelectStation(id)}
              style={{ opacity: 0, left: 0, top: 0 }}
              className={`no-touch-select fixed flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-extrabold shadow-md transition-opacity duration-150 active:scale-95 ${
                isSelected
                  ? 'border-amber-400 bg-amber-400 text-slate-950'
                  : 'border-white/20 bg-[#101426]/86 text-white hover:bg-[#19203a]'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: isSelected ? '#0f172a' : meta.accent }}
              />
              <span className="whitespace-nowrap">{meta.name}</span>
              <span
                className={`whitespace-nowrap text-[10px] font-bold ${
                  isSelected ? 'text-slate-800' : 'text-slate-300'
                }`}
              >
                · {meta.tag}
              </span>
            </button>
          );
        })}
      </div>

      {/* Top Bar: Back to Beranda + Room Title + Coins + Mute */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="no-touch-select pointer-events-auto hub-chip flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold text-white transition-transform hover:bg-white/16 active:scale-95"
          >
            <ArrowLeft className="h-4 w-4 text-amber-400" />
            <span>Beranda</span>
          </button>

          <div className="hidden sm:flex sm:flex-col leading-tight">
            <span className="text-sm font-extrabold text-white drop-shadow">
              Ruang Gym
            </span>
            <span className="text-[10px] font-semibold text-slate-300">
              Ketuk alat 3D untuk latihan
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="hub-chip flex items-center gap-1.5 rounded-xl px-3 py-2 text-white tabular-nums">
            <Coins className="h-3.5 w-3.5 text-amber-400" />
            <span className="text-xs font-extrabold sm:text-sm">
              {progress.coins}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
            className="no-touch-select pointer-events-auto hub-chip flex h-10 w-10 items-center justify-center rounded-xl text-white transition-transform active:scale-95"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Bottom Area: Hint when overview, OR Focused Compact Card for selected 3D apparatus */}
      <div className="relative z-10 flex items-end justify-end">
        {!selectedStation && (
          <div className="mx-auto hub-chip rounded-2xl px-4 py-2 text-center text-xs font-bold text-slate-200">
            Ketuk <span className="text-white">Treadmill</span>,{' '}
            <span className="text-white">Rak Beban</span>,{' '}
            <span className="text-white">Bench</span>, atau{' '}
            <span className="text-white">Matras Pump</span>
          </div>
        )}

        {selectedStation && selectedStation !== 'drill' && activeSkillDef && (
          <div className="pointer-events-auto animate-fade-in-up hub-glass w-full max-w-[300px] rounded-2xl p-3.5 text-white">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {renderStationIcon(selectedStation)}
                <div>
                  <div className="text-[10px] font-bold text-slate-400">
                    {STATION_META[selectedStation].name}
                  </div>
                  <h2 className="text-sm font-extrabold leading-tight text-white">
                    {activeSkillDef.name}{' '}
                    <span className="text-amber-300 tabular-nums">
                      Lv.{activeSkillLevel}/{MAX_SKILL_LEVEL}
                    </span>
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectStation(null)}
                aria-label="Kembali ke tampilan ruangan"
                className="no-touch-select flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-2 text-[11px] font-medium text-slate-300">
              {activeSkillDef.desc}
            </p>

            <div className="mt-2.5 flex gap-1">
              {Array.from({ length: MAX_SKILL_LEVEL }).map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 flex-1 rounded-full ${
                    i < activeSkillLevel ? 'bg-amber-400' : 'bg-white/15'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              disabled={activeSkillMaxed}
              aria-disabled={activeSkillMaxed || !activeSkillAffordable}
              onClick={() => onUpgradeSkill(activeSkillDef.key)}
              className={`no-touch-select mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold tabular-nums transition-transform active:scale-[0.97] ${
                activeSkillMaxed
                  ? 'bg-white/10 text-slate-400'
                  : activeSkillAffordable
                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                    : 'bg-white/8 text-slate-400 hover:bg-white/12'
              }`}
            >
              {activeSkillMaxed ? (
                <span>Level Maksimal</span>
              ) : (
                <>
                  <Coins className="h-3.5 w-3.5" />
                  <span>Upgrade ({activeSkillCost} Koin)</span>
                </>
              )}
            </button>
          </div>
        )}

        {selectedStation === 'drill' && (
          <div className="pointer-events-auto animate-fade-in-up hub-glass w-full max-w-[310px] rounded-2xl p-3.5 text-white">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {renderStationIcon('drill')}
                <div>
                  <div className="text-[10px] font-bold text-slate-400">
                    Matras Pump
                  </div>
                  <h2 className="text-sm font-extrabold leading-tight text-white">
                    Mini-Latihan Pump / Drill
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectStation(null)}
                aria-label="Kembali ke tampilan ruangan"
                className="no-touch-select flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <GymDrillPanel
              onEarnCoins={onEarnDrillCoins}
              onPulse={onDrillPulse}
            />
          </div>
        )}
      </div>
    </div>
  );
}
