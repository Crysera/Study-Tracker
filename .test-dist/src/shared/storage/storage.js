"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createInitialStudyLogData = createInitialStudyLogData;
exports.validateAndMigrateStudyLogData = validateAndMigrateStudyLogData;
exports.loadStudyLogData = loadStudyLogData;
exports.saveStudyLogData = saveStudyLogData;
exports.clearStudyLogData = clearStudyLogData;
const storage_types_1 = require("./storage.types");
function createInitialStudyLogData() {
    return {
        schemaVersion: storage_types_1.CURRENT_SCHEMA_VERSION,
        goalHours: storage_types_1.DEFAULT_GOAL_HOURS,
        sessions: [],
        journalEntries: [],
    };
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isValidIsoTimestamp(value) {
    if (typeof value !== "string" || value.length === 0) {
        return false;
    }
    const ms = Date.parse(value);
    return Number.isFinite(ms);
}
function isValidLocalDateKey(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}
function isOptionalString(value) {
    return value === undefined || typeof value === "string";
}
function isValidStudySource(value) {
    return value === "youtube" || value === "manual";
}
function isValidSegment(value) {
    if (!isRecord(value)) {
        return false;
    }
    if (!isValidIsoTimestamp(value.startedAt)) {
        return false;
    }
    if (value.endedAt !== null && !isValidIsoTimestamp(value.endedAt)) {
        return false;
    }
    return true;
}
function isValidBaseSession(value) {
    if (!isRecord(value)) {
        return false;
    }
    if (typeof value.id !== "string" || value.id.length === 0) {
        return false;
    }
    if (value.status !== "running" &&
        value.status !== "paused" &&
        value.status !== "completed") {
        return false;
    }
    if (!isValidIsoTimestamp(value.startedAt)) {
        return false;
    }
    if (value.finishedAt !== null && !isValidIsoTimestamp(value.finishedAt)) {
        return false;
    }
    if (value.lastCheckpointAt !== null &&
        !isValidIsoTimestamp(value.lastCheckpointAt)) {
        return false;
    }
    if (!Array.isArray(value.segments) || !value.segments.every(isValidSegment)) {
        return false;
    }
    return true;
}
function parseV1Session(value) {
    if (!isValidBaseSession(value)) {
        return null;
    }
    return {
        id: value.id,
        source: "manual",
        status: value.status,
        startedAt: value.startedAt,
        finishedAt: value.finishedAt,
        segments: value.segments,
        lastCheckpointAt: value.lastCheckpointAt,
    };
}
function isValidV2Session(value) {
    if (!isValidBaseSession(value)) {
        return false;
    }
    if (!isValidStudySource(value.source)) {
        return false;
    }
    return (isOptionalString(value.activity) &&
        isOptionalString(value.videoId) &&
        isOptionalString(value.videoTitle) &&
        isOptionalString(value.videoUrl));
}
function isValidJournalEntry(value) {
    if (!isRecord(value)) {
        return false;
    }
    return (isValidLocalDateKey(value.date) &&
        typeof value.content === "string" &&
        isValidIsoTimestamp(value.updatedAt));
}
/**
 * Validates and migrates parsed JSON into StudyLogData (v2).
 * Supports safe migration from v1 (assigning source: "manual" to legacy sessions).
 * Returns null if the shape or version cannot be safely interpreted.
 */
function validateAndMigrateStudyLogData(parsed) {
    if (!isRecord(parsed)) {
        return null;
    }
    if (typeof parsed.goalHours !== "number" ||
        !Number.isFinite(parsed.goalHours) ||
        parsed.goalHours <= 0) {
        return null;
    }
    if (!Array.isArray(parsed.journalEntries) ||
        !parsed.journalEntries.every(isValidJournalEntry)) {
        return null;
    }
    if (parsed.schemaVersion === 1) {
        if (!Array.isArray(parsed.sessions)) {
            return null;
        }
        const migratedSessions = [];
        for (const rawSession of parsed.sessions) {
            const migrated = parseV1Session(rawSession);
            if (!migrated) {
                return null;
            }
            migratedSessions.push(migrated);
        }
        return {
            schemaVersion: storage_types_1.CURRENT_SCHEMA_VERSION,
            goalHours: parsed.goalHours,
            sessions: migratedSessions,
            journalEntries: parsed.journalEntries,
        };
    }
    if (parsed.schemaVersion === storage_types_1.CURRENT_SCHEMA_VERSION) {
        if (!Array.isArray(parsed.sessions) ||
            !parsed.sessions.every(isValidV2Session)) {
            return null;
        }
        return {
            schemaVersion: storage_types_1.CURRENT_SCHEMA_VERSION,
            goalHours: parsed.goalHours,
            sessions: parsed.sessions,
            journalEntries: parsed.journalEntries,
        };
    }
    return null;
}
function getDefaultStorage() {
    try {
        if (typeof window !== "undefined" && window.localStorage) {
            return window.localStorage;
        }
    }
    catch {
        return null;
    }
    return null;
}
function loadStudyLogData(storage = getDefaultStorage()) {
    if (!storage) {
        return {
            ok: false,
            error: "Local browser storage is unavailable in this environment.",
            rawValue: null,
        };
    }
    let rawValue = null;
    try {
        rawValue = storage.getItem(storage_types_1.STUDYLOG_STORAGE_KEY);
    }
    catch {
        return {
            ok: false,
            error: "Could not read from local browser storage.",
            rawValue: null,
        };
    }
    if (rawValue === null || rawValue.trim() === "") {
        return {
            ok: true,
            data: createInitialStudyLogData(),
            isFresh: true,
        };
    }
    let parsed;
    try {
        parsed = JSON.parse(rawValue);
    }
    catch {
        return {
            ok: false,
            error: "Stored study data contains invalid JSON. Your existing storage value was left untouched.",
            rawValue,
        };
    }
    const migratedFromVersion = isRecord(parsed) && typeof parsed.schemaVersion === "number"
        ? parsed.schemaVersion
        : undefined;
    const validated = validateAndMigrateStudyLogData(parsed);
    if (!validated) {
        return {
            ok: false,
            error: "Stored study data has an unsupported schema or unexpected format. Your existing storage value was left untouched.",
            rawValue,
        };
    }
    return {
        ok: true,
        data: validated,
        isFresh: false,
        migratedFromVersion: migratedFromVersion !== undefined &&
            migratedFromVersion < storage_types_1.CURRENT_SCHEMA_VERSION
            ? migratedFromVersion
            : undefined,
    };
}
function saveStudyLogData(data, storage = getDefaultStorage()) {
    if (!storage) {
        return {
            ok: false,
            error: "Local browser storage is unavailable.",
        };
    }
    try {
        storage.setItem(storage_types_1.STUDYLOG_STORAGE_KEY, JSON.stringify(data));
        return { ok: true };
    }
    catch {
        return {
            ok: false,
            error: "Failed to save study data to local storage (storage may be full or blocked).",
        };
    }
}
function clearStudyLogData(storage = getDefaultStorage()) {
    if (!storage) {
        return {
            ok: false,
            error: "Local browser storage is unavailable.",
        };
    }
    try {
        storage.removeItem(storage_types_1.STUDYLOG_STORAGE_KEY);
        return { ok: true };
    }
    catch {
        return {
            ok: false,
            error: "Failed to clear local storage.",
        };
    }
}
