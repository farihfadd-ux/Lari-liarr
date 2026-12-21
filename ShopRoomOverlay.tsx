import { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Check,
  Coins,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AURA_DEFS,
  getAuraDef,
  type AuraId,
  type PlayerProgressData,
} from '../game/progression';

interface MarkerCoord {
  x: number;
  y: number;
  visible: boolean;
}

interface ShopRoomOverlayProps {
  progress: PlayerProgressData;
  muted: boolean;
  previewAura: AuraId | null;
  onSelectPreview: (auraId: AuraId | null) => void;
  onBuyOrEquip: (auraId: AuraId) => void;
  onBackHome: () => void;
  onToggleMute: () => void;
  onRegisterMarkerUpdater: (
    updater: (positions: Record<AuraId, MarkerCoord>) => void
  ) => void;
}

const DISPLAY_AURAS = AURA_DEFS.filter((a) => a.id !== 'none');

export function ShopRoomOverlay({
  progress,
  muted,
  previewAura,
  onSelectPreview,
  onBuyOrEquip,
  onBackHome,
  onToggleMute,
  onRegisterMarkerUpdater,
}: ShopRoomOverlayProps) {
  const markerRefs = useRef<Partial<Record<AuraId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    onRegisterMarkerUpdater((positions) => {
      for (const aura of DISPLAY_AURAS) {
        const el = markerRefs.current[aura.id];
        if (!el) continue;
        const pos = positions[aura.id];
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

  const previewDef = previewAura ? getAuraDef(previewAura) : null;
  const isUnlocked = previewDef ? progress.unlockedAuras.includes(previewDef.id) : false;
  const isEquipped = previewDef ? progress.activeAura === previewDef.id : false;
  const canBuy = previewDef ? !isUnlocked && progress.coins >= previewDef.cost : false;

  return (
    <div className="no-touch-select pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-x">
      {/* Projected 3D Floating Labels above each glowing pedestal */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {DISPLAY_AURAS.map((aura) => {
          const unlocked = progress.unlockedAuras.includes(aura.id);
          const equipped = progress.activeAura === aura.id;
          const isPrev = previewAura === aura.id;

          return (
            <button
              key={aura.id}
              ref={(el) => {
                markerRefs.current[aura.id] = el;
              }}
              type="button"
              onClick={() => onSelectPreview(aura.id)}
              style={{ opacity: 0, left: 0, top: 0 }}
              className={`no-touch-select fixed flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-extrabold shadow-md transition-opacity duration-150 active:scale-95 ${
                isPrev
                  ? 'border-amber-400 bg-amber-400 text-slate-950'
                  : equipped
                    ? 'border-emerald-400/80 bg-[#102420]/90 text-white'
                    : 'border-white/20 bg-[#131227]/86 text-white hover:bg-[#221f3d]'
              }`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/80"
                style={{
                  background: `linear-gradient(135deg, ${aura.hex} 0%, ${aura.secondaryHex} 100%)`,
                }}
              />
              <span className="whitespace-nowrap">{aura.name}</span>
              {equipped ? (
                <Check
                  className={`h-3 w-3 shrink-0 ${
                    isPrev ? 'text-slate-900' : 'text-emerald-400'
                  }`}
                />
              ) : !unlocked ? (
                <span
                  className={`whitespace-nowrap text-[10px] font-bold tabular-nums ${
                    isPrev ? 'text-slate-800' : 'text-amber-300'
                  }`}
                >
                  {aura.cost}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Top Bar: Back to Beranda + Shop Title + Polos toggle + Coins + Mute */}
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
              Toko Aura
            </span>
            <span className="text-[10px] font-semibold text-slate-300">
              Preview langsung di karakter
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onSelectPreview(null);
              onBuyOrEquip('none');
            }}
            className={`no-touch-select pointer-events-auto flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-extrabold transition-colors active:scale-95 ${
              progress.activeAura === 'none'
                ? 'border-amber-400 bg-amber-400 text-slate-950'
                : 'hub-chip text-slate-200 hover:bg-white/15'
            }`}
          >
            {progress.activeAura === 'none' && <Check className="h-3 w-3" />}
            <span>Polos</span>
          </button>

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

      {/* Bottom Area: Hint OR Focused Preview/Buy/Equip Card */}
      <div className="relative z-10 flex items-end justify-end">
        {!previewDef && (
          <div className="mx-auto hub-chip rounded-2xl px-4 py-2 text-center text-xs font-bold text-slate-200">
            Ketuk pedestal aura di toko untuk <span className="text-white">preview</span>, beli, atau equip
          </div>
        )}

        {previewDef && previewDef.id !== 'none' && (
          <div className="pointer-events-auto animate-fade-in-up hub-glass w-full max-w-[300px] rounded-2xl p-3.5 text-white">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="h-8 w-8 shrink-0 rounded-full border-2 border-white/85 shadow-md"
                  style={{
                    background: `linear-gradient(135deg, ${previewDef.hex} 0%, ${previewDef.secondaryHex} 100%)`,
                  }}
                />
                <div>
                  <div className="flex items-center gap-1 text-[10px] font-bold text-amber-300">
                    <Sparkles className="h-3 w-3" />
                    <span>Preview di karakter</span>
                  </div>
                  <h2 className="text-sm font-extrabold leading-tight text-white">
                    {previewDef.name}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectPreview(null)}
                aria-label="Tutup preview"
                className="no-touch-select flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-2 text-[11px] font-medium text-slate-300">
              {previewDef.desc}
            </p>

            {isEquipped ? (
              <div className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/18 text-xs font-extrabold text-emerald-300">
                <Check className="h-4 w-4" />
                <span>Sedang Dipakai</span>
              </div>
            ) : isUnlocked ? (
              <button
                type="button"
                onClick={() => onBuyOrEquip(previewDef.id)}
                className="no-touch-select mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 text-xs font-extrabold text-slate-950 transition-transform hover:bg-amber-300 active:scale-[0.97]"
              >
                <Check className="h-4 w-4" />
                <span>Equip Aura</span>
              </button>
            ) : (
              <button
                type="button"
                aria-disabled={!canBuy}
                onClick={() => onBuyOrEquip(previewDef.id)}
                className={`no-touch-select mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold tabular-nums transition-transform active:scale-[0.97] ${
                  canBuy
                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                    : 'bg-white/8 text-slate-400 hover:bg-white/12'
                }`}
              >
                <Coins className="h-3.5 w-3.5" />
                <span>
                  {canBuy
                    ? `Beli & Equip (${previewDef.cost} Koin)`
                    : `Koin kurang (${previewDef.cost} Koin)`}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
