import type { StudySource } from "../timer/timer.types";

export interface GoalProgress {
  goalMs: number;
  percentComplete: number;
  remainingMs: number;
  goalReached: boolean;
}

export interface RecentSessionItem {
  id: string;
  source: StudySource;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number;
  activity?: string;
  videoId?: string;
  videoTitle?: string;
}
