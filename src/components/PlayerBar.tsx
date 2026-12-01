import React from 'react';
import {
  Heart,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RepeatMode, Track } from '../types/music';
import { FALLBACK_ARTWORK, formatTime } from '../utils/format';

interface PlayerBarProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  isLiked: boolean;
  queueOpen: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: (track: Track) => void;
  onToggleQueue: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  currentTrack,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeat,
  isLiked,
  queueOpen,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onToggleQueue,
}) => {
  const safeDuration = duration > 0 ? duration : currentTrack?.durationSec || 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;
  const volumePct = muted ? 0 : Math.round(volume * 100);

  return (
    <footer className="player-bar">
      <div className="player-now-playing">
        {currentTrack ? (
          <>
            <img
              src={currentTrack.artworkUrl || FALLBACK_ARTWORK}
              alt={currentTrack.title}
              className="player-artwork"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = FALLBACK_ARTWORK;
              }}
            />
            <div className="player-track-info">
              <div className="player-track-title" title={currentTrack.title}>
                {currentTrack.title}
              </div>
              <div className="player-track-artist" title={currentTrack.artist}>
                {currentTrack.artist} · <span>{currentTrack.providerLabel}</span>
              </div>
            </div>
            <button
              type="button"
              className={`icon-btn ${isLiked ? 'is-liked' : ''}`}
              title={isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
              onClick={() => onToggleLike(currentTrack)}
            >
              <Heart size={18} fill={isLiked ? 'currentColor' : 'none'} />
            </button>
          </>
        ) : (
          <div className="player-empty">
            <div className="player-empty-art">♪</div>
            <div>
              <div className="player-track-title">No track playing</div>
              <div className="player-track-artist">Pick any song to start streaming</div>
            </div>
          </div>
        )}
      </div>

      <div className="player-controls-center">
        <div className="player-buttons">
          <button
            type="button"
            className={`control-btn ${shuffle ? 'is-active' : ''}`}
            title="Shuffle"
            onClick={onToggleShuffle}
          >
            <Shuffle size={17} />
          </button>
          <button
            type="button"
            className="control-btn"
            title="Previous"
            disabled={!currentTrack}
            onClick={onPrev}
          >
            <SkipBack size={20} fill="currentColor" />
          </button>
          <button
            type="button"
            className="play-circle-btn"
            title={isPlaying ? 'Pause' : 'Play'}
            disabled={!currentTrack}
            onClick={onTogglePlay}
          >
            {isBuffering ? (
              <Loader2 size={20} className="spin" />
            ) : isPlaying ? (
              <Pause size={20} fill="currentColor" />
            ) : (
              <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />
            )}
          </button>
          <button
            type="button"
            className="control-btn"
            title="Next"
            disabled={!currentTrack}
            onClick={onNext}
          >
            <SkipForward size={20} fill="currentColor" />
          </button>
          <button
            type="button"
            className={`control-btn ${repeat !== 'off' ? 'is-active' : ''}`}
            title={`Repeat: ${repeat}`}
            onClick={onCycleRepeat}
          >
            {repeat === 'one' ? <Repeat1 size={17} /> : <Repeat size={17} />}
          </button>
        </div>

        <div className="progress-row">
          <span className="time-label">{formatTime(currentTime)}</span>
          <input
            type="range"
            className="range-slider"
            min={0}
            max={safeDuration || 100}
            step={0.5}
            value={Math.min(currentTime, safeDuration || 100)}
            disabled={!currentTrack || safeDuration <= 0}
            style={{ '--pct': `${progressPct}%` } as React.CSSProperties}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Seek audio position"
          />
          <span className="time-label">{safeDuration > 0 ? formatTime(safeDuration) : '0:00'}</span>
        </div>
      </div>

      <div className="player-controls-right">
        <button
          type="button"
          className={`control-btn ${queueOpen ? 'is-active' : ''}`}
          title="Queue"
          onClick={onToggleQueue}
        >
          <ListMusic size={19} />
        </button>

        <div className="volume-box">
          <button
            type="button"
            className="control-btn"
            title={muted || volume === 0 ? 'Unmute' : 'Mute'}
            onClick={onToggleMute}
          >
            {muted || volume === 0 ? <VolumeX size={19} /> : <Volume2 size={19} />}
          </button>
          <input
            type="range"
            className="range-slider volume-slider"
            min={0}
            max={1}
            step={0.02}
            value={muted ? 0 : volume}
            style={{ '--pct': `${volumePct}%` } as React.CSSProperties}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label="Volume"
          />
        </div>
      </div>
    </footer>
  );
};
