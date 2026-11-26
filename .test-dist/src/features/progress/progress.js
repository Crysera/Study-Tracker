"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateTrackedMsForDate = calculateTrackedMsForDate;
exports.calculateTodayStudyMs = calculateTodayStudyMs;
exports.calculateTotalStudyMs = calculateTotalStudyMs;
exports.calculateGoalProgress = calculateGoalProgress;
exports.getRecentCompletedSessions = getRecentCompletedSessions;
const date_1 = require("../../shared/date/date");
const timer_1 = require("../timer/timer");
const MS_PER_HOUR = 3_600_000;
function getValidSegmentBounds(startedAt, endedAt, sessionStatus, nowMs) {
    const startMs = Date.parse(startedAt);
    if (!Number.isFinite(startMs)) {
        return null;
    }
    let endMs;
    if (endedAt !== null) {
        endMs = Date.parse(endedAt);
        if (!Number.isFinite(endMs)) {
            return null;
        }
    }
    else if (sessionStatus === "running") {
        endMs = nowMs;
    }
    else {
        return null;
    }
    if (endMs <= startMs) {
        return null;
    }
    return [startMs, endMs];
}
/**
 * Calculates total tracked milliseconds for a given local date key (YYYY-MM-DD)
 * across all sessions, properly splitting segments that cross local midnight.
 * Optionally excludes a specific session ID (e.g., an unrecovered interrupted session).
 */
function calculateTrackedMsForDate(sessions, targetDateKey, nowMs = Date.now(), excludeSessionId) {
    let totalMs = 0;
    for (const session of sessions) {
        if (excludeSessionId && session.id === excludeSessionId) {
            continue;
        }
        for (const segment of session.segments) {
            const bounds = getValidSegmentBounds(segment.startedAt, segment.endedAt, session.status, nowMs);
            if (!bounds) {
                continue;
            }
            const slices = (0, date_1.splitIntervalByLocalDate)(bounds[0], bounds[1]);
            for (const slice of slices) {
                if (slice.dateKey === targetDateKey) {
                    totalMs += slice.durationMs;
                }
            }
        }
    }
    return totalMs;
}
function calculateTodayStudyMs(sessions, nowMs = Date.now(), excludeSessionId) {
    const todayKey = (0, date_1.toLocalDateKey)(new Date(nowMs));
    return calculateTrackedMsForDate(sessions, todayKey, nowMs, excludeSessionId);
}
function calculateTotalStudyMs(sessions, nowMs = Date.now(), excludeSessionId) {
    let totalMs = 0;
    for (const session of sessions) {
        if (excludeSessionId && session.id === excludeSessionId) {
            continue;
        }
        for (const segment of session.segments) {
            const bounds = getValidSegmentBounds(segment.startedAt, segment.endedAt, session.status, nowMs);
            if (bounds) {
                totalMs += bounds[1] - bounds[0];
            }
        }
    }
    return totalMs;
}
function calculateGoalProgress(totalMs, goalHours) {
    const safeGoalHours = Number.isFinite(goalHours) && goalHours > 0 ? goalHours : 100;
    const goalMs = safeGoalHours * MS_PER_HOUR;
    const safeTotalMs = Math.max(0, totalMs);
    const rawPercent = (safeTotalMs / goalMs) * 100;
    return {
        goalMs,
        percentComplete: Math.min(100, Math.max(0, rawPercent)),
        remainingMs: Math.max(0, goalMs - safeTotalMs),
        goalReached: safeTotalMs >= goalMs,
    };
}
function getRecentCompletedSessions(sessions, limit) {
    const sorted = sessions
        .filter((session) => session.status === "completed")
        .map((session) => ({
        id: session.id,
        source: session.source,
        startedAt: session.startedAt,
        finishedAt: session.finishedAt,
        durationMs: (0, timer_1.getSessionDurationMs)(session),
        activity: session.activity,
        videoId: session.videoId,
        videoTitle: session.videoTitle,
    }))
        .filter((item) => item.durationMs > 0)
        .sort((a, b) => {
        const aTime = Date.parse(a.finishedAt ?? a.startedAt) || 0;
        const bTime = Date.parse(b.finishedAt ?? b.startedAt) || 0;
        return bTime - aTime;
    });
    if (typeof limit === "number") {
        return sorted.slice(0, Math.max(0, limit));
    }
    return sorted;
}
