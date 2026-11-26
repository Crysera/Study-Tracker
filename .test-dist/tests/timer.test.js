"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const progress_1 = require("../src/features/progress/progress");
const timer_1 = require("../src/features/timer/timer");
(0, node_test_1.default)("timer lifecycle computes elapsed time from segments across pause/resume", () => {
    const t0 = 1_700_000_000_000;
    let session = (0, timer_1.startNewSession)(t0);
    strict_1.default.equal(session.status, "running");
    strict_1.default.equal((0, timer_1.getSessionDurationMs)(session, t0 + 5_000), 5_000);
    // Pause at +10s
    session = (0, timer_1.pauseSession)(session, t0 + 10_000);
    strict_1.default.equal(session.status, "paused");
    // Time passes while paused; duration must remain frozen at 10s
    strict_1.default.equal((0, timer_1.getSessionDurationMs)(session, t0 + 60_000), 10_000);
    // Resume at +60s and check at +75s -> 10s + 15s = 25s
    session = (0, timer_1.resumeSession)(session, t0 + 60_000);
    strict_1.default.equal(session.status, "running");
    strict_1.default.equal(session.segments.length, 2);
    strict_1.default.equal((0, timer_1.getSessionDurationMs)(session, t0 + 75_000), 25_000);
    // Finish at +75s
    const finished = (0, timer_1.finishSession)(session, t0 + 75_000);
    strict_1.default.equal(finished.status, "completed");
    strict_1.default.equal(finished.session.status, "completed");
    strict_1.default.equal((0, timer_1.getSessionDurationMs)(finished.session, t0 + 200_000), 25_000);
});
(0, node_test_1.default)("finishSession refuses to create zero-duration completed sessions", () => {
    const t0 = 1_700_000_000_000;
    const session = (0, timer_1.startNewSession)(t0);
    const outcome = (0, timer_1.finishSession)(session, t0 + 400);
    strict_1.default.equal(outcome.status, "too_short");
    strict_1.default.equal(outcome.session.status, "paused");
    strict_1.default.equal(outcome.session.finishedAt, null);
});
(0, node_test_1.default)("recovery excludes unverified closed gap and supports resume or finish at checkpoint", () => {
    const t0 = 1_700_000_000_000;
    let session = (0, timer_1.startNewSession)(t0);
    // Simulate checkpoint saved at +30s before browser closed
    session = (0, timer_1.checkpointSession)(session, t0 + 30_000);
    // App reopens 2 hours later
    const reopenAt = t0 + 2 * 3600_000;
    // Option A: finish at last confirmed checkpoint -> only 30s counted
    const finished = (0, timer_1.recoverSessionFinishAtCheckpoint)(session);
    strict_1.default.equal(finished.status, "completed");
    strict_1.default.equal((0, timer_1.getSessionDurationMs)(finished.session), 30_000);
    // Option B: resume from now -> 30s preserved, 2h gap excluded, new segment starts at reopenAt
    const resumed = (0, timer_1.recoverSessionResumeFromNow)(session, reopenAt);
    strict_1.default.equal(resumed.status, "running");
    strict_1.default.equal(resumed.segments.length, 2);
    strict_1.default.equal((0, timer_1.getSessionDurationMs)(resumed, reopenAt + 5_000), 35_000);
});
(0, node_test_1.default)("today and total calculations attribute midnight-spanning sessions to exact local dates", () => {
    const start = new Date(2026, 10, 25, 23, 50, 0, 0).getTime();
    const end = new Date(2026, 10, 26, 0, 15, 0, 0).getTime();
    let session = (0, timer_1.startNewSession)(start);
    const finished = (0, timer_1.finishSession)(session, end);
    strict_1.default.equal(finished.status, "completed");
    session = finished.session;
    strict_1.default.equal((0, progress_1.calculateTrackedMsForDate)([session], "2026-11-25"), 10 * 60_000);
    strict_1.default.equal((0, progress_1.calculateTrackedMsForDate)([session], "2026-11-26"), 15 * 60_000);
    strict_1.default.equal((0, progress_1.calculateTotalStudyMs)([session]), 25 * 60_000);
    const checkOnDay2 = new Date(2026, 10, 26, 9, 0, 0, 0).getTime();
    strict_1.default.equal((0, progress_1.calculateTodayStudyMs)([session], checkOnDay2), 15 * 60_000);
});
(0, node_test_1.default)("manual study supports optional trimmed activity description and metadata updates", () => {
    const t0 = 1_700_000_000_000;
    const blank = (0, timer_1.startNewSession)(t0, { source: "manual", activity: "   " });
    strict_1.default.equal(blank.source, "manual");
    strict_1.default.equal(blank.activity, undefined);
    let session = (0, timer_1.startNewSession)(t0, {
        source: "manual",
        activity: "  Binary Search practice  ",
    });
    strict_1.default.equal(session.activity, "Binary Search practice");
    session = (0, timer_1.updateSessionMetadata)(session, { activity: "Two Pointers" });
    strict_1.default.equal(session.activity, "Two Pointers");
    strict_1.default.equal((0, timer_1.getSessionDurationMs)(session, t0 + 15_000), 15_000);
    session = (0, timer_1.updateSessionMetadata)(session, { activity: "   " });
    strict_1.default.equal(session.activity, undefined);
});
