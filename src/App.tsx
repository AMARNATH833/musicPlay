import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Heart,
  Link2,
  ListMusic,
  Loader2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { PlayerBar } from './components/PlayerBar';
import { PlaylistModal } from './components/PlaylistModal';
import { QueueDrawer } from './components/QueueDrawer';
import { ActiveView, Sidebar } from './components/Sidebar';
import { SourcesView } from './components/SourcesView';
import { TrackList } from './components/TrackList';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { getProviderById } from './providers/registry';
import {
  SpotifyProfile,
  clearSpotifySession,
  getStoredSpotifyProfile,
  getStoredSpotifyToken,
  handleSpotifyCallbackIfPresent,
} from './services/spotifyAuth';
import { disconnectSpotifyPlayer } from './services/spotifyPlayer';
import { ProviderConfigMap, Track, UserPlaylist } from './types/music';
import { FALLBACK_ARTWORK, getGreeting } from './utils/format';
import { LibraryBackup, storage } from './utils/storage';

const QUICK_GENRES = [
  'Hindi',
  'Tamil',
  'Telugu',
  'K-Pop',
  'Spanish',
  'Japanese',
  'English Pop',
  'Lofi',
  'Synthwave',
  'Ambient',
];

export function App() {
  const [activeView, setActiveView] = useState<ActiveView>({ type: 'home' });
  const [activeProviderId, setActiveProviderId] = useState<string>(() =>
    storage.getActiveProviderId()
  );
  const [providerConfigs, setProviderConfigs] = useState<ProviderConfigMap>(() =>
    storage.getProviderConfigs()
  );

  const [likedTracks, setLikedTracks] = useState<Track[]>(() => storage.getLikedTracks());
  const [playlists, setPlaylists] = useState<UserPlaylist[]>(() => storage.getPlaylists());
  const [customTracks, setCustomTracks] = useState<Track[]>(() => storage.getCustomTracks());
  const [recentTracks, setRecentTracks] = useState<Track[]>(() => storage.getRecentTracks());

  const [featuredTracks, setFeaturedTracks] = useState<Track[]>([]);
  const [featuredLoading, setFeaturedLoading] = useState(false);
  const [featuredError, setFeaturedError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [queueOpen, setQueueOpen] = useState(false);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [spotifyProfile, setSpotifyProfile] = useState<SpotifyProfile | null>(() =>
    getStoredSpotifyProfile()
  );
  const [spotifyConnected, setSpotifyConnected] = useState<boolean>(() =>
    Boolean(getStoredSpotifyToken())
  );

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const activeProvider = useMemo(() => getProviderById(activeProviderId), [activeProviderId]);

  const handleTrackPlayed = useCallback((track: Track) => {
    setRecentTracks((prev) => {
      const next = [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 18);
      storage.saveRecentTracks(next);
      return next;
    });
  }, []);

  const player = useAudioPlayer({
    providerConfigs,
    onTrackPlayed: handleTrackPlayed,
  });

  // Spacebar play/pause shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
      if (e.code === 'Space') {
        e.preventDefault();
        void player.togglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [player]);

  const loadFeatured = useCallback(
    async (overrideProviderId?: string) => {
      const pid = overrideProviderId || activeProviderId;
      const provider = getProviderById(pid);
      const config = providerConfigs[pid] || {};
      const controller = new AbortController();

      setFeaturedLoading(true);
      setFeaturedError(null);
      try {
        const tracks = await provider.getFeatured(config, controller.signal);
        setFeaturedTracks(tracks);
      } catch (err) {
        if (!controller.signal.aborted) {
          setFeaturedError(
            err instanceof Error ? err.message : `Failed to load songs from ${provider.meta.name}.`
          );
        }
      } finally {
        setFeaturedLoading(false);
      }
    },
    [activeProviderId, providerConfigs]
  );

  useEffect(() => {
    void loadFeatured();
    // Load when provider switches; config edits apply via "Apply & Reload Songs"
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProviderId]);

  // Handle Spotify OAuth PKCE callback if redirected back from accounts.spotify.com
  useEffect(() => {
    let cancelled = false;
    void handleSpotifyCallbackIfPresent().then((result) => {
      if (cancelled) return;
      if (result.error) {
        setFeaturedError(result.error);
        setActiveView({ type: 'sources' });
        return;
      }
      if (result.connected) {
        setSpotifyConnected(true);
        if (result.profile) setSpotifyProfile(result.profile);
        if (result.clientId) {
          setProviderConfigs((prev) => {
            const next: ProviderConfigMap = {
              ...prev,
              spotify: { ...(prev.spotify || {}), clientId: result.clientId! },
            };
            storage.saveProviderConfigs(next);
            return next;
          });
        }
        setActiveProviderId('spotify');
        storage.saveActiveProviderId('spotify');
        showToast(
          `Connected to Spotify as ${result.profile?.displayName || 'User'}`
        );
        void loadFeatured('spotify');
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced online search
  useEffect(() => {
    if (activeView.type !== 'search') return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const config = providerConfigs[activeProviderId] || {};
        const tracks = await activeProvider.search(trimmed, config, controller.signal);
        setSearchResults(tracks);
      } catch (err) {
        if (!controller.signal.aborted) {
          setSearchError(err instanceof Error ? err.message : 'Search failed.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchLoading(false);
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, activeView.type, activeProvider, activeProviderId, providerConfigs]);

  const likedIds = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);

  const toggleLike = useCallback(
    (track: Track) => {
      setLikedTracks((prev) => {
        const exists = prev.some((t) => t.id === track.id);
        const next = exists ? prev.filter((t) => t.id !== track.id) : [track, ...prev];
        storage.saveLikedTracks(next);
        showToast(exists ? 'Removed from Liked Songs' : 'Added to Liked Songs');
        return next;
      });
    },
    [showToast]
  );


  const createPlaylist = useCallback(
    (name: string, description: string) => {
      const pl: UserPlaylist = {
        id: `pl:${Date.now()}`,
        name,
        description,
        tracks: [],
        createdAt: Date.now(),
      };
      setPlaylists((prev) => {
        const next = [pl, ...prev];
        storage.savePlaylists(next);
        return next;
      });
      setActiveView({ type: 'playlist', playlistId: pl.id });
      showToast(`Created playlist "${name}"`);
    },
    [showToast]
  );


  const deletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => {
        const next = prev.filter((p) => p.id !== playlistId);
        storage.savePlaylists(next);
        return next;
      });
      setActiveView({ type: 'home' });
      showToast('Playlist deleted');
    },
    [showToast]
  );


  const addToPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      let targetName = 'playlist';
      setPlaylists((prev) => {
        const next = prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          targetName = pl.name;
          if (pl.tracks.some((t) => t.id === track.id)) return pl;
          return { ...pl, tracks: [...pl.tracks, track] };
        });
        storage.savePlaylists(next);
        return next;
      });
      showToast(`Added "${track.title}" to ${targetName}`);
    },
    [showToast]
  );


  const removeFromPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      setPlaylists((prev) => {
        const next = prev.map((pl) =>
          pl.id === playlistId ? { ...pl, tracks: pl.tracks.filter((t) => t.id !== track.id) } : pl
        );
        storage.savePlaylists(next);
        return next;
      });
      showToast('Removed from playlist');
    },
    [showToast]
  );


  const addCustomTrack = useCallback(
    (track: Track, playNow: boolean) => {
      setCustomTracks((prev) => {
        const next = [track, ...prev];
        storage.saveCustomTracks(next);
        if (playNow) {
          player.playTrack(track, next);
        }
        return next;
      });
      showToast(`Saved "${track.title}"`);
    },
    [player, showToast]
  );

  const removeCustomTrack = useCallback(
    (track: Track) => {
      setCustomTracks((prev) => {
        const next = prev.filter((t) => t.id !== track.id);
        storage.saveCustomTracks(next);
        return next;
      });
      showToast('Removed track');
    },
    [showToast]
  );


  const selectProvider = useCallback(
    (providerId: string) => {
      setActiveProviderId(providerId);
      storage.saveActiveProviderId(providerId);
      const p = getProviderById(providerId);
      showToast(`Switched music source to ${p.meta.name}`);
    },
    [showToast]
  );


  const updateProviderConfig = useCallback((providerId: string, key: string, value: string) => {
    setProviderConfigs((prev) => {
      const next: ProviderConfigMap = {
        ...prev,
        [providerId]: {
          ...(prev[providerId] || {}),
          [key]: value,
        },
      };
      storage.saveProviderConfigs(next);
      return next;
    });
  }, []);

  const importBackup = useCallback(
    (backup: LibraryBackup) => {
      if (Array.isArray(backup.likedTracks)) {
        setLikedTracks(backup.likedTracks);
        storage.saveLikedTracks(backup.likedTracks);
      }
      if (Array.isArray(backup.playlists)) {
        setPlaylists(backup.playlists);
        storage.savePlaylists(backup.playlists);
      }
      if (Array.isArray(backup.customTracks)) {
        setCustomTracks(backup.customTracks);
        storage.saveCustomTracks(backup.customTracks);
      }
      if (backup.providerConfigs) {
        setProviderConfigs(backup.providerConfigs);
        storage.saveProviderConfigs(backup.providerConfigs);
      }
      if (backup.activeProviderId) {
        setActiveProviderId(backup.activeProviderId);
        storage.saveActiveProviderId(backup.activeProviderId);
      }
      showToast('Library restored');
    },
    [showToast]
  );

  const handleDisconnectSpotify = useCallback(() => {
    disconnectSpotifyPlayer();
    clearSpotifySession();
    setSpotifyConnected(false);
    setSpotifyProfile(null);
    showToast('Disconnected from Spotify');
    if (activeProviderId === 'spotify') {
      void loadFeatured('spotify');
    }
  }, [activeProviderId, loadFeatured, showToast]);


  const playCollection = useCallback(
    (tracks: Track[], shuffled = false) => {
      if (tracks.length === 0) return;
      if (shuffled) {
        const copy = [...tracks];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        player.playTrack(copy[0], copy);
      } else {
        player.playTrack(tracks[0], tracks);
      }
    },
    [player]
  );

  const localSearchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    const combined = [...likedTracks, ...customTracks, ...playlists.flatMap((p) => p.tracks)];
    return combined.filter((t) => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.album && t.album.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, likedTracks, customTracks, playlists]);

  const activePlaylist =
    activeView.type === 'playlist'
      ? playlists.find((p) => p.id === activeView.playlistId) || null
      : null;

  return (
    <div className="app-shell">
      <div className="app-workspace">
        <Sidebar
          activeView={activeView}
          activeProviderName={activeProvider.meta.name}
          likedCount={likedTracks.length}
          customCount={customTracks.length}
          playlists={playlists}
          onNavigate={setActiveView}
          onCreatePlaylist={() => setPlaylistModalOpen(true)}
        />

        <main className="main-stage">
          <header className="top-bar">
            <div className="top-search-wrap">
              <Search size={17} className="search-icon" />
              <input
                type="search"
                className="top-search-input"
                placeholder={`Search songs on ${activeProvider.meta.name}...`}
                value={searchQuery}
                onFocus={() => {
                  if (activeView.type !== 'search') setActiveView({ type: 'search' });
                }}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeView.type !== 'search') setActiveView({ type: 'search' });
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearchQuery('')}
                  title="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="top-bar-actions">
              <button
                type="button"
                className="pill-btn"
                onClick={() => setActiveView({ type: 'sources' })}
                title="Change online music source"
              >
                <Radio size={14} className="pulse-dot" />
                <span>{activeProvider.meta.name}</span>
              </button>
              <button
                type="button"
                className="pill-btn accent"
                onClick={() => setActiveView({ type: 'sources' })}
              >
                <Plus size={15} />
                <span>Add URL</span>
              </button>
            </div>
          </header>

          {player.error && (
            <div className="error-banner" role="alert">
              <AlertCircle size={17} />
              <span>{player.error}</span>
              <button type="button" className="icon-btn" onClick={player.clearError}>
                <X size={16} />
              </button>
            </div>
          )}

          <div className="stage-scroll">
            {activeView.type === 'home' && (
              <div className="home-view">
                <section className="hero-greeting">
                  <h1>{getGreeting()}</h1>
                  <div className="quick-tiles">
                    <button
                      type="button"
                      className="quick-tile"
                      onClick={() => setActiveView({ type: 'liked' })}
                    >
                      <div className="tile-art liked-cover">
                        <Heart size={20} fill="white" color="white" />
                      </div>
                      <span>Liked Songs</span>
                    </button>

                    <button
                      type="button"
                      className="quick-tile"
                      onClick={() => setActiveView({ type: 'custom-urls' })}
                    >
                      <div className="tile-art url-cover">
                        <Link2 size={20} color="white" />
                      </div>
                      <span>My Online URLs</span>
                    </button>

                    <button
                      type="button"
                      className="quick-tile"
                      onClick={() => setActiveView({ type: 'sources' })}
                    >
                      <div className="tile-art source-cover">
                        <Radio size={20} color="white" />
                      </div>
                      <span>Switch Music Source</span>
                    </button>

                    {playlists.slice(0, 3).map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        className="quick-tile"
                        onClick={() => setActiveView({ type: 'playlist', playlistId: pl.id })}
                      >
                        <div className="tile-art playlist-cover">
                          {pl.tracks[0]?.artworkUrl ? (
                            <img src={pl.tracks[0].artworkUrl} alt={pl.name} />
                          ) : (
                            <ListMusic size={20} color="#b3b3b3" />
                          )}
                        </div>
                        <span>{pl.name}</span>
                      </button>
                    ))}
                  </div>
                </section>

                {recentTracks.length > 0 && (
                  <section className="home-section">
                    <div className="section-heading">
                      <h2>Recently Played</h2>
                    </div>
                    <div className="card-grid">
                      {recentTracks.slice(0, 6).map((track) => (
                        <div
                          key={`recent-${track.id}`}
                          className="music-card"
                          onClick={() => player.playTrack(track, recentTracks)}
                        >
                          <div className="music-card-art">
                            <img
                              src={track.artworkUrl || FALLBACK_ARTWORK}
                              alt={track.title}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = FALLBACK_ARTWORK;
                              }}
                            />
                            <button
                              type="button"
                              className="card-play-fab"
                              aria-label={`Play ${track.title}`}
                            >
                              <Play size={18} fill="currentColor" />
                            </button>
                          </div>
                          <div className="music-card-title">{track.title}</div>
                          <div className="music-card-sub">{track.artist}</div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="home-section">
                  <div className="section-heading">
                    <div>
                      <h2>
                        <Sparkles size={18} style={{ verticalAlign: '-2px', marginRight: 8 }} />
                        Online Discovery · {activeProvider.meta.name}
                      </h2>
                      <p className="muted-copy">{activeProvider.meta.tagline}</p>
                    </div>
                    <div className="heading-actions">
                      {featuredTracks.length > 0 && (
                        <button
                          type="button"
                          className="btn-primary sm"
                          onClick={() => playCollection(featuredTracks)}
                        >
                          <Play size={15} fill="currentColor" />
                          Play All
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-secondary sm"
                        onClick={() => void loadFeatured()}
                        disabled={featuredLoading}
                      >
                        <RefreshCw size={14} className={featuredLoading ? 'spin' : ''} />
                        Refresh
                      </button>
                    </div>
                  </div>

                  {featuredLoading ? (
                    <div className="loading-state">
                      <Loader2 size={26} className="spin" />
                      <span>Fetching songs from {activeProvider.meta.name}...</span>
                    </div>
                  ) : featuredError ? (
                    <div className="empty-panel">
                      <AlertCircle size={28} />
                      <h3>Could not reach {activeProvider.meta.name}</h3>
                      <p>{featuredError}</p>
                      <div className="form-actions">
                        {activeProviderId === 'spotify' && (
                          <button
                            type="button"
                            className="btn-primary sm"
                            onClick={() => setActiveView({ type: 'sources' })}
                          >
                            Open Spotify Setup
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-primary sm"
                          onClick={() => void loadFeatured()}
                        >
                          Retry
                        </button>
                        <button
                          type="button"
                          className="btn-secondary sm"
                          onClick={() => selectProvider('audius')}
                        >
                          Switch to Audius
                        </button>
                        <button
                          type="button"
                          className="btn-secondary sm"
                          onClick={() => selectProvider('itunes')}
                        >
                          Switch to iTunes Catalog
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="card-grid" style={{ marginBottom: 24 }}>
                        {featuredTracks.slice(0, 6).map((track) => (
                          <div
                            key={`feat-${track.id}`}
                            className="music-card"
                            onClick={() => player.playTrack(track, featuredTracks)}
                          >
                            <div className="music-card-art">
                              <img
                                src={track.artworkUrl || FALLBACK_ARTWORK}
                                alt={track.title}
                                loading="lazy"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = FALLBACK_ARTWORK;
                                }}
                              />
                              <button
                                type="button"
                                className="card-play-fab"
                                aria-label={`Play ${track.title}`}
                              >
                                <Play size={18} fill="currentColor" />
                              </button>
                            </div>
                            <div className="music-card-title">{track.title}</div>
                            <div className="music-card-sub">{track.artist}</div>
                          </div>
                        ))}
                      </div>

                      <TrackList
                        tracks={featuredTracks}
                        currentTrack={player.currentTrack}
                        isPlaying={player.isPlaying}
                        likedIds={likedIds}
                        playlists={playlists}
                        onPlayTrack={player.playTrack}
                        onTogglePlay={player.togglePlay}
                        onToggleLike={toggleLike}
                        onAddToQueue={(t) => {
                          player.addToQueue(t);
                          showToast(`Added "${t.title}" to queue`);
                        }}
                        onAddToPlaylist={addToPlaylist}
                      />
                    </>
                  )}
                </section>
              </div>
            )}

            {activeView.type === 'search' && (
              <div className="search-view">
                <div className="section-heading">
                  <div>
                    <h2>Search Online Music</h2>
                    <p className="muted-copy">
                      Searching via <strong>{activeProvider.meta.name}</strong> ·{' '}
                      <button
                        type="button"
                        className="inline-link"
                        onClick={() => setActiveView({ type: 'sources' })}
                      >
                        Change source
                      </button>
                    </p>
                  </div>
                </div>

                <div className="genre-chips">
                  {QUICK_GENRES.map((genre) => (
                    <button
                      key={genre}
                      type="button"
                      className={`chip-btn ${searchQuery.toLowerCase() === genre.toLowerCase() ? 'is-active' : ''}`}
                      onClick={() => setSearchQuery(genre)}
                    >
                      {genre}
                    </button>
                  ))}
                </div>

                {!searchQuery.trim() ? (
                  <div className="empty-panel">
                    <Search size={30} />
                    <h3>Find your next track</h3>
                    <p>
                      Type a song, artist, or genre above, or click one of the quick moods to stream
                      from {activeProvider.meta.name}.
                    </p>
                  </div>
                ) : searchLoading ? (
                  <div className="loading-state">
                    <Loader2 size={24} className="spin" />
                    <span>Searching &ldquo;{searchQuery}&rdquo;...</span>
                  </div>
                ) : searchError ? (
                  <div className="empty-panel">
                    <AlertCircle size={28} />
                    <h3>Search failed</h3>
                    <p>{searchError}</p>
                  </div>
                ) : (
                  <>
                    {localSearchMatches.length > 0 && (
                      <section className="home-section">
                        <h3 style={{ marginBottom: 12 }}>In Your Library</h3>
                        <TrackList
                          tracks={localSearchMatches}
                          currentTrack={player.currentTrack}
                          isPlaying={player.isPlaying}
                          likedIds={likedIds}
                          playlists={playlists}
                          onPlayTrack={player.playTrack}
                          onTogglePlay={player.togglePlay}
                          onToggleLike={toggleLike}
                          onAddToQueue={(t) => {
                            player.addToQueue(t);
                            showToast(`Added "${t.title}" to queue`);
                          }}
                          onAddToPlaylist={addToPlaylist}
                        />
                      </section>
                    )}

                    <section className="home-section">
                      <h3 style={{ marginBottom: 12 }}>
                        Online Results ({searchResults.length})
                      </h3>
                      {searchResults.length === 0 ? (
                        <div className="empty-panel">
                          <p>No tracks matched &ldquo;{searchQuery}&rdquo; on this source.</p>
                        </div>
                      ) : (
                        <TrackList
                          tracks={searchResults}
                          currentTrack={player.currentTrack}
                          isPlaying={player.isPlaying}
                          likedIds={likedIds}
                          playlists={playlists}
                          onPlayTrack={player.playTrack}
                          onTogglePlay={player.togglePlay}
                          onToggleLike={toggleLike}
                          onAddToQueue={(t) => {
                            player.addToQueue(t);
                            showToast(`Added "${t.title}" to queue`);
                          }}
                          onAddToPlaylist={addToPlaylist}
                        />
                      )}
                    </section>
                  </>
                )}
              </div>
            )}

            {activeView.type === 'liked' && (
              <div className="collection-view">
                <div className="collection-hero liked-hero">
                  <div className="hero-art liked-cover">
                    <Heart size={54} fill="white" color="white" />
                  </div>
                  <div className="hero-meta">
                    <span className="hero-kicker">Playlist</span>
                    <h1>Liked Songs</h1>
                    <p>{likedTracks.length} saved songs</p>
                  </div>
                </div>

                <div className="collection-toolbar">
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={likedTracks.length === 0}
                    onClick={() => playCollection(likedTracks)}
                  >
                    <Play size={18} fill="currentColor" />
                    Play
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={likedTracks.length === 0}
                    onClick={() => playCollection(likedTracks, true)}
                  >
                    <Shuffle size={17} />
                    Shuffle
                  </button>
                </div>

                {likedTracks.length === 0 ? (
                  <div className="empty-panel">
                    <Heart size={30} />
                    <h3>Songs you like will appear here</h3>
                    <p>Tap the heart icon on any track while browsing or listening.</p>
                  </div>
                ) : (
                  <TrackList
                    tracks={likedTracks}
                    currentTrack={player.currentTrack}
                    isPlaying={player.isPlaying}
                    likedIds={likedIds}
                    playlists={playlists}
                    onPlayTrack={player.playTrack}
                    onTogglePlay={player.togglePlay}
                    onToggleLike={toggleLike}
                    onAddToQueue={(t) => {
                      player.addToQueue(t);
                      showToast(`Added "${t.title}" to queue`);
                    }}
                    onAddToPlaylist={addToPlaylist}
                  />
                )}
              </div>
            )}

            {activeView.type === 'custom-urls' && (
              <div className="collection-view">
                <div className="collection-hero url-hero">
                  <div className="hero-art url-cover">
                    <Link2 size={52} color="white" />
                  </div>
                  <div className="hero-meta">
                    <span className="hero-kicker">Personal Streams</span>
                    <h1>My Online URLs</h1>
                    <p>
                      {customTracks.length} direct audio streams · Add MP3/OGG/M4A links in Music
                      Sources
                    </p>
                  </div>
                </div>

                <div className="collection-toolbar">
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={customTracks.length === 0}
                    onClick={() => playCollection(customTracks)}
                  >
                    <Play size={18} fill="currentColor" />
                    Play
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setActiveView({ type: 'sources' })}
                  >
                    <Plus size={17} />
                    Add Song URL
                  </button>
                </div>

                {customTracks.length === 0 ? (
                  <div className="empty-panel">
                    <Link2 size={30} />
                    <h3>No custom online song URLs yet</h3>
                    <p>
                      Add any direct MP3/M4A/OGG link from your own server, cloud storage, or the web.
                    </p>
                    <button
                      type="button"
                      className="btn-primary sm"
                      onClick={() => setActiveView({ type: 'sources' })}
                    >
                      Add Your First URL
                    </button>
                  </div>
                ) : (
                  <TrackList
                    tracks={customTracks}
                    currentTrack={player.currentTrack}
                    isPlaying={player.isPlaying}
                    likedIds={likedIds}
                    playlists={playlists}
                    onPlayTrack={player.playTrack}
                    onTogglePlay={player.togglePlay}
                    onToggleLike={toggleLike}
                    onAddToQueue={(t) => {
                      player.addToQueue(t);
                      showToast(`Added "${t.title}" to queue`);
                    }}
                    onAddToPlaylist={addToPlaylist}
                    onRemoveTrack={removeCustomTrack}
                    removeLabel="Delete URL track"
                  />
                )}
              </div>
            )}

            {activeView.type === 'playlist' && activePlaylist && (
              <div className="collection-view">
                <div className="collection-hero playlist-hero">
                  <div className="hero-art playlist-cover">
                    {activePlaylist.tracks[0]?.artworkUrl ? (
                      <img src={activePlaylist.tracks[0].artworkUrl} alt={activePlaylist.name} />
                    ) : (
                      <ListMusic size={52} color="#b3b3b3" />
                    )}
                  </div>
                  <div className="hero-meta">
                    <span className="hero-kicker">Playlist</span>
                    <h1>{activePlaylist.name}</h1>
                    <p>
                      {activePlaylist.description || 'Personal playlist'} ·{' '}
                      {activePlaylist.tracks.length} songs
                    </p>
                  </div>
                </div>

                <div className="collection-toolbar">
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={activePlaylist.tracks.length === 0}
                    onClick={() => playCollection(activePlaylist.tracks)}
                  >
                    <Play size={18} fill="currentColor" />
                    Play
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={activePlaylist.tracks.length === 0}
                    onClick={() => playCollection(activePlaylist.tracks, true)}
                  >
                    <Shuffle size={17} />
                    Shuffle
                  </button>
                  <button
                    type="button"
                    className="btn-secondary danger"
                    onClick={() => deletePlaylist(activePlaylist.id)}
                  >
                    <Trash2 size={16} />
                    Delete Playlist
                  </button>
                </div>

                {activePlaylist.tracks.length === 0 ? (
                  <div className="empty-panel">
                    <ListMusic size={30} />
                    <h3>This playlist is empty</h3>
                    <p>Click the + icon on any song from Home or Search to add tracks here.</p>
                  </div>
                ) : (
                  <TrackList
                    tracks={activePlaylist.tracks}
                    currentTrack={player.currentTrack}
                    isPlaying={player.isPlaying}
                    likedIds={likedIds}
                    playlists={playlists}
                    onPlayTrack={player.playTrack}
                    onTogglePlay={player.togglePlay}
                    onToggleLike={toggleLike}
                    onAddToQueue={(t) => {
                      player.addToQueue(t);
                      showToast(`Added "${t.title}" to queue`);
                    }}
                    onAddToPlaylist={addToPlaylist}
                    onRemoveTrack={(t) => removeFromPlaylist(activePlaylist.id, t)}
                    removeLabel="Remove from playlist"
                  />
                )}
              </div>
            )}

            {activeView.type === 'sources' && (
              <SourcesView
                activeProviderId={activeProviderId}
                providerConfigs={providerConfigs}
                spotifyProfile={spotifyProfile}
                spotifyConnected={spotifyConnected}
                onSelectProvider={selectProvider}
                onUpdateProviderConfig={updateProviderConfig}
                onReloadFeatured={(id) => void loadFeatured(id)}
                onAddCustomTrack={addCustomTrack}
                onImportBackup={importBackup}
                onDisconnectSpotify={handleDisconnectSpotify}
              />
            )}
          </div>
        </main>

        <QueueDrawer
          open={queueOpen}
          queue={player.queue}
          queueIndex={player.queueIndex}
          onClose={() => setQueueOpen(false)}
          onPlayAt={player.playAtQueueIndex}
          onRemoveAt={player.removeFromQueue}
        />
      </div>

      {/* Mobile bottom nav */}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={activeView.type === 'home' ? 'is-active' : ''}
          onClick={() => setActiveView({ type: 'home' })}
        >
          Home
        </button>
        <button
          type="button"
          className={activeView.type === 'search' ? 'is-active' : ''}
          onClick={() => setActiveView({ type: 'search' })}
        >
          Search
        </button>
        <button
          type="button"
          className={activeView.type === 'liked' ? 'is-active' : ''}
          onClick={() => setActiveView({ type: 'liked' })}
        >
          Liked
        </button>
        <button
          type="button"
          className={activeView.type === 'sources' ? 'is-active' : ''}
          onClick={() => setActiveView({ type: 'sources' })}
        >
          Sources
        </button>
      </nav>

      <PlayerBar
        currentTrack={player.currentTrack}
        isPlaying={player.isPlaying}
        isBuffering={player.isBuffering}
        currentTime={player.currentTime}
        duration={player.duration}
        volume={player.volume}
        muted={player.muted}
        shuffle={player.shuffle}
        repeat={player.repeat}
        isLiked={player.currentTrack ? likedIds.has(player.currentTrack.id) : false}
        queueOpen={queueOpen}
        onTogglePlay={() => void player.togglePlay()}
        onNext={player.playNext}
        onPrev={player.playPrev}
        onSeek={player.seek}
        onVolumeChange={player.setVolume}
        onToggleMute={player.toggleMute}
        onToggleShuffle={player.toggleShuffle}
        onCycleRepeat={player.cycleRepeat}
        onToggleLike={toggleLike}
        onToggleQueue={() => setQueueOpen((o) => !o)}
      />

      <PlaylistModal
        open={playlistModalOpen}
        onClose={() => setPlaylistModalOpen(false)}
        onCreate={createPlaylist}
      />

      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
}

export default App;
