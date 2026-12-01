import { DEFAULT_PROVIDER_ID } from '../providers/registry';
import { ProviderConfigMap, RepeatMode, Track, UserPlaylist } from '../types/music';

const KEYS = {
  liked: 'soundwave:liked:v1',
  playlists: 'soundwave:playlists:v1',
  customTracks: 'soundwave:customTracks:v1',
  recent: 'soundwave:recent:v1',
  providerId: 'soundwave:providerId:v1',
  providerConfigs: 'soundwave:providerConfigs:v1',
  prefs: 'soundwave:prefs:v1',
};

export interface PlayerPrefs {
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
}

const DEFAULT_PREFS: PlayerPrefs = {
  volume: 0.8,
  muted: false,
  shuffle: false,
  repeat: 'off',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export const storage = {
  getLikedTracks: (): Track[] => readJson<Track[]>(KEYS.liked, []),
  saveLikedTracks: (tracks: Track[]) => writeJson(KEYS.liked, tracks),

  getPlaylists: (): UserPlaylist[] => readJson<UserPlaylist[]>(KEYS.playlists, []),
  savePlaylists: (playlists: UserPlaylist[]) => writeJson(KEYS.playlists, playlists),

  getCustomTracks: (): Track[] => readJson<Track[]>(KEYS.customTracks, []),
  saveCustomTracks: (tracks: Track[]) => writeJson(KEYS.customTracks, tracks),

  getRecentTracks: (): Track[] => readJson<Track[]>(KEYS.recent, []),
  saveRecentTracks: (tracks: Track[]) => writeJson(KEYS.recent, tracks),

  getActiveProviderId: (): string => readJson<string>(KEYS.providerId, DEFAULT_PROVIDER_ID),
  saveActiveProviderId: (id: string) => writeJson(KEYS.providerId, id),

  getProviderConfigs: (): ProviderConfigMap => readJson<ProviderConfigMap>(KEYS.providerConfigs, {}),
  saveProviderConfigs: (configs: ProviderConfigMap) => writeJson(KEYS.providerConfigs, configs),

  getPrefs: (): PlayerPrefs => ({ ...DEFAULT_PREFS, ...readJson<Partial<PlayerPrefs>>(KEYS.prefs, {}) }),
  savePrefs: (prefs: PlayerPrefs) => writeJson(KEYS.prefs, prefs),
};

export interface LibraryBackup {
  version: 1;
  exportedAt: string;
  likedTracks: Track[];
  playlists: UserPlaylist[];
  customTracks: Track[];
  activeProviderId: string;
  providerConfigs: ProviderConfigMap;
}

export function createBackupPayload(): LibraryBackup {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    likedTracks: storage.getLikedTracks(),
    playlists: storage.getPlaylists(),
    customTracks: storage.getCustomTracks(),
    activeProviderId: storage.getActiveProviderId(),
    providerConfigs: storage.getProviderConfigs(),
  };
}
