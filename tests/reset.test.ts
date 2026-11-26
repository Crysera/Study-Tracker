import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateTrackedMsForDate,
  calculateTotalStudyMs,
} from "../src/features/progress/progress";
import {
  finishSession,
  removeSessionById,
  resetSessionsForLocalDate,
  startNewSession,
} from "../src/features/timer/timer";

test("removeSessionById deletes only the targeted session", () => {
  const t0 = 1_700_000_000_000;
  const s1 = finishSession(startNewSession(t0), t0 + 2_000).session;
  const s2 = finishSession(startNewSession(t0 + 20_000), t0 + 60_000).session;

  const remaining = removeSessionById([s1, s2], s1.id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, s2.id);
  assert.equal(calculateTotalStudyMs(remaining), 40_000);
});

test("resetSessionsForLocalDate clears only the target day and preserves cross-midnight time on other days", () => {
  // Session 1: strictly on 2026-11-24 (30 min)
  const day1Start = new Date(2026, 10, 24, 18, 0, 0, 0).getTime();
  const day1End = new Date(2026, 10, 24, 18, 30, 0, 0).getTime();
  const s1 = finishSession(startNewSession(day1Start), day1End).session;

  // Session 2: spans midnight 2026-11-24 23:40 -> 2026-11-25 00:20 (20m day1 + 20m day2)
  const crossStart = new Date(2026, 10, 24, 23, 40, 0, 0).getTime();
  const crossEnd = new Date(2026, 10, 25, 0, 20, 0, 0).getTime();
  const s2 = finishSession(startNewSession(crossStart), crossEnd).session;

  // Session 3: strictly on 2026-11-25 (15 min)
  const day2Start = new Date(2026, 10, 25, 10, 0, 0, 0).getTime();
  const day2End = new Date(2026, 10, 25, 10, 15, 0, 0).getTime();
  const s3 = finishSession(startNewSession(day2Start), day2End).session;

  // Reset only 2026-11-25
  const afterReset = resetSessionsForLocalDate([s1, s2, s3], "2026-11-25");

  assert.equal(calculateTrackedMsForDate(afterReset, "2026-11-25"), 0);
  // Day 1 retains s1 (30m) + s2's Day 1 portion (20m) = 50m
  assert.equal(
    calculateTrackedMsForDate(afterReset, "2026-11-24"),
    50 * 60_000
  );
  assert.equal(calculateTotalStudyMs(afterReset), 50 * 60_000);
});

test("resetSessionsForLocalDate discards an active running session started on the reset day", () => {
  const start = new Date(2026, 10, 25, 22, 0, 0, 0).getTime();
  const now = new Date(2026, 10, 25, 22, 0, 2, 0).getTime();
  const running = startNewSession(start);

  const afterReset = resetSessionsForLocalDate([running], "2026-11-25", now);
  assert.equal(afterReset.length, 0);
});
