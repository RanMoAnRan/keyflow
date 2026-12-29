import useKeySounds from '@/hooks/useKeySounds'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import IconPlayerStop from '~icons/tabler/player-stop'
import IconVolume from '~icons/tabler/volume'

const ARTICLE_AUTO_SPEAK_KEY = 'articleAutoSpeak'

type TypingPracticePanelProps = {
  articleId: string
  paragraphs: string[]
  paragraphsZh?: string[]
  onFinishArticle?: (stats: { time: number; wpm: number; accuracy: number; wordCount: number }) => void
  speakingIndex?: number | null
  onToggleParagraphSpeech?: (index: number) => void
  onSpeakParagraph?: (index: number) => void
  canUseSpeech?: boolean
  onSpeechLocked?: () => void
}

function toPracticeSegments(paragraphs: string[]) {
  return paragraphs
    .map((segment) =>
      segment
        .replace(/[\p{P}\p{S}]/gu, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
}

const comparableCharMap: Record<string, string> = {
  '“': '"',
  '”': '"',
  '‘': "'",
  '’': "'",
  '—': '-',
  '–': '-',
  '‑': '-',
  ' ': ' ',
  '　': ' ',
}

function normalizeComparableChar(char: string) {
  return comparableCharMap[char] ?? char
}

function isSameIgnoreCase(left: string, right: string) {
  return normalizeComparableChar(left).toLocaleLowerCase() === normalizeComparableChar(right).toLocaleLowerCase()
}

function countCorrectChars(target: string, input: string) {
  const length = Math.min(target.length, input.length)
  let count = 0
  for (let index = 0; index < length; index += 1) {
    if (isSameIgnoreCase(target[index], input[index])) {
      count += 1
    }
  }
  return count
}

function isSegmentCompleted(target: string, input: string) {
  if (target.length !== input.length) {
    return false
  }
  for (let index = 0; index < target.length; index += 1) {
    if (!isSameIgnoreCase(target[index], input[index])) {
      return false
    }
  }
  return true
}

function isSegmentReached(target: string, input: string) {
  return input.length >= target.length
}

function applyAutoSpaces(target: string, input: string) {
  let next = ''
  for (const rawChar of input) {
    while (next.length < target.length && target[next.length] === ' ') {
      next += ' '
    }
    if (next.length >= target.length) {
      break
    }
    if (rawChar === ' ') {
      continue
    }
    next += rawChar
  }
  return next
}

export default function TypingPracticePanel({
  articleId,
  paragraphs,
  paragraphsZh,
  onFinishArticle,
  speakingIndex = null,
  onToggleParagraphSpeech,
  onSpeakParagraph,
  canUseSpeech = true,
  onSpeechLocked,
}: TypingPracticePanelProps) {
  const segments = useMemo(() => toPracticeSegments(paragraphs), [paragraphs])
  const [playKeySound, playWrongSound, playHintSound] = useKeySounds()
  const [currentIndex, setCurrentIndex] = useState(0)
  const [inputValues, setInputValues] = useState<string[]>([])
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [finishedAt, setFinishedAt] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [autoSpeak, setAutoSpeak] = useState(() => {
    try {
      return window.localStorage.getItem(ARTICLE_AUTO_SPEAK_KEY) === 'true'
    } catch {
      return false
    }
  })
  const activeInputRef = useRef<HTMLTextAreaElement | null>(null)
  const currentIndexRef = useRef(0)
  const caretPositionRef = useRef(0)
  const hasReportedFinishRef = useRef(false)
  const hasMountedAutoSpeakRef = useRef(false)

  const toggleAutoSpeak = () => {
    if (!canUseSpeech) {
      onSpeechLocked?.()
      return
    }
    setAutoSpeak((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(ARTICLE_AUTO_SPEAK_KEY, String(next))
      } catch {
        // ignore storage errors
      }
      if (next && !isFinished) {
        onSpeakParagraph?.(currentIndex)
      }
      return next
    })
  }

  const isFinished = currentIndex >= segments.length
  const typedChars = useMemo(() => inputValues.reduce((sum, value) => sum + value.length, 0), [inputValues])
  const correctChars = useMemo(
    () => segments.reduce((sum, segment, index) => sum + countCorrectChars(segment, inputValues[index] || ''), 0),
    [segments, inputValues],
  )
  const wrongCount = Math.max(0, typedChars - correctChars)
  const elapsedSeconds = startedAt ? Math.max(1, Math.round(((finishedAt ?? now) - startedAt) / 1000)) : 0
  const wpm = startedAt ? Math.max(1, Math.round((typedChars / 5 / elapsedSeconds) * 60)) : 0
  const accuracy = typedChars > 0 ? Math.round((correctChars / typedChars) * 100) : 100
  const completedParagraphs = isFinished ? segments.length : currentIndex
  const progress = segments.length > 0 ? Math.min(100, Math.round((completedParagraphs / segments.length) * 100)) : 0
  const typingTextClassName =
    'font-mono whitespace-normal text-[22px] leading-[2.4rem] tracking-[0.04em] [font-variant-ligatures:none] [font-kerning:none] [overflow-wrap:normal] [word-break:normal]'
  const customCaretClassName =
    'pointer-events-none absolute left-[-1px] top-[0.08em] h-[1.05em] w-[2px] animate-[caret-blink_1s_steps(1,end)_infinite] rounded-sm bg-orange-600 dark:bg-orange-500'
  const renderCaret = () => (
    <span aria-hidden className="relative inline-block h-[1.05em] w-0 align-middle [letter-spacing:0]">
      <span className={customCaretClassName} />
    </span>
  )
  const focusActiveInput = useCallback(
    (position?: number) => {
      if (isFinished) {
        return
      }
      const input = activeInputRef.current
      if (!input) {
        return
      }
      const value = input.value || ''
      const fallbackPosition = value.length
      const requestedPosition = position ?? caretPositionRef.current ?? fallbackPosition
      const nextPosition = Math.max(0, Math.min(requestedPosition, value.length))
      input.focus()
      input.setSelectionRange(nextPosition, nextPosition)
      caretPositionRef.current = nextPosition
    },
    [isFinished],
  )

  useEffect(() => {
    if (!startedAt || finishedAt) {
      return
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [startedAt, finishedAt])

  useEffect(() => {
    setCurrentIndex(0)
    currentIndexRef.current = 0
    caretPositionRef.current = 0
    setInputValues(segments.map(() => ''))
    setStartedAt(null)
    setFinishedAt(null)
    setNow(Date.now())
  }, [articleId, segments])

  useEffect(() => {
    if (isFinished || segments.length === 0) {
      return
    }
    focusActiveInput(caretPositionRef.current)
  }, [currentIndex, focusActiveInput, isFinished, segments.length])

  useEffect(() => {
    currentIndexRef.current = currentIndex
  }, [currentIndex])

  useEffect(() => {
    if (isFinished || segments.length === 0) {
      return
    }

    const handleGlobalPointerDown = (event: PointerEvent) => {
      const input = activeInputRef.current
      if (!input) {
        return
      }
      const target = event.target as Node | null
      if (target && input.contains(target)) {
        return
      }
      window.requestAnimationFrame(() => {
        focusActiveInput(caretPositionRef.current)
      })
    }

    document.addEventListener('pointerdown', handleGlobalPointerDown, true)
    return () => document.removeEventListener('pointerdown', handleGlobalPointerDown, true)
  }, [currentIndex, focusActiveInput, isFinished, segments.length])

  useEffect(() => {
    if (isFinished || segments.length === 0) {
      return
    }
    const segment = segments[currentIndex]
    const value = inputValues[currentIndex] || ''
    if (!isSegmentReached(segment, value)) {
      return
    }

    const nextIndex = currentIndex + 1
    if (nextIndex >= segments.length) {
      setFinishedAt((prev) => prev ?? Date.now())
      currentIndexRef.current = segments.length
      setCurrentIndex(segments.length)
      return
    }

    currentIndexRef.current = nextIndex
    caretPositionRef.current = 0
    setCurrentIndex(nextIndex)
    window.requestAnimationFrame(() => {
      focusActiveInput(0)
    })
  }, [currentIndex, focusActiveInput, inputValues, isFinished, segments])

  const handleInputChange = (index: number, nextValue: string) => {
    if (index !== currentIndexRef.current || isFinished) {
      return
    }

    if (!startedAt) {
      setStartedAt(Date.now())
    }

    const normalizedValue = nextValue.replace(/\r?\n/g, '')
    const currentValue = inputValues[index] || ''
    const isDeleting = normalizedValue.length < currentValue.length
    const segment = segments[index]

    let nextNormalizedValue = normalizedValue
    if (!isDeleting) {
      nextNormalizedValue = applyAutoSpaces(segment, nextNormalizedValue)
    }

    const normalizedWithinSegment = nextNormalizedValue.slice(0, segment.length)
    const reachedCurrentSegment = isSegmentReached(segment, normalizedWithinSegment)
    const nextStoredValue = reachedCurrentSegment ? normalizedWithinSegment : nextNormalizedValue

    if (!isDeleting && nextStoredValue.length > currentValue.length) {
      let hasWrong = false
      let hasCorrect = false

      for (let cursor = currentValue.length; cursor < nextStoredValue.length; cursor += 1) {
        if (!segment[cursor]) {
          break
        }
        if (isSameIgnoreCase(segment[cursor], nextStoredValue[cursor])) {
          hasCorrect = true
        } else {
          hasWrong = true
        }
      }

      if (hasWrong) {
        playWrongSound()
      } else if (hasCorrect) {
        if (reachedCurrentSegment && isSegmentCompleted(segment, nextStoredValue)) {
          playHintSound()
        } else {
          playKeySound()
        }
      }
    }

    caretPositionRef.current = Math.min(normalizedWithinSegment.length, segment.length)

    setInputValues((prev) => {
      const next = [...prev]
      next[index] = nextStoredValue
      return next
    })

    if (!reachedCurrentSegment) {
      return
    }
  }

  useEffect(() => {
    if (!hasMountedAutoSpeakRef.current) {
      hasMountedAutoSpeakRef.current = true
      return
    }
    if (canUseSpeech && autoSpeak && !isFinished && currentIndex < paragraphs.length) {
      onSpeakParagraph?.(currentIndex)
    }
    // Speak whenever advancing to a new paragraph with autoSpeak enabled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex])

  useEffect(() => {
    if (isFinished && segments.length > 0 && !hasReportedFinishRef.current) {
      hasReportedFinishRef.current = true
      const wordCount = paragraphs.join(' ').trim().split(/\s+/).filter(Boolean).length
      onFinishArticle?.({ time: elapsedSeconds, wpm, accuracy, wordCount })
    }
  }, [accuracy, elapsedSeconds, isFinished, onFinishArticle, paragraphs, segments.length, wpm])

  const onReset = () => {
    hasReportedFinishRef.current = false
    currentIndexRef.current = 0
    caretPositionRef.current = 0
    setCurrentIndex(0)
    setInputValues(segments.map(() => ''))
    setStartedAt(null)
    setFinishedAt(null)
    setNow(Date.now())
    window.requestAnimationFrame(() => {
      focusActiveInput(0)
    })
  }

  return (
    <section className="mt-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="flex flex-wrap items-center divide-x divide-zinc-200 dark:divide-zinc-800">
          <div className="pr-5">
            <p className="font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
              {Math.min(completedParagraphs + 1, segments.length)}/{segments.length}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">段落</p>
          </div>
          <div className="px-5">
            <p className="font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{progress}%</p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">完成度</p>
          </div>
          <div className="px-5">
            <p className="font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{wpm}</p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">WPM</p>
          </div>
          <div className="px-5">
            <p className="font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{accuracy}%</p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">准确率</p>
          </div>
          <div className="pl-5">
            <p className="font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{wrongCount}</p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">错误数</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onToggleParagraphSpeech && !isFinished && (
            <>
              <button
                type="button"
                onClick={toggleAutoSpeak}
                className={`inline-flex h-8 items-center justify-center rounded-lg border px-2.5 text-xs font-medium transition-colors focus:outline-none ${
                  autoSpeak
                    ? 'border-orange-500/50 bg-orange-500/10 text-orange-700 dark:border-orange-500/40 dark:text-orange-300'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                {autoSpeak ? '自动朗读：开' : '自动朗读：关'}
              </button>
              <button
                type="button"
                onClick={() => onToggleParagraphSpeech(currentIndex)}
                title="朗读当前段（快捷键 Ctrl + J）"
                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors focus:outline-none ${
                  speakingIndex === currentIndex
                    ? 'border-orange-500/50 bg-orange-500/10 text-orange-700 dark:border-orange-500/40 dark:text-orange-300'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
                }`}
              >
                {speakingIndex === currentIndex ? <IconPlayerStop className="h-3.5 w-3.5" /> : <IconVolume className="h-3.5 w-3.5" />}
                <span>{speakingIndex === currentIndex ? '停止' : '朗读当前段'}</span>
              </button>
            </>
          )}
          <button
            className="inline-flex h-8 items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            onClick={onReset}
            type="button"
          >
            重新开始
          </button>
        </div>
      </div>

      <div className="space-y-5">
        {segments.map((segment, index) => {
          const value = inputValues[index] || ''
          const isActive = index === currentIndex && !isFinished
          const isDone = isSegmentCompleted(segment, value)
          const isSpeaking = speakingIndex === index

          return (
            <div className="space-y-2" key={`${articleId}-practice-${index}`}>
              <div
                className={`relative rounded-xl border p-5 pt-9 transition-all ${
                  isSpeaking && !isActive
                    ? 'border-orange-500/60 bg-orange-50/40 shadow-[0_0_0_3px_rgba(234,88,12,0.08)] dark:border-orange-500/50 dark:bg-orange-500/10'
                    : isDone
                    ? 'border-emerald-300/70 bg-emerald-50/40 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                    : isActive
                    ? 'border-orange-500/80 bg-white shadow-[0_0_0_3px_rgba(234,88,12,0.10)] dark:border-orange-500/70 dark:bg-zinc-900/90 dark:shadow-[0_0_0_3px_rgba(249,115,22,0.14)]'
                    : 'border-zinc-200 bg-zinc-50/50 dark:border-zinc-800 dark:bg-zinc-900/40'
                }`}
                onClick={() => {
                  if (isActive) {
                    focusActiveInput(caretPositionRef.current)
                  }
                }}
              >
                <div className="absolute right-3 top-2.5 flex items-center gap-1.5">
                  {isActive && (
                    <span className="pointer-events-none rounded-md bg-orange-600/10 px-2 py-0.5 text-[10px] font-semibold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                      当前段落
                    </span>
                  )}
                  {onToggleParagraphSpeech && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(event) => {
                        event.stopPropagation()
                        onToggleParagraphSpeech(index)
                      }}
                      title={isSpeaking ? '停止朗读本段' : '朗读本段'}
                      className={`inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-[10px] font-medium transition-colors ${
                        isSpeaking
                          ? 'border-orange-500/50 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                          : 'border-zinc-200 bg-white/90 text-zinc-500 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                      }`}
                    >
                      {isSpeaking ? <IconPlayerStop className="h-3 w-3" /> : <IconVolume className="h-3 w-3" />}
                      <span>{isSpeaking ? '停止' : '朗读'}</span>
                    </button>
                  )}
                </div>
                <div className="relative">
                  <p className={typingTextClassName}>
                    {(() => {
                      let cursor = 0
                      const tokens = segment.match(/\S+|\s+/g) ?? []
                      return tokens.map((token, tokenIndex) => {
                        const isSpaceToken = /^\s+$/.test(token)
                        const tokenStart = cursor
                        cursor += token.length

                        return (
                          <span className={isSpaceToken ? '' : 'inline-block whitespace-nowrap'} key={`${index}-token-${tokenIndex}`}>
                            {token.split('').map((char, offset) => {
                              const charIndex = tokenStart + offset
                              const shouldShowCaret = isActive && charIndex === value.length
                              if (charIndex >= value.length) {
                                return (
                                  <span className="relative" key={`${index}-char-${charIndex}`}>
                                    {shouldShowCaret && <span className={customCaretClassName} />}
                                    <span className="text-zinc-400 dark:text-zinc-500">{char}</span>
                                  </span>
                                )
                              }
                              const isCorrect = isSameIgnoreCase(char, value[charIndex])
                              return (
                                <span className="relative" key={`${index}-char-${charIndex}`}>
                                  {shouldShowCaret && <span className={customCaretClassName} />}
                                  <span className={isCorrect ? 'text-green-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                                    {char}
                                  </span>
                                </span>
                              )
                            })}
                          </span>
                        )
                      })
                    })()}
                    {isActive && value.length >= segment.length && renderCaret()}
                  </p>

                  {isActive && (
                    <textarea
                      autoCapitalize="off"
                      autoComplete="off"
                      autoCorrect="off"
                      style={{ outline: 'none', boxShadow: 'none', border: 'none' }}
                      className={`kf-plain-textarea absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent p-0 text-transparent caret-transparent [-webkit-tap-highlight-color:transparent] ${typingTextClassName}`}
                      onChange={(event) => handleInputChange(index, event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                        } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'j') {
                          event.preventDefault()
                          onSpeakParagraph?.(index)
                        }
                      }}
                      onSelect={(event) => {
                        const input = event.currentTarget
                        caretPositionRef.current = input.selectionStart ?? input.value.length
                      }}
                      ref={activeInputRef}
                      spellCheck={false}
                      value={value}
                      wrap="soft"
                    />
                  )}
                </div>
              </div>

              {paragraphsZh?.[index] && <p className="px-1 text-sm leading-7 text-zinc-500 dark:text-zinc-400">{paragraphsZh[index]}</p>}
            </div>
          )
        })}
      </div>

      {isFinished && (
        <div className="rounded-xl border border-emerald-300/70 bg-emerald-50/70 p-4 text-sm font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          练习完成，耗时 {elapsedSeconds}s，WPM {wpm}，准确率 {accuracy}%。
        </div>
      )}
    </section>
  )
}
