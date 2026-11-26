import type { JournalEntry } from "../../features/journal/journal.types";
import type {
  StudySegment,
  StudySession,
  StudySource,
} from "../../features/timer/timer.types";
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_GOAL_HOURS,
  STUDYLOG_STORAGE_KEY,
  type StorageLoadResult,
  type StorageSaveResult,
  type StudyLogData,
} from "./storage.types";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createInitialStudyLogData(): StudyLogData {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    goalHours: DEFAULT_GOAL_HOURS,
    sessions: [],
    journalEntries: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) {
    return false;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms);
}

function isValidLocalDateKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === "string";
}

function isValidStudySource(value: unknown): value is StudySource {
  return value === "youtube" || value === "manual";
}

function isValidSegment(value: unknown): value is StudySegment {
  if (!isRecord(value)) {
    return false;
  }
  if (!isValidIsoTimestamp(value.startedAt)) {
    return false;
  }
  if (value.endedAt !== null && !isValidIsoTimestamp(value.endedAt)) {
    return false;
  }
  return true;
}

function isValidBaseSession(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) {
    return false;
  }
  if (typeof value.id !== "string" || value.id.length === 0) {
    return false;
  }
  if (
    value.status !== "running" &&
    value.status !== "paused" &&
    value.status !== "completed"
  ) {
    return false;
  }
  if (!isValidIsoTimestamp(value.startedAt)) {
    return false;
  }
  if (value.finishedAt !== null && !isValidIsoTimestamp(value.finishedAt)) {
    return false;
  }
  if (
    value.lastCheckpointAt !== null &&
    !isValidIsoTimestamp(value.lastCheckpointAt)
  ) {
    return false;
  }
  if (!Array.isArray(value.segments) || !value.segments.every(isValidSegment)) {
    return false;
  }
  return true;
}

function parseV1Session(value: unknown): StudySession | null {
  if (!isValidBaseSession(value)) {
    return null;
  }
  return {
    id: value.id as string,
    source: "manual",
    status: value.status as StudySession["status"],
    startedAt: value.startedAt as string,
    finishedAt: value.finishedAt as string | null,
    segments: value.segments as StudySegment[],
    lastCheckpointAt: value.lastCheckpointAt as string | null,
  };
}

function isValidV2Session(value: unknown): value is StudySession {
  if (!isValidBaseSession(value)) {
    return false;
  }
  if (!isValidStudySource(value.source)) {
    return false;
  }
  return (
    isOptionalString(value.activity) &&
    isOptionalString(value.videoId) &&
    isOptionalString(value.videoTitle) &&
    isOptionalString(value.videoUrl)
  );
}

function isValidJournalEntry(value: unknown): value is JournalEntry {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isValidLocalDateKey(value.date) &&
    typeof value.content === "string" &&
    isValidIsoTimestamp(value.updatedAt)
  );
}

/**
 * Validates and migrates parsed JSON into StudyLogData (v2).
 * Supports safe migration from v1 (assigning source: "manual" to legacy sessions).
 * Returns null if the shape or version cannot be safely interpreted.
 */
export function validateAndMigrateStudyLogData(
  parsed: unknown
): StudyLogData | null {
  if (!isRecord(parsed)) {
    return null;
  }

  if (
    typeof parsed.goalHours !== "number" ||
    !Number.isFinite(parsed.goalHours) ||
    parsed.goalHours <= 0
  ) {
    return null;
  }

  if (
    !Array.isArray(parsed.journalEntries) ||
    !parsed.journalEntries.every(isValidJournalEntry)
  ) {
    return null;
  }

  if (parsed.schemaVersion === 1) {
    if (!Array.isArray(parsed.sessions)) {
      return null;
    }
    const migratedSessions: StudySession[] = [];
    for (const rawSession of parsed.sessions) {
      const migrated = parseV1Session(rawSession);
      if (!migrated) {
        return null;
      }
      migratedSessions.push(migrated);
    }
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      goalHours: parsed.goalHours,
      sessions: migratedSessions,
      journalEntries: parsed.journalEntries,
    };
  }

  if (parsed.schemaVersion === CURRENT_SCHEMA_VERSION) {
    if (
      !Array.isArray(parsed.sessions) ||
      !parsed.sessions.every(isValidV2Session)
    ) {
      return null;
    }
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      goalHours: parsed.goalHours,
      sessions: parsed.sessions,
      journalEntries: parsed.journalEntries,
    };
  }

  return null;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadStudyLogData(
  storage: StorageLike | null = getDefaultStorage()
): StorageLoadResult {
  if (!storage) {
    return {
      ok: false,
      error: "Local browser storage is unavailable in this environment.",
      rawValue: null,
    };
  }

  let rawValue: string | null = null;
  try {
    rawValue = storage.getItem(STUDYLOG_STORAGE_KEY);
  } catch {
    return {
      ok: false,
      error: "Could not read from local browser storage.",
      rawValue: null,
    };
  }

  if (rawValue === null || rawValue.trim() === "") {
    return {
      ok: true,
      data: createInitialStudyLogData(),
      isFresh: true,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawValue);
  } catch {
    return {
      ok: false,
      error:
        "Stored study data contains invalid JSON. Your existing storage value was left untouched.",
      rawValue,
    };
  }

  const migratedFromVersion =
    isRecord(parsed) && typeof parsed.schemaVersion === "number"
      ? parsed.schemaVersion
      : undefined;

  const validated = validateAndMigrateStudyLogData(parsed);
  if (!validated) {
    return {
      ok: false,
      error:
        "Stored study data has an unsupported schema or unexpected format. Your existing storage value was left untouched.",
      rawValue,
    };
  }

  return {
    ok: true,
    data: validated,
    isFresh: false,
    migratedFromVersion:
      migratedFromVersion !== undefined &&
      migratedFromVersion < CURRENT_SCHEMA_VERSION
        ? migratedFromVersion
        : undefined,
  };
}

export function saveStudyLogData(
  data: StudyLogData,
  storage: StorageLike | null = getDefaultStorage()
): StorageSaveResult {
  if (!storage) {
    return {
      ok: false,
      error: "Local browser storage is unavailable.",
    };
  }

  try {
    storage.setItem(STUDYLOG_STORAGE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        "Failed to save study data to local storage (storage may be full or blocked).",
    };
  }
}

export function clearStudyLogData(
  storage: StorageLike | null = getDefaultStorage()
): StorageSaveResult {
  if (!storage) {
    return {
      ok: false,
      error: "Local browser storage is unavailable.",
    };
  }

  try {
    storage.removeItem(STUDYLOG_STORAGE_KEY);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Failed to clear local storage.",
    };
  }
}
