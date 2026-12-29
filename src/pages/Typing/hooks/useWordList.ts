import { CHAPTER_LENGTH } from '@/constants'
import { currentChapterAtom, currentDictInfoAtom, missedPracticeAtom, practiceQueueAtom, reviewModeInfoAtom } from '@/store'
import type { Word, WordWithIndex } from '@/typings/index'
import { isKnownWord, useKnownWordsVersion } from '@/utils/db/known-words'
import { toTransList, wordListFetcher } from '@/utils/wordListFetcher'
import { useAtom, useAtomValue } from 'jotai'
import { useEffect, useMemo } from 'react'
import useSWR from 'swr'

export type UseWordListResult = {
  words: WordWithIndex[]
  isLoading: boolean
  error: Error | undefined
  skippedKnownCount: number
}

function normalizeWord(rawWord: unknown): (Word & { dict?: string }) | null {
  if (!rawWord || typeof rawWord !== 'object') {
    return null
  }

  const data = rawWord as Record<string, unknown>
  const name = typeof data.name === 'string' ? data.name.trim() : ''
  if (!name) {
    return null
  }

  return {
    name,
    trans: toTransList(data.trans),
    usphone: typeof data.usphone === 'string' ? data.usphone : '',
    ukphone: typeof data.ukphone === 'string' ? data.ukphone : '',
    notation: typeof data.notation === 'string' ? data.notation : undefined,
    chapter: typeof data.chapter === 'number' ? data.chapter : undefined,
    dict: typeof data.dict === 'string' ? data.dict : undefined,
  }
}

/**
 * Use word lists from practiceQueue, missedPractice, reviewMode, or the current dictionary chapter.
 */
export function useWordList(): UseWordListResult {
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const [currentChapter, setCurrentChapter] = useAtom(currentChapterAtom)
  const { isReviewMode, reviewRecord } = useAtomValue(reviewModeInfoAtom)
  const missedPractice = useAtomValue(missedPracticeAtom)
  const practiceQueue = useAtomValue(practiceQueueAtom)
  const knownVersion = useKnownWordsVersion()

  useEffect(() => {
    if (!practiceQueue && currentChapter >= currentDictInfo.chapterCount) {
      setCurrentChapter(0)
    }
  }, [currentChapter, currentDictInfo.chapterCount, practiceQueue, setCurrentChapter])

  const isMissedPractice =
    !practiceQueue &&
    !isReviewMode &&
    Boolean(missedPractice && missedPractice.dictId === currentDictInfo.id && missedPractice.chapter === currentChapter)
  const isFirstChapterFallback =
    !practiceQueue && !isMissedPractice && !isReviewMode && currentDictInfo.id === 'cet4' && currentChapter === 0

  const { data: wordList, error, isLoading } = useSWR(practiceQueue ? null : currentDictInfo.url, wordListFetcher)

  const { words, skippedKnownCount } = useMemo(() => {
    let rawWords: unknown[]
    let shouldFilterKnown = false

    if (practiceQueue) {
      rawWords = practiceQueue.words
      shouldFilterKnown = practiceQueue.mode === 'daily-review'
    } else if (isMissedPractice && missedPractice) {
      rawWords = missedPractice.words
    } else if (isReviewMode) {
      rawWords = reviewRecord?.words ?? []
    } else if (wordList) {
      const section = currentDictInfo.sections?.[currentChapter]
      if (section) {
        rawWords = wordList.slice(section.start, section.end)
      } else {
        rawWords = wordList.slice(currentChapter * CHAPTER_LENGTH, (currentChapter + 1) * CHAPTER_LENGTH)
      }
      shouldFilterKnown = true
    } else if (isFirstChapterFallback) {
      rawWords = firstChapter
      shouldFilterKnown = true
    } else {
      rawWords = []
    }

    const normalizedWords: WordWithIndex[] = []
    let skipped = 0

    rawWords.forEach((raw, index) => {
      const normalized = normalizeWord(raw)
      if (!normalized) return
      if (shouldFilterKnown && isKnownWord(normalized, currentDictInfo.language)) {
        skipped += 1
        return
      }
      normalizedWords.push({
        ...normalized,
        index,
      })
    })

    return { words: normalizedWords, skippedKnownCount: skipped }
    // knownVersion intentionally triggers recomputation when a word is marked/unmarked known
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    practiceQueue,
    isMissedPractice,
    missedPractice,
    isReviewMode,
    reviewRecord?.words,
    wordList,
    currentDictInfo.sections,
    currentDictInfo.language,
    currentChapter,
    isFirstChapterFallback,
    knownVersion,
  ])

  return { words, isLoading: practiceQueue ? false : isLoading, error, skippedKnownCount }
}

const firstChapter = [
  { name: 'cancel', trans: ['取消，撤销；删去'], usphone: "'kænsl", ukphone: "'kænsl" },
  { name: 'explosive', trans: ['爆炸的；极易引起争论的', '炸药'], usphone: "ɪk'splosɪv; ɪk'splozɪv", ukphone: "ɪk'spləusɪv" },
  { name: 'numerous', trans: ['众多的'], usphone: "'numərəs", ukphone: "'njuːmərəs" },
  { name: 'govern', trans: ['居支配地位，占优势', '统治，治理，支配'], usphone: "'ɡʌvɚn", ukphone: "'gʌvn" },
  { name: 'analyse', trans: ['分析；分解；解析'], usphone: "'æn(ə)laɪz", ukphone: "'ænəlaɪz" },
  { name: 'discourage', trans: ['使泄气，使灰心；阻止，劝阻'], usphone: "dɪs'kɝɪdʒ", ukphone: "dɪs'kʌrɪdʒ" },
  { name: 'resemble', trans: ['像，类似于'], usphone: "rɪ'zɛmbl", ukphone: "rɪ'zembl" },
  {
    name: 'remote',
    trans: ['遥远的；偏僻的；关系疏远的；脱离的；微乎其微的；孤高的，冷淡的；遥控的'],
    usphone: "rɪ'mot",
    ukphone: "rɪ'məut",
  },
  { name: 'salary', trans: ['薪金，薪水'], usphone: "'sæləri", ukphone: "'sæləri" },
  { name: 'pollution', trans: ['污染，污染物'], usphone: "pə'luʃən", ukphone: "pə'luːʃn" },
  { name: 'pretend', trans: ['装作，假装'], usphone: "prɪ'tɛnd", ukphone: "prɪ'tend" },
  { name: 'kettle', trans: ['水壶'], usphone: "'kɛtl", ukphone: "'ketl" },
  { name: 'wreck', trans: ['失事；残骸；精神或身体已垮的人', '破坏'], usphone: 'rɛk', ukphone: 'rek' },
  { name: 'drunk', trans: ['醉的；陶醉的'], usphone: 'drʌŋk', ukphone: 'drʌŋk' },
  { name: 'calculate', trans: ['计算；估计；计划'], usphone: "'kælkjulet", ukphone: "'kælkjuleɪt" },
  { name: 'persistent', trans: ['坚持的，不屈不挠的；持续不断的；反复出现的'], usphone: "pə'zɪstənt", ukphone: "pə'sɪstənt" },
  { name: 'sake', trans: ['缘故，理由'], usphone: 'sek', ukphone: 'seɪk' },
  { name: 'conceal', trans: ['把…隐藏起来，掩盖，隐瞒'], usphone: "kən'sil", ukphone: "kən'siːl" },
  { name: 'audience', trans: ['听众，观众，读者'], usphone: "'ɔdɪəns", ukphone: "'ɔːdiəns" },
  { name: 'meanwhile', trans: ['与此同时'], usphone: "'minwaɪl", ukphone: "'miːnwaɪl" },
]
