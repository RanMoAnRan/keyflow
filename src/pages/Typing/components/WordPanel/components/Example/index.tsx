import { ProBadge, ProInlineNotice } from '@/components/ProGate'
import { fontSizeConfigAtom, isTextSelectableAtom } from '@/store'
import type { WordExample, WordNoteKind } from '@/typings'
import { useHasProAccess } from '@/utils/entitlements'
import { splitAtWord } from '@/utils/exampleWord'
import { examplesFetcher, getExampleUrl, getNotesUrl, getWordLookupKey, notesFetcher } from '@/utils/wordListFetcher'
import { useAtomValue } from 'jotai'
import { useEffect, useState } from 'react'
import useSWR from 'swr'
import IconSparkles from '~icons/tabler/sparkles'

const loadedNotesUrls = new Set<string>()

const NOTE_KIND_META: Record<WordNoteKind, { label: string; className: string }> = {
  spell: {
    label: '拼读',
    className: 'bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300',
  },
  diff: {
    label: '辨析',
    className: 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300',
  },
  split: {
    label: '拆解',
    className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300',
  },
  use: {
    label: '用法',
    className: 'bg-orange-500/10 text-orange-700 border-orange-500/20 dark:text-orange-300',
  },
}

export function useDictExample(dictId: string | undefined, wordName: string | undefined, notation?: string) {
  const exampleUrl = dictId ? getExampleUrl(dictId) : undefined
  const { data: examples } = useSWR(exampleUrl ?? null, examplesFetcher, {
    revalidateOnFocus: false,
  })
  const key = wordName ? getWordLookupKey(wordName, notation) : undefined
  const example = examples && wordName && key ? examples[key] ?? examples[wordName] : undefined
  return { exampleUrl, examplesLoaded: examples !== undefined, example }
}

export function useDictNote(dictId: string | undefined, wordName: string | undefined, notation: string | undefined, enabled: boolean) {
  const notesUrl = dictId ? getNotesUrl(dictId) : undefined
  const shouldFetch = Boolean(notesUrl && (enabled || loadedNotesUrls.has(notesUrl)))
  const { data: notes, isLoading } = useSWR(shouldFetch ? notesUrl : null, notesFetcher, {
    revalidateOnFocus: false,
    onSuccess: () => {
      if (notesUrl) loadedNotesUrls.add(notesUrl)
    },
  })
  const key = wordName ? getWordLookupKey(wordName, notation) : undefined
  const note = notes && wordName && key ? notes[key] ?? notes[wordName] : undefined
  return { notesUrl, notesLoaded: notes !== undefined, isLoading, note }
}

function renderMaskedEnglish(example: WordExample, wordName: string, isMasked: boolean) {
  const form = example.form || wordName.toLowerCase()
  const parts = splitAtWord(example.en, form)

  return parts.map((part, index) => {
    if (!part.isWord) {
      return <span key={index}>{part.text}</span>
    }
    if (isMasked) {
      const blankLen = Math.max(4, Math.min(12, part.text.length))
      return (
        <span
          key={index}
          aria-label="隐藏单词"
          className="mx-0.5 inline-block select-none border-b-2 border-zinc-400/70 align-baseline font-mono text-transparent dark:border-zinc-500/80"
        >
          {'_'.repeat(blankLen)}
        </span>
      )
    }
    return (
      <span
        key={index}
        className="decoration-orange-500/35 font-semibold text-orange-600 underline decoration-2 underline-offset-4 dark:text-orange-400"
      >
        {part.text}
      </span>
    )
  })
}

export function NoteKindBadge({ kind }: { kind?: WordNoteKind }) {
  if (!kind) return null
  const meta = NOTE_KIND_META[kind]
  if (!meta) return null
  return (
    <span className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.className}`}>
      {meta.label}
    </span>
  )
}

type ExampleProps = {
  dictId: string
  wordName: string
  notation?: string
  showTrans: boolean
  isWordHidden: boolean
  isTabHeld: boolean
}

export default function Example({ dictId, wordName, notation, showTrans, isWordHidden, isTabHeld }: ExampleProps) {
  const hasPro = useHasProAccess()
  const { translateFont } = useAtomValue(fontSizeConfigAtom)
  const isTextSelectable = useAtomValue(isTextSelectableAtom)
  const [isNotePinned, setIsNotePinned] = useState(false)

  useEffect(() => {
    setIsNotePinned(false)
  }, [wordName, dictId])

  const { exampleUrl, examplesLoaded, example } = useDictExample(dictId, wordName, notation)
  const notesUrl = getNotesUrl(dictId)
  const isNotesOpen = isTabHeld || isNotePinned
  const { note, isLoading: isNoteLoading, notesLoaded } = useDictNote(dictId, wordName, notation, hasPro && isNotesOpen)

  const plainExampleText = example && !example.en ? example.ja || example.text : undefined
  const showSentence = Boolean(example && !(isWordHidden && plainExampleText))
  const hasNoteContent = Boolean(note && (note.m || (note.c && note.c.length > 0)))

  if (!exampleUrl && !notesUrl) {
    return null
  }

  return (
    <div
      className={`mx-auto mt-5 flex w-full max-w-2xl flex-col items-center gap-2.5 px-4 ${
        isTextSelectable ? 'select-text' : 'select-none'
      }`}
    >
      {showSentence && example ? (
        <div
          data-testid="example"
          className="w-full rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-4 py-3 text-center transition-colors dark:border-zinc-800/80 dark:bg-zinc-900/40"
        >
          <p
            className="font-sans leading-relaxed text-zinc-800 dark:text-zinc-200"
            style={{ fontSize: Math.min(Math.max(translateFont * 0.88, 14), 19) }}
          >
            {example.en ? renderMaskedEnglish(example, wordName, isWordHidden) : plainExampleText}
          </p>
          {showTrans && example.zh && <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{example.zh}</p>}
        </div>
      ) : (
        exampleUrl && !examplesLoaded && <div className="h-[3.5rem]" aria-hidden />
      )}

      {notesUrl && (
        <div className="flex w-full flex-col items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setIsNotePinned((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
              isNotesOpen
                ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                : 'border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200'
            }`}
          >
            <IconSparkles className="h-3.5 w-3.5 text-orange-500" />
            <span>{isNotePinned ? '收起搭配与助记' : '搭配 / 助记'}</span>
            {!hasPro && <ProBadge />}
            <kbd className="kf-kbd ml-0.5 text-[10px]">Tab</kbd>
          </button>

          {isNotesOpen &&
            (!hasPro ? (
              <div className="w-full">
                <ProInlineNotice
                  compact
                  title="AI 搭配与词根助记为 PRO 专享"
                  description="开通后长按 Tab 即可查看词根拆解、近义辨析与高频短语搭配。"
                />
              </div>
            ) : (
              <div className="w-full rounded-xl border border-orange-500/25 bg-white/95 px-4 py-3 text-left shadow-sm dark:border-orange-500/20 dark:bg-zinc-900/90">
                {isNoteLoading && !notesLoaded ? (
                  <p className="text-center text-xs text-zinc-400">正在加载搭配与助记...</p>
                ) : hasNoteContent && note ? (
                  <div className="space-y-2.5">
                    {note.m && (
                      <div className="flex items-start gap-2">
                        <NoteKindBadge kind={note.k} />
                        <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">{note.m}</p>
                      </div>
                    )}
                    {note.c && note.c.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 border-t border-zinc-100 pt-2 dark:border-zinc-800">
                        {note.c.map(([phrase, meaning], idx) => (
                          <div
                            key={`${phrase}-${idx}`}
                            className="inline-flex items-baseline gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50 px-2.5 py-1 text-xs dark:border-zinc-700/70 dark:bg-zinc-800/60"
                          >
                            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">{phrase}</span>
                            <span className="text-zinc-500 dark:text-zinc-400">{meaning}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-center text-xs text-zinc-400 dark:text-zinc-500">该词条暂无额外搭配或助记</p>
                )}
              </div>
            ))}
        </div>
      )}
    </div>
  )
}
