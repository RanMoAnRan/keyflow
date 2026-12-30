import { DEMO_WORDS } from './data'
import styles from './index.module.css'
import Tooltip from '@/components/Tooltip'
import useKeySound from '@/hooks/useKeySounds'
import { type PhonicsChunkKind, analyzeWordPhonics, analyzeWordSyllables } from '@/utils/phonics'
import { speakSentence, stopSentenceSpeech } from '@/utils/sentenceVoice'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import IconArrowRight from '~icons/tabler/arrow-right'
import IconEye from '~icons/tabler/eye'
import IconEyeOff from '~icons/tabler/eye-off'
import IconPlayerPlay from '~icons/tabler/player-play'
import IconRefresh from '~icons/tabler/refresh'
import IconVolume from '~icons/tabler/volume'

const SYLLABLE_TONE_CLASSES = [
  'border-orange-200/90 bg-orange-50/75 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300',
  'border-sky-200/90 bg-sky-50/75 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300',
  'border-violet-200/90 bg-violet-50/75 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/20 dark:text-violet-300',
  'border-emerald-200/90 bg-emerald-50/75 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
]

const CHUNK_STYLE_MAP: Record<PhonicsChunkKind, string> = {
  vowel: 'border-orange-200/90 bg-orange-50/70 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300',
  vowel_team: 'border-orange-300/80 bg-orange-100/70 text-orange-800 dark:border-orange-500/40 dark:bg-orange-500/20 dark:text-orange-200',
  r_controlled: 'border-amber-300/80 bg-amber-50/80 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200',
  magic_e: 'border-orange-400/70 bg-orange-500/10 text-orange-700 dark:border-orange-400/40 dark:bg-orange-500/20 dark:text-orange-200',
  consonant_digraph: 'border-sky-200/90 bg-sky-50/75 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300',
  consonant_blend: 'border-sky-200/70 bg-sky-50/50 text-sky-700 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300',
  suffix: 'border-violet-200/90 bg-violet-50/75 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/20 dark:text-violet-300',
  silent: 'border-dashed border-zinc-300 bg-zinc-50/70 text-zinc-400 dark:border-zinc-700 dark:bg-zinc-900/50 dark:text-zinc-500',
  consonant: 'border-zinc-200/80 bg-zinc-50/80 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300',
}

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

function isInteractiveElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  const tag = el.tagName
  return tag === 'BUTTON' || tag === 'A'
}

export type HeroTypingDeckProps = {
  onStartPractice: () => void
}

export default function HeroTypingDeck({ onStartPractice }: HeroTypingDeckProps) {
  const deckRef = useRef<HTMLDivElement>(null)
  const autoDemoTimerRef = useRef<number | null>(null)
  const wrongTimerRef = useRef<number | null>(null)
  const startedAtRef = useRef<number | null>(null)

  const [playKeySound, playBeepSound, playHintSound] = useKeySound()

  const [wordIndex, setWordIndex] = useState(0)
  const [typedCount, setTypedCount] = useState(0)
  const [wrongFlash, setWrongFlash] = useState(false)
  const [completedWpm, setCompletedWpm] = useState<number | null>(null)
  const [showSyllable, setShowSyllable] = useState(true)
  const [showPhonics, setShowPhonics] = useState(false)
  const [isDictation, setIsDictation] = useState(false)
  const [isAutoDemoing, setIsAutoDemoing] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isDeckFocused, setIsDeckFocused] = useState(false)

  const word = DEMO_WORDS[wordIndex]
  const target = word.name
  const isCompleted = typedCount >= target.length

  const syllableSegments = useMemo(() => analyzeWordSyllables(word.name, word.usphone), [word.name, word.usphone])
  const phonicsChunks = useMemo(() => analyzeWordPhonics(word.name, word.usphone), [word.name, word.usphone])

  const clearTimers = useCallback(() => {
    if (autoDemoTimerRef.current !== null) {
      window.clearInterval(autoDemoTimerRef.current)
      autoDemoTimerRef.current = null
    }
    if (wrongTimerRef.current !== null) {
      window.clearTimeout(wrongTimerRef.current)
      wrongTimerRef.current = null
    }
  }, [])

  const resetWordState = useCallback(() => {
    clearTimers()
    setIsAutoDemoing(false)
    setTypedCount(0)
    setWrongFlash(false)
    setCompletedWpm(null)
    startedAtRef.current = null
  }, [clearTimers])

  const selectWord = useCallback(
    (nextIndex: number) => {
      stopSentenceSpeech()
      setIsSpeaking(false)
      resetWordState()
      setWordIndex((nextIndex + DEMO_WORDS.length) % DEMO_WORDS.length)
      deckRef.current?.focus({ preventScroll: true })
    },
    [resetWordState],
  )

  const finishWord = useCallback(
    (charCount: number) => {
      const startTime = startedAtRef.current
      const elapsedMinutes = startTime ? Math.max((Date.now() - startTime) / 60000, 1 / 60) : 1 / 60
      const wpm = Math.max(12, Math.round(charCount / 5 / elapsedMinutes))
      setCompletedWpm(wpm)
      setIsAutoDemoing(false)
      playHintSound()
    },
    [playHintSound],
  )

  const handleSpeak = useCallback(() => {
    speakSentence(word.name, {
      mode: 'word',
      accent: 'us',
      volume: 0.9,
      rate: 1,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    })
  }, [word.name])

  const handleTypeChar = useCallback(
    (char: string) => {
      if (isAutoDemoing) {
        if (autoDemoTimerRef.current !== null) {
          window.clearInterval(autoDemoTimerRef.current)
          autoDemoTimerRef.current = null
        }
        setIsAutoDemoing(false)
      }

      if (isCompleted) {
        return
      }

      const expected = target[typedCount]?.toLowerCase()
      if (char.toLowerCase() === expected) {
        if (startedAtRef.current === null) {
          startedAtRef.current = Date.now()
        }
        const nextCount = typedCount + 1
        setTypedCount(nextCount)
        setWrongFlash(false)
        playKeySound()
        if (nextCount >= target.length) {
          finishWord(target.length)
        }
      } else {
        setWrongFlash(true)
        playBeepSound()
        if (wrongTimerRef.current !== null) {
          window.clearTimeout(wrongTimerRef.current)
        }
        wrongTimerRef.current = window.setTimeout(() => {
          setWrongFlash(false)
        }, 280)
      }
    },
    [finishWord, isAutoDemoing, isCompleted, playBeepSound, playKeySound, target, typedCount],
  )

  const handleAutoDemo = useCallback(() => {
    if (isAutoDemoing) {
      clearTimers()
      setIsAutoDemoing(false)
      return
    }

    resetWordState()
    const prefersReduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) {
      setTypedCount(target.length)
      finishWord(target.length)
      return
    }

    setIsAutoDemoing(true)
    startedAtRef.current = Date.now()
    let cursor = 0
    autoDemoTimerRef.current = window.setInterval(() => {
      cursor += 1
      setTypedCount(cursor)
      playKeySound()
      if (cursor >= target.length) {
        if (autoDemoTimerRef.current !== null) {
          window.clearInterval(autoDemoTimerRef.current)
          autoDemoTimerRef.current = null
        }
        finishWord(target.length)
      }
    }, 140)
  }, [clearTimers, finishWord, isAutoDemoing, playKeySound, resetWordState, target.length])

  const handleStageTap = useCallback(() => {
    deckRef.current?.focus({ preventScroll: true })
    if (typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches && !isCompleted && !isAutoDemoing) {
      const nextChar = target[typedCount]
      if (nextChar) {
        handleTypeChar(nextChar)
      }
    }
  }, [handleTypeChar, isAutoDemoing, isCompleted, target, typedCount])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isEditableElement(event.target)) return

      const deckHasFocus = deckRef.current?.contains(document.activeElement) ?? false

      if (event.key === 'Tab' && deckHasFocus && !event.shiftKey) {
        event.preventDefault()
        selectWord(wordIndex + 1)
        return
      }

      if (event.key === 'Enter' && isCompleted && !isInteractiveElement(event.target)) {
        event.preventDefault()
        onStartPractice()
        return
      }

      if (event.key === 'Backspace' && typedCount > 0 && !isCompleted && deckHasFocus) {
        event.preventDefault()
        setTypedCount((prev) => Math.max(0, prev - 1))
        return
      }

      if (/^[a-zA-Z]$/.test(event.key)) {
        event.preventDefault()
        handleTypeChar(event.key)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleTypeChar, isCompleted, onStartPractice, selectWord, typedCount, wordIndex])

  useEffect(() => {
    return () => {
      clearTimers()
      stopSentenceSpeech()
    }
  }, [clearTimers])

  let syllableColorCursor = 0

  return (
    <div
      ref={deckRef}
      tabIndex={0}
      role="region"
      aria-label="可敲击的迷你 KeyFlow 练词台"
      onFocus={() => setIsDeckFocused(true)}
      onBlur={() => setIsDeckFocused(false)}
      className={`select-none overflow-hidden rounded-2xl border bg-[var(--kf-surface)] outline-none transition-colors focus:outline-none focus-visible:outline-none ${
        isDeckFocused
          ? 'border-orange-500/60 ring-1 ring-orange-500/20 dark:border-orange-500/50'
          : 'border-[var(--kf-border)] hover:border-[var(--kf-border-strong)]'
      }`}
    >
      {/* Top Instrument Bar */}
      <div className="bg-[var(--kf-surface-subtle)]/70 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kf-border)] px-4 py-2.5">
        <div className="flex items-center gap-1 overflow-x-auto">
          {DEMO_WORDS.map((item, idx) => {
            const active = idx === wordIndex
            return (
              <button
                key={item.name}
                type="button"
                onClick={() => selectWord(idx)}
                className={`whitespace-nowrap rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                  active
                    ? 'border border-[var(--kf-border)] bg-[var(--kf-surface)] text-zinc-950 shadow-[0_1px_2px_rgba(9,9,11,0.05)] dark:text-zinc-50'
                    : 'border border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {item.name}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowSyllable((prev) => !prev)}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
              showSyllable
                ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                : 'border-transparent text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
            }`}
          >
            音节
          </button>
          <button
            type="button"
            onClick={() => {
              setShowPhonics((prev) => {
                const next = !prev
                if (next && isDictation) {
                  setIsDictation(false)
                }
                return next
              })
            }}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
              showPhonics && !isDictation
                ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                : 'border-transparent text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
            }`}
          >
            拼读
          </button>
          <button
            type="button"
            onClick={() => setIsDictation((prev) => !prev)}
            aria-label={isDictation ? '关闭默写模式' : '开启默写模式'}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
              isDictation
                ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                : 'border-transparent text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
            }`}
          >
            {isDictation ? <IconEyeOff className="h-3.5 w-3.5" /> : <IconEye className="h-3.5 w-3.5" />}
            <span>默写</span>
          </button>
          <button
            type="button"
            onClick={handleSpeak}
            aria-label="朗读当前演示单词"
            title="朗读发音"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
              isSpeaking
                ? 'border-orange-500/40 bg-orange-500/10 text-orange-600 dark:text-orange-400'
                : 'border-transparent text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
            }`}
          >
            <IconVolume className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Typing Stage */}
      <div onClick={handleStageTap} className="flex min-h-[268px] cursor-text flex-col items-center justify-center px-5 py-8 sm:px-8">
        <div className="mb-3 flex items-center gap-2">
          <span className="rounded border border-[var(--kf-border)] bg-[var(--kf-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
            {word.tag}
          </span>
          <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">/{word.usphone}/</span>
        </div>

        {/* Typed Word Letters */}
        <div
          className={`flex flex-wrap items-center justify-center font-mono text-4xl font-semibold tracking-tight sm:text-5xl ${
            wrongFlash ? styles.wrongShake : ''
          }`}
        >
          {target.split('').map((char, idx) => {
            const isTyped = idx < typedCount
            const isActive = idx === typedCount && !isCompleted
            const isWrongHere = wrongFlash && isActive
            const showChar = !isDictation || isTyped || isCompleted

            let colorClass = 'text-zinc-300 dark:text-zinc-600'
            if (isTyped || isCompleted) {
              colorClass = 'text-green-600 dark:text-emerald-400'
            } else if (isWrongHere) {
              colorClass = 'text-rose-600 dark:text-rose-400'
            } else if (!isDictation) {
              colorClass = 'text-zinc-400 dark:text-zinc-500'
            }

            return (
              <span
                key={`${word.name}-${idx}`}
                className={`relative inline-flex min-w-[0.62em] justify-center transition-colors duration-75 ${colorClass} ${
                  isActive
                    ? 'after:absolute after:-bottom-1 after:left-[0.06em] after:right-[0.06em] after:h-[2.5px] after:rounded-full after:bg-orange-600 dark:after:bg-orange-500'
                    : ''
                }`}
              >
                {showChar ? char : '_'}
              </span>
            )
          })}
        </div>

        {/* Real Syllable Bar */}
        {showSyllable && syllableSegments.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5" aria-label="音节拆分演示">
            {syllableSegments.map((seg, idx) => {
              const prevSeg = idx > 0 ? syllableSegments[idx - 1] : null
              const showDot = Boolean(prevSeg && prevSeg.isWordPart && seg.isWordPart && prevSeg.wordGroup === seg.wordGroup)
              if (!seg.isWordPart) return null

              const toneClass = SYLLABLE_TONE_CLASSES[syllableColorCursor % SYLLABLE_TONE_CLASSES.length]
              syllableColorCursor += 1
              const hidden = isDictation && !isCompleted
              return (
                <Fragment key={`${word.name}-syl-${seg.start}`}>
                  {showDot && (
                    <span aria-hidden className="font-mono text-sm text-zinc-300 dark:text-zinc-600">
                      ·
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs leading-snug ${toneClass} ${
                      seg.isStressed ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {seg.isStressed && !hidden && (
                      <span className="mr-0.5 opacity-75" aria-hidden>
                        ˈ
                      </span>
                    )}
                    <span>{hidden ? '_'.repeat(seg.text.length) : seg.text}</span>
                  </span>
                </Fragment>
              )
            })}
          </div>
        )}

        {/* Real Phonics Breakdown */}
        {showPhonics && !isDictation && phonicsChunks.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5" aria-label="自然拼读拆解演示">
            {phonicsChunks.map((chunk, idx) => {
              if (chunk.text === '·') {
                return (
                  <span key={`${word.name}-psep-${idx}`} className="mx-0.5 font-mono text-xs text-zinc-300 dark:text-zinc-600">
                    ·
                  </span>
                )
              }
              const isSilent = chunk.kind === 'silent'
              return (
                <Tooltip key={`${word.name}-p-${idx}-${chunk.text}`} content={chunk.rule} placement="bottom">
                  <div
                    className={`inline-flex min-w-[1.9rem] cursor-help flex-col items-center justify-center rounded-md border px-1.5 py-0.5 ${
                      CHUNK_STYLE_MAP[chunk.kind]
                    }`}
                  >
                    <span className={`font-mono text-[11px] font-semibold leading-tight ${isSilent ? 'line-through' : ''}`}>
                      {chunk.text}
                    </span>
                    {chunk.ipa && (
                      <span className="mt-0.5 font-mono text-[9px] leading-none opacity-80">{isSilent ? '静音' : chunk.ipa}</span>
                    )}
                  </div>
                </Tooltip>
              )
            })}
          </div>
        )}

        {/* Definition & Example */}
        <p className="mt-5 text-sm font-medium text-zinc-800 dark:text-zinc-200">{word.trans}</p>
        <p className="mt-1.5 max-w-[44ch] text-center text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          <span>{word.example}</span>
          <span className="mt-0.5 block text-[11px] text-zinc-400 dark:text-zinc-500">{word.exampleZh}</span>
        </p>
      </div>

      {/* Bottom Status & Action Bar */}
      <div className="bg-[var(--kf-surface-subtle)]/50 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--kf-border)] px-4 py-2.5 text-xs">
        {isCompleted ? (
          <>
            <div className="flex items-center gap-2 font-mono text-emerald-700 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>敲击完成{completedWpm ? ` · ${completedWpm} WPM` : ''}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => selectWord(wordIndex + 1)}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--kf-border)] bg-[var(--kf-surface)] px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <IconRefresh className="h-3 w-3" />
                <span>下一词</span>
              </button>
              <button
                type="button"
                onClick={onStartPractice}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-orange-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-orange-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:bg-orange-500 dark:text-zinc-950 dark:hover:bg-orange-400"
              >
                <span className="font-mono">↵</span>
                <span>按 Enter 立刻开练</span>
                <IconArrowRight className="h-3 w-3" />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
              <span className="hidden sm:inline">直接敲击键盘体验</span>
              <span className="sm:hidden">点按单词或播放演示</span>
              <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                {typedCount}/{target.length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => selectWord(wordIndex + 1)}
                className="rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                换词
              </button>
              <button
                type="button"
                onClick={handleAutoDemo}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[var(--kf-border)] bg-[var(--kf-surface)] px-2.5 py-1 text-[11px] font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:bg-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
              >
                <IconPlayerPlay className="h-3 w-3 text-orange-600 dark:text-orange-400" />
                <span>{isAutoDemoing ? '停止' : '自动演示'}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
