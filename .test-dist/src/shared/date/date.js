"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toLocalDateKey = toLocalDateKey;
exports.parseLocalDateKey = parseLocalDateKey;
exports.shiftLocalDateKey = shiftLocalDateKey;
exports.formatDisplayDate = formatDisplayDate;
exports.formatDateKeyLabel = formatDateKeyLabel;
exports.formatCompactDateKey = formatCompactDateKey;
exports.formatLocalTime = formatLocalTime;
exports.formatSessionDateRange = formatSessionDateRange;
exports.formatDurationHMS = formatDurationHMS;
exports.formatDurationSummary = formatDurationSummary;
exports.splitIntervalByLocalDate = splitIntervalByLocalDate;
/**
 * Returns the local calendar date in YYYY-MM-DD format using local date
 * components (never UTC conversion via toISOString).
 */
function toLocalDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}
/**
 * Parses a local YYYY-MM-DD key into a local Date anchored at 12:00 PM
 * to avoid midnight DST boundary shifts when formatting or stepping days.
 */
function parseLocalDateKey(dateKey) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
    if (!match) {
        return null;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day, 12, 0, 0, 0);
    if (date.getFullYear() !== year ||
        date.getMonth() !== month - 1 ||
        date.getDate() !== day) {
        return null;
    }
    return date;
}
/**
 * Shifts a local YYYY-MM-DD key by `deltaDays` local calendar days.
 */
function shiftLocalDateKey(dateKey, deltaDays) {
    const parsed = parseLocalDateKey(dateKey);
    if (!parsed) {
        return dateKey;
    }
    const shifted = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate() + deltaDays, 12, 0, 0, 0);
    return toLocalDateKey(shifted);
}
/**
 * Formats a Date into a calm, readable local date label for headers.
 */
function formatDisplayDate(date) {
    return new Intl.DateTimeFormat(undefined, {
        weekday: "long",
        month: "short",
        day: "numeric",
        year: "numeric",
    }).format(date);
}
/**
 * Formats a local YYYY-MM-DD key into a readable local date label.
 */
function formatDateKeyLabel(dateKey) {
    const parsed = parseLocalDateKey(dateKey);
    if (!parsed) {
        return dateKey;
    }
    return formatDisplayDate(parsed);
}
/**
 * Formats a local YYYY-MM-DD key into a compact date label for selectors.
 */
function formatCompactDateKey(dateKey) {
    const parsed = parseLocalDateKey(dateKey);
    if (!parsed) {
        return dateKey;
    }
    return new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
    }).format(parsed);
}
/**
 * Formats an instant into a local time label (e.g., "10:15 PM").
 */
function formatLocalTime(isoOrDate) {
    const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
    if (Number.isNaN(date.getTime())) {
        return "Unknown time";
    }
    return new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
        minute: "2-digit",
    }).format(date);
}
/**
 * Formats a completed session's start/end instants in local time.
 * Shows date once when both instants share the same local calendar date,
 * and shows both dates when a session spans across local midnight.
 */
function formatSessionDateRange(startedAt, finishedAt) {
    const start = new Date(startedAt);
    if (Number.isNaN(start.getTime())) {
        return "Unknown session";
    }
    const end = finishedAt ? new Date(finishedAt) : null;
    const startDay = new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
    }).format(start);
    if (!end || Number.isNaN(end.getTime())) {
        return `${startDay} · ${formatLocalTime(start)}`;
    }
    if (toLocalDateKey(start) === toLocalDateKey(end)) {
        return `${startDay} · ${formatLocalTime(start)} – ${formatLocalTime(end)}`;
    }
    const endDay = new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
    }).format(end);
    return `${startDay}, ${formatLocalTime(start)} – ${endDay}, ${formatLocalTime(end)}`;
}
/**
 * Formats a millisecond duration as HH:MM:SS.
 */
function formatDurationHMS(durationMs) {
    const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return [
        String(hours).padStart(2, "0"),
        String(minutes).padStart(2, "0"),
        String(seconds).padStart(2, "0"),
    ].join(":");
}
/**
 * Formats a millisecond duration for compact summaries (e.g. "0h 00m", "42s", "1h 25m").
 */
function formatDurationSummary(durationMs) {
    const safeMs = Math.max(0, durationMs);
    const totalSeconds = Math.floor(safeMs / 1000);
    if (totalSeconds === 0) {
        return "0h 00m";
    }
    if (totalSeconds < 60) {
        return `${totalSeconds}s`;
    }
    const totalMinutes = Math.floor(totalSeconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}
/**
 * Splits a [startMs, endMs] time interval across local calendar midnight
 * boundaries so every millisecond is attributed to the local date on which
 * it occurred.
 */
function splitIntervalByLocalDate(startMs, endMs) {
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
        return [];
    }
    const slices = [];
    let cursor = startMs;
    while (cursor < endMs) {
        const cursorDate = new Date(cursor);
        const nextMidnight = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), cursorDate.getDate() + 1, 0, 0, 0, 0).getTime();
        const chunkEnd = Math.min(endMs, nextMidnight);
        const durationMs = chunkEnd - cursor;
        if (durationMs > 0) {
            slices.push({
                dateKey: toLocalDateKey(cursorDate),
                durationMs,
            });
        }
        cursor = chunkEnd;
    }
    return slices;
}
