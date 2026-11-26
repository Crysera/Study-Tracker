"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getJournalEntryByDate = getJournalEntryByDate;
exports.upsertJournalEntry = upsertJournalEntry;
exports.listSavedJournalEntries = listSavedJournalEntries;
function getJournalEntryByDate(entries, dateKey) {
    return entries.find((entry) => entry.date === dateKey) ?? null;
}
/**
 * Inserts, updates, or removes (when blank) a journal entry for `dateKey`.
 * Entries are returned sorted newest-first by local date key.
 */
function upsertJournalEntry(entries, dateKey, content, nowMs = Date.now()) {
    const hasContent = content.trim().length > 0;
    const existingIndex = entries.findIndex((entry) => entry.date === dateKey);
    if (!hasContent) {
        if (existingIndex === -1) {
            return entries;
        }
        return entries.filter((entry) => entry.date !== dateKey);
    }
    const nextEntry = {
        date: dateKey,
        content,
        updatedAt: new Date(nowMs).toISOString(),
    };
    const nextEntries = existingIndex === -1
        ? [...entries, nextEntry]
        : entries.map((entry) => (entry.date === dateKey ? nextEntry : entry));
    return [...nextEntries].sort((a, b) => b.date.localeCompare(a.date));
}
function listSavedJournalEntries(entries) {
    return entries
        .filter((entry) => entry.content.trim().length > 0)
        .sort((a, b) => b.date.localeCompare(a.date));
}
