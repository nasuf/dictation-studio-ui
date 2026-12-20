/**
 * Video playback utilities for precise segment control
 * Extracted from VideoMain.tsx for reusability
 */

export interface VideoPlaybackState {
  isPlaying: boolean;
  targetEndTime: number;
  actualStartTime: number;
}

export interface TranscriptSegment {
  start: number;
  end: number;
  transcript?: string;
}

export interface VideoPlayer {
  getCurrentTime(): number;
  getPlayerState(): number;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  setPlaybackRate(rate: number): void;
  addEventListener(event: string, listener: (event: Event) => void): void;
  removeEventListener(event: string, listener: (event: Event) => void): void;
}

export interface PlaybackControlConfig {
  playbackSpeed: number;
  timeAccuracy: number; // seconds, default 0.05
  checkInterval: number; // milliseconds, default 15
  playbackTimeout: number; // milliseconds, default 8000
  bufferTolerance: number; // seconds, default 0.2
  onComplete?: () => void;
  onInterrupted?: () => void;
  onError?: (error: Error) => void;
  onStateChange?: (state: VideoPlaybackState) => void;
}

// YouTube Player State constants
export const YOUTUBE_PLAYER_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

// react-youtube forwards the native IFrame event.target on ready. The
// youtube-player wrapper instead returns promises for these same methods.
type Player =
  | VideoPlayer
  | {
      getCurrentTime(): number | Promise<number>;
      getPlayerState(): number | Promise<number>;
      seekTo(seconds: number, allowSeekAhead?: boolean): void | Promise<unknown>;
      playVideo(): void | Promise<unknown>;
      pauseVideo(): void | Promise<unknown>;
      setPlaybackRate(rate: number): void | Promise<unknown>;
    };

const stopped = (): VideoPlaybackState => ({
  isPlaying: false,
  targetEndTime: 0,
  actualStartTime: 0,
});

const validSegment = (segment: TranscriptSegment) =>
  Number.isFinite(segment?.start) &&
  Number.isFinite(segment?.end) &&
  segment.start >= 0 &&
  segment.start < segment.end;

// Cap the lead for brief replies. 50 ms of a 200 ms interjection
// can be an entire final consonant.
const pauseThreshold = (segment: TranscriptSegment, lead: number) =>
  segment.end - Math.min(Math.max(0, lead), (segment.end - segment.start) / 10);

const samplePlayer = (player: Player) => {
  const state = player.getPlayerState();
  const time = player.getCurrentTime();
  if (typeof state === "number" && typeof time === "number") return { state, time };
  return Promise.all([state, time]).then(([state, time]) => ({ state, time }));
};

/**
 * Use the player's media clock. A seek, pause or new sentence can arrive
 * between any two async player operations, including during buffering.
 */
export const playTranscriptSegment = (
  player: Player,
  segment: TranscriptSegment,
  config: PlaybackControlConfig,
  onPauseLatency?: (seconds: number) => void
): { promise: Promise<void>; cancel: () => void } => {
  if (!validSegment(segment)) {
    return {
      promise: Promise.reject(new Error("Invalid segment start/end")),
      cancel: () => {},
    };
  }
  const { start, end } = segment;
  const {
    playbackSpeed = 1,
    timeAccuracy = 0.05,
    checkInterval = 15,
    playbackTimeout = 8000,
    bufferTolerance = 0.2,
    onComplete,
    onError,
    onStateChange,
  } = config;
  const pauseAt = pauseThreshold(segment, timeAccuracy);
  let cancel: () => void = () => {};
  const promise = new Promise<void>((resolve, reject) => {
    let active = true;
    let playing = false;
    let timer: ReturnType<typeof setTimeout>;
    let deadline: ReturnType<typeof setTimeout>;
    let lastProgress = -Infinity;
    let seekSentAt = 0;
    let previousClock = -Infinity;
    let sawPlaying = false;
    let pausedSince: number | undefined;
    let pausePosition: number | undefined;
    let pauseSentAt = 0;

    const cleanup = () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(deadline);
    };
    cancel = () => {
      if (!active) return;
      cleanup();
      resolve();
    };
    const fail = (cause: unknown) => {
      if (!active) return;
      cleanup();
      const error = cause instanceof Error ? cause : new Error(String(cause));
      // A detached iframe can throw even when trying to pause it.
      try {
        const pause = player.pauseVideo();
        if (pause instanceof Promise) void pause.catch(() => {});
      } catch {
        /* preserve the original error */
      }
      reject(error);
      onStateChange?.(stopped());
      onError?.(error);
    };

    // A timeout bounds *inactivity*, not the length of the sentence or
    // background music. A stalled or unresolved player must not hang forever.
    const armTimeout = () => {
      clearTimeout(deadline);
      deadline = setTimeout(
        () => fail(new Error("Playback stalled or could not start")),
        playbackTimeout
      );
    };

    const finish = (interrupted = false) => {
      cleanup();
      try {
        onStateChange?.(stopped());
        if (interrupted) config.onInterrupted?.();
        else onComplete?.();
        resolve();
      } catch (error) {
        reject(error);
      }
    };

    const schedule = (delay = checkInterval) => {
      if (active) timer = setTimeout(() => void monitor().catch(fail), delay);
    };
    const monitor = async (): Promise<void> => {
      if (!active) return;
      const sample = samplePlayer(player);
      const { state, time } = sample instanceof Promise ? await sample : sample;
      if (!active) return;
      const now = performance.now();
      const { PLAYING, BUFFERING, PAUSED, ENDED } = YOUTUBE_PLAYER_STATE;

      if (pausePosition !== undefined) {
        if (state === PAUSED || state === ENDED) {
          // Check acknowledgement before reporting completion. Don't measure
          // a seek, a natural ending or a late wakeup in a background tab.
          const advance = time - pausePosition;
          if (
            state === PAUSED &&
            now - pauseSentAt < 300 &&
            advance >= 0 &&
            advance <= 0.12 * playbackSpeed
          ) {
            onPauseLatency?.(advance / playbackSpeed);
          }
          finish();
        } else {
          schedule();
        }
        return;
      }

      // Observe the iframe here. Only begin() may seek or request playback.
      // Its state and media clock arrive separately, sometimes several polls apart.
      if (state === BUFFERING) {
        pausedSince = undefined;
        schedule();
        return;
      }

      if (!playing) {
        if (state !== PLAYING) {
          // A pause from the previous row can briefly arrive between seek and
          // play. Allow it to settle without ever overriding a user's pause.
          if (sawPlaying && state === PAUSED) {
            pausedSince ??= now;
            if (now - pausedSince >= 250) {
              finish(true);
              return;
            }
          }
          schedule();
          return;
        }
        sawPlaying = true;
        pausedSince = undefined;
        // Buffering can last longer than the row. Wall time must never make
        // the previous pause position look like a successful seek.
        const tolerance = Math.min(bufferTolerance, (end - start) / 2);
        const nearStart = time >= start && time <= start + tolerance && time < pauseAt;
        // A delayed first reading may already be partway through the row.
        // Require a second, advancing clock sample before trusting it.
        const advancing = previousClock >= start && time > previousClock;
        const advancingInRow = advancing && previousClock < end;
        // Very short answers can finish between two iframe updates. Stop on
        // confirmed movement just past the end, never on a frozen old value.
        const justPassed = advancing && previousClock <= end + bufferTolerance &&
          (now - seekSentAt) * playbackSpeed >= (end - start) * 1000;
        if (!Number.isFinite(time) || (!nearStart && !advancingInRow && !justPassed)) {
          previousClock = time;
          schedule();
          return;
        }
        playing = true;
        onStateChange?.({ isPlaying: true, targetEndTime: end, actualStartTime: time });
        if (!active) return;
      }

      if (state === ENDED || state === PAUSED) {
        // No pause was requested. A learner pausing the iframe must not
        // trigger another repetition or turn on the microphone.
        finish(state === PAUSED || time < end - bufferTolerance);
        return;
      }
      if (!Number.isFinite(time)) throw new Error("Invalid player clock");
      if (time > lastProgress) {
        armTimeout();
        lastProgress = time;
      }
      if (time >= pauseAt) {
        pausePosition = time;
        pauseSentAt = now;
        const pause = player.pauseVideo();
        if (pause instanceof Promise) await pause;
        schedule(50);
        return;
      }
      const remaining = (1000 * (pauseAt - time)) / playbackSpeed;
      schedule(Math.max(4, Math.min(checkInterval, remaining)));
    };

    const begin = async () => {
      armTimeout();
      const pause = player.pauseVideo();
      if (pause instanceof Promise) await pause;
      if (!active) return;
      const rate = player.setPlaybackRate(playbackSpeed);
      if (rate instanceof Promise) await rate;
      if (!active) return;
      seekSentAt = performance.now();
      const seek = player.seekTo(start, true);
      if (seek instanceof Promise) await seek;
      if (!active) return;
      const play = player.playVideo();
      if (play instanceof Promise) await play;
      // The old fixed 300 ms delay missed the end of very short answers.
      await monitor();
    };
    void begin().catch(fail);
  });

  return { promise, cancel: () => cancel() };
};

/**
 * Stop video playback and clean up
 * @param player - YouTube player instance
 * @param onStateChange - Optional state change callback
 */
export const stopVideoPlayback = (
  player: VideoPlayer,
  onStateChange?: (state: VideoPlaybackState) => void
): void => {
  if (player) {
    player.pauseVideo();
  }

  onStateChange?.(stopped());
};

/**
 * Check if playback should stop based on current conditions
 * @param player - YouTube player instance
 * @param segment - Current segment
 * @param config - Playback configuration
 * @param _legacyTiming - Accepted for older callers that supplied wall-clock times
 * @returns Object with stop decision and reason
 */
export const shouldStopPlayback = (
  player: VideoPlayer,
  segment: TranscriptSegment,
  config: PlaybackControlConfig,
  ..._legacyTiming: [startTime?: number, actualStartTime?: number]
): { shouldStop: boolean; reason: string } => {
  const currentTime = player.getCurrentTime();
  const playerState = player.getPlayerState();
  // Retain the former positional arguments for callers, but never expire
  // a segment on elapsed wall time (which includes any time spent buffering).
  void _legacyTiming;
  const { timeAccuracy = 0.05, bufferTolerance = 0.2 } = config;

  if (playerState === YOUTUBE_PLAYER_STATE.BUFFERING) {
    return { shouldStop: false, reason: "buffering" };
  }
  const target = pauseThreshold(segment, timeAccuracy);
  const timeBasedStop = currentTime >= target;
  const bufferOverrun = currentTime > segment.end + bufferTolerance;
  const playerPaused =
    playerState === YOUTUBE_PLAYER_STATE.PAUSED || playerState === YOUTUBE_PLAYER_STATE.ENDED;

  if (bufferOverrun) return { shouldStop: true, reason: "buffer-overrun" };
  if (timeBasedStop) return { shouldStop: true, reason: "time-based" };
  if (playerPaused) return { shouldStop: true, reason: "player-paused" };

  return { shouldStop: false, reason: "continue" };
};

/**
 * High-level video playback controller class
 */
export class VideoPlaybackController {
  private player: Player;
  private currentTranscriptCancelFn: (() => void) | null = null;
  private currentPlaybackId = 0;
  private playbackState = stopped();
  private config: PlaybackControlConfig;
  private pauseSamples: number[] = [];
  private calibrate: boolean;

  constructor(player: Player, config: Partial<PlaybackControlConfig> = {}) {
    this.player = player;
    this.config = {
      playbackSpeed: 1,
      timeAccuracy: 0.05,
      checkInterval: 15,
      playbackTimeout: 8000,
      bufferTolerance: 0.2,
      ...config,
    };
    this.calibrate = config.timeAccuracy === undefined;
  }

  private pauseLead(): number {
    if (!this.calibrate) return this.config.timeAccuracy;
    // Until we have a median, use the midpoint of the 0–50 ms latency
    // window at normal speed. A full 50 ms lead can clip final consonants.
    if (this.pauseSamples.length < 3)
      return Math.min(this.config.timeAccuracy, 0.025 * this.config.playbackSpeed);
    const sorted = [...this.pauseSamples].sort((a, b) => a - b);
    // Latency is in wall seconds; the threshold is in media seconds.
    return Math.min(
      this.config.timeAccuracy,
      sorted[Math.floor(sorted.length / 2)] * this.config.playbackSpeed
    );
  }

  async playSegment(segment: TranscriptSegment, onComplete?: () => void): Promise<void> {
    if (!validSegment(segment)) {
      await this.stop();
      throw new Error("Invalid segment start/end");
    }
    const id = ++this.currentPlaybackId;
    this.currentTranscriptCancelFn?.();
    this.currentTranscriptCancelFn = null;
    const speed = this.config.playbackSpeed;
    const guardedState = (state: VideoPlaybackState) => {
      if (id !== this.currentPlaybackId) return;
      this.playbackState = state;
      this.config.onStateChange?.(state);
    };
    if (this.playbackState.isPlaying) guardedState(stopped());
    if (id !== this.currentPlaybackId) return;
    const result = playTranscriptSegment(
      this.player,
      segment,
      {
        ...this.config,
        timeAccuracy: this.pauseLead(),
        onStateChange: guardedState,
        onInterrupted: () => {
          if (id === this.currentPlaybackId) this.config.onInterrupted?.();
        },
        onComplete: () => {
          if (id === this.currentPlaybackId) onComplete?.();
        },
      },
      (seconds) => {
        if (!this.calibrate || id !== this.currentPlaybackId || this.config.playbackSpeed !== speed)
          return;
        this.pauseSamples.push(seconds);
        if (this.pauseSamples.length > 5) this.pauseSamples.shift();
      }
    );
    if (id !== this.currentPlaybackId) result.cancel();
    else this.currentTranscriptCancelFn = result.cancel;
    try {
      await result.promise;
    } finally {
      if (id === this.currentPlaybackId) this.currentTranscriptCancelFn = null;
    }
  }

  async stop(): Promise<void> {
    const id = ++this.currentPlaybackId;
    this.currentTranscriptCancelFn?.();
    this.currentTranscriptCancelFn = null;
    this.playbackState = stopped();
    try {
      const pause = this.player.pauseVideo();
      if (pause instanceof Promise) await pause;
    } finally {
      if (id === this.currentPlaybackId) this.config.onStateChange?.(this.playbackState);
    }
  }

  setPlaybackSpeed(speed: number): void {
    this.config.playbackSpeed = speed;
    const rate = this.player.setPlaybackRate(speed);
    if (rate instanceof Promise) void rate.catch(console.error);
  }

  /**
   * Get current playback state
   */
  getPlaybackState(): VideoPlaybackState {
    return { ...this.playbackState };
  }

  /**
   * Check if currently playing
   */
  isPlaying(): boolean {
    return this.playbackState.isPlaying;
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<PlaybackControlConfig>): void {
    if (newConfig.timeAccuracy !== undefined) this.calibrate = false;
    this.config = { ...this.config, ...newConfig };
  }
}

// Utility functions for player state checking
export const isVideoPlaying = (player: VideoPlayer): boolean => {
  return player.getPlayerState() === YOUTUBE_PLAYER_STATE.PLAYING;
};

export const isVideoPaused = (player: VideoPlayer): boolean => {
  const state = player.getPlayerState();
  return state === YOUTUBE_PLAYER_STATE.PAUSED || state === YOUTUBE_PLAYER_STATE.ENDED;
};

export const getVideoPlayerStateDescription = (state: number): string => {
  switch (state) {
    case YOUTUBE_PLAYER_STATE.UNSTARTED:
      return "UNSTARTED";
    case YOUTUBE_PLAYER_STATE.ENDED:
      return "ENDED";
    case YOUTUBE_PLAYER_STATE.PLAYING:
      return "PLAYING";
    case YOUTUBE_PLAYER_STATE.PAUSED:
      return "PAUSED";
    case YOUTUBE_PLAYER_STATE.BUFFERING:
      return "BUFFERING";
    case YOUTUBE_PLAYER_STATE.CUED:
      return "CUED";
    default:
      return "UNKNOWN";
  }
};
