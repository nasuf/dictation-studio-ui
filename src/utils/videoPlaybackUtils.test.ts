import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import {
  VideoPlaybackController,
  YOUTUBE_PLAYER_STATE as state,
  shouldStopPlayback,
} from "./videoPlaybackUtils.ts";

const configureClock = (t: TestContext) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  t.mock.method(performance, "now", () => Date.now());
  return (ms: number) => {
    // Small ticks also run recursive polls at their original due times.
    for (let i = 0; i < ms; i++) t.mock.timers.tick(1);
  };
};

class Player {
  time = 0;
  rate = 1;
  playingAt = 0;
  pauseLatency = 0;
  status: number = state.PAUSED;
  seeks: number[] = [];
  pauses: number[] = [];
  plays = 0;
  getCurrentTime() {
    return (
      this.time +
      (this.status === state.PLAYING ? ((Date.now() - this.playingAt) * this.rate) / 1000 : 0)
    );
  }
  getPlayerState() {
    return this.status;
  }
  seekTo(t: number) {
    this.time = t;
    this.seeks.push(t);
  }
  playVideo() {
    this.plays++;
    this.playingAt = Date.now();
    this.status = state.PLAYING;
  }
  pauseVideo() {
    if (this.status === state.PLAYING) {
      this.time = this.getCurrentTime() + this.pauseLatency * this.rate;
      this.pauses.push(this.time);
    }
    this.status = state.PAUSED;
  }
  setPlaybackRate(r: number) {
    this.rate = r;
  }
  addEventListener() {}
  removeEventListener() {}
}

test("a 200 ms answer stops before any fixed 300 ms startup wait", async (t) => {
  const tick = configureClock(t);
  const player = new Player();
  const c = new VideoPlaybackController(player);
  const done = c.playSegment({ start: 22, end: 22.2 });
  tick(300);
  await done;
  assert.ok(player.time >= 22.18 && player.time <= 22.2);
  assert.equal(player.plays, 1);
});

test("a stale time during buffering and a stale PLAYING sample cannot complete the next sentence", async (t) => {
  const tick = configureClock(t);
  const player = new Player();
  player.time = 81;
  player.seekTo = (time: number) => {
    player.seeks.push(time);
  };
  player.playVideo = () => {
    player.status = state.BUFFERING;
  };
  let completed = 0;
  const c = new VideoPlaybackController(player);
  const done = c.playSegment({ start: 2, end: 3 }, () => {
    completed++;
  });
  tick(1200);
  assert.equal(c.isPlaying(), false);
  assert.equal(player.pauses.length, 0);
  player.playingAt = Date.now();
  player.status = state.PLAYING;
  tick(60);
  assert.equal(c.isPlaying(), false);
  player.time = 2;
  player.playingAt = Date.now();
  tick(60);
  assert.equal(c.isPlaying(), true);
  assert.equal(completed, 0);
  tick(1100);
  await done;
  assert.equal(completed, 1);
  assert.ok(player.time >= 2.95 && player.time <= 3);
});

test("cancelling a pending completion cannot fire an old repeat", async (t) => {
  const tick = configureClock(t);
  const player = new Player();
  const c = new VideoPlaybackController(player);
  const events: string[] = [];
  const first = c.playSegment({ start: 10, end: 10.5 }, () => events.push("first"));
  tick(470);
  const second = c.playSegment({ start: 30, end: 31 }, () => events.push("second"));
  tick(1200);
  await Promise.all([first, second]);
  assert.deepEqual(events, ["second"]);
  assert.deepEqual(player.seeks, [10, 30]);
  assert.equal(c.isPlaying(), false);
});

test("a buffering player times out, but long music moving on the media clock does not", async (t) => {
  const tick = configureClock(t);
  const player = new Player();
  const c = new VideoPlaybackController(player, { playbackTimeout: 100 });
  const long = c.playSegment({ start: 30, end: 43 });
  tick(14000);
  await long;
  player.playVideo = () => {
    player.status = state.BUFFERING;
  };
  const blocked = c.playSegment({ start: 20, end: 21 });
  tick(150);
  await assert.rejects(blocked, /stalled/);
  assert.equal(player.status, state.PAUSED);
  assert.equal(c.isPlaying(), false);
});

test("an unresolved async seek cannot restart playback after stop or a newer request", async () => {
  const player = new Player();
  let resume!: () => void;
  const asyncSeek = new Promise<void>((resolve) => {
    resume = resolve;
  });
  player.seekTo = () => asyncSeek;
  const c = new VideoPlaybackController(player);
  const done = c.playSegment({ start: 0, end: 1 });
  await c.stop();
  resume();
  await done;
  assert.equal(player.plays, 0);
  assert.equal(c.isPlaying(), false);
});

test("promise-backed controls are read in order and failed commands are reported", async () => {
  const calls: string[] = [];
  const player = {
    getCurrentTime: async () => 0,
    getPlayerState: async () => state.PLAYING,
    pauseVideo: async () => {
      calls.push("pause");
    },
    playVideo: async () => {
      calls.push("play");
    },
    seekTo: async () => {
      calls.push("seek");
      throw Error("detached");
    },
    setPlaybackRate: async () => {
      calls.push("rate");
    },
  };
  const c = new VideoPlaybackController(player);
  await assert.rejects(c.playSegment({ start: 0, end: 1 }), /detached/);
  assert.deepEqual(calls, ["pause", "rate", "seek", "pause"]);
  assert.equal(c.isPlaying(), false);
});

test("stable pause latency is measured in wall time, then scaled by the next playback rate", async (t) => {
  const tick = configureClock(t);
  const player = new Player();
  player.pauseLatency = 0.03;
  const c = new VideoPlaybackController(player);
  for (const [i, rate] of [1, 1.5, 1, 1.5, 1].entries()) {
    c.setPlaybackSpeed(rate);
    const done = c.playSegment({ start: 10, end: 11 });
    tick(1200);
    await done;
    if (i >= 3) assert.ok(Math.abs(player.time - 11) < 0.007, String(player.time));
  }
});

test("explicit timeAccuracy remains authoritative", async (t) => {
  const tick = configureClock(t);
  const player = new Player();
  const c = new VideoPlaybackController(player, { timeAccuracy: 0.04 });
  for (let i = 0; i < 5; i++) {
    const done = c.playSegment({ start: 20, end: 21 });
    tick(1200);
    await done;
    assert.ok(Math.abs(player.time - 20.96) < 0.005);
  }
});

test("invalid time ranges never start playback", async () => {
  const player = new Player();
  const c = new VideoPlaybackController(player);
  for (const start of [NaN, Infinity, -1, 1, 2]) {
    await assert.rejects(c.playSegment({ start, end: 1 }), /Invalid/);
  }
  assert.equal(player.plays, 0);
});

test("wall time does not end a buffered segment", () => {
  const player = new Player();
  player.status = state.BUFFERING;
  player.time = 100;
  const config = {
    playbackSpeed: 1,
    timeAccuracy: 0.05,
    checkInterval: 15,
    playbackTimeout: 8000,
    bufferTolerance: 0.2,
  };
  const result = shouldStopPlayback(player, { start: 1, end: 2 }, config, 0, 1);
  assert.equal(result.shouldStop, false);
});

test("a frozen 200 ms replay position never counts as a successful seek", async (t) => {
  const tick = configureClock(t);
  const player = new Player();
  let now = 22.2;
  player.getCurrentTime = () => now;
  const c = new VideoPlaybackController(player);
  const done = c.playSegment({ start: 22, end: 22.2 });
  tick(360);
  assert.equal(c.isPlaying(), false);
  assert.equal(player.pauses.length, 0);
  now = 22;
  tick(25);
  assert.equal(c.isPlaying(), true);
  now = 22.19;
  tick(75);
  await done;
  assert.equal(player.pauses.length, 1);
});

test("the next sentence may start in the current completion callback", async (t) => {
  const tick = configureClock(t);
  const player = new Player();
  const c = new VideoPlaybackController(player);
  let next: Promise<void> | undefined;
  const done = c.playSegment({ start: 3, end: 4 }, () => {
    next = c.playSegment({ start: 4, end: 5 });
  });
  tick(1050);
  await done;
  assert.equal(c.isPlaying(), true);
  tick(1100);
  assert.ok(next);
  await next;
  assert.deepEqual(player.seeks, [3, 4]);
  assert.equal(c.isPlaying(), false);
});

test("using the iframe pause button midway cannot start the next repeat or microphone", async (t) => {
  const tick = configureClock(t);
  const player = new Player();
  const events: string[] = [];
  const c = new VideoPlaybackController(player, {
    onInterrupted: () => events.push("paused"),
  });
  const task = c.playSegment({ start: 2, end: 8 }, () => events.push("complete"));
  tick(1100);
  player.pauseVideo();
  tick(9000);
  await task;
  assert.deepEqual(events, ["paused"]);
  assert.equal(c.isPlaying(), false);
  assert.equal(player.plays, 1);
});

test("before calibration, pause errors are bounded at both ends of the latency window", async (t) => {
  const tick = configureClock(t);
  for (const latency of [0, 0.05]) {
    const player = new Player();
    player.pauseLatency = latency;
    const c = new VideoPlaybackController(player);
    const done = c.playSegment({ start: 2, end: 6 });
    tick(4300);
    await done;
    assert.ok(Math.abs(player.time - 6) <= 0.03);
  }
});
