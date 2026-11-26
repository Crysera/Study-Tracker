import { useState } from "react";
import { formatDurationHMS, formatLocalTime } from "../../../shared/date/date";
import { MIN_COMPLETED_SESSION_MS } from "../timer";
import type { StudySession } from "../timer.types";
import { YouTubePlayerEmbed } from "../../youtube/components/YouTubePlayerEmbed";
import type { YouTubePlayerSignal } from "../../youtube/youtube.types";
import "./TimerPanel.css";

const DISCARD_CONFIRM_THRESHOLD_MS = 10_000;

export type StudyMode = "youtube" | "manual";

interface TimerPanelProps {
  activeSession: StudySession | null;
  elapsedMs: number;
  needsRecovery: boolean;
  recoveryCheckpointMs: number | null;
  storageBlocked: boolean;
  feedbackMessage: string | null;
  // Mode selector
  studyMode: StudyMode;
  onModeSwitch: (mode: StudyMode) => void;
  // Manual mode
  manualActivity: string;
  onChangeManualActivity: (nextActivity: string) => void;
  onCommitManualActivity: () => void;
  // YouTube mode
  youtubeVideoId: string | null;
  youtubeUrlInput: string;
  youtubeUrlError: string | null;
  youtubeVideoTitle: string;
  youtubePlayerError: string | null;
  onChangeYoutubeUrl: (url: string) => void;
  onLoadYoutubeVideo: () => void;
  onYoutubeSignal: (signal: YouTubePlayerSignal, videoTitle?: string) => void;
  onYoutubeVideoTitleResolved: (title: string) => void;
  onYoutubePlayerError: (message: string) => void;
  // Session actions
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onFinish: () => void;
  onDiscard: () => void;
  onRecoverResume: () => void;
  onRecoverFinishAtCheckpoint: () => void;
}

export function TimerPanel({
  activeSession,
  elapsedMs,
  needsRecovery,
  recoveryCheckpointMs,
  storageBlocked,
  feedbackMessage,
  studyMode,
  onModeSwitch,
  manualActivity,
  onChangeManualActivity,
  onCommitManualActivity,
  youtubeVideoId,
  youtubeUrlInput,
  youtubeUrlError,
  youtubeVideoTitle,
  youtubePlayerError,
  onChangeYoutubeUrl,
  onLoadYoutubeVideo,
  onYoutubeSignal,
  onYoutubeVideoTitleResolved,
  onYoutubePlayerError,
  onStart,
  onPause,
  onResume,
  onFinish,
  onDiscard,
  onRecoverResume,
  onRecoverFinishAtCheckpoint,
}: TimerPanelProps) {
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const formattedElapsed = formatDurationHMS(elapsedMs);

  let statusLabel = "Ready to study";
  let statusVariant: "idle" | "running" | "paused" = "idle";

  if (needsRecovery) {
    statusLabel = "Recovery needed";
    statusVariant = "paused";
  } else if (activeSession?.status === "running") {
    statusLabel = studyMode === "youtube" ? "Watching & Studying" : "Studying";
    statusVariant = "running";
  } else if (activeSession?.status === "paused") {
    statusLabel = "Paused";
    statusVariant = "paused";
  }

  const canFinishCheckpoint =
    recoveryCheckpointMs !== null && elapsedMs >= MIN_COMPLETED_SESSION_MS;

  // Mode switching is blocked when a session is active or in recovery
  const isModeLocked = needsRecovery || !!activeSession;

  const handleDiscardClick = () => {
    if (elapsedMs < DISCARD_CONFIRM_THRESHOLD_MS) {
      setConfirmingDiscard(false);
      onDiscard();
      return;
    }
    setConfirmingDiscard(true);
  };

  const handleConfirmDiscard = () => {
    setConfirmingDiscard(false);
    onDiscard();
  };

  const handleModeClick = (mode: StudyMode) => {
    if (isModeLocked || mode === studyMode) return;
    onModeSwitch(mode);
  };

  const handleYtKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onLoadYoutubeVideo();
    }
  };

  return (
    <section className="card timer-panel" aria-labelledby="timer-heading">
      {/* Header: title + status badge */}
      <div className="timer-panel__header">
        <h2 id="timer-heading" className="section-title">
          Study Timer
        </h2>
        <span
          className={`status-badge status-badge--${statusVariant}`}
          aria-live="polite"
        >
          <span className="status-badge__dot" aria-hidden="true" />
          {statusLabel}
        </span>
      </div>

      {/* Mode selector pill — hidden during recovery */}
      {!needsRecovery && (
        <div
          className="mode-selector"
          role="group"
          aria-label="Study mode"
        >
          <button
            type="button"
            className={`mode-selector__btn${studyMode === "youtube" ? " mode-selector__btn--active" : ""}${isModeLocked && studyMode !== "youtube" ? " mode-selector__btn--locked" : ""}`}
            onClick={() => handleModeClick("youtube")}
            aria-pressed={studyMode === "youtube"}
            disabled={isModeLocked && studyMode !== "youtube"}
            title={isModeLocked && studyMode !== "youtube" ? "Finish or discard the current session before switching" : undefined}
          >
            <span className="mode-selector__icon" aria-hidden="true">▶</span>
            YouTube Study
          </button>
          <button
            type="button"
            className={`mode-selector__btn${studyMode === "manual" ? " mode-selector__btn--active" : ""}${isModeLocked && studyMode !== "manual" ? " mode-selector__btn--locked" : ""}`}
            onClick={() => handleModeClick("manual")}
            aria-pressed={studyMode === "manual"}
            disabled={isModeLocked && studyMode !== "manual"}
            title={isModeLocked && studyMode !== "manual" ? "Finish or discard the current session before switching" : undefined}
          >
            <span className="mode-selector__icon" aria-hidden="true">✎</span>
            Manual Study
          </button>
        </div>
      )}

      {/* Mode-lock notice */}
      {isModeLocked && !needsRecovery && (
        <p className="mode-lock-notice">
          🔒 Finish or discard the current session to switch modes.
        </p>
      )}

      {/* Timer display */}
      <div className="timer-panel__display-group">
        <p
          className="timer-panel__digits tabular-nums"
          aria-label={`Elapsed time ${formattedElapsed}`}
        >
          {formattedElapsed}
        </p>
        {activeSession && !needsRecovery && (
          <p className="timer-panel__hint">
            Session started at {formatLocalTime(activeSession.startedAt)}
          </p>
        )}
        {!activeSession && (
          <p className="timer-panel__hint">
            {studyMode === "youtube"
              ? "Paste a YouTube URL below and press Load Video to begin."
              : "Start a focused study session. Time is saved locally on your device."}
          </p>
        )}
      </div>

      {/* ── YOUTUBE MODE UI ──────────────────────────────────────── */}
      {!needsRecovery && studyMode === "youtube" && (
        <div className="timer-panel__youtube-section">
          {/* URL input row */}
          <div className="yt-url-row">
            <input
              type="url"
              className="yt-url-row__input"
              placeholder="Paste a YouTube URL — e.g. youtu.be/abc123"
              value={youtubeUrlInput}
              onChange={(e) => onChangeYoutubeUrl(e.target.value)}
              onKeyDown={handleYtKeyDown}
              disabled={storageBlocked}
              aria-label="YouTube video URL"
            />
            <button
              type="button"
              className="btn btn--primary"
              onClick={onLoadYoutubeVideo}
              disabled={storageBlocked || youtubeUrlInput.trim() === ""}
            >
              Load
            </button>
          </div>

          {youtubeUrlError && (
            <p className="yt-url-error" role="alert">{youtubeUrlError}</p>
          )}

          {/* Player */}
          {youtubeVideoId && (
            <>
              {youtubeVideoTitle && (
                <p className="yt-video-title">
                  <span>▶</span>{youtubeVideoTitle}
                </p>
              )}
              <YouTubePlayerEmbed
                videoId={youtubeVideoId}
                onPlaybackSignal={onYoutubeSignal}
                onVideoTitleResolved={onYoutubeVideoTitleResolved}
                onPlayerError={onYoutubePlayerError}
              />
            </>
          )}

          {youtubePlayerError && (
            <p className="yt-player-error" role="alert">{youtubePlayerError}</p>
          )}

          {/* YouTube note when no video loaded */}
          {!youtubeVideoId && !youtubeUrlError && (
            <p className="timer-panel__hint" style={{ fontSize: "var(--text-xs)" }}>
              The timer starts automatically when the embedded video plays and pauses when it pauses.
            </p>
          )}
        </div>
      )}

      {/* ── MANUAL MODE: Activity input ───────────────────────────── */}
      {!needsRecovery && studyMode === "manual" &&
        (!activeSession || activeSession.source === "manual") && (
        <div className="timer-panel__activity">
          <label htmlFor="manual-activity-input" className="timer-panel__field-label">
            Activity <span className="timer-panel__optional">(optional)</span>
          </label>
          <input
            id="manual-activity-input"
            type="text"
            className="timer-panel__text-input"
            maxLength={120}
            value={manualActivity}
            onChange={(event) => onChangeManualActivity(event.target.value)}
            onBlur={onCommitManualActivity}
            disabled={storageBlocked}
            placeholder="e.g., Binary Search practice, Linked Lists, OS revision"
          />
        </div>
      )}

      {/* ── RECOVERY UI ──────────────────────────────────────────── */}
      {needsRecovery && activeSession && (
        <div
          className="timer-recovery"
          role="region"
          aria-label="Interrupted session recovery"
        >
          <p className="timer-recovery__title">
            {activeSession.source === "youtube"
              ? "YouTube session was interrupted"
              : "Manual session was interrupted"}
          </p>
          <p className="timer-recovery__body">
            Your session started at {formatLocalTime(activeSession.startedAt)}{" "}
            and was still running when StudyLog closed. Time spent away was not
            counted. Last confirmed checkpoint:{" "}
            <strong>
              {recoveryCheckpointMs !== null
                ? formatLocalTime(new Date(recoveryCheckpointMs))
                : formatLocalTime(activeSession.startedAt)}
            </strong>
            .
          </p>
          <div className="timer-panel__controls">
            <button
              type="button"
              className="btn btn--primary"
              onClick={onRecoverResume}
              disabled={storageBlocked}
            >
              Resume from now
            </button>
            {canFinishCheckpoint && (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={onRecoverFinishAtCheckpoint}
                disabled={storageBlocked}
              >
                Finish at checkpoint
              </button>
            )}
            <button
              type="button"
              className="btn btn--ghost"
              onClick={handleConfirmDiscard}
              disabled={storageBlocked}
            >
              Discard session
            </button>
          </div>
        </div>
      )}

      {/* ── MANUAL MODE CONTROLS ─────────────────────────────────── */}
      {!needsRecovery && studyMode === "manual" && (
        <div className="timer-panel__controls">
          {!activeSession && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setConfirmingDiscard(false);
                onStart();
              }}
              disabled={storageBlocked}
            >
              Start session
            </button>
          )}

          {activeSession?.status === "running" && activeSession.source === "manual" && (
            <>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  setConfirmingDiscard(false);
                  onPause();
                }}
                disabled={storageBlocked}
              >
                Pause
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  setConfirmingDiscard(false);
                  onFinish();
                }}
                disabled={storageBlocked}
              >
                Finish session
              </button>
            </>
          )}

          {activeSession?.status === "paused" && activeSession.source === "manual" && (
            <>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  setConfirmingDiscard(false);
                  onResume();
                }}
                disabled={storageBlocked}
              >
                Resume
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  setConfirmingDiscard(false);
                  onFinish();
                }}
                disabled={storageBlocked}
              >
                Finish session
              </button>
            </>
          )}

          {activeSession && activeSession.source === "manual" && !confirmingDiscard && (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={handleDiscardClick}
              disabled={storageBlocked}
            >
              Discard session
            </button>
          )}

          {activeSession && activeSession.source === "manual" && confirmingDiscard && (
            <span className="timer-panel__confirm-group" role="group" aria-label="Confirm discard session">
              <button
                type="button"
                className="btn btn--danger"
                onClick={handleConfirmDiscard}
                disabled={storageBlocked}
              >
                Confirm discard
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setConfirmingDiscard(false)}
              >
                Cancel
              </button>
            </span>
          )}
        </div>
      )}

      {/* ── YOUTUBE MODE: Finish / Discard controls ───────────────── */}
      {!needsRecovery && studyMode === "youtube" && activeSession?.source === "youtube" && (
        <div className="timer-panel__controls">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              setConfirmingDiscard(false);
              onFinish();
            }}
            disabled={storageBlocked}
          >
            Finish session
          </button>

          {!confirmingDiscard ? (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={handleDiscardClick}
              disabled={storageBlocked}
            >
              Discard session
            </button>
          ) : (
            <span className="timer-panel__confirm-group" role="group" aria-label="Confirm discard session">
              <button
                type="button"
                className="btn btn--danger"
                onClick={handleConfirmDiscard}
                disabled={storageBlocked}
              >
                Confirm discard
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setConfirmingDiscard(false)}
              >
                Cancel
              </button>
            </span>
          )}
        </div>
      )}

      {feedbackMessage && (
        <p className="timer-panel__feedback" role="status" aria-live="polite">
          {feedbackMessage}
        </p>
      )}
    </section>
  );
}
