'use strict'
// ZeroAI analyzer: an offline, heuristic "does this look AI-written?" estimate.
// It does NOT use a trained model. It measures writing-style signals that
// AI text tends to show, then combines them into one 0-100 score.

const PHRASES = [
  'delve', 'delves', 'delving', 'tapestry', 'testament to',
  'it is important to note', "it's important to note", 'it is worth noting',
  'it is crucial', 'plays a crucial role', 'plays a vital role', 'plays a pivotal role',
  "in today's fast-paced world", "in today's digital age", "in today's world",
  'ever-evolving', 'rapidly evolving', 'landscape', 'multifaceted', 'holistic',
  'seamless', 'seamlessly', 'robust', 'leverage', 'leveraging', 'underscore',
  'underscores', 'pivotal', 'foster', 'fostering', 'navigate the complexities',
  'a wide range of', 'a variety of', 'game-changer', 'unlock the', 'realm of',
  'embark on', 'cutting-edge', 'streamline', 'in essence', 'a testament'
]

const TRANSITIONS = [
  'moreover', 'furthermore', 'additionally', 'in addition', 'consequently',
  'therefore', 'thus', 'overall', 'ultimately', 'in conclusion', 'in summary',
  'as a result', 'on the other hand'
]

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const build = (list) =>
  new RegExp(
    '(?<![\\p{L}])(?:' +
      [...list].sort((a, b) => b.length - a.length).map(esc).join('|') +
      ')(?![\\p{L}])',
    'giu'
  )

const PHRASE_RE = build(PHRASES)
const TRANSITION_RE = build(TRANSITIONS)
const HIGHLIGHT_RE = build([...PHRASES, ...TRANSITIONS])
const CONTRACTION_RE = /\b\p{L}+'(?:t|s|re|ve|ll|d|m)\b/giu
const FIRST_PERSON_RE = /\b(?:i|me|my|mine|myself|we|our|us)\b/gi
const SLANG_RE = /\b(?:lol|honestly|kinda|gonna|gotta|wanna|tbh|yeah|yep|nope|ok|okay|stuff|guys|literally|basically|actually|anyway|btw|idk|omg|haha)\b/gi

const clamp = (n) => Math.max(0, Math.min(1, n))
const count = (re, text) => (text.match(re) || []).length

function splitSentences(text) {
  const parts = text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) || []
  return parts.map((s) => s.trim()).filter((s) => s.split(' ').length >= 2)
}

function analyze(rawText) {
  const text = String(rawText || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim()
  const words = text.match(/[\p{L}\p{N}']+/gu) || []
  const wordCount = words.length
  const sentences = splitSentences(text)
  const per100 = (n) => (wordCount ? (n / wordCount) * 100 : 0)

  // 1. Sentence rhythm ("burstiness"): humans mix short and long sentences.
  let cv = 0.5
  if (sentences.length >= 3) {
    const lens = sentences.map((s) => s.split(' ').length)
    const mean = lens.reduce((a, b) => a + b, 0) / lens.length
    const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / lens.length)
    cv = mean ? sd / mean : 0.5
  }
  const burst = sentences.length >= 3 ? clamp((0.75 - cv) / 0.45) : 0.5

  // 2. AI-typical phrases per 100 words.
  const phraseCount = count(PHRASE_RE, text)
  const phrases = clamp(per100(phraseCount) / 3)

  // 3. Sentences that start with formal transitions.
  const startsWithTransition = sentences.filter((s) => {
    const m = s.toLowerCase().match(TRANSITION_RE)
    return m && s.toLowerCase().startsWith(m[0].toLowerCase())
  }).length
  const transitionRatio = sentences.length ? startsWithTransition / sentences.length : 0
  const transitions = clamp(transitionRatio / 0.25)

  // 4. Informality: contractions, "I/we", slang, !, ?, ..., ( ). Humans use more.
  const informalHits =
    count(CONTRACTION_RE, text) +
    count(FIRST_PERSON_RE, text) * 0.7 +
    count(SLANG_RE, text) * 2 +
    count(/[!?]|\.\.\.|\(/g, text) * 1.5
  const informalPer100 = per100(informalHits)
  const formal = 1 - clamp(informalPer100 / 8)

  // 5. Punctuation habits: em dashes, colons, semicolons.
  const emDashes = count(/—/g, text)
  const colonSemi = count(/[:;]/g, text)
  const punct = clamp((per100(emDashes) + 0.4 * per100(colonSemi)) / 2)

  const signals = [
    { key: 'rhythm', label: 'Uniform sentence rhythm', weight: 0.3, raw: burst,
      detail: sentences.length >= 3
        ? `Sentence length varies by ${Math.round(cv * 100)}% (humans usually vary more than 60%)`
        : 'Too few sentences to measure' },
    { key: 'phrases', label: 'AI-typical phrases', weight: 0.3, raw: phrases,
      detail: `${phraseCount} found (${per100(phraseCount).toFixed(1)} per 100 words)` },
    { key: 'transitions', label: 'Formal transitions', weight: 0.15, raw: transitions,
      detail: `${Math.round(transitionRatio * 100)}% of sentences start with Moreover, Furthermore, etc.` },
    { key: 'formal', label: 'Formal / impersonal tone', weight: 0.15, raw: formal,
      detail: `Informal markers: ${informalPer100.toFixed(1)} per 100 words (contractions, I/we, slang, !?)` },
    { key: 'punct', label: 'Punctuation pattern', weight: 0.1, raw: punct,
      detail: `${emDashes} em dash(es), ${colonSemi} colon/semicolon(s)` }
  ]

  const combined = signals.reduce((sum, s) => sum + s.raw * s.weight, 0)
  const score = Math.round(combined * 100)
  let level = 'mixed'
  let verdict = 'Mixed or uncertain'
  if (score < 35) { level = 'human'; verdict = 'Likely human-written' }
  else if (score >= 65) { level = 'ai'; verdict = 'Likely AI-generated' }

  // Flagged phrases (for highlighting + report)
  const segments = []
  const tally = {}
  let last = 0
  for (const m of text.matchAll(HIGHLIGHT_RE)) {
    if (m.index > last) segments.push({ text: text.slice(last, m.index), flagged: false })
    segments.push({ text: m[0], flagged: true })
    const k = m[0].toLowerCase()
    tally[k] = (tally[k] || 0) + 1
    last = m.index + m[0].length
  }
  if (last < text.length) segments.push({ text: text.slice(last), flagged: false })
  const flagged = Object.entries(tally)
    .map(([phrase, n]) => ({ phrase, count: n }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)

  return {
    score,
    level,
    verdict,
    words: wordCount,
    sentences: sentences.length,
    lowConfidence: wordCount < 80,
    signals: signals.map((s) => ({
      key: s.key, label: s.label, value: Math.round(s.raw * 100), detail: s.detail
    })),
    flagged,
    segments
  }
}

module.exports = { analyze }
