---
name: studylog-product
description: Project-specific product, architecture, engineering, and Apple-inspired UI standards for StudyLog, an offline-first local study timer and journal. Use whenever planning, implementing, reviewing, testing, or modifying this project.
---

# StudyLog Project Skill

## 1. Purpose and authority

This skill is the project-level source of truth for StudyLog's product scope, architecture, engineering standards, and visual design.

StudyLog is a personal, offline-first study companion for tracking time spent learning from the Padho With Prayatush DSA and Computer Science playlist, which is described as an approximately 100-hour course.

The first release is deliberately small:

1. A reliable study timer.
2. A daily plain-text study journal.
3. A summary of today's time, total tracked time, recent sessions, and progress toward a configurable 100-hour goal (100 hours is the initial default).

The timer measures time the user chooses to track. It does **not** prove that a YouTube video or topic has been completed. Never label tracked hours as course-completion hours.

This skill applies whenever an agent works in this repository. Follow it unless the user explicitly changes a requirement. When a user request conflicts with this skill, explain the conflict briefly and ask for direction rather than silently choosing one.

## 2. Product principles

- Make starting, pausing, finishing, and journaling require as few interactions as practical.
- Prefer a dependable small feature over a broad unfinished feature set.
- Keep the interface calm, focused, and self-explanatory.
- Keep all core functionality available without internet access.
- Preserve the user's study records. Never silently discard or overwrite them.
- Do not add features just because they are technically interesting.
- Do not invent playlist chapters, video titles, completion data, study sessions, journal content, or user statistics.

## 3. Fixed initial technology decisions

Use the following stack for a new project:

- React
- TypeScript with strict type checking
- Vite
- Standard CSS using project-owned styles and CSS custom properties
- Browser `localStorage` for the initial small data set
- React state and hooks for local UI state

Use the versions already declared in the project's package manifest and lockfile. If the project is empty, choose mutually compatible stable versions at setup time and record them in the package manifest and lockfile. Do not upgrade working dependencies without a concrete reason.

### Dependency policy

- Keep dependencies minimal.
- Do not add Redux, Zustand, a backend, a database server, a router, a component library, Tailwind, an animation framework, or a UI kit for the MVP.
- Do not add a dependency when browser APIs, React, TypeScript, or a small local utility can solve the problem cleanly.
- `lucide-react` may be used for a small number of consistent interface icons if an icon package is genuinely needed. Do not use emoji as interface icons.
- Do not load fonts, scripts, images, stylesheets, analytics, or other assets from a CDN or remote host.
- Do not use external APIs or make runtime network requests.
- Do not bundle Apple's proprietary fonts or assets. Use system-font fallbacks.

If a dependency is proposed, state why it is needed, what simpler alternative was considered, and whether it introduces an online or runtime requirement. Wait for user approval before adding non-essential dependencies.

## 4. Architecture

Use a small feature-oriented architecture. Keep boundaries clear without creating abstractions for their own sake.

Recommended structure for a new project:

```text
src/
  app/
    App.tsx
    App.css
  features/
    timer/
      components/
      timer.ts
      timer.types.ts
    journal/
      components/
      journal.types.ts
    progress/
      components/
      progress.ts
  shared/
    components/
    storage/
      storage.ts
      storage.types.ts
    date/
      date.ts
    styles/
      tokens.css
      global.css
  main.tsx
```

Adapt this structure to the existing repository if it already has a sound equivalent. Do not reorganize files merely to match this example.

### Architecture rules

- Keep UI components focused on rendering and user interaction.
- Keep timer calculations and date calculations in small, testable pure functions where practical.
- Keep persistence operations behind a small storage module. Components must not scatter raw `localStorage` calls throughout the app.
- Keep journal, timer, and progress concerns separate. Share only genuinely common types and utilities.
- Prefer React's built-in state, reducer, and context capabilities. Do not introduce global state management for this MVP.
- Avoid giant components, giant utility files, duplicated business logic, and premature abstraction.
- Do not build a backend or server-side API. Vite's development server is only for local development; the production build should be static client-side assets.

## 5. Local data and persistence contract

All user data must remain in the browser's local storage on the user's computer for the MVP.

Use a single namespaced storage key, such as `studylog:data`, containing a JSON envelope with an explicit schema version. Keep storage parsing, validation, serialization, and migrations inside the storage module.

Requirements:

- Define TypeScript types for stored data.
- Validate parsed data at runtime; TypeScript types alone do not validate JSON from storage.
- Handle missing, malformed, or unsupported stored data safely.
- Never silently replace malformed data with an empty data set. Show a clear recoverable error and preserve the original value until the user chooses what to do.
- Add a migration path when the stored schema changes. Do not change the schema casually.
- Save after meaningful state changes and provide visible feedback for journal saving.
- Avoid excessive writes from render cycles. Timer display ticks must not cause unnecessary full-data writes.
- Do not claim that `localStorage` is encrypted, backed up, synced, or safe from browser-profile deletion.
- Data export/import and backup are future features unless the user explicitly brings them into scope.

### Suggested initial domain model

Use equivalent names or refine these types when implementation begins, but preserve the stated behavior.

```ts
type SessionStatus = "running" | "paused" | "completed";

interface StudySegment {
  startedAt: string; // ISO timestamp
  endedAt: string | null; // null only for the currently open segment
}

interface StudySession {
  id: string;
  status: SessionStatus;
  startedAt: string; // ISO timestamp for the first segment
  finishedAt: string | null;
  segments: StudySegment[];
  lastCheckpointAt: string | null;
}

interface JournalEntry {
  date: string; // local calendar date in YYYY-MM-DD format
  content: string;
  updatedAt: string; // ISO timestamp
}

interface StudyLogData {
  schemaVersion: 1;
  goalHours: number; // initially 100
  sessions: StudySession[];
  journalEntries: JournalEntry[];
}
```

A session may contain multiple segments because a user can pause and resume it. Derive tracked duration from completed segments and, while actively running, from the current open segment. Do not store a ticking elapsed counter as the source of truth.

Use ISO timestamps for instants and local `YYYY-MM-DD` keys for journal/calendar dates. Generate local date keys using local date components; do **not** use `toISOString().slice(0, 10)` as a local-date helper because UTC conversion can shift the calendar date.

For sessions that cross local midnight, attribute time to the calendar day on which each part of a segment actually occurred. Do not simply assign the entire session to its start date. Keep this calculation in a testable date/duration utility.

### Timer correctness and recovery

- Calculate elapsed time from timestamps, not by incrementing a counter on each `setInterval` tick. Intervals may refresh the display only.
- Use `Date.now()` timestamps for persisted wall-clock instants. Keep display refresh logic separate from elapsed-time calculation.
- Support exactly one active or paused in-progress session at a time.
- A completed session must have a positive duration. Do not create zero-length completed sessions.
- Pause closes the active segment. Resume creates a new segment. Finish closes the active segment and marks the session complete.
- Persist at state transitions, on `visibilitychange` when the page becomes hidden, and on `pagehide` where possible.
- If the app reloads and finds a session still marked as running, do not automatically count the unknown time spent away. Recover to a safe checkpoint, exclude the uncertain gap, and clearly offer the user a safe action such as resuming from the current time or finishing at the last confirmed checkpoint.
- Never silently count the time while the application was closed or when that duration cannot be verified.
- Explain any unavoidable browser lifecycle limitation honestly. Do not claim perfect crash recovery.

## 6. Date and time rules

- Display dates and times in the user's local timezone.
- Use `Intl.DateTimeFormat` for localized display.
- Keep date-key generation and day-boundary calculations in shared date utilities.
- Test local midnight boundaries and sessions spanning two dates.
- Do not assume UTC is the user's calendar timezone.
- Do not use an interval counter as the authoritative session duration.

## 7. Apple-inspired visual design system

### Design intent

Create a polished desktop-first web application that feels quiet, precise, and approachable, taking inspiration from Apple's Human Interface Guidelines. This is an original web design, **not** a pixel-perfect macOS clone and not an attempt to reproduce Apple's proprietary interface assets.

Design around these principles:

- Clarity: every control and metric should have an obvious meaning.
- Deference: the interface should keep attention on studying, not on decoration.
- Consistency: repeated controls and patterns should behave and look alike.
- Feedback: every important action should have a visible response.
- Accessibility: keyboard navigation, focus visibility, readable contrast, and reduced-motion support are baseline requirements.
- Craft: align edges, spacing, typography, states, and micro-interactions carefully.

### Visual language

- Default to a restrained light appearance for the MVP.
- Use a soft neutral page background, white or near-white surfaces, dark readable text, and one restrained accent color (prefer a calm system-like blue unless the design exploration gives a strong reason to choose another).
- Use subtle 1px borders and soft, low-elevation shadows. Avoid heavy drop shadows, gradients, neon colors, and excessive glass effects.
- Use rounded corners consistently. Keep radii moderate; do not make every element a pill.
- Use generous whitespace and a clear spacing scale defined with CSS custom properties.
- Use a system font stack such as `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`. On Windows, fall back naturally to Segoe UI. Never fetch fonts from the internet.
- Use tabular numerals for timer digits and numeric summaries where supported (`font-variant-numeric: tabular-nums`).
- Prefer concise labels and human-readable empty states.
- Use icons sparingly and consistently. Pair unclear icons with text labels.
- Motion should be subtle, quick, and useful. Respect `prefers-reduced-motion`.

### Avoid

- Excessive cards inside cards.
- Dense dashboards, unnecessary charts, decorative graphs, streak flames, badges, gamification, and progress fireworks.
- Oversized marketing-style hero sections.
- Random gradients, random accent colors, excessive blur, or glassmorphism used only for appearance.
- Inconsistent radii, spacing, typography, button heights, or icon styles.
- Tiny low-contrast text and icon-only controls without accessible names.
- Copying Apple logos, proprietary assets, or exact branded screens.

### Layout guidance

Use a single-page dashboard for the MVP. No router or multi-page navigation is needed.

Recommended information hierarchy:

1. A quiet header with the StudyLog name and minimal context.
2. A compact 100-hour goal summary with progress and remaining time.
3. A prominent timer panel; the timer is the primary visual focus.
4. A daily journal area that is immediately accessible without navigating away.
5. Today's tracked time, total tracked time, and a short recent-session list.

On desktop, use a balanced two-column layout where the timer and journal receive the most space. On narrower screens, stack sections in a logical order. Use a centered content container with a sensible maximum width; avoid stretching writing fields across very wide screens.

The timer must remain visually dominant. Summary metrics are secondary. Do not add sidebar navigation unless a real future requirement makes it necessary.

### Interaction states

Design and implement clear states for:

- No session started.
- Timer running.
- Timer paused.
- Session completed.
- Recovery after reload or interrupted browser lifecycle.
- Empty journal.
- Journal has unsaved or saving changes.
- Saved journal.
- Storage read/write error.
- Empty recent-session history.

Every button must have hover, active, keyboard-focus, and disabled states where applicable. Use semantic buttons and labels, not clickable `div` elements.

## 8. Accessibility and usability

- Use semantic HTML landmarks and headings in a logical order.
- Ensure all functionality works with a keyboard.
- Show a clearly visible `:focus-visible` treatment.
- Use appropriate labels for form controls and accessible names for icon buttons.
- Maintain readable contrast; do not communicate status through color alone.
- Keep touch/click targets comfortably sized.
- Avoid flashing or distracting animation.
- Respect reduced-motion preferences.
- Announce important timer state changes and save/error feedback appropriately without announcing every second of the timer.

## 9. MVP boundaries

Do not implement these unless the user explicitly approves a later phase:

- YouTube API integration or playlist scraping.
- Video or chapter completion tracking.
- Topic checklists or curriculum management.
- Pomodoro or break scheduling.
- Reminders, notifications, or alarms.
- Authentication, profiles, accounts, cloud sync, or a backend.
- Social features, leaderboards, badges, streak gamification, or AI summaries.
- Complex analytics or charts.
- Backup/export/import UI.

Keep the initial goal at 100 hours, but model it as a setting in stored data so it can be made configurable later without redesigning the data model.

## 10. Anti-hallucination and repository discipline

Before making changes:

1. Inspect the repository, existing files, package manifest, lockfile, and current scripts.
2. Identify what already exists. Do not assume the workspace is empty.
3. Read relevant source files before editing them.
4. Check actual installed package versions and available APIs before using them.
5. If an important technical fact is uncertain or version-dependent, verify it against the relevant official documentation. Do not invent APIs, package options, file paths, or CLI commands.

During implementation:

- Treat the actual repository and lockfile as evidence; do not invent files or pretend a command succeeded.
- Do not replace the package manager or lockfile without asking.
- Do not overwrite unrelated user work.
- Keep changes limited to the approved phase.
- Do not add mock statistics that could be mistaken for real user data.
- Do not claim a test, build, or manual verification passed unless you actually ran it and observed the result.
- If a command fails, report the relevant error and fix it or state what remains blocked.
- If requirements are ambiguous, present the smallest concrete interpretation and flag it before making a consequential decision.
- Prefer official documentation and primary sources for technical verification.

## 11. Incremental execution protocol

Development is approval-driven. Never implement the whole project in one pass.

### Phase 0 — Inspect and plan

Do not write application code or create application source files in this phase.

- Inspect the workspace.
- Confirm the stack and existing project state.
- Present a concise architecture proposal aligned with this skill.
- Present the proposed dashboard hierarchy and design tokens.
- Present the proposed data model and timer recovery behavior.
- Identify risks, assumptions, and the minimal test strategy.
- Stop and wait for explicit user approval.

### Phase 1 — Foundation and visual shell

- Initialize or adapt the React + TypeScript + Vite project.
- Establish the approved folder structure and CSS tokens.
- Build the static dashboard shell with honest empty states and no fabricated data.
- Confirm it runs locally and the production build succeeds.
- Stop and report changes, tests, and limitations. Wait for approval.

### Phase 2 — Timer

- Implement the timer state model and timestamp-based calculations.
- Implement start, pause, resume, finish, persistence, checkpointing, and safe recovery.
- Test state transitions, refresh/recovery behavior, and date boundaries.
- Stop and report results. Wait for approval.

### Phase 3 — Journal

- Implement daily plain-text entries, editing, local-date association, persistence, and save feedback.
- Test create, edit, reload, and empty/error states.
- Stop and report results. Wait for approval.

### Phase 4 — Progress integration and polish

- Calculate today's tracked time, lifetime tracked time, 100-hour progress, and recent sessions from stored records.
- Validate calculations against test cases; do not hardcode totals.
- Check responsive behavior, keyboard use, focus, contrast, and error states.
- Run available tests and production build.
- Stop and report results. Wait for approval before future enhancements.

### Required phase report

At the end of each phase, report:

1. What changed.
2. Files created or modified.
3. Important design/technical decisions.
4. Commands and tests actually run, with results.
5. Known limitations or unresolved risks.
6. The next proposed phase — without starting it.

## 12. Definition of done for the MVP

The MVP is not complete until:

- The app runs locally and its built assets do not require internet access.
- Timer start, pause, resume, finish, refresh recovery, and persistence work as specified.
- Timer totals are derived from timestamps/segments and remain correct across pauses and local midnight.
- Daily journal entries can be created, edited, and retrieved after refresh.
- Today's time, total time, recent sessions, and 100-hour progress are derived from real stored records.
- Empty states and storage errors are handled without fabricating or destroying data.
- The interface follows the Apple-inspired design principles in this skill and remains usable on smaller screens and with a keyboard.
- The production build succeeds and the implemented behavior has been tested.

When in doubt, choose the simpler implementation that preserves user data, works offline, and stays within the approved phase.
