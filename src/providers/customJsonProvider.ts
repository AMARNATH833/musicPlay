import { MusicProvider, Track } from '../types/music';

interface CustomCatalogEntry {
  id?: string;
  title: string;
  artist: string;
  album?: string;
  durationSec?: number;
  artworkUrl?: string;
  streamUrl: string;
  genre?: string;
}

interface CustomCatalogPayload {
  name?: string;
  tracks?: CustomCatalogEntry[];
}

const DEFAULT_ARTWORK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#2e77d0"/><stop offset="100%" stop-color="#181818"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><path d="M125 95v92a24 24 0 1 1-16-22.6V115l86-18v70a24 24 0 1 1-16-22.6V95l-54 11z" fill="white" fill-opacity="0.9"/></svg>`
  );

function normalizeEntry(entry: CustomCatalogEntry, idx: number, catalogLabel: string): Track | null {
  if (!entry.streamUrl || !entry.title) return null;
  return {
    id: entry.id ? `custom-json:${entry.id}` : `custom-json:${idx}:${entry.title}`,
    title: entry.title,
    artist: entry.artist || 'Unknown Artist',
    album: entry.album || catalogLabel,
    durationSec: typeof entry.durationSec === 'number' ? entry.durationSec : 0,
    artworkUrl: entry.artworkUrl || DEFAULT_ARTWORK,
    streamUrl: entry.streamUrl,
    providerId: 'custom-json',
    providerLabel: catalogLabel,
    genre: entry.genre,
  };
}

async function loadCatalog(config: Record<string, string>, signal?: AbortSignal): Promise<Track[]> {
  const catalogUrl = (config.catalogUrl || '/catalog.json').trim() || '/catalog.json';
  const res = await fetch(catalogUrl, { signal });
  if (!res.ok) {
    throw new Error(`Custom catalog HTTP ${res.status} (${catalogUrl})`);
  }
  const data = (await res.json()) as CustomCatalogPayload | CustomCatalogEntry[];
  const list = Array.isArray(data) ? data : Array.isArray(data.tracks) ? data.tracks : [];
  const label = !Array.isArray(data) && data.name ? data.name : 'Custom Catalog';

  return list
    .map((item, idx) => normalizeEntry(item, idx, label))
    .filter((t): t is Track => t !== null);
}

export const customJsonProvider: MusicProvider = {
  meta: {
    id: 'custom-json',
    name: 'Custom JSON / Self-Hosted URL',
    tagline: 'Point to your own JSON song feed on GitHub, S3, R2, or your server',
    description:
      'Loads tracks from any CORS-enabled JSON endpoint or your site’s /catalog.json file. Ideal when you host your own MP3 library or plug in a custom backend API later.',
    supportsSearch: true,
    supportsFeatured: true,
    badge: 'Your Backend',
    fields: [
      {
        key: 'catalogUrl',
        label: 'Catalog JSON URL',
        type: 'url',
        placeholder: '/catalog.json',
        helperText:
          'Defaults to /catalog.json in this site. Replace with any remote JSON URL returning { "tracks": [...] }.',
      },
    ],
  },

  async getFeatured(config, signal) {
    return loadCatalog(config, signal);
  },

  async search(query, config, signal) {
    const tracks = await loadCatalog(config, signal);
    const q = query.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.album && t.album.toLowerCase().includes(q)) ||
        (t.genre && t.genre.toLowerCase().includes(q))
    );
  },
};
