import { MusicProvider } from '../types/music';
import { audiusProvider } from './audiusProvider';
import { customJsonProvider } from './customJsonProvider';
import { itunesProvider } from './itunesProvider';
import { spotifyProvider } from './spotifyProvider';

/**
 * Pluggable Music Provider Registry
 *
 * To add a new online music source in the future (e.g., your own REST API,
 * Jamendo, Navidrome/Subsonic, Cloudflare R2, etc.):
 * 1. Create a file in `src/providers/` implementing `MusicProvider`.
 * 2. Add it to the `PROVIDERS` array below.
 */
export const PROVIDERS: MusicProvider[] = [
  spotifyProvider,
  audiusProvider,
  itunesProvider,
  customJsonProvider,
];

export const DEFAULT_PROVIDER_ID = audiusProvider.meta.id;

export function getProviderById(id: string): MusicProvider {
  return PROVIDERS.find((p) => p.meta.id === id) || PROVIDERS[0];
}
