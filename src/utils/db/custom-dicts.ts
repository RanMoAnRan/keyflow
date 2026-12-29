import type { ICustomDict, ICustomWord } from './custom-dict-db'
import { createCustomId, customDictDB, getLanguageCategory } from './custom-dict-db'
import { CHAPTER_LENGTH } from '@/constants'
import type { CustomDictEntry } from '@/resources/customDictionaryIndex'
import { CUSTOM_URL, INDEX_KEY, readIndex, register, toLookupUrl } from '@/resources/customDictionaryIndex'
import { idDictionaryMap } from '@/resources/dictionary'
import type { LanguageType, Word } from '@/typings'
import { clearReviewDictCache, resetSchedule } from '@/utils/review'
import { safeStorage } from '@/utils/safeStorage'
import { mutate } from 'swr'

const listeners = new Set<() => void>()

export function subscribeCustomDicts(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notifyCustomDictsChanged(dictIds: string[]) {
  register(idDictionaryMap, readIndex())
  dictIds.forEach((dictId) => {
    void mutate(CUSTOM_URL + dictId)
    void mutate(toLookupUrl(CUSTOM_URL + dictId))
    clearReviewDictCache(dictId)
  })
  resetSchedule()
  listeners.forEach((listener) => listener())
}

const byPlace = (a: ICustomWord, b: ICustomWord) => a.chapter - b.chapter || a.order - b.order || a.id.localeCompare(b.id)

async function buildEntry(dict: ICustomDict): Promise<CustomDictEntry> {
  const words = await customDictDB.words.where('dict').equals(dict.id).toArray()
  const chapterLengths: number[] = []
  const live = new Set<string>()
  const removed = new Set<string>()
  const renamed = new Map<string, string>()

  for (const word of words) {
    word.oldNames?.forEach((oldName) => {
      if (!word.deleted || !renamed.has(oldName)) renamed.set(oldName, word.name)
    })
    if (word.deleted) {
      removed.add(word.name)
      continue
    }
    live.add(word.name)
    while (chapterLengths.length <= word.chapter) chapterLengths.push(0)
    chapterLengths[word.chapter] += 1
  }

  live.forEach((name) => {
    removed.delete(name)
    renamed.delete(name)
  })

  return {
    id: dict.id,
    name: dict.name,
    description: dict.description,
    language: dict.language,
    languageCategory: dict.languageCategory,
    chapterLengths: chapterLengths.length > 0 ? chapterLengths : [0],
    chapterNames: dict.chapterNames,
    deletedAt: dict.deletedAt,
    ...(renamed.size > 0 ? { renamed: Object.fromEntries(renamed) } : {}),
    ...(removed.size > 0 ? { removed: Array.from(removed) } : {}),
  }
}

export async function refreshCustomDictIndex(changedDictIds?: string[]): Promise<CustomDictEntry[]> {
  const dicts = await customDictDB.dicts.toArray()
  const entries = await Promise.all(dicts.map(buildEntry))
  safeStorage.setItem(INDEX_KEY, JSON.stringify(entries))
  notifyCustomDictsChanged(changedDictIds ?? entries.map((e) => e.id))
  return entries
}

export function listCustomDictEntries(): CustomDictEntry[] {
  return readIndex().filter((entry) => !entry.deletedAt)
}

export async function readCustomWords(dictId: string, includeRemoved = false): Promise<Word[]> {
  const rows = await customDictDB.words.where('dict').equals(dictId).toArray()
  return rows
    .filter((row) => includeRemoved || !row.deleted)
    .sort(byPlace)
    .map((row) => ({
      name: row.name,
      trans: row.trans,
      usphone: row.usphone,
      ukphone: row.ukphone,
      notation: row.notation,
      chapter: row.chapter,
    }))
}

export async function readCustomWordRows(dictId: string): Promise<ICustomWord[]> {
  const rows = await customDictDB.words.where('dict').equals(dictId).toArray()
  return rows.filter((row) => !row.deleted).sort(byPlace)
}

export async function getCustomDictMeta(dictId: string): Promise<ICustomDict | undefined> {
  return customDictDB.dicts.get(dictId)
}

export type CreateCustomDictInput = {
  name: string
  description?: string
  language: LanguageType
  words: Array<{
    name: string
    trans: string[]
    usphone?: string
    ukphone?: string
    notation?: string
  }>
}

export async function createCustomDict(input: CreateCustomDictInput): Promise<string> {
  const id = createCustomId()
  const now = Date.now()
  const dict: ICustomDict = {
    id,
    name: input.name.trim() || '我的自定义词库',
    description: (input.description ?? '').trim() || `导入于 ${new Date(now).toLocaleDateString('zh-CN')}`,
    language: input.language,
    languageCategory: getLanguageCategory(input.language),
    createdAt: now,
    updatedAt: now,
  }

  const wordRows: ICustomWord[] = input.words
    .map((item, idx) => ({
      id: createCustomId('cw-'),
      dict: id,
      chapter: Math.floor(idx / CHAPTER_LENGTH),
      order: idx % CHAPTER_LENGTH,
      name: item.name.trim(),
      trans: item.trans.length > 0 ? item.trans : [''],
      usphone: (item.usphone ?? '').trim(),
      ukphone: (item.ukphone ?? '').trim(),
      notation: item.notation?.trim() || undefined,
      updatedAt: now,
    }))
    .filter((row) => row.name.length > 0)

  await customDictDB.transaction('rw', customDictDB.dicts, customDictDB.words, async () => {
    await customDictDB.dicts.put(dict)
    if (wordRows.length > 0) {
      await customDictDB.words.bulkPut(wordRows)
    }
  })

  await refreshCustomDictIndex([id])
  return id
}

export async function addWordToCustomDict(
  dictId: string,
  word: { name: string; trans: string[]; phonetic?: string; notation?: string },
): Promise<ICustomWord> {
  const rows = await readCustomWordRows(dictId)
  const last = rows[rows.length - 1]
  let chapter = 0
  let order = 0
  if (last) {
    const lastChapterCount = rows.filter((r) => r.chapter === last.chapter).length
    if (lastChapterCount >= CHAPTER_LENGTH) {
      chapter = last.chapter + 1
      order = 0
    } else {
      chapter = last.chapter
      order = last.order + 1
    }
  }
  const now = Date.now()
  const row: ICustomWord = {
    id: createCustomId('cw-'),
    dict: dictId,
    chapter,
    order,
    name: word.name.trim(),
    trans: word.trans.map((t) => t.trim()).filter(Boolean),
    usphone: (word.phonetic ?? '').trim(),
    ukphone: (word.phonetic ?? '').trim(),
    notation: word.notation?.trim() || undefined,
    updatedAt: now,
  }
  await customDictDB.words.put(row)
  await customDictDB.dicts.update(dictId, { updatedAt: now })
  await refreshCustomDictIndex([dictId])
  return row
}

export async function updateCustomWord(
  dictId: string,
  wordId: string,
  patch: { name: string; trans: string[]; phonetic?: string },
): Promise<void> {
  const existing = await customDictDB.words.get(wordId)
  if (!existing || existing.dict !== dictId) return
  const nextName = patch.name.trim()
  if (!nextName) return
  const oldNames = existing.name !== nextName ? Array.from(new Set([...(existing.oldNames ?? []), existing.name])) : existing.oldNames
  const now = Date.now()
  await customDictDB.words.update(wordId, {
    name: nextName,
    trans: patch.trans.map((t) => t.trim()).filter(Boolean),
    usphone: (patch.phonetic ?? existing.usphone).trim(),
    ukphone: (patch.phonetic ?? existing.ukphone).trim(),
    oldNames,
    updatedAt: now,
  })
  await customDictDB.dicts.update(dictId, { updatedAt: now })
  await refreshCustomDictIndex([dictId])
}

export async function deleteCustomWord(dictId: string, wordId: string): Promise<void> {
  const now = Date.now()
  await customDictDB.words.update(wordId, { deleted: true, updatedAt: now })
  await customDictDB.dicts.update(dictId, { updatedAt: now })
  await refreshCustomDictIndex([dictId])
}

export async function renameCustomDict(dictId: string, name: string, description?: string): Promise<void> {
  const trimmed = name.trim()
  if (!trimmed) return
  const update: Partial<ICustomDict> = { name: trimmed, updatedAt: Date.now() }
  if (description !== undefined) update.description = description.trim()
  await customDictDB.dicts.update(dictId, update)
  await refreshCustomDictIndex([dictId])
}

export async function deleteCustomDict(dictId: string): Promise<void> {
  const now = Date.now()
  await customDictDB.dicts.update(dictId, { deletedAt: now, updatedAt: now })
  await refreshCustomDictIndex([dictId])
}
