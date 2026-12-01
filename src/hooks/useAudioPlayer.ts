import { useCallback, useEffect, useRef, useState } from 'react';
import { getProviderById } from '../providers/registry';
import {
  pauseSpotifyPlayback,
  playSpotifyTrackUri,
  seekSpotifyPlayback,
  setSpotifyPlayerVolume,
  toggleSpotifyPlayback,
} from '../services/spotifyPlayer';
import { ProviderConfigMap, RepeatMode, Track } from '../types/music';
import { storage } from '../utils/storage';

interface UseAudioPlayerOptions {
  providerConfigs: ProviderConfigMap;
  onTrackPlayed?: (track: Track) => void;
}

export function useAudioPlayer({ providerConfigs, onTrackPlayed }: UseAudioPlayerOptions) {
  const initialPrefs = useRef(storage.getPrefs());
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [queue, setQueue] = useState<Track[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [volume, setVolumeState] = useState(initialPrefs.current.volume);
  const [muted, setMuted] = useState(initialPrefs.current.muted);
  const [shuffle, setShuffle] = useState(initialPrefs.current.shuffle);
  const [repeat, setRepeat] = useState<RepeatMode>(initialPrefs.current.repeat);

  const currentTrack = queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] : null;
  const isSpotifyTrack = Boolean(currentTrack?.providerId === 'spotify' && currentTrack?.spotifyUri);

  const queueRef = useRef(queue);
  queueRef.current = queue;
  const indexRef = useRef(queueIndex);
  indexRef.current = queueIndex;
  const shuffleRef = useRef(shuffle);
  shuffleRef.current = shuffle;
  const repeatRef = useRef(repeat);
  repeatRef.current = repeat;
  const configsRef = useRef(providerConfigs);
  configsRef.current = providerConfigs;
  const onTrackPlayedRef = useRef(onTrackPlayed);
  onTrackPlayedRef.current = onTrackPlayed;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const isSpotifyRef = useRef(isSpotifyTrack);
  isSpotifyRef.current = isSpotifyTrack;

  useEffect(() => {
    storage.savePrefs({ volume, muted, shuffle, repeat });
  }, [volume, muted, shuffle, repeat]);

  const playNextRef = useRef<(fromEnded?: boolean) => void>(() => {});

  const loadAndPlayAtIndex = useCallback(async (list: Track[], targetIndex: number) => {
    const audio = audioRef.current;
    const track = list[targetIndex];
    if (!track) return;

    setError(null);
    setIsBuffering(true);
    setCurrentTime(0);
    setDuration(track.durationSec || 0);

    // Spotify Web Playback SDK path
    if (track.providerId === 'spotify' && track.spotifyUri) {
      if (audio) {
        audio.pause();
        audio.src = '';
      }
      try {
        const clientId = configsRef.current.spotify?.clientId;
        const effectiveVol = mutedRef.current ? 0 : volumeRef.current;
        await playSpotifyTrackUri(track.spotifyUri, clientId, effectiveVol, {
          onStateChange: ({ paused, positionSec, durationSec }) => {
            if (!isSpotifyRef.current) return;
            setIsPlaying(!paused);
            setIsBuffering(false);
            setCurrentTime(positionSec);
            if (durationSec > 0) setDuration(durationSec);
          },
          onTrackEnded: () => {
            if (!isSpotifyRef.current) return;
            playNextRef.current(true);
          },
          onError: (msg) => {
            setIsBuffering(false);
            setIsPlaying(false);
            setError(msg);
          },
        });
        setIsPlaying(true);
        setIsBuffering(false);
        onTrackPlayedRef.current?.(track);
      } catch (err) {
        setIsPlaying(false);
        setIsBuffering(false);
        const msg = err instanceof Error ? err.message : 'Unable to stream from Spotify.';
        setError(msg);
      }
      return;
    }

    // Standard HTML5 Audio path
    await pauseSpotifyPlayback();
    if (!audio) return;

    try {
      const provider = getProviderById(track.providerId);
      let src = track.streamUrl;
      if (provider.resolveStreamUrl) {
        src = await provider.resolveStreamUrl(track, configsRef.current[track.providerId] || {});
      }
      if (!src) {
        throw new Error('No audio stream URL is available for this track.');
      }

      if (audio.src !== src) {
        audio.src = src;
      }
      audio.load();
      await audio.play();
      setIsPlaying(true);
      setIsBuffering(false);
      onTrackPlayedRef.current?.(track);
    } catch (err) {
      setIsPlaying(false);
      setIsBuffering(false);
      const msg = err instanceof Error ? err.message : 'Unable to stream this track.';
      setError(`Playback failed for "${track.title}": ${msg}`);
    }
  }, []);

  const playNext = useCallback(
    (fromEnded = false) => {
      const list = queueRef.current;
      const idx = indexRef.current;
      const audio = audioRef.current;
      if (!list.length) return;

      if (fromEnded && repeatRef.current === 'one') {
        const current = list[idx];
        if (current?.providerId === 'spotify') {
          void loadAndPlayAtIndex(list, idx);
          return;
        }
        if (audio) {
          audio.currentTime = 0;
          audio.play().catch(() => {});
          return;
        }
      }

      let nextIdx = idx + 1;
      if (shuffleRef.current && list.length > 1) {
        let candidate = idx;
        while (candidate === idx) {
          candidate = Math.floor(Math.random() * list.length);
        }
        nextIdx = candidate;
      } else if (nextIdx >= list.length) {
        if (repeatRef.current === 'all' || !fromEnded) {
          nextIdx = 0;
        } else {
          setIsPlaying(false);
          return;
        }
      }

      setQueueIndex(nextIdx);
      void loadAndPlayAtIndex(list, nextIdx);
    },
    [loadAndPlayAtIndex]
  );

  playNextRef.current = playNext;

  const playPrev = useCallback(() => {
    const list = queueRef.current;
    const idx = indexRef.current;
    if (!list.length) return;

    if (currentTime > 3) {
      if (isSpotifyRef.current) {
        void seekSpotifyPlayback(0);
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
      }
      setCurrentTime(0);
      return;
    }

    const prevIdx = idx > 0 ? idx - 1 : list.length - 1;
    setQueueIndex(prevIdx);
    void loadAndPlayAtIndex(list, prevIdx);
  }, [currentTime, loadAndPlayAtIndex]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = initialPrefs.current.muted ? 0 : initialPrefs.current.volume;
    audioRef.current = audio;

    const handleTimeUpdate = () => {
      if (!isSpotifyRef.current) setCurrentTime(audio.currentTime || 0);
    };
    const handleDurationChange = () => {
      if (!isSpotifyRef.current && Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const handleWaiting = () => {
      if (!isSpotifyRef.current) setIsBuffering(true);
    };
    const handlePlaying = () => {
      if (isSpotifyRef.current) return;
      setIsBuffering(false);
      setIsPlaying(true);
      setError(null);
    };
    const handlePause = () => {
      if (!isSpotifyRef.current) setIsPlaying(false);
    };
    const handleEnded = () => {
      if (!isSpotifyRef.current) playNext(true);
    };
    const handleError = () => {
      if (isSpotifyRef.current || !audio.src) return;
      setIsBuffering(false);
      setIsPlaying(false);
      setError('Audio stream could not be loaded. Try another track or switch music source.');
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('durationchange', handleDurationChange);
    audio.addEventListener('waiting', handleWaiting);
    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('durationchange', handleDurationChange);
      audio.removeEventListener('waiting', handleWaiting);
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audio.src = '';
    };
  }, [playNext]);

  // Smooth progress timer for Spotify SDK playback
  useEffect(() => {
    if (!isSpotifyTrack || !isPlaying) return;
    const timer = window.setInterval(() => {
      setCurrentTime((prev) => (duration > 0 ? Math.min(duration, prev + 0.5) : prev + 0.5));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isSpotifyTrack, isPlaying, duration]);

  useEffect(() => {
    const effective = muted ? 0 : volume;
    if (audioRef.current) {
      audioRef.current.volume = effective;
    }
    void setSpotifyPlayerVolume(effective);
  }, [volume, muted]);

  const togglePlay = useCallback(async () => {
    if (!currentTrack) return;

    if (isSpotifyRef.current) {
      try {
        await toggleSpotifyPlayback();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to toggle Spotify playback.');
      }
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
        setError(null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Playback blocked';
        setError(msg);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [currentTrack]);

  useEffect(() => {
    if (!currentTrack || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album || currentTrack.providerLabel,
        artwork: currentTrack.artworkUrl ? [{ src: currentTrack.artworkUrl, sizes: '512x512' }] : [],
      });
      navigator.mediaSession.setActionHandler('play', () => void togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => void togglePlay());
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext(false));
    } catch {
      // Ignore MediaSession unsupported errors
    }
  }, [currentTrack, playNext, playPrev, togglePlay]);

  const playTrack = useCallback(
    (track: Track, contextQueue?: Track[]) => {
      const nextQueue = contextQueue && contextQueue.length > 0 ? contextQueue : [track];
      const idx = Math.max(
        0,
        nextQueue.findIndex((t) => t.id === track.id)
      );
      setQueue(nextQueue);
      setQueueIndex(idx);
      void loadAndPlayAtIndex(nextQueue, idx);
    },
    [loadAndPlayAtIndex]
  );

  const playAtQueueIndex = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= queueRef.current.length) return;
      setQueueIndex(idx);
      void loadAndPlayAtIndex(queueRef.current, idx);
    },
    [loadAndPlayAtIndex]
  );

  const seek = useCallback((seconds: number) => {
    setCurrentTime(seconds);
    if (isSpotifyRef.current) {
      void seekSpotifyPlayback(seconds);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = seconds;
  }, []);

  const setVolume = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolumeState(clamped);
    if (clamped > 0) setMuted(false);
  }, []);

  const toggleMute = useCallback(() => setMuted((m) => !m), []);
  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);
  const cycleRepeat = useCallback(() => {
    setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));
  }, []);

  const addToQueue = useCallback(
    (track: Track) => {
      if (queueRef.current.length === 0) {
        playTrack(track, [track]);
        return;
      }
      setQueue((prev) => [...prev, track]);
    },
    [playTrack]
  );

  const removeFromQueue = useCallback((idx: number) => {
    setQueue((prev) => {
      if (idx < 0 || idx >= prev.length) return prev;
      const next = prev.filter((_, i) => i !== idx);
      setQueueIndex((cur) => {
        if (next.length === 0) return -1;
        if (idx < cur) return cur - 1;
        if (idx === cur) return Math.min(cur, next.length - 1);
        return cur;
      });
      return next;
    });
  }, []);

  return {
    currentTrack,
    queue,
    queueIndex,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    error,
    clearError: () => setError(null),
    volume,
    muted,
    shuffle,
    repeat,
    playTrack,
    playAtQueueIndex,
    togglePlay,
    playNext: () => playNext(false),
    playPrev,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    addToQueue,
    removeFromQueue,
  };
}
