import { useEffect, useRef, useState } from "react";
import {
  describeYouTubeError,
  loadYouTubeIframeApi,
  mapYTStateToSignal,
  type YTPlayerInstance,
} from "../youtubeApi";
import type { YouTubePlayerSignal } from "../youtube.types";
import "./YouTubePlayerEmbed.css";

interface YouTubePlayerEmbedProps {
  videoId: string;
  onPlaybackSignal: (signal: YouTubePlayerSignal, videoTitle?: string) => void;
  onVideoTitleResolved: (videoTitle: string) => void;
  onPlayerError: (message: string) => void;
}

export function YouTubePlayerEmbed({
  videoId,
  onPlaybackSignal,
  onVideoTitleResolved,
  onPlayerError,
}: YouTubePlayerEmbedProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const loadedVideoIdRef = useRef<string>(videoId);

  const onPlaybackSignalRef = useRef(onPlaybackSignal);
  onPlaybackSignalRef.current = onPlaybackSignal;
  const onVideoTitleRef = useRef(onVideoTitleResolved);
  onVideoTitleRef.current = onVideoTitleResolved;
  const onPlayerErrorRef = useRef(onPlayerError);
  onPlayerErrorRef.current = onPlayerError;

  const [loadStatus, setLoadStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Initialize YT.Player once on mount
  useEffect(() => {
    let disposed = false;
    setLoadStatus("loading");
    setErrorMessage(null);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (disposed || !hostRef.current) {
          return;
        }

        const mountTarget = document.createElement("div");
        hostRef.current.innerHTML = "";
        hostRef.current.appendChild(mountTarget);

        const extractTitle = (player: YTPlayerInstance): string | undefined => {
          const rawTitle = player.getVideoData?.()?.title?.trim();
          return rawTitle && rawTitle.length > 0 ? rawTitle : undefined;
        };

        const player = new YT.Player(mountTarget, {
          videoId: loadedVideoIdRef.current,
          width: "100%",
          height: "100%",
          host: "https://www.youtube.com",
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (disposed) {
                return;
              }
              setLoadStatus("ready");
              setErrorMessage(null);
              const title = extractTitle(event.target);
              if (title) {
                onVideoTitleRef.current(title);
              }
            },
            onStateChange: (event) => {
              if (disposed) {
                return;
              }
              const signal = mapYTStateToSignal(event.data);
              if (!signal) {
                return;
              }
              const title = extractTitle(event.target);
              if (title) {
                onVideoTitleRef.current(title);
              }
              onPlaybackSignalRef.current(signal, title);
            },
            onError: (event) => {
              if (disposed) {
                return;
              }
              const message = describeYouTubeError(event.data);
              setLoadStatus("error");
              setErrorMessage(message);
              onPlayerErrorRef.current(message);
            },
          },
        });

        playerRef.current = player;
      })
      .catch((err: unknown) => {
        if (disposed) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : "Could not initialize the YouTube player.";
        setLoadStatus("error");
        setErrorMessage(message);
        onPlayerErrorRef.current(message);
      });

    return () => {
      disposed = true;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // Ignore teardown errors if iframe was already removed
        }
        playerRef.current = null;
      }
    };
  }, []);

  // Cue newly selected video without recreating the player iframe
  useEffect(() => {
    if (loadedVideoIdRef.current === videoId) {
      return;
    }
    loadedVideoIdRef.current = videoId;
    setErrorMessage(null);

    const player = playerRef.current;
    if (player && typeof player.cueVideoById === "function") {
      try {
        setLoadStatus("ready");
        player.cueVideoById(videoId);
      } catch {
        setLoadStatus("error");
        const msg = "Could not cue the selected YouTube video.";
        setErrorMessage(msg);
        onPlayerErrorRef.current(msg);
      }
    }
  }, [videoId]);

  return (
    <div className="yt-embed">
      <div className="yt-embed__frame">
        <div ref={hostRef} className="yt-embed__host" />
        {loadStatus === "loading" && (
          <div className="yt-embed__overlay" role="status" aria-live="polite">
            Loading embedded YouTube player...
          </div>
        )}
      </div>
      {errorMessage && (
        <p className="yt-embed__error" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
