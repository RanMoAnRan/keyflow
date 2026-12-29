import type { IWordBookEntry } from './record'
import { entryKey, orFallback, removeEntries, toCurrentEntries, toEntry } from './word-book'
import type { Dictionary, LanguageType, Word } from '@/typings'
import { getCurrentSpelling } from '@/utils/renamedWords'
import type { Table } from 'dexie'
import Dexie, { liveQuery } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSyncExternalStore } from 'react'

/**
 * Isolated Dexie DB for words marked as known (skipped across all dictionaries & daily review).
 */
class KnownWordsDB extends Dexie {
  words!: Table<IWordBookEntry, [string, string, string]>

  constructor() {
    super('KnownWordsDB')
    this.version(1).stores({ words: '[language+name+notation],addedAt' })
  }
}

export const knownWordsDB = new KnownWordsDB()

const serializeKey = (language: LanguageType, name: string, notation?: string) => `${language}\t${name}\t${notation ?? ''}`

let knownKeysSet = new Set<string>()
let knownVersion = 0
const listeners = new Set<() => void>()

function emitChange() {
  knownVersion += 1
  listeners.forEach((listener) => listener())
}

function rebuildKnownSet(entries: IWordBookEntry[]) {
  const next = new Set<string>()
  for (const entry of entries) {
    next.add(serializeKey(entry.language, entry.name, entry.notation))
    const current = getCurrentSpelling(entry.dict, entry)
    if (current.name !== entry.name || (current.notation ?? '') !== (entry.notation ?? '')) {
      next.add(serializeKey(entry.language, current.name, current.notation))
    }
  }
  knownKeysSet = next
  emitChange()
}

// Keep in-memory Set synchronized with IndexedDB across tabs and components.
let started = false
function ensureSubscribed() {
  if (started) return
  started = true
  try {
    liveQuery(() => knownWordsDB.words.toArray()).subscribe({
      next: (entries) => rebuildKnownSet(entries),
      error: (error) => console.error('订阅熟词本时出错：', error),
    })
  } catch (error) {
    console.error('初始化熟词本监听失败：', error)
  }
}
ensureSubscribed()

function subscribe(listener: () => void) {
  ensureSubscribed()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useKnownWordsVersion(): number {
  return useSyncExternalStore(subscribe, () => knownVersion)
}

export function isKnownWord(word: Pick<Word, 'name' | 'notation'>, language: LanguageType): boolean {
  ensureSubscribed()
  return knownKeysSet.has(serializeKey(language, word.name, word.notation))
}

export function useIsKnownWord(word: Pick<Word, 'name' | 'notation'> | undefined, language: LanguageType): boolean {
  useKnownWordsVersion()
  if (!word?.name) return false
  return isKnownWord(word, language)
}

export function useKnownWords(): IWordBookEntry[] | null | undefined {
  return useLiveQuery(() => orFallback(() => knownWordsDB.words.orderBy('addedAt').reverse().toArray().then(toCurrentEntries), null), [])
}

export async function addKnownWord(word: Word, source: Pick<Dictionary, 'id' | 'language' | 'languageCategory'>): Promise<IWordBookEntry> {
  const entry = toEntry(word, source)
  knownKeysSet = new Set(knownKeysSet).add(serializeKey(entry.language, entry.name, entry.notation))
  emitChange()
  await knownWordsDB.words.put(entry)
  return entry
}

export async function removeKnownWord(word: Pick<Word, 'name' | 'notation'>, language: LanguageType): Promise<IWordBookEntry[]> {
  const removed = await removeEntries(knownWordsDB.words, language, word)
  const next = new Set(knownKeysSet)
  next.delete(serializeKey(language, word.name, word.notation))
  for (const entry of removed) {
    next.delete(serializeKey(entry.language, entry.name, entry.notation))
  }
  knownKeysSet = next
  emitChange()
  return removed
}

export async function restoreKnownWord(entries: IWordBookEntry[]): Promise<void> {
  if (entries.length === 0) return
  const next = new Set(knownKeysSet)
  for (const entry of entries) {
    next.add(serializeKey(entry.language, entry.name, entry.notation))
  }
  knownKeysSet = next
  emitChange()
  await knownWordsDB.words.bulkPut(entries)
}

export { entryKey }
