import { speakEnglish, stopSpeaking } from './englishVoice'

export type SentenceVoiceMode = 'sentence' | 'word'

const STORAGE_KEY = 'sentenceVoiceMode'

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}

export function getSavedSentenceVoiceMode(): SentenceVoiceMode {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY)
    if (val === 'word' || val === 'sentence') return val
  } catch {
    // ignore storage errors
  }
  return isSpeechSynthesisSupported() ? 'sentence' : 'word'
}

export function saveSentenceVoiceMode(mode: SentenceVoiceMode) {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode)
  } catch {
    // ignore storage errors
  }
}

let sessionId = 0
let activeAudio: HTMLAudioElement | null = null
let activeResolve: (() => void) | null = null

export function stopSentenceSpeech() {
  sessionId += 1
  stopSpeaking()
  if (activeAudio) {
    activeAudio.onended = null
    activeAudio.onerror = null
    try {
      activeAudio.pause()
      activeAudio.currentTime = 0
    } catch {
      // ignore
    }
    activeAudio = null
  }
  if (activeResolve) {
    const resolve = activeResolve
    activeResolve = null
    resolve()
  }
}

function buildYoudaoUrl(word: string, accent: 'us' | 'uk') {
  const typeParam = accent === 'uk' ? 1 : 2
  return `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(word)}&type=${typeParam}`
}

async function speakWordSequence(
  id: number,
  text: string,
  options: { accent: 'us' | 'uk'; volume: number; rate: number; onStart?: () => void; onEnd?: () => void },
) {
  const words = text
    .replace(/[^A-Za-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 18)

  if (words.length === 0) {
    if (id === sessionId) options.onEnd?.()
    return
  }

  options.onStart?.()

  let nextAudio: HTMLAudioElement | null = null
  const createAudio = (word: string) => {
    const audio = new Audio(buildYoudaoUrl(word, options.accent))
    audio.preload = 'auto'
    audio.volume = Math.max(0, Math.min(1, options.volume))
    audio.playbackRate = Math.max(0.5, Math.min(2.5, options.rate))
    return audio
  }

  for (let i = 0; i < words.length; i += 1) {
    if (id !== sessionId) return
    const audio = nextAudio ?? createAudio(words[i])
    nextAudio = i + 1 < words.length ? createAudio(words[i + 1]) : null

    await new Promise<void>((resolve) => {
      if (id !== sessionId) {
        resolve()
        return
      }
      activeAudio = audio
      activeResolve = resolve
      const done = () => {
        audio.onended = null
        audio.onerror = null
        if (activeAudio === audio) activeAudio = null
        if (activeResolve === resolve) activeResolve = null
        resolve()
      }
      audio.onended = done
      audio.onerror = done
      audio.play().catch(done)
    })
  }

  if (id === sessionId) {
    options.onEnd?.()
  }
}

function speakWithSession(
  id: number,
  text: string,
  options: {
    mode: SentenceVoiceMode
    accent: 'us' | 'uk'
    volume: number
    rate: number
    onStart?: () => void
    onEnd?: () => void
  },
) {
  const clean = text.trim()
  if (!clean) {
    if (id === sessionId) options.onEnd?.()
    return
  }

  if (options.mode === 'sentence' && isSpeechSynthesisSupported()) {
    speakEnglish(clean, {
      volume: options.volume,
      rate: options.rate,
      isBritish: options.accent === 'uk',
      onStart: () => {
        if (id === sessionId) options.onStart?.()
      },
      onEnd: () => {
        if (id === sessionId) options.onEnd?.()
      },
      onFailure: () => {
        if (id !== sessionId) return
        void speakWordSequence(id, clean, {
          accent: options.accent,
          volume: options.volume,
          rate: options.rate,
          onStart: options.onStart,
          onEnd: options.onEnd,
        })
      },
    })
    return
  }

  void speakWordSequence(id, clean, {
    accent: options.accent,
    volume: options.volume,
    rate: options.rate,
    onStart: options.onStart,
    onEnd: options.onEnd,
  })
}

export function speakSentence(
  text: string,
  options: {
    mode: SentenceVoiceMode
    accent?: 'us' | 'uk'
    volume?: number
    rate?: number
    onStart?: () => void
    onEnd?: () => void
  },
) {
  stopSentenceSpeech()
  const id = sessionId
  speakWithSession(id, text, {
    mode: options.mode,
    accent: options.accent ?? 'us',
    volume: options.volume ?? 0.9,
    rate: options.rate ?? 1,
    onStart: options.onStart,
    onEnd: options.onEnd,
  })
}

export function speakParagraphsSequentially(
  paragraphs: string[],
  options: {
    startIndex?: number
    mode: SentenceVoiceMode
    accent?: 'us' | 'uk'
    volume?: number
    rate?: number
    onParagraphChange?: (index: number) => void
    onFinish?: () => void
  },
) {
  stopSentenceSpeech()
  const seqId = sessionId
  const accent = options.accent ?? 'us'
  const volume = options.volume ?? 0.9
  const rate = options.rate ?? 1

  const step = (index: number) => {
    if (seqId !== sessionId) return
    let nextIdx = index
    while (nextIdx < paragraphs.length && !paragraphs[nextIdx]?.trim()) {
      nextIdx += 1
    }
    if (nextIdx >= paragraphs.length) {
      options.onFinish?.()
      return
    }
    options.onParagraphChange?.(nextIdx)
    speakWithSession(seqId, paragraphs[nextIdx], {
      mode: options.mode,
      accent,
      volume,
      rate,
      onEnd: () => {
        if (seqId !== sessionId) return
        step(nextIdx + 1)
      },
    })
  }

  step(options.startIndex ?? 0)
}
