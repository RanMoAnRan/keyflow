import usePronunciationSound from '@/hooks/usePronunciation'
import { NoteKindBadge, useDictNote } from '@/pages/Typing/components/WordPanel/components/Example'
import { idDictionaryMap } from '@/resources/dictionary'
import { currentDictInfoAtom } from '@/store'
import type { WordWithIndex } from '@/typings'
import { toggleWordBook, useIsInWordBook } from '@/utils/db/word-book'
import { flip, offset, shift, useFloating, useHover, useInteractions, useRole } from '@floating-ui/react'
import { useAtomValue } from 'jotai'
import { useCallback, useState } from 'react'
import IconBookmark from '~icons/tabler/bookmark'
import IconBookmarkFilled from '~icons/tabler/bookmark-filled'

export default function WordChip({ word }: { word: WordWithIndex }) {
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const sourceDict = (word.dict && idDictionaryMap[word.dict]) || currentDictInfo
  const isSaved = useIsInWordBook(word, sourceDict.language)
  const [showTranslation, setShowTranslation] = useState(false)
  const { x, y, strategy, refs, context } = useFloating({
    open: showTranslation,
    onOpenChange: setShowTranslation,
    middleware: [offset(6), shift(), flip()],
  })
  const hover = useHover(context)
  const role = useRole(context, { role: 'tooltip' })
  const { getReferenceProps, getFloatingProps } = useInteractions([hover, role])
  const { play, stop } = usePronunciationSound(word.name, false)
  const { note } = useDictNote(sourceDict.id, word.name, word.notation, showTranslation)

  const onClickWord = useCallback(() => {
    stop()
    play()
  }, [play, stop])

  const onToggleBookmark = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation()
      await toggleWordBook(word, sourceDict)
    },
    [sourceDict, word],
  )

  return (
    <>
      <button
        ref={refs.setReference}
        className="word-chip select-all"
        {...getReferenceProps()}
        type="button"
        onClick={onClickWord}
        title={`朗读 ${word.name}`}
      >
        <span>{word.name}</span>
      </button>
      {showTranslation && (
        <div
          ref={refs.setFloating}
          className="word-chip-tooltip z-50 max-w-xs space-y-1.5 text-left"
          style={{
            position: strategy,
            top: y ?? 0,
            left: x ?? 0,
            width: 'max-content',
          }}
          {...getFloatingProps()}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="font-medium text-zinc-900 dark:text-zinc-100">{word.trans.join('；')}</div>
            <button
              type="button"
              onClick={onToggleBookmark}
              title={isSaved ? '移出生词本' : '加入生词本'}
              className="shrink-0 rounded p-0.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-orange-600 dark:hover:bg-zinc-800 dark:hover:text-orange-400"
            >
              {isSaved ? <IconBookmarkFilled className="h-3.5 w-3.5 text-orange-500" /> : <IconBookmark className="h-3.5 w-3.5" />}
            </button>
          </div>
          {note?.m && (
            <div className="flex items-start gap-1.5 border-t border-zinc-200/70 pt-1.5 text-[11px] leading-relaxed text-zinc-600 dark:border-zinc-700/70 dark:text-zinc-300">
              <NoteKindBadge kind={note.k} />
              <span>{note.m}</span>
            </div>
          )}
          {note?.c && note.c.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {note.c.slice(0, 3).map(([phrase, meaning], idx) => (
                <span
                  key={`${phrase}-${idx}`}
                  className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  <strong className="font-mono text-zinc-900 dark:text-zinc-100">{phrase}</strong> {meaning}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  )
}
