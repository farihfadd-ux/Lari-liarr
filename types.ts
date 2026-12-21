export type GamePhase = 'menu' | 'countdown' | 'playing' | 'paused' | 'finished';

export type RaceMode = 'sprint' | 'relay';

export type CountdownLabel = '3' | '2' | '1' | 'GAS!' | null;

export type HandoverPhase = 'inactive' | 'armed' | 'ready_rehold';

export type HandoverRating = 'perfect' | 'good' | 'miss' | null;

export interface HandoverHudState {
  phase: HandoverPhase;
  zoneStart: number;
  zoneEnd: number;
  sweetStart: number;
  sweetEnd: number;
  progress: number; // 0..1 position inside [zoneStart..zoneEnd]
  lastRating: HandoverRating;
  lastStaminaGain: number;
  feedbackTimer: number; // >0 while showing toast
}

export interface RunnerProgress {
  id: 'player' | 'bima' | 'sari';
  name: string;
  activeRunnerName?: string;
  leg?: 1 | 2 | 3;
  color: string;
  distance: number; // 0..RACE_DISTANCE
  progress: number; // 0..1
  finishTime: number | null;
}

export interface RaceFinishResult {
  mode: RaceMode;
  rank: 1 | 2 | 3;
  distance: number;
  finishTime: number;
  topSpeedKmh: number;
  perfectHandovers: number;
  totalHandovers: number;
  isNewBest: boolean;
  baseCoins: number;
  bonusCoins: number;
  totalCoins: number;
  standings: RunnerProgress[];
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: RaceMode;
  countdown: CountdownLabel;
  rank: 1 | 2 | 3;
  distance: number;
  raceDistance: number;
  progress: number; // 0..1
  leg: 1 | 2 | 3;
  activeRunnerName: string;
  activeRunnerColor: string;
  handover: HandoverHudState;
  speedKmh: number;
  topSpeedKmh: number;
  stamina: number; // 0..100
  isSprinting: boolean;
  isBursting: boolean;
  isFatigued: boolean;
  elapsedTime: number;
  finishTime: number | null;
  muted: boolean;
  runners: RunnerProgress[];
  standings: RunnerProgress[];
}

export const RACE_DISTANCE = 300;
export const RELAY_LEG_LENGTH = 100;
export const RELAY_HANDOVER_POINTS = [100, 200] as const;
export const RELAY_ZONE_EARLY = 10; // zone starts at 90m / 190m
export const RELAY_ZONE_LATE = 4; // zone ends at 104m / 204m
export const RELAY_SWEET_EARLY = 6; // sweet spot 94m..100m / 194m..200m
export const RELAY_SWEET_LATE = 0;

export const LANE_WIDTH = 2.9;
export const LANE_X = [-LANE_WIDTH, 0, LANE_WIDTH] as const;
export const ROAD_WIDTH = 9.8;
export const CURB_WIDTH = 0.42;
export const SIDEWALK_WIDTH = 3.8;
export const WORLD_LOOP_LENGTH = 240;

// Base sprint physics (enhanced by Gym skill levels)
export const CRUISE_SPEED = 13.4;
export const SPRINT_SPEED = 21.8;
export const BURST_SPEED = 26.8;
export const FATIGUE_SPEED = 10.6;

const STORAGE_MUTED_KEY = 'lari_liar_muted_v1';

export function loadMuted(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  return `${safe.toFixed(2)} dtk`;
}
