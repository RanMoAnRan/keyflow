import type { WordPronunciationIconRef } from '@/components/WordPronunciationIcon'
import { WordPronunciationIcon } from '@/components/WordPronunciationIcon'
import { currentDictInfoAtom } from '@/store'
import type { Word } from '@/typings'
import { useAtomValue } from 'jotai'
import { useCallback, useRef } from 'react'

export default function WordCard({ word, isActive }: { word: Word; isActive: boolean }) {
  const wordPronunciationIconRef = useRef<WordPronunciationIconRef>(null)
  const currentLanguage = useAtomValue(currentDictInfoAtom).language

  const handlePlay = useCallback(() => {
    wordPronunciationIconRef.current?.play()
  }, [])

  return (
    <div
      className={`flex cursor-pointer select-text items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 transition-colors focus:outline-none ${
        isActive
          ? 'border-orange-500/50 bg-orange-50/60 dark:border-orange-500/40 dark:bg-orange-500/10'
          : 'border-zinc-200/70 bg-white hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:border-zinc-700 dark:hover:bg-zinc-900'
      }`}
      key={word.name}
      onClick={handlePlay}
    >
      <div className="min-w-0 flex-1">
        <p className="select-all font-mono text-base font-medium leading-6 text-zinc-900 dark:text-zinc-100">
          {['romaji', 'hapin'].includes(currentLanguage) ? word.notation : word.name}
        </p>
        <div className="mt-0.5 line-clamp-2 font-sans text-xs text-zinc-500 dark:text-zinc-400">{word.trans.join('；')}</div>
      </div>
      <WordPronunciationIcon word={word} lang={currentLanguage} className="h-7 w-7 shrink-0" ref={wordPronunciationIconRef} />
    </div>
  )
}
