import { splitIntervalByLocalDate, toLocalDateKey } from "../../shared/date/date";
import { getSessionDurationMs } from "../timer/timer";
import type { StudySession } from "../timer/timer.types";
import type { GoalProgress, RecentSessionItem } from "./progress.types";

const MS_PER_HOUR = 3_600_000;

function getValidSegmentBounds(
  startedAt: string,
  endedAt: string | null,
  sessionStatus: StudySession["status"],
  nowMs: number
): [number, number] | null {
  const startMs = Date.parse(startedAt);
  if (!Number.isFinite(startMs)) {
    return null;
  }

  let endMs: number;
  if (endedAt !== null) {
    endMs = Date.parse(endedAt);
    if (!Number.isFinite(endMs)) {
      return null;
    }
  } else if (sessionStatus === "running") {
    endMs = nowMs;
  } else {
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
export function calculateTrackedMsForDate(
  sessions: StudySession[],
  targetDateKey: string,
  nowMs: number = Date.now(),
  excludeSessionId?: string
): number {
  let totalMs = 0;

  for (const session of sessions) {
    if (excludeSessionId && session.id === excludeSessionId) {
      continue;
    }
    for (const segment of session.segments) {
      const bounds = getValidSegmentBounds(
        segment.startedAt,
        segment.endedAt,
        session.status,
        nowMs
      );
      if (!bounds) {
        continue;
      }
      const slices = splitIntervalByLocalDate(bounds[0], bounds[1]);
      for (const slice of slices) {
        if (slice.dateKey === targetDateKey) {
          totalMs += slice.durationMs;
        }
      }
    }
  }

  return totalMs;
}

export function calculateTodayStudyMs(
  sessions: StudySession[],
  nowMs: number = Date.now(),
  excludeSessionId?: string
): number {
  const todayKey = toLocalDateKey(new Date(nowMs));
  return calculateTrackedMsForDate(
    sessions,
    todayKey,
    nowMs,
    excludeSessionId
  );
}

export function calculateTotalStudyMs(
  sessions: StudySession[],
  nowMs: number = Date.now(),
  excludeSessionId?: string
): number {
  let totalMs = 0;

  for (const session of sessions) {
    if (excludeSessionId && session.id === excludeSessionId) {
      continue;
    }
    for (const segment of session.segments) {
      const bounds = getValidSegmentBounds(
        segment.startedAt,
        segment.endedAt,
        session.status,
        nowMs
      );
      if (bounds) {
        totalMs += bounds[1] - bounds[0];
      }
    }
  }

  return totalMs;
}

export function calculateGoalProgress(
  totalMs: number,
  goalHours: number
): GoalProgress {
  const safeGoalHours =
    Number.isFinite(goalHours) && goalHours > 0 ? goalHours : 100;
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

export function getRecentCompletedSessions(
  sessions: StudySession[],
  limit?: number
): RecentSessionItem[] {
  const sorted = sessions
    .filter((session) => session.status === "completed")
    .map((session) => ({
      id: session.id,
      source: session.source,
      startedAt: session.startedAt,
      finishedAt: session.finishedAt,
      durationMs: getSessionDurationMs(session),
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
