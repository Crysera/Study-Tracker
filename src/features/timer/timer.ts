import { parseLocalDateKey } from "../../shared/date/date";
import type { YouTubePlayerSignal } from "../youtube/youtube.types";
import type { StudySegment, StudySession, StudySource } from "./timer.types";

export const MIN_COMPLETED_SESSION_MS = 1000;
export const CHECKPOINT_INTERVAL_MS = 15_000;

export interface StartSessionOptions {
  source?: StudySource;
  activity?: string;
  videoId?: string;
  videoTitle?: string;
  videoUrl?: string;
}

function createSessionId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `session_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function parseMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function getSegmentDurationMs(segment: StudySegment, nowMs: number): number {
  const startMs = parseMs(segment.startedAt);
  const endMs = segment.endedAt !== null ? parseMs(segment.endedAt) : nowMs;
  return Math.max(0, endMs - startMs);
}

/**
 * Derives total tracked milliseconds for a session from its segments.
 * Only an open segment (`endedAt === null`) in a `running` session advances with `nowMs`.
 */
export function getSessionDurationMs(
  session: StudySession,
  nowMs: number = Date.now()
): number {
  return session.segments.reduce((total, segment) => {
    if (segment.endedAt === null && session.status !== "running") {
      return total;
    }
    return total + getSegmentDurationMs(segment, nowMs);
  }, 0);
}

export function startNewSession(
  nowMs: number = Date.now(),
  options: StartSessionOptions = {}
): StudySession {
  const nowIso = new Date(nowMs).toISOString();
  const source: StudySource = options.source ?? "manual";
  const trimmedActivity = options.activity?.trim();
  const trimmedTitle = options.videoTitle?.trim();

  const session: StudySession = {
    id: createSessionId(),
    source,
    status: "running",
    startedAt: nowIso,
    finishedAt: null,
    segments: [{ startedAt: nowIso, endedAt: null }],
    lastCheckpointAt: nowIso,
  };

  if (source === "manual" && trimmedActivity) {
    session.activity = trimmedActivity;
  }

  if (source === "youtube") {
    if (options.videoId) {
      session.videoId = options.videoId;
    }
    if (trimmedTitle) {
      session.videoTitle = trimmedTitle;
    }
    if (options.videoUrl) {
      session.videoUrl = options.videoUrl;
    }
  }

  return session;
}

export function updateSessionMetadata(
  session: StudySession,
  patch: { activity?: string; videoTitle?: string }
): StudySession {
  const next: StudySession = { ...session };
  if (patch.activity !== undefined) {
    const trimmed = patch.activity.trim();
    if (trimmed) {
      next.activity = trimmed;
    } else {
      delete next.activity;
    }
  }
  if (patch.videoTitle !== undefined) {
    const trimmed = patch.videoTitle.trim();
    if (trimmed) {
      next.videoTitle = trimmed;
    }
  }
  return next;
}

function closeOpenSegments(
  segments: StudySegment[],
  closeAtMs: number
): StudySegment[] {
  return segments.map((segment) => {
    if (segment.endedAt !== null) {
      return segment;
    }
    const startMs = parseMs(segment.startedAt);
    const safeEndMs = Math.max(startMs, closeAtMs);
    return {
      ...segment,
      endedAt: new Date(safeEndMs).toISOString(),
    };
  });
}

export function pauseSession(
  session: StudySession,
  nowMs: number = Date.now()
): StudySession {
  if (session.status !== "running") {
    return session;
  }
  const nowIso = new Date(nowMs).toISOString();
  return {
    ...session,
    status: "paused",
    segments: closeOpenSegments(session.segments, nowMs),
    lastCheckpointAt: nowIso,
  };
}

export function resumeSession(
  session: StudySession,
  nowMs: number = Date.now()
): StudySession {
  if (session.status !== "paused") {
    return session;
  }
  const nowIso = new Date(nowMs).toISOString();
  return {
    ...session,
    status: "running",
    segments: [...session.segments, { startedAt: nowIso, endedAt: null }],
    lastCheckpointAt: nowIso,
  };
}

export function checkpointSession(
  session: StudySession,
  nowMs: number = Date.now()
): StudySession {
  if (session.status !== "running") {
    return session;
  }
  return {
    ...session,
    lastCheckpointAt: new Date(nowMs).toISOString(),
  };
}

export type FinishSessionOutcome =
  | { status: "completed"; session: StudySession }
  | { status: "too_short"; session: StudySession };

/**
 * Attempts to finish an active or paused session.
 * Never produces a zero-duration completed session; if elapsed time is under
 * MIN_COMPLETED_SESSION_MS, returns a paused session with `too_short` so the
 * caller can ask the user to continue or discard.
 */
export function finishSession(
  session: StudySession,
  nowMs: number = Date.now()
): FinishSessionOutcome {
  if (session.status === "completed") {
    return { status: "completed", session };
  }

  const closedSegments = closeOpenSegments(session.segments, nowMs);
  const nowIso = new Date(nowMs).toISOString();
  const candidate: StudySession = {
    ...session,
    status: "paused",
    segments: closedSegments,
    lastCheckpointAt: nowIso,
  };

  const durationMs = getSessionDurationMs(candidate, nowMs);
  if (durationMs < MIN_COMPLETED_SESSION_MS) {
    return { status: "too_short", session: candidate };
  }

  return {
    status: "completed",
    session: {
      ...candidate,
      status: "completed",
      finishedAt: nowIso,
    },
  };
}

/**
 * Resolves the safest confirmed end instant for an interrupted `running`
 * session loaded after a page refresh or browser restart. Never counts the
 * unknown gap while the app was closed.
 */
export function getSafeRecoveryCheckpointMs(session: StudySession): number {
  const openSegment = session.segments.find((seg) => seg.endedAt === null);
  const openStartMs = openSegment
    ? parseMs(openSegment.startedAt)
    : parseMs(session.startedAt);

  if (session.lastCheckpointAt !== null) {
    const checkpointMs = parseMs(session.lastCheckpointAt);
    if (checkpointMs >= openStartMs) {
      return checkpointMs;
    }
  }

  return openStartMs;
}

/**
 * Recovers an interrupted `running` session by closing the unverified gap at
 * the last safe checkpoint and starting a fresh open segment from `nowMs`.
 */
export function recoverSessionResumeFromNow(
  session: StudySession,
  nowMs: number = Date.now()
): StudySession {
  const safeCheckpointMs = getSafeRecoveryCheckpointMs(session);
  const closedSegments = closeOpenSegments(session.segments, safeCheckpointMs);
  const nowIso = new Date(nowMs).toISOString();

  return {
    ...session,
    status: "running",
    segments: [...closedSegments, { startedAt: nowIso, endedAt: null }],
    lastCheckpointAt: nowIso,
  };
}

/**
 * Recovers an interrupted `running` session by finishing it at its last
 * confirmed checkpoint (or returning `too_short` if tracked time before
 * interruption was under 1 second).
 */
export function recoverSessionFinishAtCheckpoint(
  session: StudySession
): FinishSessionOutcome {
  const safeCheckpointMs = getSafeRecoveryCheckpointMs(session);
  const safeCheckpointIso = new Date(safeCheckpointMs).toISOString();
  const closedSegments = closeOpenSegments(session.segments, safeCheckpointMs);

  const candidate: StudySession = {
    ...session,
    status: "paused",
    segments: closedSegments,
    lastCheckpointAt: safeCheckpointIso,
  };

  const durationMs = getSessionDurationMs(candidate, safeCheckpointMs);
  if (durationMs < MIN_COMPLETED_SESSION_MS) {
    return { status: "too_short", session: candidate };
  }

  return {
    status: "completed",
    session: {
      ...candidate,
      status: "completed",
      finishedAt: safeCheckpointIso,
    },
  };
}

export function findInProgressSession(
  sessions: StudySession[]
): StudySession | null {
  return (
    sessions.find(
      (session) => session.status === "running" || session.status === "paused"
    ) ?? null
  );
}

export function upsertSession(
  sessions: StudySession[],
  updated: StudySession
): StudySession[] {
  const exists = sessions.some((session) => session.id === updated.id);
  if (!exists) {
    return [...sessions, updated];
  }
  return sessions.map((session) =>
    session.id === updated.id ? updated : session
  );
}

export function removeSessionById(
  sessions: StudySession[],
  sessionId: string
): StudySession[] {
  return sessions.filter((session) => session.id !== sessionId);
}

/**
 * Removes or trims all study-time segments that occurred during `targetDateKey`
 * (local calendar YYYY-MM-DD), preserving time tracked on other dates.
 */
export function resetSessionsForLocalDate(
  sessions: StudySession[],
  targetDateKey: string,
  nowMs: number = Date.now()
): StudySession[] {
  const parsedDate = parseLocalDateKey(targetDateKey);
  if (!parsedDate) {
    return sessions;
  }

  const dayStartMs = new Date(
    parsedDate.getFullYear(),
    parsedDate.getMonth(),
    parsedDate.getDate(),
    0,
    0,
    0,
    0
  ).getTime();
  const dayEndMs = new Date(
    parsedDate.getFullYear(),
    parsedDate.getMonth(),
    parsedDate.getDate() + 1,
    0,
    0,
    0,
    0
  ).getTime();

  const updatedSessions: StudySession[] = [];

  for (const session of sessions) {
    const nextSegments: StudySegment[] = [];
    let openSegmentRemovedOrTrimmed = false;

    for (const segment of session.segments) {
      const segStartMs = parseMs(segment.startedAt);
      const isOpen = segment.endedAt === null;
      const segEndMs = isOpen
        ? session.status === "running"
          ? nowMs
          : segStartMs
        : parseMs(segment.endedAt!);

      if (segEndMs <= segStartMs) {
        continue;
      }

      // Completely outside the reset date -> keep unchanged
      if (segEndMs <= dayStartMs || segStartMs >= dayEndMs) {
        nextSegments.push(segment);
        continue;
      }

      if (isOpen) {
        openSegmentRemovedOrTrimmed = true;
      }

      // Part before dayStartMs
      if (segStartMs < dayStartMs) {
        nextSegments.push({
          startedAt: segment.startedAt,
          endedAt: new Date(dayStartMs).toISOString(),
        });
      }

      // Part after dayEndMs
      if (segEndMs > dayEndMs) {
        nextSegments.push({
          startedAt: new Date(dayEndMs).toISOString(),
          endedAt: isOpen ? null : segment.endedAt,
        });
        if (isOpen) {
          openSegmentRemovedOrTrimmed = false;
        }
      }
    }

    if (nextSegments.length === 0) {
      continue;
    }

    const hasOpenSegment = nextSegments.some((seg) => seg.endedAt === null);
    const nextStatus =
      session.status === "running" && openSegmentRemovedOrTrimmed && !hasOpenSegment
        ? "completed"
        : session.status;

    const candidate: StudySession = {
      ...session,
      status: nextStatus,
      startedAt: nextSegments[0].startedAt,
      finishedAt:
        nextStatus === "completed"
          ? nextSegments[nextSegments.length - 1].endedAt
          : session.finishedAt,
      segments: nextSegments,
    };

    const remainingDuration = getSessionDurationMs(candidate, nowMs);
    if (nextStatus === "completed" && remainingDuration < MIN_COMPLETED_SESSION_MS) {
      continue;
    }
    if (nextStatus !== "completed" && remainingDuration === 0 && !hasOpenSegment) {
      continue;
    }

    updatedSessions.push(candidate);
  }

  return updatedSessions;
}

/**
 * Mode switching is allowed only when no session is currently running or paused.
 */
export function canSwitchStudyMode(sessions: StudySession[]): boolean {
  return findInProgressSession(sessions) === null;
}

export interface YouTubeVideoRef {
  videoId: string;
  videoTitle?: string;
  videoUrl?: string;
}

export interface YouTubePlaybackTransition {
  sessions: StudySession[];
  completedSession: StudySession | null;
}

/**
 * Finalizes any active/paused YouTube session when the user switches to a
 * different video ID before starting playback on the new video.
 */
export function finalizeVideoOnSwitch(
  sessions: StudySession[],
  nextVideoId: string,
  nowMs: number = Date.now()
): { sessions: StudySession[]; finalizedSession: StudySession | null } {
  const inProgress = findInProgressSession(sessions);
  if (
    !inProgress ||
    inProgress.source !== "youtube" ||
    inProgress.videoId === nextVideoId
  ) {
    return { sessions, finalizedSession: null };
  }

  const outcome = finishSession(inProgress, nowMs);
  if (outcome.status === "completed") {
    return {
      sessions: upsertSession(sessions, outcome.session),
      finalizedSession: outcome.session,
    };
  }

  return {
    sessions: removeSessionById(sessions, inProgress.id),
    finalizedSession: null,
  };
}

/**
 * Pure state machine mapping YouTube IFrame Player signals to StudySession
 * lifecycle transitions. Guarantees:
 * - Never interferes with an active Manual session.
 * - Never counts UNSTARTED, CUED, PAUSED, BUFFERING, or ENDED time.
 * - Prevents duplicate sessions/segments on repeated PLAYING events.
 */
export function handleYouTubePlaybackStateChange(
  sessions: StudySession[],
  video: YouTubeVideoRef,
  signal: YouTubePlayerSignal,
  nowMs: number = Date.now()
): YouTubePlaybackTransition {
  const inProgress = findInProgressSession(sessions);

  if (inProgress && inProgress.source === "manual") {
    return { sessions, completedSession: null };
  }

  if (signal === "unstarted" || signal === "cued") {
    return { sessions, completedSession: null };
  }

  if (signal === "playing") {
    let workingSessions = sessions;
    let completedSession: StudySession | null = null;

    if (inProgress && inProgress.videoId !== video.videoId) {
      const switched = finalizeVideoOnSwitch(workingSessions, video.videoId, nowMs);
      workingSessions = switched.sessions;
      completedSession = switched.finalizedSession;
      const created = startNewSession(nowMs, {
        source: "youtube",
        videoId: video.videoId,
        videoTitle: video.videoTitle,
        videoUrl: video.videoUrl,
      });
      return {
        sessions: upsertSession(workingSessions, created),
        completedSession,
      };
    }

    if (!inProgress) {
      const created = startNewSession(nowMs, {
        source: "youtube",
        videoId: video.videoId,
        videoTitle: video.videoTitle,
        videoUrl: video.videoUrl,
      });
      return {
        sessions: upsertSession(workingSessions, created),
        completedSession: null,
      };
    }

    if (inProgress.status === "running") {
      const enriched = video.videoTitle
        ? updateSessionMetadata(inProgress, { videoTitle: video.videoTitle })
        : inProgress;
      return {
        sessions:
          enriched === inProgress
            ? workingSessions
            : upsertSession(workingSessions, enriched),
        completedSession: null,
      };
    }

    const resumed = resumeSession(inProgress, nowMs);
    const enriched = video.videoTitle
      ? updateSessionMetadata(resumed, { videoTitle: video.videoTitle })
      : resumed;
    return {
      sessions: upsertSession(workingSessions, enriched),
      completedSession: null,
    };
  }

  if (signal === "paused" || signal === "buffering") {
    if (
      inProgress &&
      inProgress.videoId === video.videoId &&
      inProgress.status === "running"
    ) {
      const paused = pauseSession(inProgress, nowMs);
      return {
        sessions: upsertSession(sessions, paused),
        completedSession: null,
      };
    }
    return { sessions, completedSession: null };
  }

  if (signal === "ended") {
    if (inProgress && inProgress.videoId === video.videoId) {
      const outcome = finishSession(inProgress, nowMs);
      if (outcome.status === "completed") {
        return {
          sessions: upsertSession(sessions, outcome.session),
          completedSession: outcome.session,
        };
      }
      return {
        sessions: removeSessionById(sessions, inProgress.id),
        completedSession: null,
      };
    }
    return { sessions, completedSession: null };
  }

  return { sessions, completedSession: null };
}
