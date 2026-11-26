import assert from "node:assert/strict";
import test from "node:test";
import {
  getJournalEntryByDate,
  listSavedJournalEntries,
  upsertJournalEntry,
} from "../src/features/journal/journal";
import {
  formatDateKeyLabel,
  parseLocalDateKey,
  shiftLocalDateKey,
} from "../src/shared/date/date";
import {
  createInitialStudyLogData,
  loadStudyLogData,
  saveStudyLogData,
  type StorageLike,
} from "../src/shared/storage/storage";

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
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

test("upsertJournalEntry creates, updates, sorts newest-first, and removes blank entries", () => {
  const t0 = 1_700_000_000_000;
  let entries = upsertJournalEntry([], "2026-11-24", "Arrays & binary search", t0);
  assert.equal(entries.length, 1);
  assert.equal(getJournalEntryByDate(entries, "2026-11-24")?.content, "Arrays & binary search");

  // Add newer day -> sorted newest-first
  entries = upsertJournalEntry(entries, "2026-11-25", "Sliding window", t0 + 5_000);
  assert.deepEqual(
    entries.map((entry) => entry.date),
    ["2026-11-25", "2026-11-24"]
  );

  // Edit existing entry without duplicating
  entries = upsertJournalEntry(entries, "2026-11-24", "Arrays, binary search, two pointers", t0 + 10_000);
  assert.equal(entries.length, 2);
  assert.equal(
    getJournalEntryByDate(entries, "2026-11-24")?.content,
    "Arrays, binary search, two pointers"
  );

  // Clearing an entry removes it cleanly
  entries = upsertJournalEntry(entries, "2026-11-24", "   ", t0 + 15_000);
  assert.equal(entries.length, 1);
  assert.equal(getJournalEntryByDate(entries, "2026-11-24"), null);
  assert.equal(listSavedJournalEntries(entries).length, 1);
});

test("local date key parsing and shifting handle month and year boundaries", () => {
  assert.equal(shiftLocalDateKey("2026-03-01", -1), "2026-02-28");
  assert.equal(shiftLocalDateKey("2024-03-01", -1), "2024-02-29");
  assert.equal(shiftLocalDateKey("2026-12-31", 1), "2027-01-01");
  assert.equal(parseLocalDateKey("2026-02-30"), null);
  assert.ok(formatDateKeyLabel("2026-11-25").includes("2026"));
});

test("journal entries persist across storage reload independently of sessions", () => {
  const storage = createMemoryStorage();
  const data = createInitialStudyLogData();
  data.journalEntries = upsertJournalEntry(
    data.journalEntries,
    "2026-11-25",
    "Solved 4 recursion problems",
    1_700_000_000_000
  );

  const saved = saveStudyLogData(data, storage);
  assert.equal(saved.ok, true);

  const reloaded = loadStudyLogData(storage);
  assert.equal(reloaded.ok, true);
  if (reloaded.ok) {
    const entry = getJournalEntryByDate(reloaded.data.journalEntries, "2026-11-25");
    assert.equal(entry?.content, "Solved 4 recursion problems");
  }
});
