"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const progress_1 = require("../src/features/progress/progress");
const timer_1 = require("../src/features/timer/timer");
(0, node_test_1.default)("removeSessionById deletes only the targeted session", () => {
    const t0 = 1_700_000_000_000;
    const s1 = (0, timer_1.finishSession)((0, timer_1.startNewSession)(t0), t0 + 2_000).session;
    const s2 = (0, timer_1.finishSession)((0, timer_1.startNewSession)(t0 + 20_000), t0 + 60_000).session;
    const remaining = (0, timer_1.removeSessionById)([s1, s2], s1.id);
    strict_1.default.equal(remaining.length, 1);
    strict_1.default.equal(remaining[0].id, s2.id);
    strict_1.default.equal((0, progress_1.calculateTotalStudyMs)(remaining), 40_000);
});
(0, node_test_1.default)("resetSessionsForLocalDate clears only the target day and preserves cross-midnight time on other days", () => {
    // Session 1: strictly on 2026-11-24 (30 min)
    const day1Start = new Date(2026, 10, 24, 18, 0, 0, 0).getTime();
    const day1End = new Date(2026, 10, 24, 18, 30, 0, 0).getTime();
    const s1 = (0, timer_1.finishSession)((0, timer_1.startNewSession)(day1Start), day1End).session;
    // Session 2: spans midnight 2026-11-24 23:40 -> 2026-11-25 00:20 (20m day1 + 20m day2)
    const crossStart = new Date(2026, 10, 24, 23, 40, 0, 0).getTime();
    const crossEnd = new Date(2026, 10, 25, 0, 20, 0, 0).getTime();
    const s2 = (0, timer_1.finishSession)((0, timer_1.startNewSession)(crossStart), crossEnd).session;
    // Session 3: strictly on 2026-11-25 (15 min)
    const day2Start = new Date(2026, 10, 25, 10, 0, 0, 0).getTime();
    const day2End = new Date(2026, 10, 25, 10, 15, 0, 0).getTime();
    const s3 = (0, timer_1.finishSession)((0, timer_1.startNewSession)(day2Start), day2End).session;
    // Reset only 2026-11-25
    const afterReset = (0, timer_1.resetSessionsForLocalDate)([s1, s2, s3], "2026-11-25");
    strict_1.default.equal((0, progress_1.calculateTrackedMsForDate)(afterReset, "2026-11-25"), 0);
    // Day 1 retains s1 (30m) + s2's Day 1 portion (20m) = 50m
    strict_1.default.equal((0, progress_1.calculateTrackedMsForDate)(afterReset, "2026-11-24"), 50 * 60_000);
    strict_1.default.equal((0, progress_1.calculateTotalStudyMs)(afterReset), 50 * 60_000);
});
(0, node_test_1.default)("resetSessionsForLocalDate discards an active running session started on the reset day", () => {
    const start = new Date(2026, 10, 25, 22, 0, 0, 0).getTime();
    const now = new Date(2026, 10, 25, 22, 0, 2, 0).getTime();
    const running = (0, timer_1.startNewSession)(start);
    const afterReset = (0, timer_1.resetSessionsForLocalDate)([running], "2026-11-25", now);
    strict_1.default.equal(afterReset.length, 0);
});
