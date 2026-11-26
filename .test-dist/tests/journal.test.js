"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const journal_1 = require("../src/features/journal/journal");
const date_1 = require("../src/shared/date/date");
const storage_1 = require("../src/shared/storage/storage");
function createMemoryStorage() {
    const store = new Map();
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
(0, node_test_1.default)("upsertJournalEntry creates, updates, sorts newest-first, and removes blank entries", () => {
    const t0 = 1_700_000_000_000;
    let entries = (0, journal_1.upsertJournalEntry)([], "2026-11-24", "Arrays & binary search", t0);
    strict_1.default.equal(entries.length, 1);
    strict_1.default.equal((0, journal_1.getJournalEntryByDate)(entries, "2026-11-24")?.content, "Arrays & binary search");
    // Add newer day -> sorted newest-first
    entries = (0, journal_1.upsertJournalEntry)(entries, "2026-11-25", "Sliding window", t0 + 5_000);
    strict_1.default.deepEqual(entries.map((entry) => entry.date), ["2026-11-25", "2026-11-24"]);
    // Edit existing entry without duplicating
    entries = (0, journal_1.upsertJournalEntry)(entries, "2026-11-24", "Arrays, binary search, two pointers", t0 + 10_000);
    strict_1.default.equal(entries.length, 2);
    strict_1.default.equal((0, journal_1.getJournalEntryByDate)(entries, "2026-11-24")?.content, "Arrays, binary search, two pointers");
    // Clearing an entry removes it cleanly
    entries = (0, journal_1.upsertJournalEntry)(entries, "2026-11-24", "   ", t0 + 15_000);
    strict_1.default.equal(entries.length, 1);
    strict_1.default.equal((0, journal_1.getJournalEntryByDate)(entries, "2026-11-24"), null);
    strict_1.default.equal((0, journal_1.listSavedJournalEntries)(entries).length, 1);
});
(0, node_test_1.default)("local date key parsing and shifting handle month and year boundaries", () => {
    strict_1.default.equal((0, date_1.shiftLocalDateKey)("2026-03-01", -1), "2026-02-28");
    strict_1.default.equal((0, date_1.shiftLocalDateKey)("2024-03-01", -1), "2024-02-29");
    strict_1.default.equal((0, date_1.shiftLocalDateKey)("2026-12-31", 1), "2027-01-01");
    strict_1.default.equal((0, date_1.parseLocalDateKey)("2026-02-30"), null);
    strict_1.default.ok((0, date_1.formatDateKeyLabel)("2026-11-25").includes("2026"));
});
(0, node_test_1.default)("journal entries persist across storage reload independently of sessions", () => {
    const storage = createMemoryStorage();
    const data = (0, storage_1.createInitialStudyLogData)();
    data.journalEntries = (0, journal_1.upsertJournalEntry)(data.journalEntries, "2026-11-25", "Solved 4 recursion problems", 1_700_000_000_000);
    const saved = (0, storage_1.saveStudyLogData)(data, storage);
    strict_1.default.equal(saved.ok, true);
    const reloaded = (0, storage_1.loadStudyLogData)(storage);
    strict_1.default.equal(reloaded.ok, true);
    if (reloaded.ok) {
        const entry = (0, journal_1.getJournalEntryByDate)(reloaded.data.journalEntries, "2026-11-25");
        strict_1.default.equal(entry?.content, "Solved 4 recursion problems");
    }
});
