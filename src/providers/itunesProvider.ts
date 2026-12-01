import { MusicProvider, Track } from '../types/music';

interface ItunesResult {
  trackId: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  trackTimeMillis?: number;
  artworkUrl100?: string;
  previewUrl?: string;
  primaryGenreName?: string;
  trackViewUrl?: string;
}

function upscaleArtwork(url?: string): string {
  if (!url) {
    return 'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#282828"/><text x="150" y="165" font-family="sans-serif" font-size="64" text-anchor="middle" fill="#1db954">♪</text></svg>`
      );
  }
  return url.replace(/100x100bb/i, '600x600bb');
}

function mapItunesTrack(item: ItunesResult): Track | null {
  if (!item.previewUrl) return null;
  return {
    id: `itunes:${item.trackId}`,
    title: item.trackName || 'Unknown Track',
    artist: item.artistName || 'Unknown Artist',
    album: item.collectionName,
    durationSec: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 30,
    artworkUrl: upscaleArtwork(item.artworkUrl100),
    streamUrl: item.previewUrl,
    providerId: 'itunes',
    providerLabel: 'iTunes Previews',
    genre: item.primaryGenreName,
    externalUrl: item.trackViewUrl,
  };
}

async function queryItunes(term: string, country: string, limit: number, signal?: AbortSignal): Promise<Track[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&country=${encodeURIComponent(country)}&limit=${limit}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`iTunes HTTP ${res.status}`);
  }
  const data = (await res.json()) as { results?: ItunesResult[] };
  return (data.results || [])
    .map(mapItunesTrack)
    .filter((t): t is Track => t !== null);
}

export const itunesProvider: MusicProvider = {
  meta: {
    id: 'itunes',
    name: 'iTunes Global Catalog',
    tagline: 'Search mainstream songs worldwide (30s high-quality previews)',
    description:
      'Queries the public Apple iTunes Search API for almost any mainstream song, artist, or album. Streams 30-second AAC previews without needing an API key.',
    supportsSearch: true,
    supportsFeatured: true,
    badge: '30s Previews',
    fields: [
      {
        key: 'country',
        label: 'Storefront Country Code',
        type: 'text',
        placeholder: 'US',
        helperText: 'Two-letter country code such as US, IN, GB, JP.',
      },
      {
        key: 'featuredQuery',
        label: 'Default Home Search Term',
        type: 'text',
        placeholder: 'lofi chill hits',
        helperText: 'Used to populate your Home feed when no search query is entered.',
      },
    ],
  },

  async getFeatured(config, signal) {
    const country = (config.country || 'US').trim().toUpperCase() || 'US';
    const term = (config.featuredQuery || 'top hits').trim() || 'top hits';
    return queryItunes(term, country, 24, signal);
  },

  async search(query, config, signal) {
    const country = (config.country || 'US').trim().toUpperCase() || 'US';
    const q = query.trim();
    if (!q) return this.getFeatured(config, signal);
    return queryItunes(q, country, 30, signal);
  },
};
