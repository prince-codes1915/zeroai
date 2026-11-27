const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron')
const path = require('path')
const fs = require('fs')
const { analyze } = require('./analyzer')
0
let mainWindow = null
let aboutWindow = null // stays null unless the About window is open
let lastReport = null // most recent analysis, used by Export Report

// ---------- History stored as JSON in the app's userData folder ----------
const historyFile = () => path.join(app.getPath('userData'), 'history.json')

function readHistory() {
  try {
    return JSON.parse(fs.readFileSync(historyFile(), 'utf-8'))
  } catch {
    return [] // file missing or broken -> start empty
  }
}

function writeHistory(list) {
  fs.writeFileSync(historyFile(), JSON.stringify(list, null, 2), 'utf-8')
}

// ---------- Windows ----------
function createWindow() {
  mainWindow = new BrowserWindow({
    icon: path.join(__dirname, 'icon.png'),
    width: 1050,
    height: 740,
    minWidth: 820,
    minHeight: 600,
    title: 'ZeroAI',
    backgroundColor: '#0b0f1a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  mainWindow.loadFile('index.html')
  mainWindow.on('closed', () => { mainWindow = null })
}

function openAboutWindow() {
  // Single instance: if it is already open, just bring it to the front
  if (aboutWindow) {
    aboutWindow.focus()
    return
  }
  aboutWindow = new BrowserWindow({
    icon: path.join(__dirname, 'icon.png'),
    parent: mainWindow, // child of the main window
    modal: true, // blocks the main window until closed
    width: 420,
    height: 470,
    resizable: false,
    minimizable: false,
    show: false, // avoid a white flash
    title: 'About ZeroAI',
    backgroundColor: '#0b0f1a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), // every window needs its own preload
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  aboutWindow.setMenuBarVisibility(false)
  aboutWindow.loadFile('about.html')
  aboutWindow.once('ready-to-show', () => aboutWindow.show())
  aboutWindow.on('closed', () => { aboutWindow = null }) // allow it to reopen later
}

// ---------- Menu ----------
function sendToPage(action) {
  if (mainWindow) mainWindow.webContents.send('menu:action', action)
}


function createMenu() {
  const isMac = process.platform === 'darwin'
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'Open File...', accelerator: 'CmdOrCtrl+O', click: () => sendToPage('open') },
        { label: 'Export Report...', accelerator: 'CmdOrCtrl+S', click: () => sendToPage('export') },
        { type: 'separator' },
        { label: 'Open Data Folder', click: () => shell.openPath(app.getPath('userData')) },
        { label: 'Clear History', click: () => sendToPage('clear-history') },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' },
        { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' },
        { type: 'separator' }, { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Help',
      submenu: [{ label: 'About ZeroAI', click: () => openAboutWindow() }]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// ---------- IPC handlers (Renderer asks, Main answers) ----------
ipcMain.handle('text:analyze', (_event, text, source) => {
  const result = analyze(text)
  lastReport = {
    source: source || 'Pasted text',
    date: new Date().toISOString(),
    ...result
  }
  const history = readHistory()
  history.unshift({
    id: Date.now(),
    date: lastReport.date,
    source: lastReport.source,
    words: result.words,
    score: result.score,
    level: result.level,
    verdict: result.verdict
  })
  writeHistory(history.slice(0, 50))
  return { result, history: history.slice(0, 50) }
})

ipcMain.handle('file:open', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'Open a text file to check',
    properties: ['openFile'],
    filters: [
      { name: 'Text files', extensions: ['txt', 'md', 'html', 'csv', 'json', 'js', 'tex'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  })
  if (canceled || filePaths.length === 0) return { canceled: true }

  const filePath = filePaths[0]
  try {
    if (fs.statSync(filePath).size > 2 * 1024 * 1024) {
      return { canceled: false, error: 'File is larger than 2 MB.' }
    }
    const text = fs.readFileSync(filePath, 'utf-8')
    if (text.includes('\u0000')) {
      return { canceled: false, error: 'This looks like a binary file, not text.' }
    }
    return { canceled: false, name: path.basename(filePath), text }
  } catch (err) {
    return { canceled: false, error: 'Could not read the file: ' + err.message }
  }
})

ipcMain.handle('report:export', async () => {
  if (!lastReport) return { canceled: true, error: 'Run an analysis first.' }

  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Export ZeroAI report',
    defaultPath: path.join(app.getPath('documents'), 'zeroai-report.txt'),
    filters: [
      { name: 'Text file', extensions: ['txt'] },
      { name: 'JSON file', extensions: ['json'] }
    ]
  })
  if (canceled || !filePath) return { canceled: true } // always handle cancel

  let content
  if (path.extname(filePath).toLowerCase() === '.json') {
    const { segments, ...rest } = lastReport // segments are only for on-screen highlighting
    content = JSON.stringify(rest, null, 2)
  } else {
    const r = lastReport
    content = [
      'ZeroAI Report',
      '=============',
      `Date:    ${new Date(r.date).toLocaleString()}`,
      `Source:  ${r.source}`,
      `Words:   ${r.words}   Sentences: ${r.sentences}`,
      '',
      `AI-likeness: ${r.score}%  ->  ${r.verdict}${r.lowConfidence ? '  (low confidence: short text)' : ''}`,
      '',
      'Signals:',
      ...r.signals.map((s) => `  - ${s.label}: ${s.value}%  (${s.detail})`),
      '',
      'Flagged phrases:',
      ...(r.flagged.length ? r.flagged.map((f) => `  - "${f.phrase}" x${f.count}`) : ['  (none)']),
      '',
      'Note: this is a heuristic estimate based on writing style, not proof of authorship.'
    ].join('\n')
  }
  try {
    fs.writeFileSync(filePath, content, 'utf-8')
    return { canceled: false, filePath }
  } catch (err) {
    return { canceled: false, error: 'Could not save: ' + err.message }
  }
})

ipcMain.handle('history:get', () => readHistory())

ipcMain.handle('history:clear', () => {
  writeHistory([])
  return []
})

ipcMain.handle('app:open-about', () => openAboutWindow())

ipcMain.handle('app:get-stats', () => ({
  version: app.getVersion(),
  scans: readHistory().length,
  dataPath: historyFile()
}))

// ---------- App lifecycle ----------
app.whenReady().then(() => {
  createWindow()
  createMenu()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
