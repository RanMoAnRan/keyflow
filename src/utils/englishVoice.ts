type SpeakOptions = {
  volume: number
  rate: number
  isBritish: boolean
  onStart?: () => void
  onEnd?: () => void
  onFailure?: () => void
}

/** Novelty/effect and legacy synthetic voices on macOS that Safari/Firefox may list first. */
const POOR_VOICES =
  /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/

/** Local voices start right away; remote voices may hang indefinitely. */
const START_TIMEOUT = 3000
/** Browsers often populate getVoices() asynchronously. */
const VOICES_TIMEOUT = 1000

const getSynth = () =>
  typeof window === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined' ? undefined : window.speechSynthesis
const getLocale = (voice: SpeechSynthesisVoice) => voice.lang.replace('_', '-').toLowerCase()

/** Ranks the best English voice first (exact locale, local/natural voices, excluding novelty voices). */
export function sortEnglishVoices(voices: SpeechSynthesisVoice[], isBritish: boolean): SpeechSynthesisVoice[] {
  const locale = isBritish ? 'en-gb' : 'en-us'
  const getScore = (voice: SpeechSynthesisVoice) => {
    if (POOR_VOICES.test(voice.name)) return 0
    let score = 100
    if (getLocale(voice) === locale) score += 20
    if (/natural/i.test(voice.name)) score += 10
    else if (!voice.localService) score -= 50
    if (/enhanced|premium/i.test(voice.name)) score += 5
    return score
  }
  return voices
    .filter((voice) => /^en\b/.test(getLocale(voice)))
    .map((voice) => ({ voice, score: getScore(voice) }))
    .sort((a, b) => b.score - a.score)
    .map(({ voice }) => voice)
}

/** Returns undefined while the browser has not yet populated its voice list. */
export function hasEnglishVoice(): boolean | undefined {
  const synth = getSynth()
  if (!synth) return false
  const voices = synth.getVoices()
  return voices.length === 0 ? undefined : sortEnglishVoices(voices, false).length > 0
}

const brokenVoices = new Set<string>()
let reading = 0
let timer = 0
// Hold a module reference so Chrome does not GC the active utterance and drop its events.
let current: SpeechSynthesisUtterance | undefined
let hasJustCancelled = false
let activeVoicesListener: (() => void) | undefined

export function stopSpeaking() {
  reading += 1
  if (timer) {
    window.clearTimeout(timer)
    timer = 0
  }
  const synth = getSynth()
  if (activeVoicesListener && synth) {
    synth.removeEventListener?.('voiceschanged', activeVoicesListener)
    activeVoicesListener = undefined
  }
  current = undefined
  if (!synth) return
  if (synth.speaking || synth.pending) {
    hasJustCancelled = true
    window.setTimeout(() => {
      hasJustCancelled = false
    }, 0)
  }
  try {
    synth.cancel()
  } catch {
    // ignore cancel errors in restricted environments
  }
}

/** Speaks English text using the best available system voice, superseding any prior speech. */
export function speakEnglish(text: string, options: SpeakOptions) {
  const synth = getSynth()
  if (!synth) {
    options.onFailure?.()
    return
  }
  stopSpeaking()
  const id = reading

  const speakWith = (voices: SpeechSynthesisVoice[]) => {
    if (reading !== id) return
    const [voice, ...others] = voices
    const next = voice?.localService ? [] : others.filter(({ localService }) => localService)
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = voice?.lang ?? (options.isBritish ? 'en-GB' : 'en-US')
    if (voice) utterance.voice = voice
    utterance.volume = Math.max(0, Math.min(1, options.volume))
    utterance.rate = Math.max(0.5, Math.min(2, options.rate))

    let hasStarted = false
    const onFailure = () => {
      if (reading !== id || current !== utterance) return
      if (timer) {
        window.clearTimeout(timer)
        timer = 0
      }
      if (voice && !voice.localService) brokenVoices.add(voice.voiceURI)
      if (next.length === 0) {
        stopSpeaking()
        options.onFailure?.()
        return
      }
      try {
        synth.cancel()
      } catch {
        // ignore
      }
      timer = window.setTimeout(() => speakWith(next), 0)
    }

    utterance.onstart = () => {
      if (reading !== id || current !== utterance) return
      hasStarted = true
      if (timer) {
        window.clearTimeout(timer)
        timer = 0
      }
      if (voice) brokenVoices.delete(voice.voiceURI)
      options.onStart?.()
    }
    utterance.onend = () => {
      if (reading !== id || current !== utterance) return
      if (!hasStarted) {
        onFailure()
      } else {
        current = undefined
        options.onEnd?.()
      }
    }
    utterance.onerror = (event) => {
      if (reading !== id || current !== utterance) return
      const err = event?.error
      // Cancellations/interruptions and autoplay blocks are normal and must NEVER spawn fallback audio.
      if (err === 'canceled' || err === 'interrupted' || err === 'not-allowed') return
      onFailure()
    }

    current = utterance
    timer = window.setTimeout(onFailure, START_TIMEOUT)
    try {
      synth.speak(utterance)
    } catch {
      onFailure()
    }
  }

  const start = (isLastTry: boolean) => {
    if (reading !== id) return
    const all = synth.getVoices()
    const voices = sortEnglishVoices(all, options.isBritish)
    if (voices.length === 0 && !isLastTry) return
    if (timer) {
      window.clearTimeout(timer)
      timer = 0
    }
    if (activeVoicesListener) {
      synth.removeEventListener?.('voiceschanged', activeVoicesListener)
      activeVoicesListener = undefined
    }
    // Avoid letting a Chinese/non-English voice spell English letters out.
    if (all.length > 0 && voices.length === 0) {
      options.onFailure?.()
      return
    }
    const isBroken = ({ voiceURI }: SpeechSynthesisVoice) => brokenVoices.has(voiceURI)
    speakWith([...voices.filter((voice) => !isBroken(voice)), ...voices.filter(isBroken)])
  }

  if (sortEnglishVoices(synth.getVoices(), options.isBritish).length === 0) {
    const onVoices = () => start(false)
    activeVoicesListener = onVoices
    synth.addEventListener?.('voiceschanged', onVoices)
    timer = window.setTimeout(() => start(true), VOICES_TIMEOUT)
  } else if (hasJustCancelled) {
    // Some browsers silently drop utterances queued in the same turn as cancel().
    timer = window.setTimeout(() => start(true), 0)
  } else {
    start(true)
  }
}
