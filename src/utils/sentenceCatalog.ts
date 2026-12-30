import { getExampleUrl } from './wordListFetcher'
import { dictionaries } from '@/resources/dictionary'
import type { Dictionary, WordExample, WordExamples } from '@/typings'

export const SENTENCE_GROUP_SIZE = 10

export type SentenceItem = {
  word: string
  en: string
  zh: string
  form?: string | string[]
}

export function normalizeSentenceText(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–‐‑]/g, '-')
    .replace(/…/g, '...')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function isSentenceDictionary(dict: Dictionary | undefined): dict is Dictionary {
  return Boolean(dict && dict.language === 'en' && dict.languageCategory !== 'code' && getExampleUrl(dict.id))
}

export function getSentenceDictionaries(): Dictionary[] {
  const seen = new Set<string>()
  return dictionaries.filter((d) => {
    if (seen.has(d.id) || !isSentenceDictionary(d)) return false
    seen.add(d.id)
    return true
  })
}

export function extractSentencesFromExamples(examplesData: WordExamples | undefined): SentenceItem[] {
  if (!examplesData) return []
  const items: SentenceItem[] = []
  Object.entries(examplesData).forEach(([key, example]) => {
    const ex = example as WordExample | undefined
    if (!ex?.en || !ex?.zh) return
    const cleanWord = key.split('\t')[0].trim()
    const cleanEn = normalizeSentenceText(ex.en)
    if (cleanEn.length < 6 || cleanEn.length > 160) return
    items.push({
      word: cleanWord,
      en: cleanEn,
      zh: ex.zh.trim(),
      form: ex.form,
    })
  })
  return items
}

export function buildSentencePracticeUrl(dictId: string, groupIndex = 0, sentenceIndex = 0): string {
  const safeGroup = Math.max(0, groupIndex)
  const suffix = sentenceIndex > 0 ? `&sentence=${Math.max(0, sentenceIndex)}` : ''
  return `/sentence?dict=${encodeURIComponent(dictId)}&group=${safeGroup}${suffix}`
}

export function buildSentenceGalleryUrl(dictId?: string): string {
  return dictId ? `/sentence-gallery?dict=${encodeURIComponent(dictId)}` : '/sentence-gallery'
}
