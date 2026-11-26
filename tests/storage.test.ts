import assert from "node:assert/strict";
import test from "node:test";
import { startNewSession, finishSession } from "../src/features/timer/timer";
import {
  loadStudyLogData,
  saveStudyLogData,
  createInitialStudyLogData,
  type StorageLike,
} from "../src/shared/storage/storage";
import { STUDYLOG_STORAGE_KEY } from "../src/shared/storage/storage.types";

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  store: Map<string, string>;
} {
  const store = new Map<string, string>(Object.entries(initial));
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

test("loadStudyLogData initializes fresh v1 structure when storage is empty", () => {
  const storage = createMemoryStorage();
  const result = loadStudyLogData(storage);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.isFresh, true);
    assert.equal(result.data.schemaVersion, 2);
    assert.equal(result.data.goalHours, 100);
    assert.deepEqual(result.data.sessions, []);
    assert.deepEqual(result.data.journalEntries, []);
  }
});

test("saveStudyLogData and loadStudyLogData round-trip valid sessions", () => {
  const storage = createMemoryStorage();
  const initial = createInitialStudyLogData();
  const t0 = 1_700_000_000_000;
  const started = startNewSession(t0);
  const finished = finishSession(started, t0 + 12_000);
  initial.sessions.push(finished.session);

  const saved = saveStudyLogData(initial, storage);
  assert.equal(saved.ok, true);

  const loaded = loadStudyLogData(storage);
  assert.equal(loaded.ok, true);
  if (loaded.ok) {
    assert.equal(loaded.isFresh, false);
    assert.equal(loaded.data.sessions.length, 1);
    assert.equal(loaded.data.sessions[0].id, finished.session.id);
    assert.equal(loaded.data.sessions[0].status, "completed");
  }
});

test("loadStudyLogData preserves corrupted JSON and refuses to overwrite it", () => {
  const rawCorrupted = "{not-valid-json";
  const storage = createMemoryStorage({ [STUDYLOG_STORAGE_KEY]: rawCorrupted });
  const result = loadStudyLogData(storage);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.rawValue, rawCorrupted);
  }
  assert.equal(storage.store.get(STUDYLOG_STORAGE_KEY), rawCorrupted);
});

test("loadStudyLogData rejects unsupported schema versions without overwriting", () => {
  const rawFuture = JSON.stringify({
    schemaVersion: 99,
    goalHours: 100,
    sessions: [],
    journalEntries: [],
  });
  const storage = createMemoryStorage({ [STUDYLOG_STORAGE_KEY]: rawFuture });
  const result = loadStudyLogData(storage);
  assert.equal(result.ok, false);
  assert.equal(storage.store.get(STUDYLOG_STORAGE_KEY), rawFuture);
});

test("loadStudyLogData safely migrates v1 data to v2 preserving sessions and journal entries", () => {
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
    [STUDYLOG_STORAGE_KEY]: JSON.stringify(legacyV1),
  });
  const loaded = loadStudyLogData(storage);
  assert.equal(loaded.ok, true);
  if (loaded.ok) {
    assert.equal(loaded.migratedFromVersion, 1);
    assert.equal(loaded.data.schemaVersion, 2);
    assert.equal(loaded.data.sessions.length, 1);
    assert.equal(loaded.data.sessions[0].source, "manual");
    assert.equal(loaded.data.sessions[0].id, "legacy-1");
    assert.equal(loaded.data.journalEntries.length, 1);
  }
});

test("v2 storage round-trips YouTube and Manual sessions with metadata", () => {
  const storage = createMemoryStorage();
  const data = createInitialStudyLogData();
  const t0 = 1_700_000_000_000;
  const yt = finishSession(
    startNewSession(t0, {
      source: "youtube",
      videoId: "dQw4w9WgXcQ",
      videoTitle: "Graph Traversal Lecture",
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    }),
    t0 + 30_000
  ).session;
  const manual = finishSession(
    startNewSession(t0 + 60_000, {
      source: "manual",
      activity: "LeetCode BFS practice",
    }),
    t0 + 90_000
  ).session;

  data.sessions.push(yt, manual);
  assert.equal(saveStudyLogData(data, storage).ok, true);

  const loaded = loadStudyLogData(storage);
  assert.equal(loaded.ok, true);
  if (loaded.ok) {
    assert.equal(loaded.data.sessions[0].source, "youtube");
    assert.equal(loaded.data.sessions[0].videoTitle, "Graph Traversal Lecture");
    assert.equal(loaded.data.sessions[1].source, "manual");
    assert.equal(loaded.data.sessions[1].activity, "LeetCode BFS practice");
  }
});
