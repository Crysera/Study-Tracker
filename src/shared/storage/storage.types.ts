import type { JournalEntry } from "../../features/journal/journal.types";
import type { StudySession } from "../../features/timer/timer.types";

export const STUDYLOG_STORAGE_KEY = "studylog:data";
export const CURRENT_SCHEMA_VERSION = 2 as const;
export const DEFAULT_GOAL_HOURS = 100;

export interface StudyLogData {
  schemaVersion: 2;
  goalHours: number;
  sessions: StudySession[];
  journalEntries: JournalEntry[];
}

export type StorageLoadResult =
  | { ok: true; data: StudyLogData; isFresh: boolean; migratedFromVersion?: number }
  | { ok: false; error: string; rawValue: string | null };

export type StorageSaveResult =
  | { ok: true }
  | { ok: false; error: string };
