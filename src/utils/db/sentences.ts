import { getUTCUnixTimestamp } from '@/utils'
import { toDay } from '@/utils/review/schedule'
import type { Table } from 'dexie'
import Dexie from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'

export type SentenceMode = 'copy' | 'cloze' | 'translation'

export type SentenceMistake = {
  word: string
  count: number
  isPeeked?: boolean
}

export interface ISentenceRecord {
  id: string
  word: string
  dict: string
  mode: SentenceMode
  timeStamp: number
  time: number
  correctCount: number
  wrongCount: number
  mistakes: SentenceMistake[]
  isSkipped?: boolean
}

class SentenceDB extends Dexie {
  records!: Table<ISentenceRecord, string>

  constructor() {
    super('SentenceDB')
    this.version(1).stores({ records: 'id,timeStamp' })
  }
}

export const sentenceDB = new SentenceDB()

function makeRecordId() {
  return `${Date.now().toString(36).padStart(9, '0')}-${Math.random().toString(36).slice(2, 8)}`
}

export async function saveSentenceRecord(input: Omit<ISentenceRecord, 'id' | 'timeStamp'>): Promise<ISentenceRecord> {
  const record: ISentenceRecord = {
    ...input,
    id: makeRecordId(),
    timeStamp: getUTCUnixTimestamp(),
  }
  await sentenceDB.records.put(record)
  void import('./backup').then((m) => m.triggerAutoFolderBackup())
  return record
}

export function useSentenceRecords(): ISentenceRecord[] | undefined {
  return useLiveQuery(() => sentenceDB.records.orderBy('timeStamp').reverse().toArray(), [])
}

export type SentenceStats = {
  totalCount: number
  todayCount: number
  totalTimeSec: number
  avgAccuracy: number
  dailyCounts: Record<string, number>
}

export async function getSentenceStats(): Promise<SentenceStats> {
  const records = await sentenceDB.records.toArray()
  const today = toDay(new Date())
  const dailyCounts: Record<string, number> = {}
  let todayCount = 0
  let totalTimeMs = 0
  let totalCorrect = 0
  let totalWrong = 0

  for (const r of records) {
    const d = new Date(r.timeStamp * 1000)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    dailyCounts[key] = (dailyCounts[key] ?? 0) + 1
    if (toDay(d) === today) todayCount += 1
    totalTimeMs += r.time
    totalCorrect += r.correctCount
    totalWrong += r.wrongCount
  }

  const totalTyped = totalCorrect + totalWrong
  return {
    totalCount: records.length,
    todayCount,
    totalTimeSec: Math.round(totalTimeMs / 1000),
    avgAccuracy: totalTyped > 0 ? Math.round((totalCorrect / totalTyped) * 100) : 100,
    dailyCounts,
  }
}
