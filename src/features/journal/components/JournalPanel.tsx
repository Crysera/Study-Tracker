import {
  formatCompactDateKey,
  formatDateKeyLabel,
  formatLocalTime,
  shiftLocalDateKey,
} from "../../../shared/date/date";
import type { JournalEntry } from "../journal.types";
import "./JournalPanel.css";

export type JournalSaveState = "idle" | "saving" | "saved" | "error";

interface JournalPanelProps {
  selectedDateKey: string;
  todayKey: string;
  content: string;
  saveState: JournalSaveState;
  lastSavedAt: string | null;
  savedEntries: JournalEntry[];
  storageBlocked: boolean;
  onChangeContent: (nextContent: string) => void;
  onFlushSave: () => void;
  onSelectDate: (dateKey: string) => void;
}

const OPTIONAL_PROMPTS = [
  "What did I study today?",
  "What did I understand?",
  "What did I struggle with?",
  "What should I revise?",
];

export function JournalPanel({
  selectedDateKey,
  todayKey,
  content,
  saveState,
  lastSavedAt,
  savedEntries,
  storageBlocked,
  onChangeContent,
  onFlushSave,
  onSelectDate,
}: JournalPanelProps) {
  const isToday = selectedDateKey === todayKey;
  const canGoNext = selectedDateKey < todayKey;
  const dateLabel = formatDateKeyLabel(selectedDateKey);

  let saveLabel = "No entry yet";
  let saveModifier = "idle";

  if (saveState === "saving") {
    saveLabel = "Saving...";
    saveModifier = "saving";
  } else if (saveState === "error") {
    saveLabel = "Save failed";
    saveModifier = "error";
  } else if (saveState === "saved") {
    saveLabel = lastSavedAt
      ? `Saved · ${formatLocalTime(lastSavedAt)}`
      : "Saved";
    saveModifier = "saved";
  }

  return (
    <section className="card journal-panel" aria-labelledby="journal-heading">
      <div className="journal-panel__header">
        <div>
          <h2 id="journal-heading" className="section-title">
            Daily Study Journal
          </h2>
          <p className="journal-panel__date" data-date-key={selectedDateKey}>
            {dateLabel}
            {isToday ? " (Today)" : ""}
          </p>
        </div>

        <span
          className={`journal-save-badge journal-save-badge--${saveModifier}`}
          role="status"
          aria-live="polite"
        >
          {saveLabel}
        </span>
      </div>

      <div className="journal-panel__nav" aria-label="Journal date navigation">
        <div className="journal-panel__nav-buttons">
          <button
            type="button"
            className="btn btn--secondary btn--compact"
            onClick={() => onSelectDate(shiftLocalDateKey(selectedDateKey, -1))}
            aria-label="Previous day"
          >
            Previous
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--compact"
            onClick={() => onSelectDate(todayKey)}
            disabled={isToday}
          >
            Today
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--compact"
            onClick={() => onSelectDate(shiftLocalDateKey(selectedDateKey, 1))}
            disabled={!canGoNext}
            aria-label="Next day"
          >
            Next
          </button>
        </div>

        {savedEntries.length > 0 && (
          <div className="journal-panel__history">
            <label htmlFor="journal-history-select" className="sr-only">
              Jump to a saved journal entry
            </label>
            <select
              id="journal-history-select"
              className="journal-panel__select"
              value={
                savedEntries.some((entry) => entry.date === selectedDateKey)
                  ? selectedDateKey
                  : ""
              }
              onChange={(event) => {
                if (event.target.value) {
                  onSelectDate(event.target.value);
                }
              }}
            >
              <option value="" disabled>
                Past entries ({savedEntries.length})
              </option>
              {savedEntries.map((entry) => (
                <option key={entry.date} value={entry.date}>
                  {formatCompactDateKey(entry.date)}
                  {entry.date === todayKey ? " (Today)" : ""}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <details className="journal-panel__prompts">
        <summary className="journal-panel__prompts-summary">
          Optional reflection prompts
        </summary>
        <ul className="journal-panel__prompt-list">
          {OPTIONAL_PROMPTS.map((prompt) => (
            <li key={prompt}>{prompt}</li>
          ))}
        </ul>
      </details>

      <div className="journal-panel__editor-wrap">
        <label htmlFor="journal-entry-input" className="sr-only">
          Study journal entry for {dateLabel}
        </label>
        <textarea
          id="journal-entry-input"
          className="journal-panel__textarea"
          rows={11}
          value={content}
          onChange={(event) => onChangeContent(event.target.value)}
          onBlur={onFlushSave}
          disabled={storageBlocked}
          placeholder={
            isToday
              ? "Write what you studied, understood, struggled with, or want to revise..."
              : `No journal entry saved for ${formatCompactDateKey(selectedDateKey)}. Write here to add notes for this day.`
          }
        />
      </div>
    </section>
  );
}
