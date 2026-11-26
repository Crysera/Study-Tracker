import assert from "node:assert/strict";
import test from "node:test";
import {
  canSwitchStudyMode,
  finalizeVideoOnSwitch,
  getSessionDurationMs,
  handleYouTubePlaybackStateChange,
  startNewSession,
} from "../src/features/timer/timer";
import { parseYouTubeUrl } from "../src/features/youtube/youtubeUrl";
import {
  describeYouTubeError,
  mapYTStateToSignal,
} from "../src/features/youtube/youtubeApi";

test("parseYouTubeUrl parses standard, youtu.be, shorts, embed, and scheme-less URLs", () => {
  const watch = parseYouTubeUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s");
  assert.equal(watch.ok, true);
  if (watch.ok) {
    assert.equal(watch.value.videoId, "dQw4w9WgXcQ");
  }

  const shortLink = parseYouTubeUrl("https://youtu.be/8hly31xKli0?si=abc");
  assert.equal(shortLink.ok, true);
  if (shortLink.ok) {
    assert.equal(shortLink.value.videoId, "8hly31xKli0");
  }

  const shorts = parseYouTubeUrl("youtube.com/shorts/abcdefghijk");
  assert.equal(shorts.ok, true);
  if (shorts.ok) {
    assert.equal(shorts.value.videoId, "abcdefghijk");
  }

  const embed = parseYouTubeUrl("https://www.youtube-nocookie.com/embed/12345678901");
  assert.equal(embed.ok, true);
  if (embed.ok) {
    assert.equal(embed.value.videoId, "12345678901");
  }
});

test("parseYouTubeUrl rejects empty, non-YouTube, and malformed video IDs", () => {
  assert.equal(parseYouTubeUrl("").ok, false);
  assert.equal(parseYouTubeUrl("https://vimeo.com/123456").ok, false);
  assert.equal(parseYouTubeUrl("https://www.youtube.com/watch?v=short").ok, false);
  assert.equal(parseYouTubeUrl("not a url at all").ok, false);
});

test("YouTube playback sync excludes unstarted, cued, paused, and buffering time", () => {
  const t0 = 1_700_000_000_000;
  const video = {
    videoId: "8hly31xKli0",
    videoTitle: "Algorithms Full Course",
    videoUrl: "https://www.youtube.com/watch?v=8hly31xKli0",
  };

  // UNSTARTED and CUED must not start a session
  let state = handleYouTubePlaybackStateChange([], video, "unstarted", t0);
  assert.equal(state.sessions.length, 0);
  state = handleYouTubePlaybackStateChange(state.sessions, video, "cued", t0 + 1_000);
  assert.equal(state.sessions.length, 0);

  // PLAYING starts tracking
  state = handleYouTubePlaybackStateChange(state.sessions, video, "playing", t0 + 2_000);
  assert.equal(state.sessions.length, 1);
  assert.equal(state.sessions[0].source, "youtube");
  assert.equal(state.sessions[0].status, "running");

  // Duplicate PLAYING event must not duplicate sessions or segments
  state = handleYouTubePlaybackStateChange(state.sessions, video, "playing", t0 + 5_000);
  assert.equal(state.sessions.length, 1);
  assert.equal(state.sessions[0].segments.length, 1);

  // BUFFERING stops time accumulation at t0 + 12_000 -> 10s tracked
  state = handleYouTubePlaybackStateChange(state.sessions, video, "buffering", t0 + 12_000);
  assert.equal(state.sessions[0].status, "paused");
  assert.equal(getSessionDurationMs(state.sessions[0], t0 + 20_000), 10_000);

  // PLAYING resumes at t0 + 20_000; PAUSED at t0 + 25_000 -> 15s tracked
  state = handleYouTubePlaybackStateChange(state.sessions, video, "playing", t0 + 20_000);
  state = handleYouTubePlaybackStateChange(state.sessions, video, "paused", t0 + 25_000);
  assert.equal(getSessionDurationMs(state.sessions[0], t0 + 60_000), 15_000);

  // ENDED finalizes session at t0 + 60_000 -> remains 15s (paused time excluded)
  state = handleYouTubePlaybackStateChange(state.sessions, video, "ended", t0 + 60_000);
  assert.equal(state.completedSession?.status, "completed");
  assert.equal(getSessionDurationMs(state.sessions[0]), 15_000);
});

test("changing videos finalizes previous video separately and prevents mode switching mid-session", () => {
  const t0 = 1_700_000_000_000;
  const videoA = { videoId: "videoAAAAAAA", videoTitle: "Video A" };
  const videoB = { videoId: "videoBBBBBBB", videoTitle: "Video B" };

  let state = handleYouTubePlaybackStateChange([], videoA, "playing", t0);
  assert.equal(canSwitchStudyMode(state.sessions), false);

  // Switching to Video B finalizes Video A cleanly after 10s without starting Video B yet
  const switched = finalizeVideoOnSwitch(state.sessions, videoB.videoId, t0 + 10_000);
  assert.equal(switched.finalizedSession?.videoId, "videoAAAAAAA");
  assert.equal(getSessionDurationMs(switched.finalizedSession!), 10_000);
  assert.equal(canSwitchStudyMode(switched.sessions), true);

  // Video B starts only when PLAYING occurs
  state = handleYouTubePlaybackStateChange(switched.sessions, videoB, "playing", t0 + 30_000);
  assert.equal(state.sessions.length, 2);
  assert.equal(state.sessions[1].videoId, "videoBBBBBBB");
  assert.equal(state.sessions[1].status, "running");
});

test("YouTube playback events never overwrite an active Manual session", () => {
  const t0 = 1_700_000_000_000;
  const manual = startNewSession(t0, { source: "manual", activity: "Reading" });
  const next = handleYouTubePlaybackStateChange(
    [manual],
    { videoId: "videoAAAAAAA" },
    "playing",
    t0 + 5_000
  );
  assert.equal(next.sessions.length, 1);
  assert.equal(next.sessions[0].source, "manual");
});

test("mapYTStateToSignal maps official YouTube PlayerState codes accurately", () => {
  assert.equal(mapYTStateToSignal(-1), "unstarted");
  assert.equal(mapYTStateToSignal(0), "ended");
  assert.equal(mapYTStateToSignal(1), "playing");
  assert.equal(mapYTStateToSignal(2), "paused");
  assert.equal(mapYTStateToSignal(3), "buffering");
  assert.equal(mapYTStateToSignal(5), "cued");
  assert.equal(mapYTStateToSignal(999), null);
});

test("describeYouTubeError communicates embedding restriction and tab limitation clearly", () => {
  const err101 = describeYouTubeError(101);
  const err150 = describeYouTubeError(150);
  assert.equal(err101, err150);
  assert.ok(err101.toLowerCase().includes("embed"));
  assert.ok(err101.toLowerCase().includes("separate youtube"));
  assert.ok(describeYouTubeError(100).toLowerCase().includes("unavailable"));
});
