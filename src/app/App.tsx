import { useCallback, useEffect, useRef, useState } from "react";
import { TimerPanel, type StudyMode } from "../features/timer/components/TimerPanel";
import {
  CHECKPOINT_INTERVAL_MS,
  checkpointSession,
  findInProgressSession,
  finishSession,
  getSafeRecoveryCheckpointMs,
  getSessionDurationMs,
  pauseSession,
  recoverSessionFinishAtCheckpoint,
  recoverSessionResumeFromNow,
  removeSessionById,
  resetSessionsForLocalDate,
  resumeSession,
  startNewSession,
  updateSessionMetadata,
  upsertSession,
  canSwitchStudyMode,
  handleYouTubePlaybackStateChange,
} from "../features/timer/timer";
import {
  JournalPanel,
  type JournalSaveState,
} from "../features/journal/components/JournalPanel";
import {
  getJournalEntryByDate,
  listSavedJournalEntries,
  upsertJournalEntry,
} from "../features/journal/journal";
import { ProgressSummary } from "../features/progress/components/ProgressSummary";
import {
  calculateGoalProgress,
  calculateTodayStudyMs,
  calculateTotalStudyMs,
  calculateTrackedMsForDate,
  getRecentCompletedSessions,
} from "../features/progress/progress";
import {
  formatDisplayDate,
  formatDurationSummary,
  toLocalDateKey,
} from "../shared/date/date";
import {
  clearStudyLogData,
  createInitialStudyLogData,
  loadStudyLogData,
  saveStudyLogData,
} from "../shared/storage/storage";
import type { StudyLogData } from "../shared/storage/storage.types";
import type { YouTubePlayerSignal } from "../features/youtube/youtube.types";
import { parseYouTubeUrl } from "../features/youtube/youtubeUrl";
import "./App.css";

interface InitialState {
  data: StudyLogData;
  storageLoadError: string | null;
  needsRecovery: boolean;
}

function getInitialAppState(): InitialState {
  const result = loadStudyLogData();
  if (!result.ok) {
    return {
      data: createInitialStudyLogData(),
      storageLoadError: result.error,
      needsRecovery: false,
    };
  }

  const inProgress = findInProgressSession(result.data.sessions);
  return {
    data: result.data,
    storageLoadError: null,
    needsRecovery: inProgress?.status === "running",
  };
}

export function App() {
  const [initialState] = useState<InitialState>(getInitialAppState);
  const [data, setData] = useState<StudyLogData>(initialState.data);
  const [storageError, setStorageError] = useState<string | null>(
    initialState.storageLoadError
  );
  const [storageBlocked, setStorageBlocked] = useState<boolean>(
    initialState.storageLoadError !== null
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [needsRecovery, setNeedsRecovery] = useState<boolean>(
    initialState.needsRecovery
  );
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    toLocalDateKey(new Date())
  );
  const [resetDateKey, setResetDateKey] = useState<string>(() =>
    toLocalDateKey(new Date())
  );

  // ── Mode selector ───────────────────────────────────────────────
  const initialActiveSession = findInProgressSession(initialState.data.sessions);
  const [studyMode, setStudyMode] = useState<StudyMode>(() => {
    if (initialActiveSession?.source === "youtube") return "youtube";
    return "manual";
  });

  // ── Manual mode ─────────────────────────────────────────────────
  const [manualActivityDraft, setManualActivityDraft] = useState<string>(() =>
    initialActiveSession?.source === "manual"
      ? initialActiveSession.activity ?? ""
      : ""
  );

  // ── YouTube mode ─────────────────────────────────────────────────
  const [youtubeUrlInput, setYoutubeUrlInput] = useState<string>("");
  const [youtubeUrlError, setYoutubeUrlError] = useState<string | null>(null);
  const [youtubeVideoId, setYoutubeVideoId] = useState<string | null>(
    () => initialActiveSession?.videoId ?? null
  );
  const [youtubeVideoTitle, setYoutubeVideoTitle] = useState<string>(
    () => initialActiveSession?.videoTitle ?? ""
  );
  const [youtubePlayerError, setYoutubePlayerError] = useState<string | null>(null);

  const initialEntry = getJournalEntryByDate(
    initialState.data.journalEntries,
    selectedDateKey
  );
  const [journalDraft, setJournalDraft] = useState<string>(
    initialEntry?.content ?? ""
  );
  const [journalSaveState, setJournalSaveState] = useState<JournalSaveState>(
    initialEntry ? "saved" : "idle"
  );

  const dataRef = useRef(data);
  dataRef.current = data;
  const needsRecoveryRef = useRef(needsRecovery);
  needsRecoveryRef.current = needsRecovery;
  const storageBlockedRef = useRef(storageBlocked);
  storageBlockedRef.current = storageBlocked;
  const selectedDateKeyRef = useRef(selectedDateKey);
  selectedDateKeyRef.current = selectedDateKey;
  const journalDraftRef = useRef(journalDraft);
  journalDraftRef.current = journalDraft;
  const journalDirtyRef = useRef(false);
  const journalDebounceRef = useRef<number | null>(null);

  const activeSession = findInProgressSession(data.sessions);
  const isActivelyTicking =
    activeSession?.status === "running" && !needsRecovery;

  const persistData = useCallback((nextData: StudyLogData): boolean => {
    if (storageBlockedRef.current) {
      return false;
    }
    const saveResult = saveStudyLogData(nextData);
    if (!saveResult.ok) {
      setStorageError(saveResult.error);
      return false;
    }
    setStorageError(null);
    return true;
  }, []);

  const commitData = useCallback(
    (updater: (prev: StudyLogData) => StudyLogData): boolean => {
      const next = updater(dataRef.current);
      dataRef.current = next;
      setData(next);
      return persistData(next);
    },
    [persistData]
  );

  const flushJournalDraft = useCallback(() => {
    if (journalDebounceRef.current !== null) {
      window.clearTimeout(journalDebounceRef.current);
      journalDebounceRef.current = null;
    }
    if (!journalDirtyRef.current || storageBlockedRef.current) {
      return;
    }
    const targetDate = selectedDateKeyRef.current;
    const draft = journalDraftRef.current;
    const ok = commitData((prev) => ({
      ...prev,
      journalEntries: upsertJournalEntry(
        prev.journalEntries,
        targetDate,
        draft,
        Date.now()
      ),
    }));
    if (ok) {
      journalDirtyRef.current = false;
      setJournalSaveState(draft.trim().length > 0 ? "saved" : "idle");
    } else {
      setJournalSaveState("error");
    }
  }, [commitData]);

  // Cleanup pending journal debounce timer on unmount
  useEffect(() => {
    return () => {
      if (journalDebounceRef.current !== null) {
        window.clearTimeout(journalDebounceRef.current);
      }
    };
  }, []);

  // Keep clock fresh across midnight even when timer is idle
  useEffect(() => {
    if (isActivelyTicking) {
      return;
    }
    const idleClock = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => {
      window.clearInterval(idleClock);
    };
  }, [isActivelyTicking]);

  // Display refresh & periodic safe checkpointing while a session is running
  useEffect(() => {
    if (!isActivelyTicking) {
      return;
    }

    const displayTimer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);

    const checkpointTimer = window.setInterval(() => {
      const current = dataRef.current;
      const running = findInProgressSession(current.sessions);
      if (!running || running.status !== "running" || needsRecoveryRef.current) {
        return;
      }
      const updated = checkpointSession(running, Date.now());
      const nextData: StudyLogData = {
        ...current,
        sessions: upsertSession(current.sessions, updated),
      };
      dataRef.current = nextData;
      setData(nextData);
      persistData(nextData);
    }, CHECKPOINT_INTERVAL_MS);

    return () => {
      window.clearInterval(displayTimer);
      window.clearInterval(checkpointTimer);
    };
  }, [isActivelyTicking, persistData]);

  // Flush timer checkpoint and unsaved journal text when tab hides or unloads
  useEffect(() => {
    const flushOnBackground = () => {
      if (storageBlockedRef.current) {
        return;
      }

      if (journalDebounceRef.current !== null) {
        window.clearTimeout(journalDebounceRef.current);
        journalDebounceRef.current = null;
      }

      let nextData = dataRef.current;
      let changed = false;

      if (!needsRecoveryRef.current) {
        const running = findInProgressSession(nextData.sessions);
        if (running && running.status === "running") {
          const updated = checkpointSession(running, Date.now());
          nextData = {
            ...nextData,
            sessions: upsertSession(nextData.sessions, updated),
          };
          changed = true;
        }
      }

      if (journalDirtyRef.current) {
        const targetDate = selectedDateKeyRef.current;
        const draft = journalDraftRef.current;
        nextData = {
          ...nextData,
          journalEntries: upsertJournalEntry(
            nextData.journalEntries,
            targetDate,
            draft,
            Date.now()
          ),
        };
        journalDirtyRef.current = false;
        setJournalSaveState(draft.trim().length > 0 ? "saved" : "idle");
        changed = true;
      }

      if (changed) {
        dataRef.current = nextData;
        setData(nextData);
        saveStudyLogData(nextData);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushOnBackground();
      } else {
        setNowMs(Date.now());
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", flushOnBackground);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", flushOnBackground);
    };
  }, []);

  const handleCommitManualActivity = () => {
    if (storageBlocked || !activeSession || activeSession.source !== "manual") {
      return;
    }
    const updated = updateSessionMetadata(activeSession, {
      activity: manualActivityDraft,
    });
    if (updated.activity === activeSession.activity) {
      return;
    }
    commitData((prev) => ({
      ...prev,
      sessions: upsertSession(prev.sessions, updated),
    }));
  };

  // ── Mode switch ─────────────────────────────────────────────────
  const handleModeSwitch = (mode: StudyMode) => {
    if (!canSwitchStudyMode(data.sessions)) return;
    setStudyMode(mode);
    setFeedbackMessage(null);
    setYoutubeUrlError(null);
    setYoutubePlayerError(null);
  };

  // ── YouTube: load video ─────────────────────────────────────────
  const handleLoadYoutubeVideo = () => {
    const parsed = parseYouTubeUrl(youtubeUrlInput.trim());
    if (!parsed.ok) {
      setYoutubeUrlError(parsed.error ?? "Invalid YouTube URL.");
      return;
    }
    setYoutubeUrlError(null);
    setYoutubePlayerError(null);

    // If same video — no-op; different video — the existing session will be
    // finalized by the YouTube state machine on the next PLAYING signal
    if (parsed.value.videoId !== youtubeVideoId) {
      setYoutubeVideoTitle("");
    }
    setYoutubeVideoId(parsed.value.videoId);
  };

  // ── YouTube: playback signal ────────────────────────────────────
  const handleYoutubeSignal = (
    signal: YouTubePlayerSignal,
    videoTitle?: string
  ) => {
    if (storageBlocked || needsRecovery) return;
    const now = Date.now();
    setNowMs(now);
    const resolvedTitle = videoTitle ?? youtubeVideoTitle;
    if (videoTitle) {
      setYoutubeVideoTitle(videoTitle);
    }
    const videoId = youtubeVideoId ?? "";
    const result = handleYouTubePlaybackStateChange(
      dataRef.current.sessions,
      { videoId, videoTitle: resolvedTitle, videoUrl: youtubeUrlInput.trim() },
      signal,
      now
    );
    commitData((prev) => ({ ...prev, sessions: result.sessions }));
  };

  // ── Manual: start ───────────────────────────────────────────────
  const handleStart = () => {
    if (storageBlocked || activeSession) {
      return;
    }
    const now = Date.now();
    setNowMs(now);
    setFeedbackMessage(null);
    const created = startNewSession(now, {
      source: "manual",
      activity: manualActivityDraft,
    });
    commitData((prev) => ({
      ...prev,
      sessions: upsertSession(prev.sessions, created),
    }));
  };

  const handlePause = () => {
    if (storageBlocked || !activeSession || needsRecovery) {
      return;
    }
    const now = Date.now();
    setNowMs(now);
    setFeedbackMessage(null);
    const baseSession =
      activeSession.source === "manual"
        ? updateSessionMetadata(activeSession, { activity: manualActivityDraft })
        : activeSession;
    const paused = pauseSession(baseSession, now);
    commitData((prev) => ({
      ...prev,
      sessions: upsertSession(prev.sessions, paused),
    }));
  };

  const handleResume = () => {
    if (storageBlocked || !activeSession || needsRecovery) {
      return;
    }
    const now = Date.now();
    setNowMs(now);
    setFeedbackMessage(null);
    const baseSession =
      activeSession.source === "manual"
        ? updateSessionMetadata(activeSession, { activity: manualActivityDraft })
        : activeSession;
    const resumed = resumeSession(baseSession, now);
    commitData((prev) => ({
      ...prev,
      sessions: upsertSession(prev.sessions, resumed),
    }));
  };

  const handleFinish = () => {
    if (storageBlocked || !activeSession || needsRecovery) {
      return;
    }
    const now = Date.now();
    setNowMs(now);
    const baseSession =
      activeSession.source === "manual"
        ? updateSessionMetadata(activeSession, { activity: manualActivityDraft })
        : activeSession;
    const outcome = finishSession(baseSession, now);
    commitData((prev) => ({
      ...prev,
      sessions: upsertSession(prev.sessions, outcome.session),
    }));

    if (outcome.status === "too_short") {
      setFeedbackMessage(
        "Sessions under 1 second are not saved. Resume studying or discard this session."
      );
    } else {
      if (outcome.session.source === "manual") {
        setManualActivityDraft("");
      }
      const savedDuration = formatDurationSummary(
        getSessionDurationMs(outcome.session, now)
      );
      setFeedbackMessage(`Session saved (${savedDuration}).`);
    }
  };

  const handleDiscard = () => {
    if (storageBlocked || !activeSession) {
      return;
    }
    setNeedsRecovery(false);
    if (activeSession.source === "manual") {
      setManualActivityDraft("");
    }
    setFeedbackMessage("Active session discarded.");
    commitData((prev) => ({
      ...prev,
      sessions: removeSessionById(prev.sessions, activeSession.id),
    }));
  };

  const handleRecoverResume = () => {
    if (storageBlocked || !activeSession) {
      return;
    }
    const now = Date.now();
    setNowMs(now);
    setNeedsRecovery(false);
    setFeedbackMessage("Resumed session from current time.");
    const recovered = recoverSessionResumeFromNow(activeSession, now);
    commitData((prev) => ({
      ...prev,
      sessions: upsertSession(prev.sessions, recovered),
    }));
  };

  const handleRecoverFinishAtCheckpoint = () => {
    if (storageBlocked || !activeSession) {
      return;
    }
    const outcome = recoverSessionFinishAtCheckpoint(activeSession);
    setNeedsRecovery(false);
    commitData((prev) => ({
      ...prev,
      sessions: upsertSession(prev.sessions, outcome.session),
    }));

    if (outcome.status === "too_short") {
      setFeedbackMessage(
        "Tracked time before closing was under 1 second. Resume studying or discard this session."
      );
    } else {
      const savedDuration = formatDurationSummary(
        getSessionDurationMs(outcome.session)
      );
      setFeedbackMessage(`Recovered session saved (${savedDuration}).`);
    }
  };

  const handleResetCorruptedStorage = () => {
    const clearResult = clearStudyLogData();
    if (!clearResult.ok) {
      setStorageError(clearResult.error);
      return;
    }
    const fresh = createInitialStudyLogData();
    dataRef.current = fresh;
    setData(fresh);
    setStorageBlocked(false);
    setStorageError(null);
    setConfirmReset(false);
    setNeedsRecovery(false);
    setFeedbackMessage("Local storage reset cleanly.");
    journalDirtyRef.current = false;
    setJournalDraft("");
    journalDraftRef.current = "";
    setJournalSaveState("idle");
  };

  const handleJournalChange = (nextContent: string) => {
    if (storageBlocked) {
      return;
    }
    setJournalDraft(nextContent);
    journalDraftRef.current = nextContent;
    journalDirtyRef.current = true;
    setJournalSaveState("saving");

    if (journalDebounceRef.current !== null) {
      window.clearTimeout(journalDebounceRef.current);
    }
    journalDebounceRef.current = window.setTimeout(() => {
      flushJournalDraft();
    }, 450);
  };

  const handleSelectJournalDate = (nextDateKey: string) => {
    flushJournalDraft();
    setSelectedDateKey(nextDateKey);
    selectedDateKeyRef.current = nextDateKey;
    const existing = getJournalEntryByDate(
      dataRef.current.journalEntries,
      nextDateKey
    );
    const nextDraft = existing?.content ?? "";
    setJournalDraft(nextDraft);
    journalDraftRef.current = nextDraft;
    journalDirtyRef.current = false;
    setJournalSaveState(existing ? "saved" : "idle");
  };

  const handleRemoveCompletedSession = (sessionId: string) => {
    if (storageBlocked) {
      return;
    }
    commitData((prev) => ({
      ...prev,
      sessions: removeSessionById(prev.sessions, sessionId),
    }));
    setFeedbackMessage("Study session removed.");
  };

  const handleResetDayTimer = (dateKey: string) => {
    if (storageBlocked) {
      return;
    }
    const now = Date.now();
    setNowMs(now);
    const nextSessions = resetSessionsForLocalDate(
      dataRef.current.sessions,
      dateKey,
      now
    );
    const nextInProgress = findInProgressSession(nextSessions);
    if (!nextInProgress) {
      setNeedsRecovery(false);
      setManualActivityDraft("");
    }
    commitData((prev) => ({
      ...prev,
      sessions: nextSessions,
    }));
    setFeedbackMessage(
      dateKey === toLocalDateKey(new Date(now))
        ? "Today's study timer progress reset."
        : `Study timer progress reset for ${dateKey}.`
    );
  };

  const handleResetAllTimers = () => {
    if (storageBlocked) {
      return;
    }
    setNeedsRecovery(false);
    setManualActivityDraft("");
    commitData((prev) => ({
      ...prev,
      sessions: [],
    }));
    setFeedbackMessage("All study timer sessions cleared.");
  };

  const handleClearSelectedJournalDay = () => {
    if (storageBlocked) {
      return;
    }
    if (journalDebounceRef.current !== null) {
      window.clearTimeout(journalDebounceRef.current);
      journalDebounceRef.current = null;
    }
    const targetDate = selectedDateKeyRef.current;
    journalDirtyRef.current = false;
    setJournalDraft("");
    journalDraftRef.current = "";
    setJournalSaveState("idle");
    commitData((prev) => ({
      ...prev,
      journalEntries: upsertJournalEntry(prev.journalEntries, targetDate, ""),
    }));
  };

  const handleClearAllJournals = () => {
    if (storageBlocked) {
      return;
    }
    if (journalDebounceRef.current !== null) {
      window.clearTimeout(journalDebounceRef.current);
      journalDebounceRef.current = null;
    }
    journalDirtyRef.current = false;
    setJournalDraft("");
    journalDraftRef.current = "";
    setJournalSaveState("idle");
    commitData((prev) => ({
      ...prev,
      journalEntries: [],
    }));
  };

  const handleResetAllData = () => {
    if (storageBlocked) {
      return;
    }
    if (journalDebounceRef.current !== null) {
      window.clearTimeout(journalDebounceRef.current);
      journalDebounceRef.current = null;
    }
    setNeedsRecovery(false);
    setManualActivityDraft("");
    journalDirtyRef.current = false;
    setJournalDraft("");
    journalDraftRef.current = "";
    setJournalSaveState("idle");
    commitData((prev) => ({
      ...createInitialStudyLogData(),
      goalHours: prev.goalHours,
    }));
    setFeedbackMessage("All study sessions and journal entries reset.");
  };

  const recoveryCheckpointMs =
    needsRecovery && activeSession
      ? getSafeRecoveryCheckpointMs(activeSession)
      : null;

  const timerElapsedMs = (() => {
    if (!activeSession) {
      return 0;
    }
    if (needsRecovery && recoveryCheckpointMs !== null) {
      return getSessionDurationMs(
        {
          ...activeSession,
          status: "paused",
          segments: activeSession.segments.map((seg) =>
            seg.endedAt === null
              ? {
                  ...seg,
                  endedAt: new Date(recoveryCheckpointMs).toISOString(),
                }
              : seg
          ),
        },
        recoveryCheckpointMs
      );
    }
    return getSessionDurationMs(activeSession, nowMs);
  })();

  const excludedId = needsRecovery && activeSession ? activeSession.id : undefined;
  const todayMs =
    calculateTodayStudyMs(data.sessions, nowMs, excludedId) +
    (needsRecovery ? timerElapsedMs : 0);
  const totalMs =
    calculateTotalStudyMs(data.sessions, nowMs, excludedId) +
    (needsRecovery ? timerElapsedMs : 0);

  const today = new Date(nowMs);
  const todayLabel = formatDisplayDate(today);
  const todayKey = toLocalDateKey(today);
  const goalProgress = calculateGoalProgress(totalMs, data.goalHours);
  const completedSessions = getRecentCompletedSessions(data.sessions);
  const resetDateTrackedMs =
    calculateTrackedMsForDate(data.sessions, resetDateKey, nowMs, excludedId) +
    (needsRecovery && resetDateKey === todayKey ? timerElapsedMs : 0);
  const savedJournalEntries = listSavedJournalEntries(data.journalEntries);
  const selectedSavedEntry = getJournalEntryByDate(
    data.journalEntries,
    selectedDateKey
  );

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header__inner">
          <div>
            <h1 className="app-header__title">StudyLog</h1>
            <p className="app-header__subtitle">
              DSA &amp; CS Study Tracker
            </p>
          </div>
          <p className="app-header__date">{todayLabel}</p>
        </div>
      </header>

      <main className="app-main">
        {storageError && (
          <div className="storage-banner" role="alert">
            <div className="storage-banner__text">
              <strong>Storage notice:</strong> {storageError}
            </div>
            {storageBlocked && (
              <div className="storage-banner__actions">
                {!confirmReset ? (
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => setConfirmReset(true)}
                  >
                    Reset local data
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn--danger"
                      onClick={handleResetCorruptedStorage}
                    >
                      Confirm reset
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={() => setConfirmReset(false)}
                    >
                      Cancel
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        <div className="dashboard-grid">
          <div className="dashboard-grid__primary">
            <TimerPanel
              activeSession={activeSession}
              elapsedMs={timerElapsedMs}
              needsRecovery={needsRecovery}
              recoveryCheckpointMs={recoveryCheckpointMs}
              storageBlocked={storageBlocked}
              feedbackMessage={feedbackMessage}
              studyMode={studyMode}
              onModeSwitch={handleModeSwitch}
              manualActivity={manualActivityDraft}
              onChangeManualActivity={setManualActivityDraft}
              onCommitManualActivity={handleCommitManualActivity}
              youtubeVideoId={youtubeVideoId}
              youtubeUrlInput={youtubeUrlInput}
              youtubeUrlError={youtubeUrlError}
              youtubeVideoTitle={youtubeVideoTitle}
              youtubePlayerError={youtubePlayerError}
              onChangeYoutubeUrl={setYoutubeUrlInput}
              onLoadYoutubeVideo={handleLoadYoutubeVideo}
              onYoutubeSignal={handleYoutubeSignal}
              onYoutubeVideoTitleResolved={setYoutubeVideoTitle}
              onYoutubePlayerError={setYoutubePlayerError}
              onStart={handleStart}
              onPause={handlePause}
              onResume={handleResume}
              onFinish={handleFinish}
              onDiscard={handleDiscard}
              onRecoverResume={handleRecoverResume}
              onRecoverFinishAtCheckpoint={handleRecoverFinishAtCheckpoint}
            />
            <ProgressSummary
              todayLabel={formatDurationSummary(todayMs)}
              totalLabel={formatDurationSummary(totalMs)}
              goalHours={data.goalHours}
              percentComplete={goalProgress.percentComplete}
              remainingLabel={formatDurationSummary(goalProgress.remainingMs)}
              goalReached={goalProgress.goalReached}
              completedSessions={completedSessions}
              todayKey={todayKey}
              resetDateKey={resetDateKey}
              resetDateTrackedMs={resetDateTrackedMs}
              selectedJournalDateKey={selectedDateKey}
              hasSelectedJournalEntry={
                Boolean(selectedSavedEntry) || journalDraft.trim().length > 0
              }
              hasAnySessions={data.sessions.length > 0}
              hasAnyJournalEntries={
                savedJournalEntries.length > 0 || journalDraft.trim().length > 0
              }
              storageBlocked={storageBlocked}
              onChangeResetDate={setResetDateKey}
              onRemoveSession={handleRemoveCompletedSession}
              onResetDayTimer={handleResetDayTimer}
              onResetAllTimers={handleResetAllTimers}
              onClearSelectedJournalDay={handleClearSelectedJournalDay}
              onClearAllJournals={handleClearAllJournals}
              onResetAllData={handleResetAllData}
            />
          </div>

          <div className="dashboard-grid__secondary">
            <JournalPanel
              selectedDateKey={selectedDateKey}
              todayKey={todayKey}
              content={journalDraft}
              saveState={journalSaveState}
              lastSavedAt={selectedSavedEntry?.updatedAt ?? null}
              savedEntries={savedJournalEntries}
              storageBlocked={storageBlocked}
              onChangeContent={handleJournalChange}
              onFlushSave={flushJournalDraft}
              onSelectDate={handleSelectJournalDate}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
