import { CUSTOM_URL, parseCustomUrl } from '@/resources/customDictionaryIndex'
import { idDictionaryMap } from '@/resources/dictionary'
import type { Word, WordExamples, WordNotes } from '@/typings'

/**
 * A full-width mark such as ， or ； has its own blank half. Many dictionaries put a space after it as well.
 */
export function tidyMeaning(meaning: string): string {
  return meaning.replace(/\s*([，；。、：？！])\s*/g, '$1')
}

export function toTransList(trans: unknown): string[] {
  if (Array.isArray(trans)) return trans.filter((item): item is string => typeof item === 'string').map(tidyMeaning)
  if (trans === null || trans === undefined || typeof trans === 'object') return []
  return [tidyMeaning(String(trans))]
}

export async function fetchJson<T>(url: string): Promise<T> {
  const URL_PREFIX: string = REACT_APP_DEPLOY_ENV === 'pages' ? '/qwerty-learner' : ''

  const response = await fetch(URL_PREFIX + url)
  if (!response.ok) throw new Error(`Failed to load ${url}: ${response.status}`)
  return response.json()
}

const supportsExampleResources = (dictId: string): boolean => {
  const dictionary = idDictionaryMap[dictId]
  return Boolean(dictionary && !dictionary.url.startsWith(CUSTOM_URL))
}

/** Lookup key in per-dictionary example/notes JSON. Japanese entries include notation to separate homophones. */
export function getWordLookupKey(wordName: string, notation?: string): string {
  return notation ? `${wordName.trim()}\t${notation.trim()}` : wordName
}

export function getExampleUrl(dictId: string): string | undefined {
  if (typeof EXAMPLES === 'undefined') return undefined
  if (!supportsExampleResources(dictId) || EXAMPLES.without.includes(dictId)) return undefined
  return `/examples/${encodeURIComponent(dictId)}.${EXAMPLES.version}.json`
}

export function getNotesUrl(dictId: string): string | undefined {
  if (typeof WORD_NOTES === 'undefined') return undefined
  if (!supportsExampleResources(dictId) || WORD_NOTES.without.includes(dictId)) return undefined
  return `/notes/${encodeURIComponent(dictId)}.${WORD_NOTES.version}.json`
}

export const examplesFetcher = (url: string) => fetchJson<WordExamples>(url)
export const notesFetcher = (url: string) => fetchJson<WordNotes>(url)

export async function wordListFetcher(url: string): Promise<Word[]> {
  if (url.startsWith(CUSTOM_URL)) {
    const { dictId, isAll } = parseCustomUrl(url)
    return (await import('./db/custom-dicts')).readCustomWords(dictId, isAll)
  }
  const words = await fetchJson<Word[]>(url)
  return words.map((word) => ({ ...word, trans: toTransList(word.trans) }))
}
