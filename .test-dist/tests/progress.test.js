"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const progress_1 = require("../src/features/progress/progress");
const timer_1 = require("../src/features/timer/timer");
const date_1 = require("../src/shared/date/date");
(0, node_test_1.default)("calculateGoalProgress tracks percentage, remaining ms, and clamps at 100%", () => {
    const zero = (0, progress_1.calculateGoalProgress)(0, 100);
    strict_1.default.equal(zero.percentComplete, 0);
    strict_1.default.equal(zero.remainingMs, 100 * 3_600_000);
    strict_1.default.equal(zero.goalReached, false);
    const half = (0, progress_1.calculateGoalProgress)(50 * 3_600_000, 100);
    strict_1.default.equal(half.percentComplete, 50);
    strict_1.default.equal(half.remainingMs, 50 * 3_600_000);
    strict_1.default.equal(half.goalReached, false);
    const exceeded = (0, progress_1.calculateGoalProgress)(112 * 3_600_000, 100);
    strict_1.default.equal(exceeded.percentComplete, 100);
    strict_1.default.equal(exceeded.remainingMs, 0);
    strict_1.default.equal(exceeded.goalReached, true);
});
(0, node_test_1.default)("getRecentCompletedSessions filters active sessions, sorts newest-first, and respects limit", () => {
    const t0 = 1_700_000_000_000;
    const s1 = (0, timer_1.finishSession)((0, timer_1.startNewSession)(t0), t0 + 10_000);
    const s2 = (0, timer_1.finishSession)((0, timer_1.startNewSession)(t0 + 100_000, {
        source: "youtube",
        videoId: "abcDEF12345",
        videoTitle: "DP Lecture",
    }), t0 + 130_000);
    const s3 = (0, timer_1.finishSession)((0, timer_1.startNewSession)(t0 + 200_000, {
        source: "manual",
        activity: "Binary Search",
    }), t0 + 250_000);
    const running = (0, timer_1.startNewSession)(t0 + 300_000);
    const recent = (0, progress_1.getRecentCompletedSessions)([s1.session, running, s2.session, s3.session], 2);
    strict_1.default.equal(recent.length, 2);
    strict_1.default.equal(recent[0].id, s3.session.id);
    strict_1.default.equal(recent[0].source, "manual");
    strict_1.default.equal(recent[0].activity, "Binary Search");
    strict_1.default.equal(recent[0].durationMs, 50_000);
    strict_1.default.equal(recent[1].id, s2.session.id);
    strict_1.default.equal(recent[1].source, "youtube");
    strict_1.default.equal(recent[1].videoTitle, "DP Lecture");
    strict_1.default.equal(recent[1].durationMs, 30_000);
});
(0, node_test_1.default)("unified progress sums YouTube and Manual sessions together", () => {
    const dayStart = new Date(2026, 10, 26, 10, 0, 0, 0).getTime();
    const yt = (0, timer_1.finishSession)((0, timer_1.startNewSession)(dayStart, { source: "youtube", videoId: "abcDEF12345" }), dayStart + 20 * 60_000).session;
    const manual = (0, timer_1.finishSession)((0, timer_1.startNewSession)(dayStart + 30 * 60_000, {
        source: "manual",
        activity: "Practice",
    }), dayStart + 45 * 60_000).session;
    const sessions = [yt, manual];
    strict_1.default.equal((0, progress_1.calculateTodayStudyMs)(sessions, dayStart + 60 * 60_000), 35 * 60_000);
    strict_1.default.equal((0, progress_1.calculateTotalStudyMs)(sessions, dayStart + 60 * 60_000), 35 * 60_000);
});
(0, node_test_1.default)("formatSessionDateRange formats single-day and cross-midnight ranges", () => {
    const sameDayStart = new Date(2026, 10, 25, 14, 0, 0, 0).toISOString();
    const sameDayEnd = new Date(2026, 10, 25, 15, 30, 0, 0).toISOString();
    const sameDayLabel = (0, date_1.formatSessionDateRange)(sameDayStart, sameDayEnd);
    strict_1.default.ok(sameDayLabel.includes("·"));
    strict_1.default.ok(sameDayLabel.includes("–"));
    const crossStart = new Date(2026, 10, 25, 23, 45, 0, 0).toISOString();
    const crossEnd = new Date(2026, 10, 26, 0, 15, 0, 0).toISOString();
    const crossLabel = (0, date_1.formatSessionDateRange)(crossStart, crossEnd);
    strict_1.default.ok(crossLabel.includes(","));
    strict_1.default.ok(crossLabel.includes("–"));
});
