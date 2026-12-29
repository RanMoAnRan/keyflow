import { phoneticConfigAtom, phonicsConfigAtom } from '@/store'
import type { Word, WordWithIndex } from '@/typings'
import { analyzeWordSyllables } from '@/utils/phonics'
import { useAtomValue } from 'jotai'
import { Fragment, useMemo } from 'react'

const SYLLABLE_TONE_CLASSES = [
  'border-orange-200/90 bg-orange-50/75 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300',
  'border-sky-200/90 bg-sky-50/75 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300',
  'border-violet-200/90 bg-violet-50/75 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300',
  'border-emerald-200/90 bg-emerald-50/75 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
]

export type SyllableBarProps = {
  word: WordWithIndex | Word
  language: string
  isHiddenInDictation: boolean
}

export default function SyllableBar({ word, language, isHiddenInDictation }: SyllableBarProps) {
  const phonicsConfig = useAtomValue(phonicsConfigAtom)
  const phoneticConfig = useAtomValue(phoneticConfigAtom)
  const activeIpa = phoneticConfig.type === 'uk' ? word.ukphone || word.usphone : word.usphone || word.ukphone

  const segments = useMemo(() => {
    if (!phonicsConfig.showSyllable || language !== 'en' || !word.name) {
      return []
    }
    return analyzeWordSyllables(word.name.trim(), activeIpa)
  }, [activeIpa, language, phonicsConfig.showSyllable, word.name])

  const shouldRender = useMemo(() => {
    if (segments.length <= 1) return false
    const counts = new Map<number, number>()
    for (const seg of segments) {
      if (!seg.isWordPart) continue
      const next = (counts.get(seg.wordGroup) ?? 0) + 1
      if (next >= 2) return true
      counts.set(seg.wordGroup, next)
    }
    return false
  }, [segments])

  if (!shouldRender) {
    return null
  }

  let syllableColorCursor = 0

  return (
    <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5" aria-label="音节拆分">
      {segments.map((seg, idx) => {
        const prevSeg = idx > 0 ? segments[idx - 1] : null
        const showDot = Boolean(prevSeg && prevSeg.isWordPart && seg.isWordPart && prevSeg.wordGroup === seg.wordGroup)

        if (!seg.isWordPart) {
          return (
            <span key={`sep-${seg.start}`} className="mx-1 select-none font-mono text-sm text-zinc-300 dark:text-zinc-600">
              {seg.text.trim() || ' '}
            </span>
          )
        }

        const toneClass = SYLLABLE_TONE_CLASSES[syllableColorCursor % SYLLABLE_TONE_CLASSES.length]
        syllableColorCursor += 1
        const displayText = isHiddenInDictation ? '_'.repeat(seg.text.length) : seg.text

        return (
          <Fragment key={`syl-${seg.start}`}>
            {showDot && (
              <span aria-hidden className="select-none font-mono text-sm text-zinc-300 dark:text-zinc-600">
                ·
              </span>
            )}
            <span
              title={seg.isStressed ? '主重音音节' : undefined}
              className={`inline-flex items-center rounded-md border px-2.5 py-0.5 font-mono text-sm leading-snug tracking-wide transition-colors ${toneClass} ${
                seg.isStressed ? 'font-bold' : 'font-medium'
              }`}
            >
              {seg.isStressed && !isHiddenInDictation && (
                <span className="mr-0.5 text-xs opacity-75" aria-hidden>
                  ˈ
                </span>
              )}
              <span>{displayText}</span>
            </span>
          </Fragment>
        )
      })}
    </div>
  )
}
