import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateTodayStudyMs,
  calculateTrackedMsForDate,
  calculateTotalStudyMs,
} from "../src/features/progress/progress";
import {
  checkpointSession,
  finishSession,
  getSessionDurationMs,
  pauseSession,
  recoverSessionFinishAtCheckpoint,
  recoverSessionResumeFromNow,
  resumeSession,
  startNewSession,
  updateSessionMetadata,
} from "../src/features/timer/timer";

test("timer lifecycle computes elapsed time from segments across pause/resume", () => {
  const t0 = 1_700_000_000_000;
  let session = startNewSession(t0);
  assert.equal(session.status, "running");
  assert.equal(getSessionDurationMs(session, t0 + 5_000), 5_000);

  // Pause at +10s
  session = pauseSession(session, t0 + 10_000);
  assert.equal(session.status, "paused");
  // Time passes while paused; duration must remain frozen at 10s
  assert.equal(getSessionDurationMs(session, t0 + 60_000), 10_000);

  // Resume at +60s and check at +75s -> 10s + 15s = 25s
  session = resumeSession(session, t0 + 60_000);
  assert.equal(session.status, "running");
  assert.equal(session.segments.length, 2);
  assert.equal(getSessionDurationMs(session, t0 + 75_000), 25_000);

  // Finish at +75s
  const finished = finishSession(session, t0 + 75_000);
  assert.equal(finished.status, "completed");
  assert.equal(finished.session.status, "completed");
  assert.equal(getSessionDurationMs(finished.session, t0 + 200_000), 25_000);
});

test("finishSession refuses to create zero-duration completed sessions", () => {
  const t0 = 1_700_000_000_000;
  const session = startNewSession(t0);
  const outcome = finishSession(session, t0 + 400);
  assert.equal(outcome.status, "too_short");
  assert.equal(outcome.session.status, "paused");
  assert.equal(outcome.session.finishedAt, null);
});

test("recovery excludes unverified closed gap and supports resume or finish at checkpoint", () => {
  const t0 = 1_700_000_000_000;
  let session = startNewSession(t0);
  // Simulate checkpoint saved at +30s before browser closed
  session = checkpointSession(session, t0 + 30_000);

  // App reopens 2 hours later
  const reopenAt = t0 + 2 * 3600_000;

  // Option A: finish at last confirmed checkpoint -> only 30s counted
  const finished = recoverSessionFinishAtCheckpoint(session);
  assert.equal(finished.status, "completed");
  assert.equal(getSessionDurationMs(finished.session), 30_000);

  // Option B: resume from now -> 30s preserved, 2h gap excluded, new segment starts at reopenAt
  const resumed = recoverSessionResumeFromNow(session, reopenAt);
  assert.equal(resumed.status, "running");
  assert.equal(resumed.segments.length, 2);
  assert.equal(getSessionDurationMs(resumed, reopenAt + 5_000), 35_000);
});

test("today and total calculations attribute midnight-spanning sessions to exact local dates", () => {
  const start = new Date(2026, 10, 25, 23, 50, 0, 0).getTime();
  const end = new Date(2026, 10, 26, 0, 15, 0, 0).getTime();

  let session = startNewSession(start);
  const finished = finishSession(session, end);
  assert.equal(finished.status, "completed");
  session = finished.session;

  assert.equal(calculateTrackedMsForDate([session], "2026-11-25"), 10 * 60_000);
  assert.equal(calculateTrackedMsForDate([session], "2026-11-26"), 15 * 60_000);
  assert.equal(calculateTotalStudyMs([session]), 25 * 60_000);

  const checkOnDay2 = new Date(2026, 10, 26, 9, 0, 0, 0).getTime();
  assert.equal(calculateTodayStudyMs([session], checkOnDay2), 15 * 60_000);
});

test("manual study supports optional trimmed activity description and metadata updates", () => {
  const t0 = 1_700_000_000_000;
  const blank = startNewSession(t0, { source: "manual", activity: "   " });
  assert.equal(blank.source, "manual");
  assert.equal(blank.activity, undefined);

  let session = startNewSession(t0, {
    source: "manual",
    activity: "  Binary Search practice  ",
  });
  assert.equal(session.activity, "Binary Search practice");

  session = updateSessionMetadata(session, { activity: "Two Pointers" });
  assert.equal(session.activity, "Two Pointers");
  assert.equal(getSessionDurationMs(session, t0 + 15_000), 15_000);

  session = updateSessionMetadata(session, { activity: "   " });
  assert.equal(session.activity, undefined);
});
