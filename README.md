# StudyLog

### Your learning journey, measured one session at a time.

A minimal, local-first study tracking application designed to help you stay consistent, measure your learning progress, and make every study session count.

<p align="center">
  <strong>Study smarter. Stay consistent. Track your progress.</strong>
</p>

---

## Overview

StudyLog is a personal study companion built to make learning measurable, organized and consistent.

Whether you're watching programming lectures, solving DSA problems, practising algorithms or revising Computer Science concepts, StudyLog helps you track your learning journey without the complexity of traditional productivity applications.

Originally envisioned around a **100-hour DSA and Computer Science learning goal**, StudyLog aims to provide a simple environment for tracking study time, documenting daily learning and understanding long-term progress.

> Spend less time managing productivity and more time actually learning.

---

## Dashboard Preview

<p align="center">
  <img src="./docs/screenshot/manual_mode.png" alt="StudyLog Manual Study Mode" width="95%" />
</p>

<p align="center">
  <em>Manual study timer, progress tracking, and daily study journal.</em>
</p>

<p align="center">
  <img src="./docs/screenshot/youtube_mode.png" alt="StudyLog YouTube Study Mode" width="95%" />
</p>

<p align="center">
  <em>YouTube study mode for tracking video-based sessions.</em>
</p>

---
---

## Core Features

### ⏱️ Unified Study Timer

One centralized timer with two study modes.

**YouTube Study Mode**
- Load YouTube videos directly inside StudyLog.
- Automatically track confirmed video playback time.
- Pause tracking when playback pauses or buffers.
- Associate study sessions with individual videos.
- Maintain video-wise study history.

**Manual Study Mode**
- Track independent study sessions.
- Start, pause, resume and finish sessions.
- Optionally describe your current learning activity.
- Track coding practice, revision, reading and problem-solving.

Both modes contribute to the same overall study statistics.

### 📔 Daily Study Journal

A dedicated space to document your daily learning experience.

- Write daily study reflections.
- Record concepts you understood.
- Document difficulties and challenges.
- Identify topics requiring revision.
- Revisit previous journal entries.

### 📊 Study Progress

Understand how much progress you're making towards your learning goals.

- Today's study time.
- Total accumulated study time.
- YouTube versus manual study breakdown.
- Progress towards the 100-hour goal.
- Remaining study time.
- Recent study sessions.

### 💾 Local-First Data Management

Your learning records should remain under your control.

- Local data persistence.
- No mandatory account registration.
- No mandatory cloud synchronization.
- Offline support for core functionality.
- Planned backup, export and import capabilities.

---

## Design Philosophy

StudyLog follows a minimal and distraction-free design philosophy.

Its visual identity combines:

- Apple's approach to simplicity and usability.
- Modern dark productivity interfaces.
- Restrained orange accents.
- Subtle borders and carefully balanced spacing.
- Clean typography and clear visual hierarchy.

### Design characteristics

| Element | Design direction |
|---|---|
| Background | Near-black / charcoal |
| Cards | Dark elevated surfaces |
| Accent | Vibrant orange |
| Typography | Clean and readable |
| Borders | Subtle dark-gray outlines |
| Layout | Spacious two-column dashboard |
| Interaction | Simple and intuitive |

The goal is to create a focused environment that encourages consistency without overwhelming the user.

---

## Application Structure

```text
StudyLog
│
├── Overview
│   ├── Study Timer
│   │   ├── YouTube Study
│   │   └── Manual Study
│   │
│   ├── Study Progress
│   ├── Recent Sessions
│   └── Daily Journal
│
├── Journal
│   ├── Daily Entries
│   ├── Reflection Prompts
│   └── Previous Entries
│
├── Study History
│   ├── All Sessions
│   ├── YouTube Sessions
│   └── Manual Sessions
│
└── Settings
    ├── Study Goals
    ├── Data Management
    └── Backup & Restore
```

---

## Technology Stack

| Technology | Purpose |
|---|---|
| React | User interface |
| TypeScript | Type safety |
| Vite | Development and build tooling |
| CSS / CSS Modules | Styling |
| Lucide React | Interface icons |
| Local storage / IndexedDB | Local data persistence |
| YouTube IFrame Player API | Video integration |
| Vitest | Unit testing |
| React Testing Library | Component testing |
| Playwright | Browser testing |

*The final implementation follows the architecture established in the project.*

---

## Getting Started

### Prerequisites

- Node.js (LTS recommended)
- npm
- Git

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/StudyLog.git
```

### 2. Navigate to the project

```bash
cd StudyLog
```

### 3. Install dependencies

```bash
npm install
```

### 4. Start the development server

```bash
npm run dev
```

### 5. Open the application

Visit:

```text
http://localhost:5173
```

---

## Project Roadmap

StudyLog is being developed incrementally, prioritizing reliability, simplicity and usability.

### Core application

- [x] Initial dashboard interface
- [x] Study Timer interface
- [x] YouTube / Manual mode selector
- [x] Manual activity input
- [x] Daily Study Journal interface
- [x] Study Progress interface

### Study tracking

- [ ] Unified session management
- [ ] Accurate manual study tracking
- [ ] YouTube embedded player integration
- [ ] Automatic playback-synchronized tracking
- [ ] Video-associated study records
- [ ] Unified study statistics

### Learning analytics

- [ ] Dedicated study history
- [ ] Daily and weekly analytics
- [ ] Configurable study goals
- [ ] Topic-wise learning progress

### Data management

- [ ] Reliable local persistence
- [ ] Data export and import
- [ ] Backup and restore
- [ ]
