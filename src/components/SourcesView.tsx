import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Server,
  Upload,
} from 'lucide-react';
import { PROVIDERS } from '../providers/registry';
import {
  SpotifyProfile,
  getLoopback127Url,
  getSpotifyRedirectUri,
  isLocalhostOrigin,
  startSpotifyLogin,
} from '../services/spotifyAuth';
import { ProviderConfigMap, Track } from '../types/music';
import { FALLBACK_ARTWORK } from '../utils/format';
import { LibraryBackup, createBackupPayload } from '../utils/storage';

interface SourcesViewProps {
  activeProviderId: string;
  providerConfigs: ProviderConfigMap;
  spotifyProfile: SpotifyProfile | null;
  spotifyConnected: boolean;
  onSelectProvider: (providerId: string) => void;
  onUpdateProviderConfig: (providerId: string, key: string, value: string) => void;
  onReloadFeatured: (overrideProviderId?: string) => void;
  onAddCustomTrack: (track: Track, playNow: boolean) => void;
  onImportBackup: (backup: LibraryBackup) => void;
  onDisconnectSpotify: () => void;
}

export const SourcesView: React.FC<SourcesViewProps> = ({
  activeProviderId,
  providerConfigs,
  spotifyProfile,
  spotifyConnected,
  onSelectProvider,
  onUpdateProviderConfig,
  onReloadFeatured,
  onAddCustomTrack,
  onImportBackup,
  onDisconnectSpotify,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [artworkUrl, setArtworkUrl] = useState('');
  const [album, setAlbum] = useState('');
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [spotifyError, setSpotifyError] = useState<string | null>(null);
  const [copiedUri, setCopiedUri] = useState(false);

  const redirectUri = getSpotifyRedirectUri();
  const onLocalhost = isLocalhostOrigin();

  const handleCopyRedirect = async () => {
    try {
      await navigator.clipboard.writeText(redirectUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSpotifyConnect = async (clientId: string) => {
    setSpotifyError(null);
    try {
      await startSpotifyLogin(clientId);
    } catch (err) {
      setSpotifyError(err instanceof Error ? err.message : 'Unable to start Spotify login.');
    }
  };

  const handleAddUrlTrack = (e: React.FormEvent, playNow: boolean) => {
    e.preventDefault();
    if (!title.trim() || !streamUrl.trim()) {
      setFormNotice('Please provide both a song title and an audio stream URL.');
      return;
    }

    const track: Track = {
      id: `url:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
      title: title.trim(),
      artist: artist.trim() || 'Unknown Artist',
      album: album.trim() || 'My Online URLs',
      durationSec: 0,
      artworkUrl: artworkUrl.trim() || FALLBACK_ARTWORK,
      streamUrl: streamUrl.trim(),
      providerId: 'direct-url',
      providerLabel: 'Direct URL',
      addedAt: Date.now(),
    };

    onAddCustomTrack(track, playNow);
    setTitle('');
    setArtist('');
    setStreamUrl('');
    setArtworkUrl('');
    setAlbum('');
    setFormNotice(`Added "${track.title}" to My Online URLs.`);
  };

  const handleExport = () => {
    const payload = createBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `soundwave-library-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('Exported playlists, liked songs, and source settings.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as LibraryBackup;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.playlists)) {
        throw new Error('Invalid SoundWave backup JSON');
      }
      onImportBackup(parsed);
      setBackupNotice('Library backup restored successfully.');
    } catch (err) {
      setBackupNotice(err instanceof Error ? err.message : 'Failed to import backup file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="sources-page">
      <div className="section-heading">
        <div>
          <h2>Music Sources &amp; Hosting</h2>
          <p className="muted-copy">
            Connect your own Spotify Client ID for full-length multi-language playback (requires
            Spotify Premium), or switch anytime between Audius, iTunes, and your own JSON catalog.
          </p>
        </div>
      </div>

      <div className="provider-grid">
        {PROVIDERS.map((provider) => {
          const isActive = provider.meta.id === activeProviderId;
          const cfg = providerConfigs[provider.meta.id] || {};
          const isSpotify = provider.meta.id === 'spotify';

          return (
            <div
              key={provider.meta.id}
              className={`provider-card ${isActive ? 'is-active' : ''} ${isSpotify ? 'is-wide' : ''}`}
            >
              <div className="provider-card-top">
                <div>
                  <div className="provider-title-row">
                    <h3>{provider.meta.name}</h3>
                    <span className="provider-badge">{provider.meta.badge}</span>
                  </div>
                  <div className="provider-tagline">{provider.meta.tagline}</div>
                </div>
                {isActive ? (
                  <span className="active-pill">
                    <CheckCircle2 size={15} />
                    Active
                  </span>
                ) : (
                  <button
                    type="button"
                    className="btn-primary sm"
                    onClick={() => {
                      onSelectProvider(provider.meta.id);
                      onReloadFeatured(provider.meta.id);
                    }}
                  >
                    Use Source
                  </button>
                )}
              </div>

              <p className="provider-desc">{provider.meta.description}</p>

              {isSpotify && (
                <div className="spotify-setup-box">
                  {onLocalhost && (
                    <div className="warn-banner">
                      <AlertTriangle size={16} />
                      <div>
                        <strong>Use 127.0.0.1 instead of localhost:</strong> Spotify blocks{' '}
                        <code>localhost</code> redirect URIs.{' '}
                        <a className="inline-link" href={getLoopback127Url()}>
                          Open on {getLoopback127Url()}
                        </a>
                      </div>
                    </div>
                  )}

                  <div className="spotify-steps-note">
                    <strong>Setup (Spotify Developer Dashboard):</strong> Create an app at{' '}
                    <a
                      href="https://developer.spotify.com/dashboard"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-link"
                    >
                      developer.spotify.com/dashboard <ExternalLink size={12} />
                    </a>
                    , enable <em>Web Playback SDK</em> &amp; <em>Web API</em>, add this exact{' '}
                    <strong>Redirect URI</strong>, and paste your <strong>Client ID</strong> below
                    (no Client Secret needed):
                  </div>

                  <div className="redirect-uri-row">
                    <code>{redirectUri}</code>
                    <button
                      type="button"
                      className="btn-secondary sm"
                      onClick={() => void handleCopyRedirect()}
                    >
                      <Copy size={13} />
                      {copiedUri ? 'Copied' : 'Copy URI'}
                    </button>
                  </div>

                  <div className="form-row-2">
                    <label className="field-group">
                      <span className="field-label">Spotify Client ID *</span>
                      <input
                        type="text"
                        className="text-input"
                        placeholder="e.g. 9f2c4e1a8b7d..."
                        value={cfg.clientId || ''}
                        onChange={(e) =>
                          onUpdateProviderConfig('spotify', 'clientId', e.target.value)
                        }
                      />
                    </label>
                    <label className="field-group">
                      <span className="field-label">Market Code (optional)</span>
                      <input
                        type="text"
                        className="text-input"
                        placeholder="IN, US, JP, KR..."
                        value={cfg.market || ''}
                        onChange={(e) =>
                          onUpdateProviderConfig('spotify', 'market', e.target.value)
                        }
                      />
                    </label>
                  </div>

                  {spotifyError && <div className="warn-banner">{spotifyError}</div>}

                  <div className="spotify-auth-row">
                    {spotifyConnected ? (
                      <>
                        <div className="spotify-user-badge">
                          <CheckCircle2 size={15} color="#1db954" />
                          <span>
                            Connected as <strong>{spotifyProfile?.displayName || 'Spotify'}</strong>
                          </span>
                          <span
                            className={`tier-badge ${
                              spotifyProfile?.product === 'premium' ? 'is-premium' : 'is-free'
                            }`}
                          >
                            {spotifyProfile?.product === 'premium'
                              ? 'Premium (Full Playback Ready)'
                              : `${spotifyProfile?.product || 'Free'} (Search Only — Premium needed for SDK playback)`}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn-secondary sm danger"
                          onClick={onDisconnectSpotify}
                        >
                          <LogOut size={14} />
                          Disconnect
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn-primary sm"
                        onClick={() => void handleSpotifyConnect(cfg.clientId || '')}
                      >
                        <LogIn size={15} />
                        Connect with Spotify
                      </button>
                    )}
                  </div>
                </div>
              )}

              {provider.meta.fields && provider.meta.fields.length > 0 && (
                <div className="provider-fields">
                  {provider.meta.fields.map((field) => (
                    <label key={field.key} className="field-group">
                      <span className="field-label">{field.label}</span>
                      <input
                        type={field.type}
                        className="text-input"
                        placeholder={field.placeholder}
                        value={cfg[field.key] || ''}
                        onChange={(e) =>
                          onUpdateProviderConfig(provider.meta.id, field.key, e.target.value)
                        }
                      />
                      {field.helperText && <span className="field-hint">{field.helperText}</span>}
                    </label>
                  ))}
                  {isActive && (
                    <button
                      type="button"
                      className="btn-secondary sm"
                      onClick={() => onReloadFeatured(provider.meta.id)}
                    >
                      <RefreshCw size={14} />
                      Apply &amp; Reload Songs
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="sources-two-col">
        <section className="panel-card">
          <div className="panel-header">
            <Link2 size={19} />
            <div>
              <h3>Add Direct Online Song URL</h3>
              <p className="muted-copy">
                Paste any online MP3, M4A, OGG, or CDN audio link to save it in My Online URLs.
              </p>
            </div>
          </div>

          <form className="url-form" onSubmit={(e) => handleAddUrlTrack(e, false)}>
            <div className="form-row-2">
              <label className="field-group">
                <span className="field-label">Song Title *</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="Midnight City"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </label>
              <label className="field-group">
                <span className="field-label">Artist</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="Artist name"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                />
              </label>
            </div>

            <label className="field-group">
              <span className="field-label">Audio Stream URL *</span>
              <input
                type="url"
                className="text-input"
                placeholder="https://example.com/songs/track.mp3"
                value={streamUrl}
                onChange={(e) => setStreamUrl(e.target.value)}
                required
              />
            </label>

            <div className="form-row-2">
              <label className="field-group">
                <span className="field-label">Album / Tag (optional)</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="Chill Mix"
                  value={album}
                  onChange={(e) => setAlbum(e.target.value)}
                />
              </label>
              <label className="field-group">
                <span className="field-label">Cover Image URL (optional)</span>
                <input
                  type="url"
                  className="text-input"
                  placeholder="https://example.com/cover.jpg"
                  value={artworkUrl}
                  onChange={(e) => setArtworkUrl(e.target.value)}
                />
              </label>
            </div>

            {formNotice && <div className="notice-banner">{formNotice}</div>}

            <div className="form-actions">
              <button type="submit" className="btn-secondary">
                <Plus size={16} />
                Save to Library
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={(e) => handleAddUrlTrack(e, true)}
              >
                Save &amp; Play Now
              </button>
            </div>
          </form>
        </section>

        <section className="panel-card">
          <div className="panel-header">
            <Server size={19} />
            <div>
              <h3>Portable Library &amp; Easy Future Swaps</h3>
              <p className="muted-copy">
                Back up your personal playlists across hosts, or extend the app with new providers.
              </p>
            </div>
          </div>

          <div className="backup-actions">
            <button type="button" className="btn-secondary" onClick={handleExport}>
              <Download size={16} />
              Export Library JSON
            </button>
            <label className="btn-secondary file-btn">
              <Upload size={16} />
              Import Library JSON
              <input type="file" accept="application/json" hidden onChange={handleImport} />
            </label>
          </div>
          {backupNotice && <div className="notice-banner">{backupNotice}</div>}

          <div className="dev-architecture-box">
            <div className="dev-box-title">
              <Code2 size={16} />
              <span>How to swap or add any future music API</span>
            </div>
            <ul>
              <li>
                <strong>No-code swap:</strong> Pick <em>Custom JSON / Self-Hosted URL</em> above
                and point it to your own <code>catalog.json</code> on GitHub, Cloudflare R2, S3, or
                your API server.
              </li>
              <li>
                <strong>Code plugin:</strong> Implement the <code>MusicProvider</code> interface
                (<code>getFeatured</code>, <code>search</code>, optional <code>resolveStreamUrl</code>)
                in <code>src/providers/</code> and register it in <code>src/providers/registry.ts</code>.
              </li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
};
