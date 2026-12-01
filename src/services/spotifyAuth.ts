const STORAGE_KEYS = {
  token: 'soundwave:spotify:token:v1',
  verifier: 'soundwave:spotify:pkce_verifier',
  pendingClientId: 'soundwave:spotify:pending_client_id',
  profile: 'soundwave:spotify:profile:v1',
};

const SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-library-read',
  'playlist-read-private',
].join(' ');

export interface SpotifyTokenData {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  clientId: string;
}

export interface SpotifyProfile {
  id: string;
  displayName: string;
  product: string; // 'premium' | 'free' | 'open'
  country?: string;
}

export function getSpotifyRedirectUri(): string {
  return `${window.location.origin}/`;
}

export function isLocalhostOrigin(): boolean {
  return window.location.hostname === 'localhost';
}

export function getLoopback127Url(): string {
  const { protocol, port, pathname, search } = window.location;
  return `${protocol}//127.0.0.1${port ? `:${port}` : ''}${pathname}${search}`;
}

function generateRandomString(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const values = new Uint8Array(length);
  crypto.getRandomValues(values);
  return Array.from(values, (v) => chars[v % chars.length]).join('');
}

async function sha256Base64Url(plain: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(plain);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function getStoredSpotifyToken(): SpotifyTokenData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.token);
    if (!raw) return null;
    return JSON.parse(raw) as SpotifyTokenData;
  } catch {
    return null;
  }
}

export function getStoredSpotifyProfile(): SpotifyProfile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.profile);
    if (!raw) return null;
    return JSON.parse(raw) as SpotifyProfile;
  } catch {
    return null;
  }
}

function saveSpotifyToken(data: SpotifyTokenData): void {
  localStorage.setItem(STORAGE_KEYS.token, JSON.stringify(data));
}

export function clearSpotifySession(): void {
  localStorage.removeItem(STORAGE_KEYS.token);
  localStorage.removeItem(STORAGE_KEYS.profile);
  sessionStorage.removeItem(STORAGE_KEYS.verifier);
  sessionStorage.removeItem(STORAGE_KEYS.pendingClientId);
}

export async function startSpotifyLogin(clientId: string): Promise<void> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Enter your Spotify Client ID first.');
  }
  if (!crypto?.subtle) {
    throw new Error(
      'Web Crypto API is required for Spotify PKCE login. Open this site over HTTPS or http://127.0.0.1.'
    );
  }

  const verifier = generateRandomString(64);
  const challenge = await sha256Base64Url(verifier);
  const redirectUri = getSpotifyRedirectUri();

  sessionStorage.setItem(STORAGE_KEYS.verifier, verifier);
  sessionStorage.setItem(STORAGE_KEYS.pendingClientId, trimmed);

  const params = new URLSearchParams({
    client_id: trimmed,
    response_type: 'code',
    redirect_uri: redirectUri,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: SCOPES,
    show_dialog: 'true',
  });

  window.location.assign(`https://accounts.spotify.com/authorize?${params.toString()}`);
}

export async function fetchSpotifyProfile(accessToken: string): Promise<SpotifyProfile> {
  const res = await fetch('https://api.spotify.com/v1/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Spotify profile error (${res.status})`);
  }
  const json = (await res.json()) as {
    id: string;
    display_name?: string;
    product?: string;
    country?: string;
  };
  const profile: SpotifyProfile = {
    id: json.id,
    displayName: json.display_name || json.id || 'Spotify User',
    product: json.product || 'unknown',
    country: json.country,
  };
  localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
  return profile;
}

export async function handleSpotifyCallbackIfPresent(): Promise<{
  connected: boolean;
  clientId?: string;
  profile?: SpotifyProfile;
  error?: string;
}> {
  const params = new URLSearchParams(window.location.search);
  const errorParam = params.get('error');
  const code = params.get('code');

  if (!errorParam && !code) {
    return { connected: false };
  }

  // Clean URL query params immediately
  const cleanUrl = `${window.location.pathname}${window.location.hash}`;
  window.history.replaceState({}, document.title, cleanUrl);

  if (errorParam) {
    return { connected: false, error: `Spotify authorization cancelled: ${errorParam}` };
  }

  const verifier = sessionStorage.getItem(STORAGE_KEYS.verifier);
  const clientId = sessionStorage.getItem(STORAGE_KEYS.pendingClientId);
  if (!code || !verifier || !clientId) {
    return { connected: false, error: 'Missing Spotify PKCE session. Please click Connect Spotify again.' };
  }

  try {
    const body = new URLSearchParams({
      client_id: clientId,
      grant_type: 'authorization_code',
      code,
      redirect_uri: getSpotifyRedirectUri(),
      code_verifier: verifier,
    });

    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    const data = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!res.ok || !data.access_token) {
      throw new Error(data.error_description || data.error || `Token exchange failed (${res.status})`);
    }

    const tokenData: SpotifyTokenData = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + (data.expires_in || 3600) * 1000 - 30_000,
      clientId,
    };
    saveSpotifyToken(tokenData);
    sessionStorage.removeItem(STORAGE_KEYS.verifier);
    sessionStorage.removeItem(STORAGE_KEYS.pendingClientId);

    const profile = await fetchSpotifyProfile(tokenData.accessToken);
    return { connected: true, clientId, profile };
  } catch (err) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : 'Failed to complete Spotify login.',
    };
  }
}

export async function getValidSpotifyToken(expectedClientId?: string): Promise<string> {
  const stored = getStoredSpotifyToken();
  if (!stored) {
    throw new Error('Spotify is not connected. Open Music Sources and click Connect with Spotify.');
  }

  if (Date.now() < stored.expiresAt) {
    return stored.accessToken;
  }

  if (!stored.refreshToken) {
    clearSpotifySession();
    throw new Error('Spotify session expired. Please reconnect in Music Sources.');
  }

  const clientId = (expectedClientId || stored.clientId || '').trim();
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: stored.refreshToken,
    client_id: clientId,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    clearSpotifySession();
    throw new Error(data.error_description || 'Spotify session expired. Please reconnect.');
  }

  const updated: SpotifyTokenData = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || stored.refreshToken,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000 - 30_000,
    clientId,
  };
  saveSpotifyToken(updated);
  return updated.accessToken;
}
