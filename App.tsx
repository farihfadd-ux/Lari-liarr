import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw, X } from 'lucide-react';
import { GameHud } from './components/GameHud';
import { GameOverOverlay } from './components/GameOverOverlay';
import { GymRoomOverlay } from './components/GymRoomOverlay';
import { HomeHub } from './components/HomeHub';
import { PauseOverlay } from './components/PauseOverlay';
import { ShopRoomOverlay } from './components/ShopRoomOverlay';
import { LariLiarEngine } from './game/engine';
import type { GymStationId } from './game/gymRoom';
import {
  MAX_SKILL_LEVEL,
  computeRaceReward,
  getAuraDef,
  getSkillUpgradeCost,
  loadProgress,
  saveProgress,
  type AuraId,
  type PlayerProgressData,
  type SkillKey,
} from './game/progression';
import {
  RACE_DISTANCE,
  RELAY_SWEET_EARLY,
  RELAY_SWEET_LATE,
  RELAY_ZONE_EARLY,
  RELAY_ZONE_LATE,
  loadMuted,
  type HudSnapshot,
  type RaceFinishResult,
  type RaceMode,
} from './game/types';

function createInitialHud(mode: RaceMode): HudSnapshot {
  const runners = [
    { id: 'bima' as const, name: 'Bima', color: '#0d9488', distance: 0, progress: 0, finishTime: null },
    { id: 'player' as const, name: 'Kamu', color: '#e04236', distance: 0, progress: 0, finishTime: null },
    { id: 'sari' as const, name: 'Sari', color: '#d97706', distance: 0, progress: 0, finishTime: null },
  ];
  return {
    phase: 'menu',
    mode,
    countdown: null,
    rank: 1,
    distance: 0,
    raceDistance: RACE_DISTANCE,
    progress: 0,
    leg: 1,
    activeRunnerName: 'Kamu',
    activeRunnerColor: '#e04236',
    handover: {
      phase: 'inactive',
      zoneStart: 100 - RELAY_ZONE_EARLY,
      zoneEnd: 100 + RELAY_ZONE_LATE,
      sweetStart: 100 - RELAY_SWEET_EARLY,
      sweetEnd: 100 + RELAY_SWEET_LATE,
      progress: 0,
      lastRating: null,
      lastStaminaGain: 0,
      feedbackTimer: 0,
    },
    speedKmh: 0,
    topSpeedKmh: 0,
    stamina: 100,
    isSprinting: false,
    isBursting: false,
    isFatigued: false,
    elapsedTime: 0,
    finishTime: null,
    muted: loadMuted(),
    runners,
    standings: runners,
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LariLiarEngine | null>(null);
  const [progress, setProgress] = useState<PlayerProgressData>(() => loadProgress());
  const [raceMode, setRaceMode] = useState<RaceMode>(() => loadProgress().lastMode);
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHud(loadProgress().lastMode));
  const [finishResult, setFinishResult] = useState<RaceFinishResult | null>(null);
  const [hubView, setHubView] = useState<'home' | 'gym' | 'shop'>('home');
  const [selectedGymStation, setSelectedGymStation] = useState<GymStationId | null>(null);
  const [previewAura, setPreviewAura] = useState<AuraId | null>(null);
  const markerUpdaterRef = useRef<
    ((positions: Record<GymStationId, { x: number; y: number; visible: boolean }>) => void) | null
  >(null);
  const shopMarkerUpdaterRef = useRef<
    ((positions: Record<AuraId, { x: number; y: number; visible: boolean }>) => void) | null
  >(null);
  const [isPortraitMobile, setIsPortraitMobile] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.innerHeight > window.innerWidth &&
      window.innerWidth < 700
  );
  const [rotateHintDismissed, setRotateHintDismissed] = useState(false);
  const [curtainVisible, setCurtainVisible] = useState(false);
  const isTransitioningRef = useRef(false);
  const transitionTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      transitionTimersRef.current.forEach((id) => window.clearTimeout(id));
      transitionTimersRef.current = [];
    };
  }, []);

  const runRoomTransition = useCallback((swapFn: () => void) => {
    if (isTransitioningRef.current) return;
    isTransitioningRef.current = true;
    setCurtainVisible(true);

    const swapTimer = window.setTimeout(() => {
      swapFn();
      engineRef.current?.forceRender();

      const revealTimer = window.setTimeout(() => {
        setCurtainVisible(false);

        const unlockTimer = window.setTimeout(() => {
          isTransitioningRef.current = false;
        }, 190);
        transitionTimersRef.current.push(unlockTimer);
      }, 36);
      transitionTimersRef.current.push(revealTimer);
    }, 125);
    transitionTimersRef.current.push(swapTimer);
  }, []);

  const progressRef = useRef<PlayerProgressData>(progress);
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    const checkOrientation = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 700;
      setIsPortraitMobile(portrait);
      if (!portrait) setRotateHintDismissed(false);
    };
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const handleRaceFinish = useCallback(
    (
      raw: Omit<
        RaceFinishResult,
        'baseCoins' | 'bonusCoins' | 'totalCoins' | 'isNewBest'
      >
    ) => {
      const current = progressRef.current;
      const isRelay = raw.mode === 'relay';
      const prevBest = isRelay ? current.bestRelayTimeSec : current.bestTimeSec;
      const isNewBest = prevBest === null || raw.finishTime < prevBest;
      const reward = computeRaceReward(
        raw.rank,
        isNewBest,
        current.activeAura,
        raw.mode,
        raw.perfectHandovers
      );

      const updated: PlayerProgressData = {
        ...current,
        coins: current.coins + reward.totalCoins,
        bestDistance: Math.max(current.bestDistance, Math.floor(raw.distance)),
        bestTimeSec: !isRelay && isNewBest ? raw.finishTime : current.bestTimeSec,
        bestRelayTimeSec:
          isRelay && isNewBest ? raw.finishTime : current.bestRelayTimeSec,
      };
      progressRef.current = updated;
      saveProgress(updated);
      setProgress(updated);
      setFinishResult({
        ...raw,
        isNewBest,
        baseCoins: reward.baseCoins,
        bonusCoins: reward.bonusCoins,
        totalCoins: reward.totalCoins,
      });
    },
    []
  );

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initial = progressRef.current;
    const engine = new LariLiarEngine(
      container,
      (snapshot) => {
        setHud(snapshot);
      },
      handleRaceFinish,
      initial.skills,
      initial.activeAura
    );
    engine.setRaceMode(initial.lastMode);
    engineRef.current = engine;
    engine.setGymCallbacks(
      (station) => {
        setSelectedGymStation(station);
      },
      (positions) => {
        markerUpdaterRef.current?.(positions);
      }
    );
    engine.setShopCallbacks(
      (auraId) => {
        setPreviewAura(auraId);
      },
      (positions) => {
        shopMarkerUpdaterRef.current?.(positions);
      }
    );

    // Prevent Android Chrome double-tap zoom on the non-button canvas surface
    let lastTouchEnd = 0;
    const preventDoubleTapZoom = (e: TouchEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest('button')) {
        lastTouchEnd = Date.now();
        return;
      }
      const now = Date.now();
      if (now - lastTouchEnd <= 320) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    };
    const preventGesture = (e: Event) => e.preventDefault();

    document.addEventListener('touchend', preventDoubleTapZoom, { passive: false });
    document.addEventListener('gesturestart', preventGesture);

    // Auto-unlock Web Audio on the very first user gesture anywhere in the app
    const unlockFirstGesture = () => {
      engine.unlockAudio();
    };
    window.addEventListener('pointerdown', unlockFirstGesture, {
      once: true,
      capture: true,
    });
    window.addEventListener('keydown', unlockFirstGesture, {
      once: true,
      capture: true,
    });

    return () => {
      document.removeEventListener('touchend', preventDoubleTapZoom);
      document.removeEventListener('gesturestart', preventGesture);
      window.removeEventListener('pointerdown', unlockFirstGesture, { capture: true });
      window.removeEventListener('keydown', unlockFirstGesture, { capture: true });
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleRaceFinish]);

  const handleUpgradeSkill = useCallback((skill: SkillKey) => {
    const prev = progressRef.current;
    const level = prev.skills[skill];
    const cost = getSkillUpgradeCost(level);
    if (cost === null || level >= MAX_SKILL_LEVEL) {
      return;
    }
    if (prev.coins < cost) {
      engineRef.current?.playErrorBuzzSfx();
      return;
    }
    const next: PlayerProgressData = {
      ...prev,
      coins: prev.coins - cost,
      skills: {
        ...prev.skills,
        [skill]: level + 1,
      },
    };
    progressRef.current = next;
    saveProgress(next);
    setProgress(next);
    engineRef.current?.applyLoadout(next.skills, next.activeAura);
    engineRef.current?.playUpgradeSfx();
  }, []);

  const handleSelectOrBuyAura = useCallback((auraId: AuraId) => {
    const prev = progressRef.current;
    const alreadyUnlocked = prev.unlockedAuras.includes(auraId);
    let next: PlayerProgressData;
    if (alreadyUnlocked) {
      next = { ...prev, activeAura: auraId };
      engineRef.current?.playEquipSfx();
    } else {
      const def = getAuraDef(auraId);
      if (prev.coins < def.cost) {
        engineRef.current?.playErrorBuzzSfx();
        return;
      }
      next = {
        ...prev,
        coins: prev.coins - def.cost,
        unlockedAuras: [...prev.unlockedAuras, auraId],
        activeAura: auraId,
      };
      engineRef.current?.playCoinBuySfx();
    }
    progressRef.current = next;
    saveProgress(next);
    setProgress(next);
    engineRef.current?.applyLoadout(next.skills, next.activeAura);
  }, []);

  const handleEarnDrillCoins = useCallback((amount: number) => {
    if (amount <= 0) return;
    setProgress((prev) => {
      const next: PlayerProgressData = {
        ...prev,
        coins: prev.coins + amount,
      };
      progressRef.current = next;
      saveProgress(next);
      return next;
    });
  }, []);

  const handleDrillPulse = useCallback(
    (success: boolean, chargeStep: number, isSetBonus: boolean) => {
      engineRef.current?.triggerPumpPulse(success, chargeStep, isSetBonus);
    },
    []
  );

  useEffect(() => {
    engineRef.current?.setMenuSpaceBlocked(
      hud.phase === 'menu' && hubView === 'gym' && selectedGymStation === 'drill'
    );
  }, [hud.phase, hubView, selectedGymStation]);

  const handleEnterGym = useCallback(() => {
    engineRef.current?.playNavClick();
    runRoomTransition(() => {
      setHubView('gym');
      setSelectedGymStation(null);
      setPreviewAura(null);
      engineRef.current?.setSelectedGymStation(null);
      engineRef.current?.setPreviewAura(null);
      engineRef.current?.setHubSceneMode('gym');
    });
  }, [runRoomTransition]);

  const handleEnterShop = useCallback(() => {
    engineRef.current?.playNavClick();
    runRoomTransition(() => {
      setHubView('shop');
      setSelectedGymStation(null);
      setPreviewAura(null);
      engineRef.current?.setSelectedGymStation(null);
      engineRef.current?.setPreviewAura(null);
      engineRef.current?.setHubSceneMode('shop');
    });
  }, [runRoomTransition]);

  const handleLeaveRoom = useCallback(() => {
    engineRef.current?.playNavClick();
    runRoomTransition(() => {
      setHubView('home');
      setSelectedGymStation(null);
      setPreviewAura(null);
      engineRef.current?.setSelectedGymStation(null);
      engineRef.current?.setPreviewAura(null);
      engineRef.current?.setHubSceneMode('home');
    });
  }, [runRoomTransition]);

  const handleSelectGymStation = useCallback((station: GymStationId | null) => {
    setSelectedGymStation(station);
    if (!station) {
      engineRef.current?.playNavClick();
    }
    engineRef.current?.setSelectedGymStation(station);
  }, []);

  const handleSelectPreviewAura = useCallback((auraId: AuraId | null) => {
    engineRef.current?.playNavClick();
    setPreviewAura(auraId);
    engineRef.current?.setPreviewAura(auraId);
  }, []);

  const handleRegisterMarkerUpdater = useCallback(
    (
      updater: (
        positions: Record<GymStationId, { x: number; y: number; visible: boolean }>
      ) => void
    ) => {
      markerUpdaterRef.current = updater;
    },
    []
  );

  const handleRegisterShopMarkerUpdater = useCallback(
    (
      updater: (positions: Record<AuraId, { x: number; y: number; visible: boolean }>) => void
    ) => {
      shopMarkerUpdaterRef.current = updater;
    },
    []
  );

  const handleSelectMode = useCallback((mode: RaceMode) => {
    engineRef.current?.playNavClick();
    setRaceMode(mode);
    engineRef.current?.setRaceMode(mode);
    setProgress((prev) => {
      if (prev.lastMode === mode) return prev;
      const next: PlayerProgressData = { ...prev, lastMode: mode };
      progressRef.current = next;
      saveProgress(next);
      return next;
    });
  }, []);

  const handleStartRace = useCallback(() => {
    // Keep audio unlock and orientation lock synchronous inside the user gesture for Android Chrome
    engineRef.current?.unlockAudio();
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      orientation?.lock?.('landscape')?.catch(() => {});
    } catch {
      // Ignore unsupported orientation lock
    }
    const targetMode = progressRef.current.lastMode;
    runRoomTransition(() => {
      setFinishResult(null);
      setHubView('home');
      setSelectedGymStation(null);
      setPreviewAura(null);
      engineRef.current?.startGame(targetMode);
    });
  }, [runRoomTransition]);

  const handleBackHome = useCallback(() => {
    engineRef.current?.playNavClick();
    runRoomTransition(() => {
      setFinishResult(null);
      setHubView('home');
      setSelectedGymStation(null);
      setPreviewAura(null);
      engineRef.current?.goToMenu();
    });
  }, [runRoomTransition]);

  return (
    <main
      className="no-touch-select relative h-dvh w-screen overflow-hidden bg-[#141936]"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={mountRef}
        className="no-touch-select h-full w-full"
        aria-label="Lari Liar adu sprint 3 jalur lurus"
      />

      {hud.phase === 'menu' && hubView === 'home' && (
        <HomeHub
          progress={progress}
          raceMode={raceMode}
          muted={hud.muted}
          onSelectMode={handleSelectMode}
          onStartRace={handleStartRace}
          onEnterGym={handleEnterGym}
          onEnterShop={handleEnterShop}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {hud.phase === 'menu' && hubView === 'gym' && (
        <GymRoomOverlay
          progress={progress}
          muted={hud.muted}
          selectedStation={selectedGymStation}
          onSelectStation={handleSelectGymStation}
          onBackHome={handleLeaveRoom}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onUpgradeSkill={handleUpgradeSkill}
          onEarnDrillCoins={handleEarnDrillCoins}
          onDrillPulse={handleDrillPulse}
          onRegisterMarkerUpdater={handleRegisterMarkerUpdater}
        />
      )}

      {hud.phase === 'menu' && hubView === 'shop' && (
        <ShopRoomOverlay
          progress={progress}
          muted={hud.muted}
          previewAura={previewAura}
          onSelectPreview={handleSelectPreviewAura}
          onBuyOrEquip={handleSelectOrBuyAura}
          onBackHome={handleLeaveRoom}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onRegisterMarkerUpdater={handleRegisterShopMarkerUpdater}
        />
      )}

      {isPortraitMobile && !rotateHintDismissed && (
        <div className="pointer-events-auto fixed left-1/2 top-14 z-40 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-amber-400/40 bg-[#121629]/92 px-3.5 py-2 text-xs font-bold text-white shadow-lg">
          <RotateCw className="h-4 w-4 shrink-0 text-amber-400" />
          <span className="whitespace-nowrap">Putar HP ke mode landscape</span>
          <button
            type="button"
            onClick={() => setRotateHintDismissed(true)}
            aria-label="Tutup saran rotasi"
            className="no-touch-select ml-1 flex h-6 w-6 items-center justify-center rounded-lg bg-white/10 text-slate-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {(hud.phase === 'countdown' ||
        hud.phase === 'playing' ||
        hud.phase === 'paused') && (
        <GameHud
          hud={hud}
          onTogglePause={() => engineRef.current?.togglePause()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onSprintStart={() => engineRef.current?.setSprintHold(true)}
          onSprintEnd={() => engineRef.current?.setSprintHold(false)}
        />
      )}

      {hud.phase === 'paused' && (
        <PauseOverlay
          distance={hud.distance}
          raceDistance={hud.raceDistance}
          rank={hud.rank}
          legLabel={
            hud.mode === 'relay'
              ? `Leg ${hud.leg}/3 · ${hud.activeRunnerName}`
              : undefined
          }
          onResume={() => engineRef.current?.togglePause()}
          onRestart={handleStartRace}
          onHome={handleBackHome}
        />
      )}

      {hud.phase === 'finished' && finishResult && (
        <GameOverOverlay
          result={finishResult}
          bestTimeSec={
            finishResult.mode === 'relay'
              ? progress.bestRelayTimeSec
              : progress.bestTimeSec
          }
          onBackHome={handleBackHome}
          onRetry={handleStartRace}
        />
      )}

      {/* Lightweight opaque fade curtain for seamless 3D room disposal & mount transitions */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-50 bg-[#111528] transition-opacity duration-[180ms] ease-out ${
          curtainVisible
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
      />
    </main>
  );
}
