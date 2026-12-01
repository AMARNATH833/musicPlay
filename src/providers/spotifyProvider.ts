import { getValidSpotifyToken } from '../services/spotifyAuth';
import { MusicProvider, Track } from '../types/music';
import { FALLBACK_ARTWORK } from '../utils/format';

interface SpotifyImage {
  url: string;
}

interface SpotifyArtist {
  name: string;
}

interface SpotifyTrackRaw {
  id: string;
  uri: string;
  name: string;
  duration_ms: number;
  preview_url?: string | null;
  external_urls?: { spotify?: string };
  artists: SpotifyArtist[];
  album?: {
    name?: string;
    images?: SpotifyImage[];
  };
}

function mapSpotifyTrack(item: SpotifyTrackRaw): Track {
  const art = item.album?.images?.[0]?.url || item.album?.images?.[1]?.url || FALLBACK_ARTWORK;
  return {
    id: `spotify:${item.id}`,
    title: item.name || 'Untitled Track',
    artist: item.artists?.map((a) => a.name).join(', ') || 'Unknown Artist',
    album: item.album?.name || 'Spotify',
    durationSec: Math.round((item.duration_ms || 0) / 1000),
    artworkUrl: art,
    streamUrl: item.preview_url || '',
    spotifyUri: item.uri,
    providerId: 'spotify',
    providerLabel: 'Spotify',
    externalUrl: item.external_urls?.spotify,
  };
}

async function spotifyFetch<T>(
  url: string,
  clientId?: string,
  signal?: AbortSignal
): Promise<T> {
  const token = await getValidSpotifyToken(clientId);
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });

  if (!res.ok) {
    let message = `Spotify API HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) message = errBody.error.message;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export const spotifyProvider: MusicProvider = {
  meta: {
    id: 'spotify',
    name: 'Spotify (Official API + SDK)',
    tagline: 'Full-length global catalog in all languages (requires your Client ID + Premium)',
    description:
      'Connects directly to Spotify using OAuth 2.0 PKCE and streams full-length tracks in the browser via the Spotify Web Playback SDK.',
    supportsSearch: true,
    supportsFeatured: true,
    badge: 'All Languages',
  },

  async getFeatured(config, signal) {
    try {
      const saved = await spotifyFetch<{ items?: { track: SpotifyTrackRaw | null }[] }>(
        'https://api.spotify.com/v1/me/tracks?limit=24',
        config.clientId,
        signal
      );
      const tracks = (saved.items || [])
        .map((entry) => entry.track)
        .filter((t): t is SpotifyTrackRaw => Boolean(t && t.uri));
      if (tracks.length > 0) {
        return tracks.map(mapSpotifyTrack);
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      // If user has no saved tracks or scope wasn't granted, fall back to global search
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('not connected') || msg.includes('expired')) {
        throw err;
      }
    }

    const searchRes = await spotifyFetch<{ tracks?: { items?: SpotifyTrackRaw[] } }>(
      'https://api.spotify.com/v1/search?q=top+hits&type=track&limit=24',
      config.clientId,
      signal
    );
    return (searchRes.tracks?.items || []).map(mapSpotifyTrack);
  },

  async search(query, config, signal) {
    const q = query.trim();
    if (!q) return this.getFeatured(config, signal);

    const marketParam = config.market?.trim()
      ? `&market=${encodeURIComponent(config.market.trim().toUpperCase())}`
      : '';

    const data = await spotifyFetch<{ tracks?: { items?: SpotifyTrackRaw[] } }>(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=30${marketParam}`,
      config.clientId,
      signal
    );
    return (data.tracks?.items || []).map(mapSpotifyTrack);
  },
};
