import type { YouTubePlayerSignal } from "./youtube.types";

export const YOUTUBE_IFRAME_API_URL = "https://www.youtube.com/iframe_api";

export interface YTVideoData {
  video_id?: string;
  title?: string;
  author?: string;
}

export interface YTPlayerInstance {
  cueVideoById(videoId: string): void;
  loadVideoById(videoId: string): void;
  pauseVideo(): void;
  stopVideo(): void;
  getPlayerState(): number;
  getVideoData?(): YTVideoData;
  destroy(): void;
}

export interface YTPlayerOptions {
  videoId: string;
  width?: string | number;
  height?: string | number;
  host?: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: {
      target: YTPlayerInstance;
      data: number;
    }) => void;
    onError?: (event: { target: YTPlayerInstance; data: number }) => void;
  };
}

export interface YTApiNamespace {
  Player: new (
    element: HTMLElement | string,
    options: YTPlayerOptions
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTApiNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let pendingApiPromise: Promise<YTApiNamespace> | null = null;

/**
 * Maps numeric YouTube IFrame PlayerState constants to StudyLog signals.
 * Reference: https://developers.google.com/youtube/iframe_api_reference
 */
export function mapYTStateToSignal(
  ytState: number
): YouTubePlayerSignal | null {
  switch (ytState) {
    case -1:
      return "unstarted";
    case 0:
      return "ended";
    case 1:
      return "playing";
    case 2:
      return "paused";
    case 3:
      return "buffering";
    case 5:
      return "cued";
    default:
      return null;
  }
}

/**
 * Converts YouTube IFrame Player error codes into clear user-facing guidance.
 */
export function describeYouTubeError(errorCode: number): string {
  switch (errorCode) {
    case 2:
      return "Invalid YouTube video ID or parameter. Check the video link and try again.";
    case 5:
      return "The embedded player encountered a playback error with this video.";
    case 100:
      return "This video is unavailable (it may have been removed or set to private).";
    case 101:
    case 150:
      return "This video cannot be embedded by its owner. StudyLog can only track time when playback happens inside this embedded player — not in a separate YouTube browser tab.";
    default:
      return "Unable to play this video in the embedded player.";
  }
}

/**
 * Lazily loads the official YouTube IFrame Player API script on demand so
 * Manual Study mode and the Journal stay 100% functional offline.
 */
export function loadYouTubeIframeApi(
  timeoutMs: number = 10_000
): Promise<YTApiNamespace> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(
      new Error("YouTube embedded playback requires a browser environment.")
    );
  }

  if (window.YT && typeof window.YT.Player === "function") {
    return Promise.resolve(window.YT);
  }

  if (pendingApiPromise) {
    return pendingApiPromise;
  }

  pendingApiPromise = new Promise<YTApiNamespace>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      window.clearTimeout(timerId);
    };

    const fail = (message: string) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      pendingApiPromise = null;
      reject(new Error(message));
    };

    const succeed = () => {
      if (settled) {
        return;
      }
      if (window.YT && typeof window.YT.Player === "function") {
        settled = true;
        cleanup();
        resolve(window.YT);
      } else {
        fail("YouTube IFrame API loaded without a Player constructor.");
      }
    };

    const timerId = window.setTimeout(() => {
      fail(
        "Timed out loading the YouTube player. Check your internet connection or switch to Manual Study mode."
      );
    }, timeoutMs);

    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === "function") {
        try {
          previousReady();
        } catch {
          // Ignore errors from external listeners
        }
      }
      succeed();
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${YOUTUBE_IFRAME_API_URL}"]`
    );

    if (existingScript) {
      // Script tag already exists; check if YT finished initializing before listener attached
      if (window.YT && typeof window.YT.Player === "function") {
        succeed();
        return;
      }
      existingScript.addEventListener(
        "error",
        () =>
          fail(
            "Could not load the YouTube player. Check your internet connection or use Manual Study mode."
          ),
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = YOUTUBE_IFRAME_API_URL;
    script.async = true;
    script.onerror = () => {
      script.remove();
      fail(
        "Could not load the YouTube player. Check your internet connection or use Manual Study mode."
      );
    };
    document.head.appendChild(script);
  });

  return pendingApiPromise;
}
