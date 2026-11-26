export type StudySource = "youtube" | "manual";

export type SessionStatus = "running" | "paused" | "completed";

export interface StudySegment {
  startedAt: string;
  endedAt: string | null;
}

export interface StudySession {
  id: string;
  source: StudySource;
  status: SessionStatus;
  startedAt: string;
  finishedAt: string | null;
  segments: StudySegment[];
  lastCheckpointAt: string | null;
  activity?: string;
  videoId?: string;
  videoTitle?: string;
  videoUrl?: string;
}
