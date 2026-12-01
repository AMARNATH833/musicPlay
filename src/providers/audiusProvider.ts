import { MusicProvider, Track } from '../types/music';

const FALLBACK_HOSTS = [
  'https://api.audius.co',
  'https://discoveryprovider.audius.co',
  'https://discoveryprovider2.audius.co',
  'https://discoveryprovider3.audius.co',
];

const APP_NAME = 'SoundWavePersonalPlayer';

let cachedHost: string | null = null;

interface AudiusArtwork {
  '150x150'?: string;
  '480x480'?: string;
  '1000x1000'?: string;
}

interface AudiusTrackRaw {
  id: string;
  title: string;
  duration?: number;
  genre?: string;
  permalink?: string;
  artwork?: AudiusArtwork;
  user?: {
    name?: string;
    handle?: string;
  };
}

async function resolveAudiusHost(customHost?: string, signal?: AbortSignal): Promise<string> {
  if (customHost && customHost.trim()) {
    return customHost.trim().replace(/\/+$/, '');
  }
  if (cachedHost) {
    return cachedHost;
  }

  try {
    const res = await fetch('https://api.audius.co', { signal });
    if (res.ok) {
      const json = (await res.json()) as { data?: string[] };
      if (Array.isArray(json.data) && json.data.length > 0) {
        cachedHost = json.data[0].replace(/\/+$/, '');
        return cachedHost;
      }
    }
  } catch {
    // Fall through to known discovery nodes
  }

  cachedHost = FALLBACK_HOSTS[0];
  return cachedHost;
}

function getArtwork(artwork?: AudiusArtwork): string {
  return (
    artwork?.['480x480'] ||
    artwork?.['1000x1000'] ||
    artwork?.['150x150'] ||
    'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1db954"/><stop offset="100%" stop-color="#121212"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><circle cx="150" cy="150" r="56" fill="none" stroke="white" stroke-opacity="0.7" stroke-width="10"/><circle cx="150" cy="150" r="14" fill="white" fill-opacity="0.85"/></svg>`
      )
  );
}

function mapAudiusTrack(item: AudiusTrackRaw, host: string): Track {
  return {
    id: `audius:${item.id}`,
    title: item.title || 'Untitled Track',
    artist: item.user?.name || item.user?.handle || 'Unknown Artist',
    album: item.genre ? `${item.genre} · Audius` : 'Audius',
    durationSec: typeof item.duration === 'number' ? item.duration : 0,
    artworkUrl: getArtwork(item.artwork),
    streamUrl: `${host}/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=${APP_NAME}`,
    providerId: 'audius',
    providerLabel: 'Audius',
    genre: item.genre,
    externalUrl: item.permalink ? `https://audius.co${item.permalink}` : undefined,
  };
}

async function fetchWithHostFallback(
  path: string,
  customHost?: string,
  signal?: AbortSignal
): Promise<{ items: AudiusTrackRaw[]; host: string }> {
  const primary = await resolveAudiusHost(customHost, signal);
  const candidates = customHost?.trim()
    ? [primary]
    : [primary, ...FALLBACK_HOSTS.filter((h) => h !== primary)];

  let lastError: unknown;
  for (const host of candidates) {
    try {
      const res = await fetch(`${host}${path}`, { signal });
      if (!res.ok) {
        throw new Error(`Audius HTTP ${res.status}`);
      }
      const json = (await res.json()) as { data?: AudiusTrackRaw[] };
      cachedHost = host;
      return { items: Array.isArray(json.data) ? json.data : [], host };
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Unable to reach Audius');
}

export const audiusProvider: MusicProvider = {
  meta: {
    id: 'audius',
    name: 'Audius Open Music',
    tagline: 'Full-length independent & electronic tracks online (no API key)',
    description:
      'Streams full-length songs from the public Audius discovery network. Great default online source with artwork, trending charts, and instant search.',
    supportsSearch: true,
    supportsFeatured: true,
    badge: 'Full Tracks',
    fields: [
      {
        key: 'host',
        label: 'Custom Discovery Node (optional)',
        type: 'url',
        placeholder: 'https://discoveryprovider.audius.co',
        helperText: 'Leave blank to auto-select a healthy Audius discovery node.',
      },
    ],
  },

  async getFeatured(config, signal) {
    const { items, host } = await fetchWithHostFallback(
      `/v1/tracks/trending?limit=24&app_name=${APP_NAME}`,
      config.host,
      signal
    );
    return items.map((item) => mapAudiusTrack(item, host));
  },

  async search(query, config, signal) {
    const q = query.trim();
    if (!q) return this.getFeatured(config, signal);
    const { items, host } = await fetchWithHostFallback(
      `/v1/tracks/search?query=${encodeURIComponent(q)}&limit=30&app_name=${APP_NAME}`,
      config.host,
      signal
    );
    return items.map((item) => mapAudiusTrack(item, host));
  },
};
