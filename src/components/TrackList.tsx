import React, { useState } from 'react';
import { Heart, ListPlus, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { Track, UserPlaylist } from '../types/music';
import { FALLBACK_ARTWORK, formatTime } from '../utils/format';

interface TrackListProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  playlists: UserPlaylist[];
  onPlayTrack: (track: Track, contextTracks: Track[]) => void;
  onTogglePlay: () => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, track: Track) => void;
  onRemoveTrack?: (track: Track) => void;
  removeLabel?: string;
}

export const TrackList: React.FC<TrackListProps> = ({
  tracks,
  currentTrack,
  isPlaying,
  likedIds,
  playlists,
  onPlayTrack,
  onTogglePlay,
  onToggleLike,
  onAddToQueue,
  onAddToPlaylist,
  onRemoveTrack,
  removeLabel = 'Remove',
}) => {
  const [openMenuTrackId, setOpenMenuTrackId] = useState<string | null>(null);

  if (tracks.length === 0) {
    return null;
  }

  return (
    <div className="track-table" role="table" aria-label="Track list">
      <div className="track-table-header" role="row">
        <span className="col-idx">#</span>
        <span className="col-title">Title</span>
        <span className="col-album">Source / Album</span>
        <span className="col-actions" />
        <span className="col-duration">Time</span>
      </div>

      {tracks.map((track, idx) => {
        const isCurrent = currentTrack?.id === track.id;
        const isLiked = likedIds.has(track.id);
        const menuOpen = openMenuTrackId === track.id;

        return (
          <div
            key={`${track.id}-${idx}`}
            className={`track-row ${isCurrent ? 'is-current' : ''}`}
            role="row"
            onDoubleClick={() => (isCurrent ? onTogglePlay() : onPlayTrack(track, tracks))}
          >
            <div className="col-idx">
              <span className="idx-num">
                {isCurrent && isPlaying ? (
                  <span className="eq-bars" aria-label="Playing">
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  idx + 1
                )}
              </span>
              <button
                type="button"
                className="idx-play-btn"
                title={isCurrent && isPlaying ? 'Pause' : 'Play'}
                onClick={() => (isCurrent ? onTogglePlay() : onPlayTrack(track, tracks))}
              >
                {isCurrent && isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
              </button>
            </div>

            <div className="col-title">
              <img
                src={track.artworkUrl || FALLBACK_ARTWORK}
                alt={track.title}
                className="track-thumb"
                loading="lazy"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = FALLBACK_ARTWORK;
                }}
              />
              <div className="track-meta">
                <div className="track-name" title={track.title}>
                  {track.title}
                </div>
                <div className="track-artist" title={track.artist}>
                  {track.artist}
                </div>
              </div>
            </div>

            <div className="col-album">
              <span className="track-album-text" title={track.album || track.providerLabel}>
                {track.album || track.providerLabel}
              </span>
              <span className="source-chip">{track.providerLabel}</span>
            </div>

            <div className="col-actions">
              <button
                type="button"
                className={`icon-btn ${isLiked ? 'is-liked' : ''}`}
                title={isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
                onClick={() => onToggleLike(track)}
              >
                <Heart size={16} fill={isLiked ? 'currentColor' : 'none'} />
              </button>

              <button
                type="button"
                className="icon-btn"
                title="Add to queue"
                onClick={() => onAddToQueue(track)}
              >
                <ListPlus size={16} />
              </button>

              <div className="menu-anchor">
                <button
                  type="button"
                  className="icon-btn"
                  title="Add to playlist"
                  onClick={() => setOpenMenuTrackId(menuOpen ? null : track.id)}
                >
                  <Plus size={16} />
                </button>
                {menuOpen && (
                  <div className="popover-menu" onMouseLeave={() => setOpenMenuTrackId(null)}>
                    <div className="popover-title">Add to playlist</div>
                    {playlists.length === 0 ? (
                      <div className="popover-empty">No playlists yet. Create one in the sidebar.</div>
                    ) : (
                      playlists.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          className="popover-item"
                          onClick={() => {
                            onAddToPlaylist(pl.id, track);
                            setOpenMenuTrackId(null);
                          }}
                        >
                          {pl.name}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {onRemoveTrack && (
                <button
                  type="button"
                  className="icon-btn danger"
                  title={removeLabel}
                  onClick={() => onRemoveTrack(track)}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>

            <div className="col-duration">
              {track.durationSec > 0 ? formatTime(track.durationSec) : '--:--'}
            </div>
          </div>
        );
      })}
    </div>
  );
};
