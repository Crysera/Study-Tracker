export type YouTubePlaybackPhase =
  | "idle"
  | "cued"
  | "playing"
  | "paused"
  | "buffering"
  | "ended"
  | "error";

export type YouTubePlayerSignal =
  | "unstarted"
  | "cued"
  | "playing"
  | "paused"
  | "buffering"
  | "ended";

export interface LoadedYouTubeVideo {
  videoId: string;
  normalizedUrl: string;
  originalUrl: string;
  title?: string;
}

export type YouTubeUrlParseResult =
  | { ok: true; value: LoadedYouTubeVideo }
  | { ok: false; error: string };
