"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const timer_1 = require("../src/features/timer/timer");
const storage_1 = require("../src/shared/storage/storage");
const storage_types_1 = require("../src/shared/storage/storage.types");
function createMemoryStorage(initial = {}) {
    const store = new Map(Object.entries(initial));
    return {
        store,
        getItem(key) {
            return store.get(key) ?? null;
        },
        setItem(key, value) {
            store.set(key, value);
        },
        removeItem(key) {
            store.delete(key);
        },
    };
}
(0, node_test_1.default)("loadStudyLogData initializes fresh v1 structure when storage is empty", () => {
    const storage = createMemoryStorage();
    const result = (0, storage_1.loadStudyLogData)(storage);
    strict_1.default.equal(result.ok, true);
    if (result.ok) {
        strict_1.default.equal(result.isFresh, true);
        strict_1.default.equal(result.data.schemaVersion, 2);
        strict_1.default.equal(result.data.goalHours, 100);
        strict_1.default.deepEqual(result.data.sessions, []);
        strict_1.default.deepEqual(result.data.journalEntries, []);
    }
});
(0, node_test_1.default)("saveStudyLogData and loadStudyLogData round-trip valid sessions", () => {
    const storage = createMemoryStorage();
    const initial = (0, storage_1.createInitialStudyLogData)();
    const t0 = 1_700_000_000_000;
    const started = (0, timer_1.startNewSession)(t0);
    const finished = (0, timer_1.finishSession)(started, t0 + 12_000);
    initial.sessions.push(finished.session);
    const saved = (0, storage_1.saveStudyLogData)(initial, storage);
    strict_1.default.equal(saved.ok, true);
    const loaded = (0, storage_1.loadStudyLogData)(storage);
    strict_1.default.equal(loaded.ok, true);
    if (loaded.ok) {
        strict_1.default.equal(loaded.isFresh, false);
        strict_1.default.equal(loaded.data.sessions.length, 1);
        strict_1.default.equal(loaded.data.sessions[0].id, finished.session.id);
        strict_1.default.equal(loaded.data.sessions[0].status, "completed");
    }
});
(0, node_test_1.default)("loadStudyLogData preserves corrupted JSON and refuses to overwrite it", () => {
    const rawCorrupted = "{not-valid-json";
    const storage = createMemoryStorage({ [storage_types_1.STUDYLOG_STORAGE_KEY]: rawCorrupted });
    const result = (0, storage_1.loadStudyLogData)(storage);
    strict_1.default.equal(result.ok, false);
    if (!result.ok) {
        strict_1.default.equal(result.rawValue, rawCorrupted);
    }
    strict_1.default.equal(storage.store.get(storage_types_1.STUDYLOG_STORAGE_KEY), rawCorrupted);
});
(0, node_test_1.default)("loadStudyLogData rejects unsupported schema versions without overwriting", () => {
    const rawFuture = JSON.stringify({
        schemaVersion: 99,
        goalHours: 100,
        sessions: [],
        journalEntries: [],
    });
    const storage = createMemoryStorage({ [storage_types_1.STUDYLOG_STORAGE_KEY]: rawFuture });
    const result = (0, storage_1.loadStudyLogData)(storage);
    strict_1.default.equal(result.ok, false);
    strict_1.default.equal(storage.store.get(storage_types_1.STUDYLOG_STORAGE_KEY), rawFuture);
});
(0, node_test_1.default)("loadStudyLogData safely migrates v1 data to v2 preserving sessions and journal entries", () => {
    const legacyV1 = {
        schemaVersion: 1,
        goalHours: 100,
        sessions: [
            {
                id: "legacy-1",
                status: "completed",
                startedAt: "2026-11-24T10:00:00.000Z",
                finishedAt: "2026-11-24T10:30:00.000Z",
                segments: [
                    {
                        startedAt: "2026-11-24T10:00:00.000Z",
                        endedAt: "2026-11-24T10:30:00.000Z",
                    },
                ],
                lastCheckpointAt: "2026-11-24T10:30:00.000Z",
            },
        ],
        journalEntries: [
            {
                date: "2026-11-24",
                content: "Binary search",
                updatedAt: "2026-11-24T10:35:00.000Z",
            },
        ],
    };
    const storage = createMemoryStorage({
        [storage_types_1.STUDYLOG_STORAGE_KEY]: JSON.stringify(legacyV1),
    });
    const loaded = (0, storage_1.loadStudyLogData)(storage);
    strict_1.default.equal(loaded.ok, true);
    if (loaded.ok) {
        strict_1.default.equal(loaded.migratedFromVersion, 1);
        strict_1.default.equal(loaded.data.schemaVersion, 2);
        strict_1.default.equal(loaded.data.sessions.length, 1);
        strict_1.default.equal(loaded.data.sessions[0].source, "manual");
        strict_1.default.equal(loaded.data.sessions[0].id, "legacy-1");
        strict_1.default.equal(loaded.data.journalEntries.length, 1);
    }
});
(0, node_test_1.default)("v2 storage round-trips YouTube and Manual sessions with metadata", () => {
    const storage = createMemoryStorage();
    const data = (0, storage_1.createInitialStudyLogData)();
    const t0 = 1_700_000_000_000;
    const yt = (0, timer_1.finishSession)((0, timer_1.startNewSession)(t0, {
        source: "youtube",
        videoId: "dQw4w9WgXcQ",
        videoTitle: "Graph Traversal Lecture",
        videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    }), t0 + 30_000).session;
    const manual = (0, timer_1.finishSession)((0, timer_1.startNewSession)(t0 + 60_000, {
        source: "manual",
        activity: "LeetCode BFS practice",
    }), t0 + 90_000).session;
    data.sessions.push(yt, manual);
    strict_1.default.equal((0, storage_1.saveStudyLogData)(data, storage).ok, true);
    const loaded = (0, storage_1.loadStudyLogData)(storage);
    strict_1.default.equal(loaded.ok, true);
    if (loaded.ok) {
        strict_1.default.equal(loaded.data.sessions[0].source, "youtube");
        strict_1.default.equal(loaded.data.sessions[0].videoTitle, "Graph Traversal Lecture");
        strict_1.default.equal(loaded.data.sessions[1].source, "manual");
        strict_1.default.equal(loaded.data.sessions[1].activity, "LeetCode BFS practice");
    }
});
