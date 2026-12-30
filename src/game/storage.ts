import type { MatchConfig } from './dominoEngine';

const STORAGE_KEY = 'domino_al_qahwa_prefs_v1';

export interface SavedPreferences {
  playerName: string;
  config: MatchConfig;
  muted: boolean;
  stats: {
    wins: number;
    matchesPlayed: number;
    bestScore: number;
  };
}

export const DEFAULT_PREFS: SavedPreferences = {
  playerName: 'أنت',
  config: {
    playerCount: 2,
    fourPlayerMode: 'teams',
    rule: 'classic',
    targetScore: 100,
    tableTheme: 'walnut',
    turnSeconds: 30,
    botDifficulty: 'medium',
  },
  muted: false,
  stats: {
    wins: 0,
    matchesPlayed: 0,
    bestScore: 0,
  },
};

export function loadPreferences(): SavedPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<SavedPreferences>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      config: {
        ...DEFAULT_PREFS.config,
        ...(parsed.config ?? {}),
      },
      stats: {
        ...DEFAULT_PREFS.stats,
        ...(parsed.stats ?? {}),
      },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePreferences(prefs: SavedPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or sandbox errors
  }
}
