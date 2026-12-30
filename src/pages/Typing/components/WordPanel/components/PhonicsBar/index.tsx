import { ProBadge } from '@/components/ProGate'
import Tooltip from '@/components/Tooltip'
import { phoneticConfigAtom, phonicsConfigAtom } from '@/store'
import type { Word, WordWithIndex } from '@/typings'
import { useHasProAccess } from '@/utils/entitlements'
import { type PhonicsChunkKind, analyzeWordPhonics } from '@/utils/phonics'
import { useAtomValue } from 'jotai'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import IconSparkles from '~icons/tabler/sparkles'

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

export type PhonicsBarProps = {
  word: WordWithIndex | Word
  language: string
  isHiddenInDictation: boolean
}

export default function PhonicsBar({ word, language, isHiddenInDictation }: PhonicsBarProps) {
  const hasPro = useHasProAccess()
  const phonicsConfig = useAtomValue(phonicsConfigAtom)
  const phoneticConfig = useAtomValue(phoneticConfigAtom)
  const activeIpa = phoneticConfig.type === 'uk' ? word.ukphone || word.usphone : word.usphone || word.ukphone

  const chunks = useMemo(() => {
    if (!hasPro || !phonicsConfig.showPhonics || language !== 'en' || isHiddenInDictation) {
      return []
    }
    return analyzeWordPhonics(word.name, activeIpa)
  }, [activeIpa, hasPro, isHiddenInDictation, language, phonicsConfig.showPhonics, word.name])

  if (language !== 'en' || isHiddenInDictation || !phonicsConfig.showPhonics) {
    return null
  }

  if (!hasPro) {
    return (
      <div className="mt-2.5 flex justify-center">
        <Link
          to="/go-premium"
          className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/90 bg-zinc-50/90 px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:border-orange-300 hover:bg-orange-50/70 hover:text-orange-700 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400 dark:hover:border-orange-500/40 dark:hover:bg-orange-500/10 dark:hover:text-orange-300"
        >
          <IconSparkles className="h-3 w-3 text-orange-500" />
          <span>自然拼读拆解</span>
          <ProBadge />
        </Link>
      </div>
    )
  }

  if (chunks.length === 0) {
    return null
  }

  return (
    <div className="mt-3 flex max-w-2xl flex-wrap items-center justify-center gap-1.5" aria-label="自然拼读拆解">
      {chunks.map((chunk, idx) => {
        if (chunk.text === '·') {
          return (
            <span key={`${idx}-sep`} className="mx-1 select-none text-xs text-zinc-300 dark:text-zinc-600">
              ·
            </span>
          )
        }
        const isSilent = chunk.kind === 'silent'
        return (
          <Tooltip key={`${idx}-${chunk.text}`} content={chunk.rule} placement="bottom">
            <div
              className={`inline-flex min-w-[2rem] cursor-help flex-col items-center justify-center rounded-lg border px-2 py-1 transition-colors ${
                CHUNK_STYLE_MAP[chunk.kind]
              }`}
            >
              <span className={`font-mono text-xs font-semibold leading-tight ${isSilent ? 'line-through decoration-zinc-400' : ''}`}>
                {chunk.text}
              </span>
              {chunk.ipa && <span className="mt-0.5 font-mono text-[10px] leading-none opacity-80">{isSilent ? '静音' : chunk.ipa}</span>}
            </div>
          </Tooltip>
        )
      })}
    </div>
  )
}
