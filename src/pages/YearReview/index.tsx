import { ProGateCard } from '@/components/ProGate'
import { idDictionaryMap } from '@/resources/dictionary'
import { db } from '@/utils/db'
import { articleDB } from '@/utils/db/articles'
import { knownWordsDB } from '@/utils/db/known-words'
import { sentenceDB } from '@/utils/db/sentences'
import { wordBookDB } from '@/utils/db/word-book'
import { useHasProAccess } from '@/utils/entitlements'
import { getReviewSummary } from '@/utils/review'
import { toDay } from '@/utils/review/schedule'
import { downloadYearReviewPng } from '@/utils/shareCard'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import IconArrowLeft from '~icons/tabler/arrow-left'
import IconCalendarStats from '~icons/tabler/calendar-stats'
import IconDownload from '~icons/tabler/download'

type YearReviewData = {
  year: number
  activeDays: number
  longestStreak: number
  totalWords: number
  uniqueWords: number
  masteredWords: number
  wordBookCount: number
  knownCount: number
  sentenceCount: number
  articleCount: number
  avgWpm: number
  avgAccuracy: number
  topDictName: string
  topDictCount: number
  topErrorKey: string
  peakMonth: string
  monthlyCounts: Array<{ month: number; count: number }>
}

function calcLongestStreak(days: Set<number>): number {
  const sorted = Array.from(days).sort((a, b) => a - b)
  let best = 0
  let current = 0
  let prev: number | null = null
  for (const day of sorted) {
    if (prev !== null && day === prev + 1) {
      current += 1
    } else {
      current = 1
    }
    if (current > best) best = current
    prev = day
  }
  return best
}

export default function YearReviewPage() {
  const hasPro = useHasProAccess()
  const year = 2026
  const [data, setData] = useState<YearReviewData | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true
    const startSec = Math.floor(new Date(year, 0, 1).getTime() / 1000)
    const endSec = Math.floor(new Date(year + 1, 0, 1).getTime() / 1000)

    Promise.all([
      db.wordRecords.where('timeStamp').between(startSec, endSec, true, false).toArray(),
      db.chapterRecords.where('timeStamp').between(startSec, endSec, true, false).toArray(),
      sentenceDB.records.where('timeStamp').between(startSec, endSec, true, false).toArray(),
      articleDB.records.where('timeStamp').between(startSec, endSec, true, false).toArray(),
      wordBookDB.words.count(),
      knownWordsDB.words.count(),
      getReviewSummary(),
    ])
      .then(([wordRecords, chapterRecords, sentenceRecords, articleRecords, wordBookCount, knownCount, reviewSummary]) => {
        if (!active) return
        const days = new Set<number>()
        const uniqueWords = new Set<string>()
        const dictCounts = new Map<string, number>()
        const keyErrors = new Map<string, number>()
        const monthly = Array.from({ length: 12 }, (_, idx) => ({ month: idx + 1, count: 0 }))

        let totalCorrectTimeMs = 0
        let totalMistakes = 0

        for (const r of wordRecords) {
          const d = new Date(r.timeStamp * 1000)
          days.add(toDay(d))
          uniqueWords.add(r.word)
          dictCounts.set(r.dict, (dictCounts.get(r.dict) ?? 0) + 1)
          monthly[d.getMonth()].count += 1
          totalCorrectTimeMs += r.timing.reduce((a, b) => a + b, 0)
          totalMistakes += r.wrongCount
          Object.values(r.mistakes || {})
            .flat()
            .forEach((k) => {
              const label = String(k).toUpperCase()
              if (label.trim()) keyErrors.set(label, (keyErrors.get(label) ?? 0) + 1)
            })
        }
        sentenceRecords.forEach((r) => days.add(toDay(new Date(r.timeStamp * 1000))))
        articleRecords.forEach((r) => days.add(toDay(new Date(r.timeStamp * 1000))))

        let topDictId = ''
        let topDictCount = 0
        dictCounts.forEach((count, id) => {
          if (count > topDictCount) {
            topDictId = id
            topDictCount = count
          }
        })

        let topErrorKey = '无'
        let topKeyCount = 0
        keyErrors.forEach((count, k) => {
          if (count > topKeyCount) {
            topErrorKey = k
            topKeyCount = count
          }
        })

        const totalTimeMin = totalCorrectTimeMs / 60000
        const chapterWpmValues = chapterRecords
          .filter((c) => c.time > 0 && c.wordCount > 0)
          .map((c) => Math.round((c.wordCount / c.time) * 60))
        const avgWpm =
          chapterWpmValues.length > 0
            ? Math.round(chapterWpmValues.reduce((a, b) => a + b, 0) / chapterWpmValues.length)
            : totalTimeMin > 0
            ? Math.round(wordRecords.length / totalTimeMin)
            : 0

        const totalWords = wordRecords.length
        const avgAccuracy =
          totalWords > 0 ? Math.max(0, Math.round((1 - totalMistakes / Math.max(totalWords * 5, totalMistakes + 1)) * 100)) : 0
        const peak = monthly.reduce((best, item) => (item.count > best.count ? item : best), monthly[0])

        setData({
          year,
          activeDays: days.size,
          longestStreak: calcLongestStreak(days),
          totalWords,
          uniqueWords: uniqueWords.size,
          masteredWords: reviewSummary.masteredCount,
          wordBookCount,
          knownCount,
          sentenceCount: sentenceRecords.length,
          articleCount: articleRecords.length,
          avgWpm,
          avgAccuracy,
          topDictName: topDictId ? idDictionaryMap[topDictId]?.name || topDictId : '',
          topDictCount,
          topErrorKey,
          peakMonth: peak.count > 0 ? `${peak.month} 月` : '—',
          monthlyCounts: monthly,
        })
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [year])

  const maxMonthly = data ? Math.max(1, ...data.monthlyCounts.map((m) => m.count)) : 1
  const isEmpty = Boolean(data && data.totalWords === 0 && data.sentenceCount === 0 && data.articleCount === 0)

  if (!hasPro) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex shrink-0 items-center gap-3 border-b border-[var(--kf-border)] px-6 py-4">
          <NavLink
            to="/analysis"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            title="返回数据统计"
          >
            <IconArrowLeft className="h-4 w-4" />
          </NavLink>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{year} 年度学习回顾</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">生成你的专属年度数据报告与高清分享海报</p>
          </div>
        </div>
        <ProGateCard
          title="解锁 2026 年度学习回顾与分享海报"
          description="汇总全年练习天数、最长连胜、词库分布、薄弱按键与高光月份，并一键导出高清 PNG 海报。"
          features={['完整 12 个月练习热力与趋势总结', '薄弱按键与主力词库深度画像', '一键导出高清年度回顾分享图']}
          backTo="/analysis"
          backLabel="返回数据统计"
        />
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
        <div className="flex items-center gap-3">
          <NavLink
            to="/analysis"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            title="返回数据统计"
          >
            <IconArrowLeft className="h-4 w-4" />
          </NavLink>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{year} 年度学习回顾</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">汇总你这一年在单词、句子与文章上的每一次练习</p>
          </div>
        </div>
        <button
          type="button"
          disabled={!data || isEmpty}
          onClick={() => data && downloadYearReviewPng(data)}
          className="my-btn-primary inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold disabled:opacity-40"
        >
          <IconDownload className="h-3.5 w-3.5" />
          保存年度回顾图
        </button>
      </div>

      <ScrollArea.Root className="min-h-0 flex-1 overflow-y-auto">
        <ScrollArea.Viewport className="h-full w-full px-6 py-8 [&>div]:!block">
          {isLoading ? (
            <div className="grid h-64 place-content-center text-xs text-zinc-500">正在汇总年度数据...</div>
          ) : isEmpty || !data ? (
            <div className="mx-auto flex max-w-lg flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
              <IconCalendarStats className="mb-3 h-8 w-8 text-zinc-400" />
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{year} 年暂无练习记录</p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">完成章节、句子或文章练习后，这里会自动生成你的专属年度报告</p>
              <NavLink to="/" className="my-btn-primary mt-5 inline-flex h-9 items-center px-4 text-xs font-semibold">
                去练习一章
              </NavLink>
            </div>
          ) : (
            <div className="mx-auto max-w-5xl space-y-6 pb-12">
              {/* Hero highlight card */}
              <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 p-8 text-zinc-50">
                <div className="absolute inset-x-0 top-0 h-1 bg-orange-600" />
                <p className="font-mono text-xs font-semibold uppercase tracking-widest text-orange-400">
                  KeyFlow · {data.year} Year in Review
                </p>
                <h2 className="mt-3 text-3xl font-bold tracking-tight md:text-4xl">
                  这一年，你坚持练习了 <span className="font-mono text-orange-400">{data.activeDays}</span> 天
                </h2>
                <p className="mt-2 text-sm text-zinc-400">
                  最长连续打卡 <strong className="font-mono text-zinc-100">{data.longestStreak}</strong> 天 · 累计练习{' '}
                  <strong className="font-mono text-zinc-100">{data.totalWords}</strong> 次单词 · 覆盖{' '}
                  <strong className="font-mono text-zinc-100">{data.uniqueWords}</strong> 个独立词条
                </p>
              </div>

              {/* 6 Metrics */}
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <p className="text-xs text-zinc-500">平均速度</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                    {data.avgWpm} <span className="text-xs font-normal text-zinc-400">WPM</span>
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <p className="text-xs text-zinc-500">估算正确率</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-orange-600 dark:text-orange-400">{data.avgAccuracy}%</p>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <p className="text-xs text-zinc-500">最常练习词库</p>
                  <p className="mt-2 truncate text-base font-semibold text-zinc-900 dark:text-zinc-50">{data.topDictName || '—'}</p>
                  {data.topDictCount > 0 && <p className="mt-0.5 font-mono text-[11px] text-zinc-400">{data.topDictCount} 次</p>}
                </div>
                <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <p className="text-xs text-zinc-500">句子 / 文章累计</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                    {data.sentenceCount} <span className="text-zinc-300 dark:text-zinc-700">/</span> {data.articleCount}
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <p className="text-xs text-zinc-500">生词 / 熟词收藏</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                    {data.wordBookCount} <span className="text-zinc-300 dark:text-zinc-700">/</span> {data.knownCount}
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <p className="text-xs text-zinc-500">最易错键 · 峰值月份</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                    {data.topErrorKey} <span className="text-sm font-normal text-zinc-400">· {data.peakMonth}</span>
                  </p>
                </div>
              </div>

              {/* Monthly bar chart */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/40">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">月度练词分布</h3>
                <div className="mt-6 grid h-40 grid-cols-12 items-end gap-2">
                  {data.monthlyCounts.map((item) => {
                    const pct = Math.max(item.count > 0 ? 6 : 2, Math.round((item.count / maxMonthly) * 100))
                    return (
                      <div key={item.month} className="flex h-full flex-col items-center justify-end gap-2">
                        <div
                          className={`w-full rounded-t-md transition-all ${
                            item.count > 0 ? 'bg-orange-500/85 hover:bg-orange-500' : 'bg-zinc-100 dark:bg-zinc-800'
                          }`}
                          style={{ height: `${pct}%` }}
                          title={`${item.month} 月：${item.count} 词`}
                        />
                        <span className="font-mono text-[10px] text-zinc-400">{item.month}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className="flex touch-none select-none bg-transparent" orientation="vertical"></ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </div>
  )
}
