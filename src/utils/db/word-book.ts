import type { IWordBookEntry } from './record'
import type { Dictionary, LanguageType, Word } from '@/typings'
import { getAllSpellings, getCurrentSpelling } from '@/utils/renamedWords'
import type { Table } from 'dexie'
import Dexie from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'

/**
 * Isolated Dexie DB so RecordDB stays backward-compatible.
 */
class WordBookDB extends Dexie {
  words!: Table<IWordBookEntry, [string, string, string]>

  constructor() {
    super('WordBookDB')
    this.version(1).stores({ words: '[language+name+notation],addedAt' })
  }
}

export const wordBookDB = new WordBookDB()

export function entryKey(language: LanguageType, word: Pick<Word, 'name' | 'notation'>): [LanguageType, string, string] {
  return [language, word.name, word.notation ?? '']
}

type WordTable = Table<IWordBookEntry, [string, string, string]>
type WordSource = Pick<Dictionary, 'id' | 'language' | 'languageCategory'>

const getAllKeys = (language: LanguageType, word: Pick<Word, 'name' | 'notation'>) =>
  getAllSpellings(word).map((spelling) => entryKey(language, { ...word, ...spelling }))

function isEntryOf(entry: IWordBookEntry, language: LanguageType, ownKey: string): boolean {
  return [entry, { ...entry, ...getCurrentSpelling(entry.dict, entry) }].some((saved) => String(entryKey(language, saved)) === ownKey)
}

export async function findEntries(
  table: WordTable,
  language: LanguageType,
  word: Pick<Word, 'name' | 'notation'>,
): Promise<IWordBookEntry[]> {
  const keys = getAllKeys(language, word)
  const entries = await table.bulkGet(keys)
  return entries.filter((entry): entry is IWordBookEntry => Boolean(entry && isEntryOf(entry, language, String(keys[0]))))
}

export async function removeEntries(
  table: WordTable,
  language: LanguageType,
  word: Pick<Word, 'name' | 'notation'>,
): Promise<IWordBookEntry[]> {
  return table.db.transaction('rw', table, async () => {
    const entries = await findEntries(table, language, word)
    await table.bulkDelete(entries.map((entry) => entryKey(language, entry)))
    return entries
  })
}

export function toCurrentEntries(entries: IWordBookEntry[]): IWordBookEntry[] {
  const names = new Set(entries.map((entry) => JSON.stringify(entryKey(entry.language, entry))))
  return entries.flatMap((entry) => {
    const renamed = { ...entry, ...getCurrentSpelling(entry.dict, entry) }
    if (renamed.name === entry.name && renamed.notation === entry.notation) return [entry]
    const key = JSON.stringify(entryKey(entry.language, renamed))
    if (names.has(key)) return []
    names.add(key)
    return [renamed]
  })
}

export async function orFallback<T, F>(query: () => Promise<T>, fallback: F): Promise<T | F> {
  try {
    return await query()
  } catch (error) {
    console.error('读取单词列表时出错：', error)
    return fallback
  }
}

export function toEntry(word: Word, { id, language, languageCategory }: WordSource): IWordBookEntry {
  return {
    name: word.name,
    notation: word.notation ?? '',
    trans: word.trans,
    usphone: word.usphone ?? '',
    ukphone: word.ukphone ?? '',
    language,
    languageCategory,
    dict: id,
    addedAt: Date.now(),
  }
}

export function useWordBook(): IWordBookEntry[] | null | undefined {
  return useLiveQuery(() => orFallback(() => wordBookDB.words.orderBy('addedAt').reverse().toArray().then(toCurrentEntries), null), [])
}

export function useIsInWordBook(word: Pick<Word, 'name' | 'notation'> | undefined, language: LanguageType): boolean {
  const found = useLiveQuery(
    () => (word?.name ? orFallback(() => findEntries(wordBookDB.words, language, word).then((rows) => rows.length > 0), false) : false),
    [word?.name, word?.notation, language],
    false,
  )
  return Boolean(found)
}

export async function addToWordBook(word: Word, source: WordSource): Promise<IWordBookEntry> {
  const entry = toEntry(word, source)
  await wordBookDB.words.put(entry)
  return entry
}

export async function removeFromWordBook(word: Pick<Word, 'name' | 'notation'>, language: LanguageType): Promise<IWordBookEntry[]> {
  return removeEntries(wordBookDB.words, language, word)
}

export async function toggleWordBook(word: Word, source: WordSource): Promise<{ saved: boolean; removed: IWordBookEntry[] }> {
  const existing = await findEntries(wordBookDB.words, source.language, word)
  if (existing.length > 0) {
    const removed = await removeEntries(wordBookDB.words, source.language, word)
    return { saved: false, removed }
  }
  await addToWordBook(word, source)
  return { saved: true, removed: [] }
}

export async function restoreToWordBook(entries: IWordBookEntry[]): Promise<void> {
  if (entries.length === 0) return
  await wordBookDB.words.bulkPut(entries)
}
