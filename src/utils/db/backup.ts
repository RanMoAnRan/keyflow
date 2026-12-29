import { db } from '.'
import type { IArticlePracticeRecord, ICustomArticleText } from './articles'
import { articleDB } from './articles'
import type { ICustomDict, ICustomWord } from './custom-dict-db'
import { customDictDB } from './custom-dict-db'
import { refreshCustomDictIndex } from './custom-dicts'
import { knownWordsDB } from './known-words'
import type { IChapterRecord, IReviewRecord, IWordBookEntry, IWordRecord } from './record'
import type { ISentenceRecord } from './sentences'
import { sentenceDB } from './sentences'
import { wordBookDB } from './word-book'
import { getCurrentDate } from '@/utils'
import { resetSchedule } from '@/utils/review'
import type { Table } from 'dexie'
import Dexie from 'dexie'
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate'

export type KeyFlowBackupV2 = {
  format: 'keyflow-backup'
  version: 2
  exportedAt: number
  data: {
    wordRecords: Array<IWordRecord & { id?: number }>
    chapterRecords: Array<IChapterRecord & { id?: number }>
    reviewRecords: IReviewRecord[]
    wordBook: IWordBookEntry[]
    knownWords: IWordBookEntry[]
    sentenceRecords: ISentenceRecord[]
    customArticles: ICustomArticleText[]
    articleRecords: IArticlePracticeRecord[]
    customDicts: ICustomDict[]
    customWords: ICustomWord[]
  }
}

export type BackupCounts = {
  wordRecords: number
  chapterRecords: number
  wordBook: number
  knownWords: number
  sentenceRecords: number
  articles: number
  customDicts: number
}

export type ImportSummary = {
  mode: 'merge' | 'replace'
  addedWords: number
  addedChapters: number
  addedWordBook: number
  addedKnown: number
  addedSentences: number
  addedArticles: number
  addedCustomDicts: number
}

let lastUndoSnapshot: KeyFlowBackupV2 | null = null

export function canUndoLastImport(): boolean {
  return lastUndoSnapshot !== null
}

async function captureSnapshot(): Promise<KeyFlowBackupV2> {
  const [
    wordRecords,
    chapterRecords,
    reviewRecords,
    wordBook,
    knownWords,
    sentenceRecords,
    customArticles,
    articleRecords,
    customDicts,
    customWords,
  ] = await Promise.all([
    db.wordRecords.toArray(),
    db.chapterRecords.toArray(),
    db.reviewRecords.toArray(),
    wordBookDB.words.toArray(),
    knownWordsDB.words.toArray(),
    sentenceDB.records.toArray(),
    articleDB.texts.toArray(),
    articleDB.records.toArray(),
    customDictDB.dicts.toArray(),
    customDictDB.words.toArray(),
  ])

  return {
    format: 'keyflow-backup',
    version: 2,
    exportedAt: Date.now(),
    data: {
      wordRecords,
      chapterRecords,
      reviewRecords,
      wordBook,
      knownWords,
      sentenceRecords,
      customArticles,
      articleRecords,
      customDicts,
      customWords,
    },
  }
}

function countsOf(snap: KeyFlowBackupV2): BackupCounts {
  return {
    wordRecords: snap.data.wordRecords.length,
    chapterRecords: snap.data.chapterRecords.length,
    wordBook: snap.data.wordBook.length,
    knownWords: snap.data.knownWords.length,
    sentenceRecords: snap.data.sentenceRecords.length,
    articles: snap.data.customArticles.length + snap.data.articleRecords.length,
    customDicts: snap.data.customDicts.length,
  }
}

export async function createFullBackupBlob(): Promise<{ blob: Blob; counts: BackupCounts }> {
  const snapshot = await captureSnapshot()
  const json = JSON.stringify(snapshot)
  const compressed = gzipSync(strToU8(json))
  return {
    blob: new Blob([compressed], { type: 'application/gzip' }),
    counts: countsOf(snapshot),
  }
}

export async function downloadFullBackup(): Promise<BackupCounts> {
  const { blob, counts } = await createFullBackupBlob()
  const { saveAs } = await import('file-saver')
  saveAs(blob, `KeyFlow-Backup-${getCurrentDate()}.json.gz`)
  return counts
}

function parseBackupJson(rawText: string): KeyFlowBackupV2 {
  const parsed = JSON.parse(rawText) as Record<string, unknown>
  if (parsed.format === 'keyflow-backup' && parsed.version === 2 && parsed.data && typeof parsed.data === 'object') {
    const d = parsed.data as Partial<KeyFlowBackupV2['data']>
    return {
      format: 'keyflow-backup',
      version: 2,
      exportedAt: Number(parsed.exportedAt) || Date.now(),
      data: {
        wordRecords: Array.isArray(d.wordRecords) ? d.wordRecords : [],
        chapterRecords: Array.isArray(d.chapterRecords) ? d.chapterRecords : [],
        reviewRecords: Array.isArray(d.reviewRecords) ? d.reviewRecords : [],
        wordBook: Array.isArray(d.wordBook) ? d.wordBook : [],
        knownWords: Array.isArray(d.knownWords) ? d.knownWords : [],
        sentenceRecords: Array.isArray(d.sentenceRecords) ? d.sentenceRecords : [],
        customArticles: Array.isArray(d.customArticles) ? d.customArticles : [],
        articleRecords: Array.isArray(d.articleRecords) ? d.articleRecords : [],
        customDicts: Array.isArray(d.customDicts) ? d.customDicts : [],
        customWords: Array.isArray(d.customWords) ? d.customWords : [],
      },
    }
  }

  // Fallback: legacy dexie-export-import payload
  const legacyData = (parsed.data as { data?: Array<{ tableName: string; rows: unknown[] }> } | undefined)?.data
  if (Array.isArray(legacyData)) {
    const getRows = (name: string) => legacyData.find((t) => t.tableName === name)?.rows ?? []
    return {
      format: 'keyflow-backup',
      version: 2,
      exportedAt: Date.now(),
      data: {
        wordRecords: getRows('wordRecords') as IWordRecord[],
        chapterRecords: getRows('chapterRecords') as IChapterRecord[],
        reviewRecords: getRows('reviewRecords') as IReviewRecord[],
        wordBook: [],
        knownWords: [],
        sentenceRecords: [],
        customArticles: [],
        articleRecords: [],
        customDicts: [],
        customWords: [],
      },
    }
  }

  throw new Error('无法识别的备份文件格式，请选择 KeyFlow 导出的 .json.gz 或 .json 备份文件。')
}

async function restoreSnapshot(snapshot: KeyFlowBackupV2) {
  await db.transaction('rw', db.wordRecords, db.chapterRecords, db.reviewRecords, async () => {
    await db.wordRecords.clear()
    await db.chapterRecords.clear()
    await db.reviewRecords.clear()
    if (snapshot.data.wordRecords.length) {
      await db.wordRecords.bulkAdd(
        snapshot.data.wordRecords.map(({ id: _id, ...rest }) => {
          void _id
          return rest
        }),
      )
    }
    if (snapshot.data.chapterRecords.length) {
      await db.chapterRecords.bulkAdd(
        snapshot.data.chapterRecords.map(({ id: _id, ...rest }) => {
          void _id
          return rest
        }),
      )
    }
    if (snapshot.data.reviewRecords.length) {
      await db.reviewRecords.bulkAdd(
        snapshot.data.reviewRecords.map(({ id: _id, ...rest }) => {
          void _id
          return rest
        }),
      )
    }
  })

  await wordBookDB.transaction('rw', wordBookDB.words, async () => {
    await wordBookDB.words.clear()
    if (snapshot.data.wordBook.length) await wordBookDB.words.bulkPut(snapshot.data.wordBook)
  })
  await knownWordsDB.transaction('rw', knownWordsDB.words, async () => {
    await knownWordsDB.words.clear()
    if (snapshot.data.knownWords.length) await knownWordsDB.words.bulkPut(snapshot.data.knownWords)
  })
  await sentenceDB.transaction('rw', sentenceDB.records, async () => {
    await sentenceDB.records.clear()
    if (snapshot.data.sentenceRecords.length) await sentenceDB.records.bulkPut(snapshot.data.sentenceRecords)
  })
  await articleDB.transaction('rw', articleDB.texts, articleDB.records, async () => {
    await articleDB.texts.clear()
    await articleDB.records.clear()
    if (snapshot.data.customArticles.length) await articleDB.texts.bulkPut(snapshot.data.customArticles)
    if (snapshot.data.articleRecords.length) await articleDB.records.bulkPut(snapshot.data.articleRecords)
  })
  await customDictDB.transaction('rw', customDictDB.dicts, customDictDB.words, async () => {
    await customDictDB.dicts.clear()
    await customDictDB.words.clear()
    if (snapshot.data.customDicts.length) await customDictDB.dicts.bulkPut(snapshot.data.customDicts)
    if (snapshot.data.customWords.length) await customDictDB.words.bulkPut(snapshot.data.customWords)
  })

  await refreshCustomDictIndex()
  resetSchedule()
}

export async function mergeOrReplaceBackupFile(file: File, mode: 'merge' | 'replace'): Promise<ImportSummary> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let rawText: string
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    rawText = strFromU8(gunzipSync(bytes))
  } else {
    rawText = strFromU8(bytes)
  }

  const incoming = parseBackupJson(rawText)
  lastUndoSnapshot = await captureSnapshot()

  if (mode === 'replace') {
    await restoreSnapshot(incoming)
    return {
      mode: 'replace',
      addedWords: incoming.data.wordRecords.length,
      addedChapters: incoming.data.chapterRecords.length,
      addedWordBook: incoming.data.wordBook.length,
      addedKnown: incoming.data.knownWords.length,
      addedSentences: incoming.data.sentenceRecords.length,
      addedArticles: incoming.data.customArticles.length + incoming.data.articleRecords.length,
      addedCustomDicts: incoming.data.customDicts.length,
    }
  }

  // Smart merge with deduplication by natural keys
  const existingWordKeys = new Set(lastUndoSnapshot.data.wordRecords.map((r) => `${r.word}\t${r.dict}\t${r.timeStamp}`))
  const wordsToAdd = incoming.data.wordRecords
    .filter((r) => !existingWordKeys.has(`${r.word}\t${r.dict}\t${r.timeStamp}`))
    .map(({ id: _id, ...rest }) => {
      void _id
      return rest
    })

  const existingChapterKeys = new Set(lastUndoSnapshot.data.chapterRecords.map((r) => `${r.dict}\t${r.chapter}\t${r.timeStamp}`))
  const chaptersToAdd = incoming.data.chapterRecords
    .filter((r) => !existingChapterKeys.has(`${r.dict}\t${r.chapter}\t${r.timeStamp}`))
    .map(({ id: _id, ...rest }) => {
      void _id
      return rest
    })

  const existingBookKeys = new Set(lastUndoSnapshot.data.wordBook.map((e) => `${e.language}\t${e.name}\t${e.notation}`))
  const bookToAdd = incoming.data.wordBook.filter((e) => !existingBookKeys.has(`${e.language}\t${e.name}\t${e.notation}`))

  const existingKnownKeys = new Set(lastUndoSnapshot.data.knownWords.map((e) => `${e.language}\t${e.name}\t${e.notation}`))
  const knownToAdd = incoming.data.knownWords.filter((e) => !existingKnownKeys.has(`${e.language}\t${e.name}\t${e.notation}`))

  const existingSentenceIds = new Set(lastUndoSnapshot.data.sentenceRecords.map((r) => r.id))
  const sentencesToAdd = incoming.data.sentenceRecords.filter((r) => !existingSentenceIds.has(r.id))

  const existingArtTextIds = new Set(lastUndoSnapshot.data.customArticles.map((r) => r.id))
  const artTextsToAdd = incoming.data.customArticles.filter((r) => !existingArtTextIds.has(r.id))
  const existingArtRecIds = new Set(lastUndoSnapshot.data.articleRecords.map((r) => r.id))
  const artRecsToAdd = incoming.data.articleRecords.filter((r) => !existingArtRecIds.has(r.id))

  const existingDictIds = new Set(lastUndoSnapshot.data.customDicts.map((d) => d.id))
  const dictsToAdd = incoming.data.customDicts.filter((d) => !existingDictIds.has(d.id))
  const existingDictWordIds = new Set(lastUndoSnapshot.data.customWords.map((w) => w.id))
  const dictWordsToAdd = incoming.data.customWords.filter((w) => !existingDictWordIds.has(w.id))

  await Promise.all([
    wordsToAdd.length ? db.wordRecords.bulkAdd(wordsToAdd) : Promise.resolve(),
    chaptersToAdd.length ? db.chapterRecords.bulkAdd(chaptersToAdd) : Promise.resolve(),
    bookToAdd.length ? wordBookDB.words.bulkPut(bookToAdd) : Promise.resolve(),
    knownToAdd.length ? knownWordsDB.words.bulkPut(knownToAdd) : Promise.resolve(),
    sentencesToAdd.length ? sentenceDB.records.bulkPut(sentencesToAdd) : Promise.resolve(),
    artTextsToAdd.length ? articleDB.texts.bulkPut(artTextsToAdd) : Promise.resolve(),
    artRecsToAdd.length ? articleDB.records.bulkPut(artRecsToAdd) : Promise.resolve(),
    dictsToAdd.length ? customDictDB.dicts.bulkPut(dictsToAdd) : Promise.resolve(),
    dictWordsToAdd.length ? customDictDB.words.bulkPut(dictWordsToAdd) : Promise.resolve(),
  ])

  await refreshCustomDictIndex()
  resetSchedule()

  return {
    mode: 'merge',
    addedWords: wordsToAdd.length,
    addedChapters: chaptersToAdd.length,
    addedWordBook: bookToAdd.length,
    addedKnown: knownToAdd.length,
    addedSentences: sentencesToAdd.length,
    addedArticles: artTextsToAdd.length + artRecsToAdd.length,
    addedCustomDicts: dictsToAdd.length,
  }
}

export async function undoLastImport(): Promise<void> {
  if (!lastUndoSnapshot) return
  const snap = lastUndoSnapshot
  lastUndoSnapshot = null
  await restoreSnapshot(snap)
}

// ---------- Local Folder Auto-Backup (File System Access API) ----------

const AUTO_BACKUP_FILENAME = 'keyflow-auto-backup.json.gz'

type DirHandleLike = {
  name: string
  queryPermission?: (opts: { mode: 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>
  requestPermission?: (opts: { mode: 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>
  getFileHandle: (
    name: string,
    opts?: { create?: boolean },
  ) => Promise<{
    createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>
  }>
}

interface BackupFolderRecord {
  id: 'dir'
  name: string
  handle: DirHandleLike
  lastSavedAt?: number
}

class BackupFolderDB extends Dexie {
  folders!: Table<BackupFolderRecord, string>

  constructor() {
    super('BackupFolderDB')
    this.version(1).stores({ folders: 'id' })
  }
}

const backupFolderDB = new BackupFolderDB()

export function isFolderBackupSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window
}

export async function getBackupFolderInfo(): Promise<{ name: string; lastSavedAt?: number } | null> {
  try {
    const rec = await backupFolderDB.folders.get('dir')
    return rec ? { name: rec.name, lastSavedAt: rec.lastSavedAt } : null
  } catch {
    return null
  }
}

async function writeBackupToHandle(handle: DirHandleLike): Promise<number> {
  const { blob } = await createFullBackupBlob()
  const fileHandle = await handle.getFileHandle(AUTO_BACKUP_FILENAME, { create: true })
  const writable = await fileHandle.createWritable()
  await writable.write(blob)
  await writable.close()
  const savedAt = Date.now()
  await backupFolderDB.folders.update('dir', { lastSavedAt: savedAt })
  return savedAt
}

export async function pickBackupFolder(): Promise<{ name: string; lastSavedAt: number }> {
  const win = window as unknown as { showDirectoryPicker?: (opts: { mode: 'readwrite' }) => Promise<DirHandleLike> }
  if (!win.showDirectoryPicker) {
    throw new Error('当前浏览器不支持选择本地文件夹，请使用最新版 Chrome / Edge 或手动导出备份。')
  }
  const handle = await win.showDirectoryPicker({ mode: 'readwrite' })
  await backupFolderDB.folders.put({ id: 'dir', name: handle.name, handle })
  const lastSavedAt = await writeBackupToHandle(handle)
  return { name: handle.name, lastSavedAt }
}

export async function syncBackupToFolder(): Promise<number> {
  const rec = await backupFolderDB.folders.get('dir')
  if (!rec) throw new Error('尚未绑定本地备份文件夹。')
  const permission = rec.handle.queryPermission ? await rec.handle.queryPermission({ mode: 'readwrite' }) : 'granted'
  if (permission !== 'granted') {
    const requested = rec.handle.requestPermission ? await rec.handle.requestPermission({ mode: 'readwrite' }) : 'denied'
    if (requested !== 'granted') {
      throw new Error('未获得文件夹写入权限，请重新授权或选择文件夹。')
    }
  }
  return writeBackupToHandle(rec.handle)
}

export async function disconnectBackupFolder(): Promise<void> {
  await backupFolderDB.folders.delete('dir')
}

let lastAutoBackupMs = 0
export function triggerAutoFolderBackup(): void {
  const now = Date.now()
  if (now - lastAutoBackupMs < 30_000) return
  lastAutoBackupMs = now
  void (async () => {
    try {
      const rec = await backupFolderDB.folders.get('dir')
      if (!rec) return
      const permission = rec.handle.queryPermission ? await rec.handle.queryPermission({ mode: 'readwrite' }) : 'denied'
      if (permission === 'granted') {
        await writeBackupToHandle(rec.handle)
      }
    } catch {
      // Silent background auto-backup
    }
  })()
}
