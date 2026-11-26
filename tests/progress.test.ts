import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateGoalProgress,
  calculateTodayStudyMs,
  calculateTotalStudyMs,
  getRecentCompletedSessions,
} from "../src/features/progress/progress";
import { finishSession, startNewSession } from "../src/features/timer/timer";
import { formatSessionDateRange } from "../src/shared/date/date";

test("calculateGoalProgress tracks percentage, remaining ms, and clamps at 100%", () => {
  const zero = calculateGoalProgress(0, 100);
  assert.equal(zero.percentComplete, 0);
  assert.equal(zero.remainingMs, 100 * 3_600_000);
  assert.equal(zero.goalReached, false);

  const half = calculateGoalProgress(50 * 3_600_000, 100);
  assert.equal(half.percentComplete, 50);
  assert.equal(half.remainingMs, 50 * 3_600_000);
  assert.equal(half.goalReached, false);

  const exceeded = calculateGoalProgress(112 * 3_600_000, 100);
  assert.equal(exceeded.percentComplete, 100);
  assert.equal(exceeded.remainingMs, 0);
  assert.equal(exceeded.goalReached, true);
});

test("getRecentCompletedSessions filters active sessions, sorts newest-first, and respects limit", () => {
  const t0 = 1_700_000_000_000;
  const s1 = finishSession(startNewSession(t0), t0 + 10_000);
  const s2 = finishSession(
    startNewSession(t0 + 100_000, {
      source: "youtube",
      videoId: "abcDEF12345",
      videoTitle: "DP Lecture",
    }),
    t0 + 130_000
  );
  const s3 = finishSession(
    startNewSession(t0 + 200_000, {
      source: "manual",
      activity: "Binary Search",
    }),
    t0 + 250_000
  );
  const running = startNewSession(t0 + 300_000);

  const recent = getRecentCompletedSessions(
    [s1.session, running, s2.session, s3.session],
    2
  );

  assert.equal(recent.length, 2);
  assert.equal(recent[0].id, s3.session.id);
  assert.equal(recent[0].source, "manual");
  assert.equal(recent[0].activity, "Binary Search");
  assert.equal(recent[0].durationMs, 50_000);
  assert.equal(recent[1].id, s2.session.id);
  assert.equal(recent[1].source, "youtube");
  assert.equal(recent[1].videoTitle, "DP Lecture");
  assert.equal(recent[1].durationMs, 30_000);
});

test("unified progress sums YouTube and Manual sessions together", () => {
  const dayStart = new Date(2026, 10, 26, 10, 0, 0, 0).getTime();
  const yt = finishSession(
    startNewSession(dayStart, { source: "youtube", videoId: "abcDEF12345" }),
    dayStart + 20 * 60_000
  ).session;
  const manual = finishSession(
    startNewSession(dayStart + 30 * 60_000, {
      source: "manual",
      activity: "Practice",
    }),
    dayStart + 45 * 60_000
  ).session;

  const sessions = [yt, manual];
  assert.equal(calculateTodayStudyMs(sessions, dayStart + 60 * 60_000), 35 * 60_000);
  assert.equal(calculateTotalStudyMs(sessions, dayStart + 60 * 60_000), 35 * 60_000);
});

test("formatSessionDateRange formats single-day and cross-midnight ranges", () => {
  const sameDayStart = new Date(2026, 10, 25, 14, 0, 0, 0).toISOString();
  const sameDayEnd = new Date(2026, 10, 25, 15, 30, 0, 0).toISOString();
  const sameDayLabel = formatSessionDateRange(sameDayStart, sameDayEnd);
  assert.ok(sameDayLabel.includes("·"));
  assert.ok(sameDayLabel.includes("–"));

  const crossStart = new Date(2026, 10, 25, 23, 45, 0, 0).toISOString();
  const crossEnd = new Date(2026, 10, 26, 0, 15, 0, 0).toISOString();
  const crossLabel = formatSessionDateRange(crossStart, crossEnd);
  assert.ok(crossLabel.includes(","));
  assert.ok(crossLabel.includes("–"));
});
