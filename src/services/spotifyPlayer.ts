import { getValidSpotifyToken } from './spotifyAuth';

export interface SpotifyPlaybackState {
  paused: boolean;
  position: number;
  duration: number;
  track_window: {
    current_track?: {
      id: string;
      uri: string;
      name: string;
    };
    previous_tracks: { id: string }[];
  };
}

interface SpotifyPlayerInstance {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  addListener: (event: string, cb: (payload: unknown) => void) => boolean;
  removeListener: (event: string) => boolean;
  togglePlay: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  seek: (positionMs: number) => Promise<void>;
  setVolume: (volume: number) => Promise<void>;
  activateElement?: () => Promise<void>;
}

declare global {
  interface Window {
    Spotify?: {
      Player: new (options: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifyPlayerInstance;
    };
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

export interface SpotifyEngineCallbacks {
  onStateChange: (state: { paused: boolean; positionSec: number; durationSec: number }) => void;
  onTrackEnded: () => void;
  onError: (message: string) => void;
  onDeviceStatus?: (ready: boolean, deviceId: string | null) => void;
}

let sdkLoadPromise: Promise<void> | null = null;
let playerInstance: SpotifyPlayerInstance | null = null;
let activeDeviceId: string | null = null;
let connectPromise: Promise<string> | null = null;
let lastPositionMs = 0;
let lastTrackUri = '';
let endedLockForUri = '';

function loadSpotifySdkScript(): Promise<void> {
  if (window.Spotify?.Player) {
    return Promise.resolve();
  }
  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  sdkLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[src="https://sdk.scdn.co/spotify-player.js"]');
    if (existing && window.Spotify?.Player) {
      resolve();
      return;
    }

    const timeout = window.setTimeout(() => {
      sdkLoadPromise = null;
      reject(
        new Error(
          'Spotify Web Playback SDK timed out. Check if an ad-blocker is blocking sdk.scdn.co.'
        )
      );
    }, 12000);

    window.onSpotifyWebPlaybackSDKReady = () => {
      window.clearTimeout(timeout);
      resolve();
    };

    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeout);
        sdkLoadPromise = null;
        reject(new Error('Failed to load Spotify Web Playback SDK (sdk.scdn.co).'));
      };
      document.body.appendChild(script);
    }
  });

  return sdkLoadPromise;
}

export async function ensureSpotifyPlayerReady(
  clientId: string | undefined,
  initialVolume: number,
  callbacks: SpotifyEngineCallbacks
): Promise<{ player: SpotifyPlayerInstance; deviceId: string }> {
  await loadSpotifySdkScript();

  if (playerInstance && activeDeviceId) {
    return { player: playerInstance, deviceId: activeDeviceId };
  }

  if (connectPromise && playerInstance) {
    const deviceId = await connectPromise;
    return { player: playerInstance, deviceId };
  }

  if (!window.Spotify?.Player) {
    throw new Error('Spotify SDK did not initialize properly.');
  }

  connectPromise = new Promise<string>((resolve, reject) => {
    const player = new window.Spotify!.Player({
      name: 'SoundWave Web Player',
      getOAuthToken: (cb) => {
        void getValidSpotifyToken(clientId)
          .then((token) => cb(token))
          .catch((err) => {
            callbacks.onError(err instanceof Error ? err.message : 'Spotify token error');
          });
      },
      volume: initialVolume,
    });

    playerInstance = player;

    const readyTimeout = window.setTimeout(() => {
      connectPromise = null;
      reject(new Error('Spotify player device took too long to connect.'));
    }, 15000);

    player.addListener('ready', (payload) => {
      const { device_id } = payload as { device_id: string };
      window.clearTimeout(readyTimeout);
      activeDeviceId = device_id;
      callbacks.onDeviceStatus?.(true, device_id);
      resolve(device_id);
    });

    player.addListener('not_ready', () => {
      activeDeviceId = null;
      callbacks.onDeviceStatus?.(false, null);
    });

    player.addListener('initialization_error', (payload) => {
      const { message } = payload as { message: string };
      window.clearTimeout(readyTimeout);
      connectPromise = null;
      callbacks.onError(`Spotify initialization error: ${message}`);
      reject(new Error(message));
    });

    player.addListener('authentication_error', (payload) => {
      const { message } = payload as { message: string };
      window.clearTimeout(readyTimeout);
      connectPromise = null;
      callbacks.onError(`Spotify authentication error: ${message}`);
      reject(new Error(message));
    });

    player.addListener('account_error', (payload) => {
      const { message } = payload as { message: string };
      window.clearTimeout(readyTimeout);
      connectPromise = null;
      const friendly =
        'Spotify Premium is required to stream full-length tracks in the browser via Spotify Web Playback SDK.';
      callbacks.onError(`${friendly} (${message})`);
      reject(new Error(friendly));
    });

    player.addListener('playback_error', (payload) => {
      const { message } = payload as { message: string };
      callbacks.onError(`Spotify playback error: ${message}`);
    });

    player.addListener('player_state_changed', (payload) => {
      const state = payload as SpotifyPlaybackState | null;
      if (!state) return;

      const currentUri = state.track_window?.current_track?.uri || '';
      const ended =
        state.paused &&
        state.position === 0 &&
        lastPositionMs > 1000 &&
        currentUri === lastTrackUri &&
        endedLockForUri !== currentUri;

      if (ended) {
        endedLockForUri = currentUri;
        lastPositionMs = 0;
        callbacks.onTrackEnded();
        return;
      }

      if (state.position > 0 && currentUri === endedLockForUri) {
        endedLockForUri = '';
      }

      lastPositionMs = state.position;
      lastTrackUri = currentUri;

      callbacks.onStateChange({
        paused: state.paused,
        positionSec: (state.position || 0) / 1000,
        durationSec: (state.duration || 0) / 1000,
      });
    });

    void player.connect().then((ok) => {
      if (!ok) {
        window.clearTimeout(readyTimeout);
        connectPromise = null;
        reject(new Error('Could not connect to Spotify Web Playback SDK.'));
      }
    });
  });

  const deviceId = await connectPromise;
  return { player: playerInstance!, deviceId };
}

export async function playSpotifyTrackUri(
  uri: string,
  clientId: string | undefined,
  initialVolume: number,
  callbacks: SpotifyEngineCallbacks
): Promise<void> {
  const { player, deviceId } = await ensureSpotifyPlayerReady(clientId, initialVolume, callbacks);

  // Unlock browser audio inside click gesture if available
  try {
    await player.activateElement?.();
  } catch {
    // Ignore if unsupported
  }

  endedLockForUri = '';
  lastPositionMs = 0;
  lastTrackUri = uri;

  const token = await getValidSpotifyToken(clientId);
  const res = await fetch(
    `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ uris: [uri] }),
    }
  );

  if (!res.ok) {
    let msg = `Spotify playback HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: { message?: string; reason?: string } };
      if (data?.error?.reason === 'PREMIUM_REQUIRED' || res.status === 403) {
        msg = 'Spotify Premium is required to play full-length Spotify tracks in the browser.';
      } else if (data?.error?.message) {
        msg = data.error.message;
      }
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
}

export async function toggleSpotifyPlayback(): Promise<void> {
  await playerInstance?.togglePlay();
}

export async function pauseSpotifyPlayback(): Promise<void> {
  try {
    await playerInstance?.pause();
  } catch {
    // Ignore if not playing
  }
}

export async function seekSpotifyPlayback(seconds: number): Promise<void> {
  await playerInstance?.seek(Math.max(0, Math.floor(seconds * 1000)));
}

export async function setSpotifyPlayerVolume(volume: number): Promise<void> {
  try {
    await playerInstance?.setVolume(Math.max(0, Math.min(1, volume)));
  } catch {
    // Ignore if not connected yet
  }
}

export function disconnectSpotifyPlayer(): void {
  try {
    playerInstance?.disconnect();
  } catch {
    // Ignore
  }
  playerInstance = null;
  activeDeviceId = null;
  connectPromise = null;
}
