# ZeroAI

<p align="center">
  <img src="build/icon.png" alt="ZeroAI icon" width="120">
</p>

A desktop app (Electron.js) that estimates whether a piece of text looks AI-written.
Paste text, drop a file, or use File > Open. It works fully offline.

> ZeroAI is a **heuristic** detector. It scores writing-style signals; it is an estimate, not proof.

## Download (Windows)

Don't want to build it yourself? Get the ready-made installer:

1. Go to the [**Releases page**](https://github.com/prince-codes1915/zeroai/releases/latest).
2. Download **`ZeroAI Setup 1.0.0.exe`**.
3. Double-click it and follow the installer.

> Windows may show a "Windows protected your PC" (SmartScreen) warning because the app is not
> code-signed. Click **More info → Run anyway**.

## Run from source

Requires [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/prince-codes1915/zeroai.git
cd zeroai
npm install
npm start
```

## Build the installer yourself

```bash
npm run dist
```

The installer appears in the `dist/` folder. Build on the OS you want
(.exe on Windows, .dmg on macOS, AppImage on Linux).

The app icon lives in `build/` (`icon.ico` is used for the Windows installer and `.exe`).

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
| build/ | App icon (`icon.ico` for Windows, `icon.png` for the window) |

## The 5 signals

1. **Sentence rhythm**: AI sentences have very similar lengths; humans vary more.
2. **AI-typical phrases**: "delve", "tapestry", "plays a crucial role", ...
3. **Formal transitions**: sentences starting with Moreover, Furthermore, ...
4. **Formal tone**: few contractions, "I/we", slang, or "!" and "?".
5. **Punctuation**: many em dashes, colons and semicolons.

Each signal is scored 0-1, combined with weights (30/30/15/15/10) into the final percentage.

## License

ISC
