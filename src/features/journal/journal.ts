import type { JournalEntry } from "./journal.types";

export function getJournalEntryByDate(
  entries: JournalEntry[],
  dateKey: string
): JournalEntry | null {
  return entries.find((entry) => entry.date === dateKey) ?? null;
}

/**
 * Inserts, updates, or removes (when blank) a journal entry for `dateKey`.
 * Entries are returned sorted newest-first by local date key.
 */
export function upsertJournalEntry(
  entries: JournalEntry[],
  dateKey: string,
  content: string,
  nowMs: number = Date.now()
): JournalEntry[] {
  const hasContent = content.trim().length > 0;
  const existingIndex = entries.findIndex((entry) => entry.date === dateKey);

  if (!hasContent) {
    if (existingIndex === -1) {
      return entries;
    }
    return entries.filter((entry) => entry.date !== dateKey);
  }

  const nextEntry: JournalEntry = {
    date: dateKey,
    content,
    updatedAt: new Date(nowMs).toISOString(),
  };

  const nextEntries =
    existingIndex === -1
      ? [...entries, nextEntry]
      : entries.map((entry) => (entry.date === dateKey ? nextEntry : entry));

  return [...nextEntries].sort((a, b) => b.date.localeCompare(a.date));
}

export function listSavedJournalEntries(
  entries: JournalEntry[]
): JournalEntry[] {
  return entries
    .filter((entry) => entry.content.trim().length > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
}
