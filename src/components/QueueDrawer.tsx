import React from 'react';
import { Play, Trash2, X } from 'lucide-react';
import { Track } from '../types/music';
import { FALLBACK_ARTWORK, formatTime } from '../utils/format';

interface QueueDrawerProps {
  open: boolean;
  queue: Track[];
  queueIndex: number;
  onClose: () => void;
  onPlayAt: (idx: number) => void;
  onRemoveAt: (idx: number) => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({
  open,
  queue,
  queueIndex,
  onClose,
  onPlayAt,
  onRemoveAt,
}) => {
  if (!open) return null;

  const current = queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] : null;
  const upcoming = queue.slice(queueIndex + 1);

  return (
    <aside className="queue-drawer" aria-label="Play queue">
      <div className="queue-header">
        <h3>Queue</h3>
        <button type="button" className="icon-btn" onClick={onClose} title="Close queue">
          <X size={18} />
        </button>
      </div>

      <div className="queue-body">
        {current ? (
          <>
            <div className="queue-section-label">Now Playing</div>
            <div className="queue-item is-current">
              <img
                src={current.artworkUrl || FALLBACK_ARTWORK}
                alt={current.title}
                className="queue-thumb"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = FALLBACK_ARTWORK;
                }}
              />
              <div className="queue-meta">
                <div className="queue-title">{current.title}</div>
                <div className="queue-artist">{current.artist}</div>
              </div>
              <span className="queue-time">
                {current.durationSec > 0 ? formatTime(current.durationSec) : '--:--'}
              </span>
            </div>

            <div className="queue-section-label" style={{ marginTop: 18 }}>
              Next Up ({upcoming.length})
            </div>

            {upcoming.length === 0 ? (
              <p className="queue-empty-note">Queue is empty after this track.</p>
            ) : (
              upcoming.map((track, offset) => {
                const actualIdx = queueIndex + 1 + offset;
                return (
                  <div key={`${track.id}-${actualIdx}`} className="queue-item">
                    <button
                      type="button"
                      className="queue-play-wrap"
                      onClick={() => onPlayAt(actualIdx)}
                      title={`Play ${track.title}`}
                    >
                      <img
                        src={track.artworkUrl || FALLBACK_ARTWORK}
                        alt={track.title}
                        className="queue-thumb"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = FALLBACK_ARTWORK;
                        }}
                      />
                      <span className="queue-play-overlay">
                        <Play size={14} fill="white" />
                      </span>
                    </button>
                    <div className="queue-meta" onClick={() => onPlayAt(actualIdx)}>
                      <div className="queue-title">{track.title}</div>
                      <div className="queue-artist">{track.artist}</div>
                    </div>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Remove from queue"
                      onClick={() => onRemoveAt(actualIdx)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })
            )}
          </>
        ) : (
          <p className="queue-empty-note">Start playing any song to build your queue.</p>
        )}
      </div>
    </aside>
  );
};
