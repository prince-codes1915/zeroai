// renderer.js: the page logic. It cannot touch files or Node directly;
// everything goes through window.zeroAPI (defined in preload.js).
const $ = (sel) => document.querySelector(sel)

const textInput = $('#textInput')
const wordCount = $('#wordCount')
const statusEl = $('#status')
const GAUGE_LENGTH = 2 * Math.PI * 52 // circle circumference (r = 52)

let currentSource = 'Pasted text'

function setStatus(message, kind) {
  statusEl.textContent = message
  statusEl.className = 'status ' + (kind || '')
}

function countWords(text) {
  return (text.trim().match(/\S+/g) || []).length
}

function updateWordCount() {
  wordCount.textContent = countWords(textInput.value) + ' words'
}

// ---------- Show the result ----------
function showResult(r) {
  $('#empty').hidden = true
  $('#result').hidden = false

  const fill = $('#gaugeFill')
  fill.style.strokeDasharray = GAUGE_LENGTH
  fill.style.strokeDashoffset = GAUGE_LENGTH * (1 - r.score / 100)
  fill.setAttribute('class', 'gauge-fill ' + r.level)

  $('#scoreNum').textContent = r.score
  const verdict = $('#verdict')
  verdict.textContent = r.verdict
  verdict.className = 'verdict ' + r.level
  $('#lowConf').hidden = !r.lowConfidence

  const signals = $('#signals')
  signals.replaceChildren()
  for (const s of r.signals) {
    const box = document.createElement('div')
    box.className = 'signal'

    const top = document.createElement('div')
    top.className = 'signal-top'
    const name = document.createElement('span')
    name.textContent = s.label
    const val = document.createElement('span')
    val.textContent = s.value + '%'
    top.append(name, val)

    const bar = document.createElement('div')
    bar.className = 'bar'
    const barFill = document.createElement('div')
    barFill.className = 'bar-fill'
    barFill.style.width = s.value + '%'
    bar.appendChild(barFill)

    const detail = document.createElement('div')
    detail.className = 'muted tiny'
    detail.textContent = s.detail

    box.append(top, bar, detail)
    signals.appendChild(box)
  }

  // Highlighted text (built with textContent so pasted text can never run as HTML)
  const flagCard = $('#flagCard')
  const highlighted = $('#highlighted')
  highlighted.replaceChildren()
  const hasFlags = r.segments.some((seg) => seg.flagged)
  flagCard.hidden = !hasFlags
  if (hasFlags) {
    for (const seg of r.segments) {
      if (seg.flagged) {
        const mark = document.createElement('mark')
        mark.textContent = seg.text
        highlighted.appendChild(mark)
      } else {
        highlighted.appendChild(document.createTextNode(seg.text))
      }
    }
  }
}

// ---------- History ----------
function renderHistory(list) {
  const ul = $('#historyList')
  ul.replaceChildren()
  $('#historyEmpty').hidden = list.length > 0
  for (const h of list) {
    const li = document.createElement('li')

    const left = document.createElement('div')
    const title = document.createElement('div')
    title.className = 'h-title'
    title.textContent = h.source
    const meta = document.createElement('div')
    meta.className = 'muted tiny'
    meta.textContent = new Date(h.date).toLocaleString() + ' | ' + h.words + ' words'
    left.append(title, meta)

    const pill = document.createElement('span')
    pill.className = 'pill ' + h.level
    pill.textContent = h.score + '% ' + h.verdict.replace('Likely ', '')

    li.append(left, pill)
    ul.appendChild(li)
  }
}

// ---------- Actions ----------
async function analyzeText() {
  const text = textInput.value
  if (countWords(text) < 30) {
    setStatus('Please enter at least 30 words for a meaningful check.', 'warn')
    return
  }
  const { result, history } = await window.zeroAPI.analyze(text, currentSource)
  showResult(result)
  renderHistory(history)
  setStatus('Analysis complete.', 'ok')
}

async function openFile() {
  const r = await window.zeroAPI.openFile()
  if (r.canceled) return setStatus('Open cancelled.')
  if (r.error) return setStatus(r.error, 'warn')
  textInput.value = r.text
  currentSource = r.name
  updateWordCount()
  setStatus('Loaded ' + r.name, 'ok')
  analyzeText()
}

async function exportReport() {
  const r = await window.zeroAPI.exportReport()
  if (r.error) return setStatus(r.error, 'warn')
  if (r.canceled) return setStatus('Export cancelled.')
  setStatus('Report saved to ' + r.filePath, 'ok')
}

async function clearHistory() {
  renderHistory(await window.zeroAPI.clearHistory())
  setStatus('History cleared.')
}

// ---------- Events ----------
$('#analyzeBtn').addEventListener('click', analyzeText)
$('#openBtn').addEventListener('click', openFile)
$('#exportBtn').addEventListener('click', exportReport)
$('#aboutBtn').addEventListener('click', () => window.zeroAPI.openAbout())
$('#clearHistoryBtn').addEventListener('click', clearHistory)
$('#clearBtn').addEventListener('click', () => {
  textInput.value = ''
  currentSource = 'Pasted text'
  updateWordCount()
  setStatus('')
  textInput.focus()
})

textInput.addEventListener('input', () => {
  currentSource = 'Pasted text' // the user typed/pasted, so it is no longer the opened file
  updateWordCount()
})

// Drag and drop a text file onto the page
window.addEventListener('dragover', (e) => e.preventDefault())
window.addEventListener('drop', async (e) => {
  e.preventDefault() // stop Electron from navigating to the dropped file
  const file = e.dataTransfer.files[0]
  if (!file) return
  if (file.size > 2 * 1024 * 1024) return setStatus('File is larger than 2 MB.', 'warn')
  const text = await file.text()
  if (text.includes('\u0000')) return setStatus('This looks like a binary file, not text.', 'warn')
  textInput.value = text
  currentSource = file.name
  updateWordCount()
  analyzeText()
})

// Menu clicks arrive from the Main Process
window.zeroAPI.onMenuAction((action) => {
  if (action === 'open') openFile()
  if (action === 'export') exportReport()
  if (action === 'clear-history') clearHistory()
})

// Load saved history when the app starts
window.zeroAPI.getHistory().then(renderHistory)
updateWordCount()
