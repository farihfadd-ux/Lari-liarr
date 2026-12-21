export type AuraId =
  | 'none'
  | 'fajar_emas'
  | 'neon_cyan'
  | 'solar_flare'
  | 'shadow_void'
  | 'jade_pulse';
export type SkillKey = 'speed' | 'stamina' | 'acceleration';

export interface SkillLevels {
  speed: number; // 1..5
  stamina: number; // 1..5
  acceleration: number; // 1..5
}

export interface AuraDefinition {
  id: AuraId;
  name: string;
  desc: string;
  cost: number;
  hex: string;
  secondaryHex: string;
  colorNum: number;
  secondaryColorNum: number;
  coinBonusPct: number;
}

export interface SkillDefinition {
  key: SkillKey;
  name: string;
  shortLabel: string;
  desc: string;
}

export interface PlayerProgressData {
  coins: number;
  bestDistance: number;
  bestTimeSec: number | null;
  bestRelayTimeSec: number | null;
  lastMode: 'sprint' | 'relay';
  skills: SkillLevels;
  unlockedAuras: AuraId[];
  activeAura: AuraId;
}

export const MAX_SKILL_LEVEL = 5;

export const SKILL_DEFS: SkillDefinition[] = [
  {
    key: 'speed',
    name: 'Speed',
    shortLabel: 'Spd',
    desc: '+0.6 m/dtk top sprint per level',
  },
  {
    key: 'stamina',
    name: 'Stamina',
    shortLabel: 'Sta',
    desc: 'Lebih irit & pulih lebih cepat',
  },
  {
    key: 'acceleration',
    name: 'Acceleration',
    shortLabel: 'Acc',
    desc: 'Akselerasi & burst awal lebih tajam',
  },
];

export const AURA_DEFS: AuraDefinition[] = [
  {
    id: 'none',
    name: 'Polos',
    desc: 'Tanpa efek aura',
    cost: 0,
    hex: '#94a3b8',
    secondaryHex: '#e2e8f0',
    colorNum: 0x94a3b8,
    secondaryColorNum: 0xe2e8f0,
    coinBonusPct: 0,
  },
  {
    id: 'fajar_emas',
    name: 'Fajar Emas',
    desc: 'Cahaya emas fajar · +10% koin',
    cost: 100,
    hex: '#fbbf24',
    secondaryHex: '#fef3c7',
    colorNum: 0xfbbf24,
    secondaryColorNum: 0xfef3c7,
    coinBonusPct: 10,
  },
  {
    id: 'neon_cyan',
    name: 'Neon Cyan',
    desc: 'Cincin elektrik & trail kilat',
    cost: 120,
    hex: '#22d3ee',
    secondaryHex: '#cffafe',
    colorNum: 0x22d3ee,
    secondaryColorNum: 0xcffafe,
    coinBonusPct: 0,
  },
  {
    id: 'solar_flare',
    name: 'Solar Flare',
    desc: 'Bara api & percikan emas',
    cost: 180,
    hex: '#f97316',
    secondaryHex: '#fde047',
    colorNum: 0xf97316,
    secondaryColorNum: 0xfde047,
    coinBonusPct: 0,
  },
  {
    id: 'shadow_void',
    name: 'Shadow Void',
    desc: 'Halo ungu gelap & kabut void',
    cost: 260,
    hex: '#7c3aed',
    secondaryHex: '#c4b5fd',
    colorNum: 0x7c3aed,
    secondaryColorNum: 0x2e1065,
    coinBonusPct: 0,
  },
  {
    id: 'jade_pulse',
    name: 'Jade Pulse',
    desc: 'Gelombang zamrud · +15% koin',
    cost: 340,
    hex: '#10b981',
    secondaryHex: '#a7f3d0',
    colorNum: 0x10b981,
    secondaryColorNum: 0xa7f3d0,
    coinBonusPct: 15,
  },
];

export function getAuraDef(id: AuraId): AuraDefinition {
  return AURA_DEFS.find((a) => a.id === id) ?? AURA_DEFS[0];
}

export function getSkillUpgradeCost(currentLevel: number): number | null {
  if (currentLevel >= MAX_SKILL_LEVEL) return null;
  const costs = [60, 120, 210, 330];
  return costs[currentLevel - 1] ?? 330;
}

export function computeRaceReward(
  rank: 1 | 2 | 3,
  isNewBest: boolean,
  activeAura: AuraId,
  mode: 'sprint' | 'relay' = 'sprint',
  perfectHandovers = 0
): { baseCoins: number; bonusCoins: number; totalCoins: number } {
  const modeBonus = mode === 'relay' ? 15 : 0;
  const baseCoins = (rank === 1 ? 120 : rank === 2 ? 75 : 45) + modeBonus;
  const handoverBonus = mode === 'relay' ? perfectHandovers * 15 : 0;
  const recordBonus = isNewBest ? 30 : 0;
  const aura = getAuraDef(activeAura);
  const subtotal = baseCoins + recordBonus + handoverBonus;
  const auraBonus = Math.round((subtotal * aura.coinBonusPct) / 100);
  return {
    baseCoins,
    bonusCoins: recordBonus + handoverBonus + auraBonus,
    totalCoins: subtotal + auraBonus,
  };
}

const STORAGE_PROGRESS_KEY = 'lari_liar_progress_v1';

const DEFAULT_PROGRESS: PlayerProgressData = {
  coins: 120,
  bestDistance: 0,
  bestTimeSec: null,
  bestRelayTimeSec: null,
  lastMode: 'sprint',
  skills: {
    speed: 1,
    stamina: 1,
    acceleration: 1,
  },
  unlockedAuras: ['none'],
  activeAura: 'none',
};

function sanitizeLevel(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 1;
  return Math.min(MAX_SKILL_LEVEL, Math.max(1, Math.floor(num)));
}

function migrateAuraId(raw: unknown): AuraId | null {
  if (typeof raw !== 'string') return null;
  if (
    raw === 'none' ||
    raw === 'fajar_emas' ||
    raw === 'neon_cyan' ||
    raw === 'solar_flare' ||
    raw === 'shadow_void' ||
    raw === 'jade_pulse'
  ) {
    return raw;
  }
  // Backward compatibility with earlier aura IDs
  if (raw === 'bara' || raw === 'surya') return 'solar_flare';
  if (raw === 'zamrud') return 'jade_pulse';
  return null;
}

export function loadProgress(): PlayerProgressData {
  try {
    const raw = window.localStorage.getItem(STORAGE_PROGRESS_KEY);
    if (!raw) {
      return {
        ...DEFAULT_PROGRESS,
        skills: { ...DEFAULT_PROGRESS.skills },
        unlockedAuras: ['none'],
      };
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProgressData> & {
      skills?: { speed?: unknown; stamina?: unknown; acceleration?: unknown; burst?: unknown };
    };
    const migratedUnlocked = Array.isArray(parsed.unlockedAuras)
      ? parsed.unlockedAuras
          .map(migrateAuraId)
          .filter((id): id is AuraId => id !== null)
      : [];
    const unlocked = Array.from(new Set<AuraId>(['none', ...migratedUnlocked]));
    const migratedActive = migrateAuraId(parsed.activeAura);
    const activeAura: AuraId =
      migratedActive && unlocked.includes(migratedActive) ? migratedActive : 'none';

    return {
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) && parsed.coins >= 0
          ? Math.floor(parsed.coins)
          : DEFAULT_PROGRESS.coins,
      bestDistance:
        typeof parsed.bestDistance === 'number' &&
        Number.isFinite(parsed.bestDistance) &&
        parsed.bestDistance >= 0
          ? Math.floor(parsed.bestDistance)
          : 0,
      bestTimeSec:
        typeof parsed.bestTimeSec === 'number' &&
        Number.isFinite(parsed.bestTimeSec) &&
        parsed.bestTimeSec > 0
          ? parsed.bestTimeSec
          : null,
      bestRelayTimeSec:
        typeof parsed.bestRelayTimeSec === 'number' &&
        Number.isFinite(parsed.bestRelayTimeSec) &&
        parsed.bestRelayTimeSec > 0
          ? parsed.bestRelayTimeSec
          : null,
      lastMode: parsed.lastMode === 'relay' ? 'relay' : 'sprint',
      skills: {
        speed: sanitizeLevel(parsed.skills?.speed),
        stamina: sanitizeLevel(parsed.skills?.stamina),
        acceleration: sanitizeLevel(parsed.skills?.acceleration ?? parsed.skills?.burst),
      },
      unlockedAuras: unlocked,
      activeAura,
    };
  } catch {
    return {
      ...DEFAULT_PROGRESS,
      skills: { ...DEFAULT_PROGRESS.skills },
      unlockedAuras: ['none'],
    };
  }
}

export function saveProgress(data: PlayerProgressData): void {
  try {
    window.localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(data));
  } catch {
    // Ignore private mode / quota errors
  }
}
