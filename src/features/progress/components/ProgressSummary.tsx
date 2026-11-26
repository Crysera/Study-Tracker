import { useState } from "react";
import {
  formatCompactDateKey,
  formatDurationHMS,
  formatDurationSummary,
  formatSessionDateRange,
} from "../../../shared/date/date";
import type { RecentSessionItem } from "../progress.types";
import "./ProgressSummary.css";

const DEFAULT_VISIBLE_SESSIONS = 6;

type PendingResetAction =
  | { type: "session"; sessionId: string }
  | { type: "day_timer" }
  | { type: "all_timers" }
  | { type: "day_journal" }
  | { type: "all_journals" }
  | { type: "all_data" }
  | null;

interface ProgressSummaryProps {
  todayLabel: string;
  totalLabel: string;
  goalHours: number;
  percentComplete: number;
  remainingLabel: string;
  goalReached: boolean;
  completedSessions: RecentSessionItem[];
  todayKey: string;
  resetDateKey: string;
  resetDateTrackedMs: number;
  selectedJournalDateKey: string;
  hasSelectedJournalEntry: boolean;
  hasAnySessions: boolean;
  hasAnyJournalEntries: boolean;
  storageBlocked: boolean;
  onChangeResetDate: (dateKey: string) => void;
  onRemoveSession: (sessionId: string) => void;
  onResetDayTimer: (dateKey: string) => void;
  onResetAllTimers: () => void;
  onClearSelectedJournalDay: () => void;
  onClearAllJournals: () => void;
  onResetAllData: () => void;
}

export function ProgressSummary({
  todayLabel,
  totalLabel,
  goalHours,
  percentComplete,
  remainingLabel,
  goalReached,
  completedSessions,
  todayKey,
  resetDateKey,
  resetDateTrackedMs,
  selectedJournalDateKey,
  hasSelectedJournalEntry,
  hasAnySessions,
  hasAnyJournalEntries,
  storageBlocked,
  onChangeResetDate,
  onRemoveSession,
  onResetDayTimer,
  onResetAllTimers,
  onClearSelectedJournalDay,
  onClearAllJournals,
  onResetAllData,
}: ProgressSummaryProps) {
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [pendingAction, setPendingAction] =
    useState<PendingResetAction>(null);

  const clampedPercent = Math.min(100, Math.max(0, percentComplete));
  const visibleSessions = showAllSessions
    ? completedSessions
    : completedSessions.slice(0, DEFAULT_VISIBLE_SESSIONS);

  const hasAnyData = hasAnySessions || hasAnyJournalEntries;
  const resetDateDisplay =
    resetDateKey === todayKey ? "Today" : formatCompactDateKey(resetDateKey);
  const journalDateDisplay =
    selectedJournalDateKey === todayKey
      ? "Today"
      : formatCompactDateKey(selectedJournalDateKey);

  const confirmAndRun = (action: () => void) => {
    setPendingAction(null);
    action();
  };

  return (
    <section className="card progress-summary" aria-labelledby="progress-heading">
      <div className="progress-summary__header">
        <h2 id="progress-heading" className="section-title">
          Study Progress
        </h2>
        <span className="progress-summary__note">
          Tracked study time (not playlist completion)
        </span>
      </div>

      <div className="progress-summary__metrics">
        <div className="metric-box">
          <span className="metric-box__label">Today</span>
          <strong className="metric-box__value tabular-nums">{todayLabel}</strong>
        </div>
        <div className="metric-box">
          <span className="metric-box__label">Total tracked</span>
          <strong className="metric-box__value tabular-nums">{totalLabel}</strong>
        </div>
      </div>

      <div className="goal-progress">
        <div className="goal-progress__meta">
          <span className="goal-progress__label">
            {goalHours}-hour study goal
          </span>
          <span className="goal-progress__stats tabular-nums">
            {clampedPercent.toFixed(1)}% ·{" "}
            {goalReached ? "Goal reached" : `${remainingLabel} remaining`}
          </span>
        </div>
        <div
          className="goal-progress__track"
          role="progressbar"
          aria-label={`Progress toward ${goalHours}-hour tracked study goal`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Number(clampedPercent.toFixed(1))}
        >
          <div
            className="goal-progress__fill"
            style={{ width: `${clampedPercent}%` }}
          />
        </div>
      </div>

      <div className="recent-sessions">
        <div className="recent-sessions__header">
          <h3 className="recent-sessions__title">Recent sessions</h3>
          {completedSessions.length > DEFAULT_VISIBLE_SESSIONS && (
            <button
              type="button"
              className="link-btn"
              onClick={() => setShowAllSessions((prev) => !prev)}
            >
              {showAllSessions
                ? "Show recent"
                : `Show all (${completedSessions.length})`}
            </button>
          )}
        </div>

        {completedSessions.length === 0 ? (
          <p className="recent-sessions__empty">
            No completed study sessions yet. Completed sessions will appear
            here.
          </p>
        ) : (
          <ul className="recent-sessions__list">
            {visibleSessions.map((session) => {
              const isConfirming =
                pendingAction?.type === "session" &&
                pendingAction.sessionId === session.id;
              const rangeLabel = formatSessionDateRange(
                session.startedAt,
                session.finishedAt
              );

              const sessionLabel = session.source === "youtube"
                ? (session.videoTitle ?? "YouTube session")
                : (session.activity ?? null);

              return (
                <li key={session.id} className="recent-sessions__item">
                  <div className="recent-sessions__left">
                    <span className="recent-sessions__range">{rangeLabel}</span>
                    {sessionLabel && (
                      <span className="recent-sessions__label">{sessionLabel}</span>
                    )}
                  </div>
                  <div className="recent-sessions__right">
                    <span className={`recent-sessions__source-tag recent-sessions__source-tag--${session.source}`}>
                      {session.source === "youtube" ? "YT" : "M"}
                    </span>
                    <span className="recent-sessions__duration tabular-nums">
                      {formatDurationHMS(session.durationMs)}
                    </span>
                    {!isConfirming ? (
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() =>
                          setPendingAction({
                            type: "session",
                            sessionId: session.id,
                          })
                        }
                        disabled={storageBlocked}
                        aria-label={`Remove session from ${rangeLabel}`}
                      >
                        Remove
                      </button>
                    ) : (
                      <span className="inline-confirm">
                        <button
                          type="button"
                          className="btn btn--danger btn--xs"
                          onClick={() =>
                            confirmAndRun(() => onRemoveSession(session.id))
                          }
                          disabled={storageBlocked}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() => setPendingAction(null)}
                        >
                          Cancel
                        </button>
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <details className="data-controls">
        <summary className="data-controls__summary">
          Reset &amp; manage data
        </summary>

        <div className="data-controls__body">
          <div className="data-controls__group">
            <h4 className="data-controls__group-title">
              Reset a particular day&apos;s timer
            </h4>
            <p className="data-controls__desc">
              Clears tracked timer progress for the chosen local date while
              keeping all other days intact.
            </p>
            <div className="data-controls__day-row">
              <label htmlFor="reset-day-picker" className="sr-only">
                Select date to reset timer
              </label>
              <input
                id="reset-day-picker"
                type="date"
                className="data-controls__date-input"
                value={resetDateKey}
                max={todayKey}
                onChange={(event) => {
                  if (event.target.value) {
                    setPendingAction(null);
                    onChangeResetDate(event.target.value);
                  }
                }}
              />
              {resetDateKey !== todayKey && (
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  onClick={() => {
                    setPendingAction(null);
                    onChangeResetDate(todayKey);
                  }}
                >
                  Today
                </button>
              )}
              <span className="data-controls__day-total tabular-nums">
                {resetDateDisplay}: {formatDurationSummary(resetDateTrackedMs)}
              </span>
            </div>

            <div className="data-controls__actions">
              {pendingAction?.type !== "day_timer" ? (
                <button
                  type="button"
                  className="btn btn--secondary btn--compact"
                  disabled={storageBlocked || resetDateTrackedMs === 0}
                  onClick={() => setPendingAction({ type: "day_timer" })}
                >
                  Reset {resetDateDisplay.toLowerCase()}&apos;s timer
                </button>
              ) : (
                <span className="inline-confirm">
                  <button
                    type="button"
                    className="btn btn--danger btn--compact"
                    onClick={() =>
                      confirmAndRun(() => onResetDayTimer(resetDateKey))
                    }
                    disabled={storageBlocked}
                  >
                    Confirm reset {resetDateDisplay.toLowerCase()}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--compact"
                    onClick={() => setPendingAction(null)}
                  >
                    Cancel
                  </button>
                </span>
              )}
            </div>
          </div>

          <div className="data-controls__group">
            <h4 className="data-controls__group-title">
              Reset individual sections
            </h4>
            <div className="data-controls__individual-list">
              <div className="data-controls__row">
                <span className="data-controls__row-label">
                  All timer sessions (keeps journal entries)
                </span>
                {pendingAction?.type !== "all_timers" ? (
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    disabled={storageBlocked || !hasAnySessions}
                    onClick={() => setPendingAction({ type: "all_timers" })}
                  >
                    Reset timers
                  </button>
                ) : (
                  <span className="inline-confirm">
                    <button
                      type="button"
                      className="btn btn--danger btn--xs"
                      onClick={() => confirmAndRun(onResetAllTimers)}
                      disabled={storageBlocked}
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() => setPendingAction(null)}
                    >
                      Cancel
                    </button>
                  </span>
                )}
              </div>

              <div className="data-controls__row">
                <span className="data-controls__row-label">
                  Journal note for {journalDateDisplay}
                </span>
                {pendingAction?.type !== "day_journal" ? (
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    disabled={storageBlocked || !hasSelectedJournalEntry}
                    onClick={() => setPendingAction({ type: "day_journal" })}
                  >
                    Clear day note
                  </button>
                ) : (
                  <span className="inline-confirm">
                    <button
                      type="button"
                      className="btn btn--danger btn--xs"
                      onClick={() => confirmAndRun(onClearSelectedJournalDay)}
                      disabled={storageBlocked}
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() => setPendingAction(null)}
                    >
                      Cancel
                    </button>
                  </span>
                )}
              </div>

              <div className="data-controls__row">
                <span className="data-controls__row-label">
                  All journal entries (keeps timer progress)
                </span>
                {pendingAction?.type !== "all_journals" ? (
                  <button
                    type="button"
                    className="btn btn--secondary btn--xs"
                    disabled={storageBlocked || !hasAnyJournalEntries}
                    onClick={() => setPendingAction({ type: "all_journals" })}
                  >
                    Clear journals
                  </button>
                ) : (
                  <span className="inline-confirm">
                    <button
                      type="button"
                      className="btn btn--danger btn--xs"
                      onClick={() => confirmAndRun(onClearAllJournals)}
                      disabled={storageBlocked}
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() => setPendingAction(null)}
                    >
                      Cancel
                    </button>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="data-controls__group data-controls__group--danger">
            <div className="data-controls__row">
              <div>
                <h4 className="data-controls__group-title">Reset all at once</h4>
                <p className="data-controls__desc">
                  Removes active timer, all completed sessions, and all journal
                  entries.
                </p>
              </div>
              {pendingAction?.type !== "all_data" ? (
                <button
                  type="button"
                  className="btn btn--danger btn--compact"
                  disabled={storageBlocked || !hasAnyData}
                  onClick={() => setPendingAction({ type: "all_data" })}
                >
                  Reset all data
                </button>
              ) : (
                <span className="inline-confirm">
                  <button
                    type="button"
                    className="btn btn--danger btn--compact"
                    onClick={() => confirmAndRun(onResetAllData)}
                    disabled={storageBlocked}
                  >
                    Confirm reset all
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--compact"
                    onClick={() => setPendingAction(null)}
                  >
                    Cancel
                  </button>
                </span>
              )}
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}
