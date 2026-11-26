"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const timer_1 = require("../src/features/timer/timer");
const youtubeUrl_1 = require("../src/features/youtube/youtubeUrl");
const youtubeApi_1 = require("../src/features/youtube/youtubeApi");
(0, node_test_1.default)("parseYouTubeUrl parses standard, youtu.be, shorts, embed, and scheme-less URLs", () => {
    const watch = (0, youtubeUrl_1.parseYouTubeUrl)("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s");
    strict_1.default.equal(watch.ok, true);
    if (watch.ok) {
        strict_1.default.equal(watch.value.videoId, "dQw4w9WgXcQ");
    }
    const shortLink = (0, youtubeUrl_1.parseYouTubeUrl)("https://youtu.be/8hly31xKli0?si=abc");
    strict_1.default.equal(shortLink.ok, true);
    if (shortLink.ok) {
        strict_1.default.equal(shortLink.value.videoId, "8hly31xKli0");
    }
    const shorts = (0, youtubeUrl_1.parseYouTubeUrl)("youtube.com/shorts/abcdefghijk");
    strict_1.default.equal(shorts.ok, true);
    if (shorts.ok) {
        strict_1.default.equal(shorts.value.videoId, "abcdefghijk");
    }
    const embed = (0, youtubeUrl_1.parseYouTubeUrl)("https://www.youtube-nocookie.com/embed/12345678901");
    strict_1.default.equal(embed.ok, true);
    if (embed.ok) {
        strict_1.default.equal(embed.value.videoId, "12345678901");
    }
});
(0, node_test_1.default)("parseYouTubeUrl rejects empty, non-YouTube, and malformed video IDs", () => {
    strict_1.default.equal((0, youtubeUrl_1.parseYouTubeUrl)("").ok, false);
    strict_1.default.equal((0, youtubeUrl_1.parseYouTubeUrl)("https://vimeo.com/123456").ok, false);
    strict_1.default.equal((0, youtubeUrl_1.parseYouTubeUrl)("https://www.youtube.com/watch?v=short").ok, false);
    strict_1.default.equal((0, youtubeUrl_1.parseYouTubeUrl)("not a url at all").ok, false);
});
(0, node_test_1.default)("YouTube playback sync excludes unstarted, cued, paused, and buffering time", () => {
    const t0 = 1_700_000_000_000;
    const video = {
        videoId: "8hly31xKli0",
        videoTitle: "Algorithms Full Course",
        videoUrl: "https://www.youtube.com/watch?v=8hly31xKli0",
    };
    // UNSTARTED and CUED must not start a session
    let state = (0, timer_1.handleYouTubePlaybackStateChange)([], video, "unstarted", t0);
    strict_1.default.equal(state.sessions.length, 0);
    state = (0, timer_1.handleYouTubePlaybackStateChange)(state.sessions, video, "cued", t0 + 1_000);
    strict_1.default.equal(state.sessions.length, 0);
    // PLAYING starts tracking
    state = (0, timer_1.handleYouTubePlaybackStateChange)(state.sessions, video, "playing", t0 + 2_000);
    strict_1.default.equal(state.sessions.length, 1);
    strict_1.default.equal(state.sessions[0].source, "youtube");
    strict_1.default.equal(state.sessions[0].status, "running");
    // Duplicate PLAYING event must not duplicate sessions or segments
    state = (0, timer_1.handleYouTubePlaybackStateChange)(state.sessions, video, "playing", t0 + 5_000);
    strict_1.default.equal(state.sessions.length, 1);
    strict_1.default.equal(state.sessions[0].segments.length, 1);
    // BUFFERING stops time accumulation at t0 + 12_000 -> 10s tracked
    state = (0, timer_1.handleYouTubePlaybackStateChange)(state.sessions, video, "buffering", t0 + 12_000);
    strict_1.default.equal(state.sessions[0].status, "paused");
    strict_1.default.equal((0, timer_1.getSessionDurationMs)(state.sessions[0], t0 + 20_000), 10_000);
    // PLAYING resumes at t0 + 20_000; PAUSED at t0 + 25_000 -> 15s tracked
    state = (0, timer_1.handleYouTubePlaybackStateChange)(state.sessions, video, "playing", t0 + 20_000);
    state = (0, timer_1.handleYouTubePlaybackStateChange)(state.sessions, video, "paused", t0 + 25_000);
    strict_1.default.equal((0, timer_1.getSessionDurationMs)(state.sessions[0], t0 + 60_000), 15_000);
    // ENDED finalizes session at t0 + 60_000 -> remains 15s (paused time excluded)
    state = (0, timer_1.handleYouTubePlaybackStateChange)(state.sessions, video, "ended", t0 + 60_000);
    strict_1.default.equal(state.completedSession?.status, "completed");
    strict_1.default.equal((0, timer_1.getSessionDurationMs)(state.sessions[0]), 15_000);
});
(0, node_test_1.default)("changing videos finalizes previous video separately and prevents mode switching mid-session", () => {
    const t0 = 1_700_000_000_000;
    const videoA = { videoId: "videoAAAAAAA", videoTitle: "Video A" };
    const videoB = { videoId: "videoBBBBBBB", videoTitle: "Video B" };
    let state = (0, timer_1.handleYouTubePlaybackStateChange)([], videoA, "playing", t0);
    strict_1.default.equal((0, timer_1.canSwitchStudyMode)(state.sessions), false);
    // Switching to Video B finalizes Video A cleanly after 10s without starting Video B yet
    const switched = (0, timer_1.finalizeVideoOnSwitch)(state.sessions, videoB.videoId, t0 + 10_000);
    strict_1.default.equal(switched.finalizedSession?.videoId, "videoAAAAAAA");
    strict_1.default.equal((0, timer_1.getSessionDurationMs)(switched.finalizedSession), 10_000);
    strict_1.default.equal((0, timer_1.canSwitchStudyMode)(switched.sessions), true);
    // Video B starts only when PLAYING occurs
    state = (0, timer_1.handleYouTubePlaybackStateChange)(switched.sessions, videoB, "playing", t0 + 30_000);
    strict_1.default.equal(state.sessions.length, 2);
    strict_1.default.equal(state.sessions[1].videoId, "videoBBBBBBB");
    strict_1.default.equal(state.sessions[1].status, "running");
});
(0, node_test_1.default)("YouTube playback events never overwrite an active Manual session", () => {
    const t0 = 1_700_000_000_000;
    const manual = (0, timer_1.startNewSession)(t0, { source: "manual", activity: "Reading" });
    const next = (0, timer_1.handleYouTubePlaybackStateChange)([manual], { videoId: "videoAAAAAAA" }, "playing", t0 + 5_000);
    strict_1.default.equal(next.sessions.length, 1);
    strict_1.default.equal(next.sessions[0].source, "manual");
});
(0, node_test_1.default)("mapYTStateToSignal maps official YouTube PlayerState codes accurately", () => {
    strict_1.default.equal((0, youtubeApi_1.mapYTStateToSignal)(-1), "unstarted");
    strict_1.default.equal((0, youtubeApi_1.mapYTStateToSignal)(0), "ended");
    strict_1.default.equal((0, youtubeApi_1.mapYTStateToSignal)(1), "playing");
    strict_1.default.equal((0, youtubeApi_1.mapYTStateToSignal)(2), "paused");
    strict_1.default.equal((0, youtubeApi_1.mapYTStateToSignal)(3), "buffering");
    strict_1.default.equal((0, youtubeApi_1.mapYTStateToSignal)(5), "cued");
    strict_1.default.equal((0, youtubeApi_1.mapYTStateToSignal)(999), null);
});
(0, node_test_1.default)("describeYouTubeError communicates embedding restriction and tab limitation clearly", () => {
    const err101 = (0, youtubeApi_1.describeYouTubeError)(101);
    const err150 = (0, youtubeApi_1.describeYouTubeError)(150);
    strict_1.default.equal(err101, err150);
    strict_1.default.ok(err101.toLowerCase().includes("embed"));
    strict_1.default.ok(err101.toLowerCase().includes("separate youtube"));
    strict_1.default.ok((0, youtubeApi_1.describeYouTubeError)(100).toLowerCase().includes("unavailable"));
});
