import type { WordSchedule } from './schedule'
import { REVIEW_INTERVALS, addRecord, correctTime, countStreak, getScheduleKey, sortDueWords, toDay } from './schedule'
import { isTakenOut } from '@/resources/customDictionaryIndex'
import { idDictionaryMap } from '@/resources/dictionary'
import type { LanguageType, Word } from '@/typings'
import { db } from '@/utils/db'
import { isKnownWord } from '@/utils/db/known-words'
import type { IWordRecord } from '@/utils/db/record'
import { getAllNames, getCurrentName } from '@/utils/renamedWords'
import { wordListFetcher } from '@/utils/wordListFetcher'

export { REVIEW_INTERVALS }
export type { WordSchedule }

export const DAILY_REVIEW_LENGTH = 20
const CHUNK_LENGTH = 2000

type Schedule = {
  words: Map<string, WordSchedule>
  practiceDays: Set<number>
  lastId: number
  lastTime?: number
  recordCount: number
}

type SavedRecord = IWordRecord & { id: number }

const createSchedule = (): Schedule => ({ words: new Map(), practiceDays: new Set(), lastId: 0, recordCount: 0 })

let schedule = createSchedule()
let pendingRead: Promise<unknown> = Promise.resolve()

async function readNewRecords() {
  if ((await db.wordRecords.where(':id').belowOrEqual(schedule.lastId).count()) !== schedule.recordCount) {
    schedule = createSchedule()
  }

  for (;;) {
    const records = (await db.wordRecords.where(':id').above(schedule.lastId).limit(CHUNK_LENGTH).toArray()) as SavedRecord[]
    records.forEach((record) => {
      schedule.recordCount += 1
      schedule.lastId = record.id
      const timeStamp = correctTime(record.timeStamp, schedule.lastTime)
      if (timeStamp === undefined) return
      schedule.lastTime = timeStamp
      schedule.practiceDays.add(toDay(new Date(timeStamp * 1000)))
      const language = idDictionaryMap[record.dict]?.language
      if (!language) return
      const word = getCurrentName(record.dict, record.word)
      const key = getScheduleKey(language, word)
      schedule.words.set(key, addRecord(schedule.words.get(key), { ...record, word, timeStamp }, language))
    })
    if (records.length < CHUNK_LENGTH) return
  }
}

async function getSchedule(): Promise<Schedule> {
  const read = pendingRead.catch(() => undefined).then(readNewRecords)
  pendingRead = read
  await read
  return schedule
}

export function resetSchedule() {
  schedule = createSchedule()
}

export async function readPracticedWords(language: LanguageType): Promise<Set<string>> {
  const { words } = await getSchedule()
  return new Set(Array.from(words.values()).flatMap((item) => (item.language === language ? [item.word] : [])))
}

export type ReviewSummary = {
  dueCount: number
  streakDays: number
  totalPracticed: number
  toStrengthenCount: number
  learningCount: number
  masteredCount: number
  dueItems: WordSchedule[]
  availableLanguages: LanguageType[]
}

export async function getReviewSummary(language?: LanguageType): Promise<ReviewSummary> {
  const current = await getSchedule()
  const today = toDay(new Date())
  const streakDays = countStreak(current.practiceDays, today)

  const languageSet = new Set<LanguageType>()
  const dueItems: WordSchedule[] = []
  let totalPracticed = 0
  let toStrengthenCount = 0
  let learningCount = 0
  let masteredCount = 0

  current.words.forEach((item) => {
    if (isTakenOut(item.dict, item.word)) return
    if (isKnownWord({ name: item.word }, item.language)) return
    languageSet.add(item.language)
    if (language && item.language !== language) return

    totalPracticed += 1
    if (item.dueDay === Infinity) {
      masteredCount += 1
    } else if (item.dueDay <= today) {
      toStrengthenCount += 1
      dueItems.push(item)
    } else if (item.hasFailed) {
      toStrengthenCount += 1
    } else {
      learningCount += 1
    }
  })

  const sortedDue = sortDueWords(dueItems)
  return {
    dueCount: sortedDue.length,
    streakDays,
    totalPracticed,
    toStrengthenCount,
    learningCount,
    masteredCount,
    dueItems: sortedDue,
    availableLanguages: Array.from(languageSet),
  }
}

export type ReviewPracticeWord = Word & { dict: string }

const dictWordCache = new Map<string, Promise<Map<string, Word>>>()

async function getDictWordMap(dictId: string): Promise<Map<string, Word>> {
  const dict = idDictionaryMap[dictId]
  if (!dict) return new Map()
  let promise = dictWordCache.get(dictId)
  if (!promise) {
    promise = wordListFetcher(dict.url)
      .then((words) => {
        const map = new Map<string, Word>()
        for (const word of words) {
          if (!map.has(word.name)) {
            map.set(word.name, word)
          }
        }
        return map
      })
      .catch(() => new Map<string, Word>())
    dictWordCache.set(dictId, promise)
  }
  return promise
}

export function clearReviewDictCache(dictId?: string) {
  if (dictId) dictWordCache.delete(dictId)
  else dictWordCache.clear()
}

export async function loadDueReviewWords(language?: LanguageType, limit = DAILY_REVIEW_LENGTH): Promise<ReviewPracticeWord[]> {
  const summary = await getReviewSummary(language)
  const items = summary.dueItems.slice(0, limit)
  const uniqueDictIds = Array.from(new Set(items.flatMap((item) => [item.dict, ...(item.otherDicts ?? [])])))
  const dictMaps = new Map<string, Map<string, Word>>()

  await Promise.all(
    uniqueDictIds.map(async (dictId) => {
      dictMaps.set(dictId, await getDictWordMap(dictId))
    }),
  )

  return items.map((item) => {
    const candidateNames = [item.word, ...getAllNames(item.dict, item.word)]
    const candidateDicts = [item.dict, ...(item.otherDicts ?? [])]
    for (const dictId of candidateDicts) {
      const map = dictMaps.get(dictId)
      if (!map) continue
      for (const name of candidateNames) {
        const found = map.get(name)
        if (found) {
          return { ...found, dict: dictId }
        }
      }
    }
    return {
      name: item.word,
      trans: ['暂无释义'],
      usphone: '',
      ukphone: '',
      dict: item.dict,
    }
  })
}
