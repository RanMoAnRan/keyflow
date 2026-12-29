import { getUTCUnixTimestamp } from '@/utils'
import type { Table } from 'dexie'
import Dexie from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'

export interface ICustomArticleText {
  id: string
  title: string
  paragraphs: string[]
  wordCount: number
  createdAt: number
}

export interface IArticlePracticeRecord {
  id: string
  articleId: string
  title: string
  timeStamp: number
  time: number
  wpm: number
  accuracy: number
  wordCount: number
}

class ArticleDB extends Dexie {
  texts!: Table<ICustomArticleText, string>
  records!: Table<IArticlePracticeRecord, string>

  constructor() {
    super('ArticleDB')
    this.version(1).stores({
      texts: 'id,createdAt',
      records: 'id,articleId,timeStamp',
    })
  }
}

export const articleDB = new ArticleDB()

function makeId(prefix: string) {
  return `${prefix}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export async function saveCustomArticle(input: { title: string; paragraphs: string[]; wordCount: number }): Promise<ICustomArticleText> {
  const row: ICustomArticleText = {
    id: makeId('art-'),
    title: input.title.trim() || '未命名英文文章',
    paragraphs: input.paragraphs,
    wordCount: input.wordCount,
    createdAt: Date.now(),
  }
  await articleDB.texts.put(row)
  return row
}

export async function deleteCustomArticle(id: string): Promise<void> {
  await articleDB.texts.delete(id)
}

export async function getCustomArticle(id: string): Promise<ICustomArticleText | undefined> {
  return articleDB.texts.get(id)
}

export function useCustomArticles(): ICustomArticleText[] | undefined {
  return useLiveQuery(() => articleDB.texts.orderBy('createdAt').reverse().toArray(), [])
}

export async function saveArticlePracticeRecord(input: {
  articleId: string
  title: string
  time: number
  wpm: number
  accuracy: number
  wordCount: number
}): Promise<IArticlePracticeRecord> {
  const record: IArticlePracticeRecord = {
    id: makeId('ar-'),
    articleId: input.articleId,
    title: input.title,
    timeStamp: getUTCUnixTimestamp(),
    time: input.time,
    wpm: input.wpm,
    accuracy: input.accuracy,
    wordCount: input.wordCount,
  }
  await articleDB.records.put(record)
  void import('./backup').then((m) => m.triggerAutoFolderBackup())
  return record
}

export function useArticlePracticeRecords(): IArticlePracticeRecord[] | undefined {
  return useLiveQuery(() => articleDB.records.orderBy('timeStamp').reverse().toArray(), [])
}

export type ArticleStats = {
  completedCount: number
  uniqueArticles: number
  totalWords: number
  totalTimeSec: number
  avgWpm: number
  dailyCounts: Record<string, number>
}

export async function getArticleStats(): Promise<ArticleStats> {
  const records = await articleDB.records.toArray()
  const uniqueIds = new Set<string>()
  const dailyCounts: Record<string, number> = {}
  let totalWords = 0
  let totalTimeSec = 0
  let wpmSum = 0

  for (const r of records) {
    uniqueIds.add(r.articleId)
    totalWords += r.wordCount
    totalTimeSec += r.time
    wpmSum += r.wpm
    const d = new Date(r.timeStamp * 1000)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    dailyCounts[key] = (dailyCounts[key] ?? 0) + 1
  }

  return {
    completedCount: records.length,
    uniqueArticles: uniqueIds.size,
    totalWords,
    totalTimeSec,
    avgWpm: records.length > 0 ? Math.round(wpmSum / records.length) : 0,
    dailyCounts,
  }
}
