# ZeroAI

A desktop app (Electron.js) that estimates whether a piece of text looks AI-written.
Paste text, drop a file, or use File > Open. It works fully offline.

> ZeroAI is a **heuristic** detector. It scores writing-style signals; it is an estimate, not proof.

## Run

```bash
npm install
npm start
```

## Build the installer (.exe / .dmg)

```bash
npm run dist
```

The installer appears in the `dist/` folder. Build on the OS you want
(.exe on Windows, .dmg on macOS, AppImage on Linux).

Windows tip: if the build fails with a "symbolic link" error, open the terminal
as Administrator or turn on Developer Mode, then run it again.

## Features

- Analyze pasted text or opened/dropped files (.txt, .md, .html, ...)
- AI-likeness score (0-100) with a verdict and a breakdown of 5 signals
- Highlights AI-typical phrases in your text
- Export report as .txt or .json (Save dialog)
- Scan history saved in JSON, About window (child window), File/Edit/View/Help menu

## Files

| File | Role |
|------|------|
| main.js | Main Process: windows, menu, dialogs, history file, IPC handlers |
| preload.js | Secure bridge exposing `window.zeroAPI` |
| analyzer.js | The detection logic (runs in the Main Process) |
| index.html, style.css, renderer.js | Main window UI |
| about.html, about.js | About child window |

## The 5 signals

1. **Sentence rhythm**: AI sentences have very similar lengths; humans vary more.
2. **AI-typical phrases**: "delve", "tapestry", "plays a crucial role", ...
3. **Formal transitions**: sentences starting with Moreover, Furthermore, ...
4. **Formal tone**: few contractions, "I/we", slang, or "!" and "?".
5. **Punctuation**: many em dashes, colons and semicolons.

Each signal is scored 0-1, combined with weights (30/30/15/15/10) into the final percentage.
