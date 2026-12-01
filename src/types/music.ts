export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  durationSec: number;
  artworkUrl: string;
  streamUrl: string;
  providerId: string;
  providerLabel: string;
  genre?: string;
  externalUrl?: string;
  spotifyUri?: string;
  addedAt?: number;
}

export interface UserPlaylist {
  id: string;
  name: string;
  description: string;
  tracks: Track[];
  createdAt: number;
  artworkUrl?: string;
}

export type RepeatMode = 'off' | 'all' | 'one';

export type ProviderFieldType = 'text' | 'url' | 'password';

export interface ProviderConfigField {
  key: string;
  label: string;
  type: ProviderFieldType;
  placeholder?: string;
  helperText?: string;
}

export interface ProviderMeta {
  id: string;
  name: string;
  tagline: string;
  description: string;
  supportsSearch: boolean;
  supportsFeatured: boolean;
  badge: string;
  fields?: ProviderConfigField[];
}

export type ProviderConfigMap = Record<string, Record<string, string>>;

export interface MusicProvider {
  meta: ProviderMeta;
  getFeatured: (config: Record<string, string>, signal?: AbortSignal) => Promise<Track[]>;
  search: (query: string, config: Record<string, string>, signal?: AbortSignal) => Promise<Track[]>;
  resolveStreamUrl?: (track: Track, config: Record<string, string>) => Promise<string>;
}
