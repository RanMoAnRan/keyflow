import HeatmapCharts from './components/HeatmapCharts'
import KeyboardWithBarCharts from './components/KeyboardWithBarCharts'
import LineCharts from './components/LineCharts'
import { useWordStats } from './hooks/useWordStats'
import { ProBadge } from '@/components/ProGate'
import { isOpenDarkModeAtom } from '@/store'
import type { ArticleStats } from '@/utils/db/articles'
import { getArticleStats } from '@/utils/db/articles'
import type { SentenceStats } from '@/utils/db/sentences'
import { getSentenceStats } from '@/utils/db/sentences'
import { useHasProAccess } from '@/utils/entitlements'
import type { ReviewSummary } from '@/utils/review'
import { getReviewSummary } from '@/utils/review'
import { downloadStatsCardPng } from '@/utils/shareCard'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import dayjs from 'dayjs'
import { useAtom } from 'jotai'
import { useEffect, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { NavLink, useNavigate } from 'react-router-dom'
import IconCalendarStats from '~icons/tabler/calendar-stats'
import IconShare from '~icons/tabler/share'

const Analysis = () => {
  const hasPro = useHasProAccess()
  const navigate = useNavigate()
  const [, setIsOpenDarkMode] = useAtom(isOpenDarkModeAtom)
  const [reviewSummary, setReviewSummary] = useState<ReviewSummary | null>(null)
  const [sentenceStats, setSentenceStats] = useState<SentenceStats | null>(null)
  const [articleStats, setArticleStats] = useState<ArticleStats | null>(null)

  const changeDarkModeState = () => {
    setIsOpenDarkMode((old) => !old)
  }

  useHotkeys(
    'ctrl+d',
    () => {
      changeDarkModeState()
    },
    { enableOnFormTags: true, preventDefault: true },
    [],
  )

  useEffect(() => {
    let active = true
    Promise.all([getReviewSummary(), getSentenceStats(), getArticleStats()])
      .then(([review, sentence, article]) => {
        if (!active) return
        setReviewSummary(review)
        setSentenceStats(sentence)
        setArticleStats(article)
      })
      .catch(() => {
        // ignore read failures
      })
    return () => {
      active = false
    }
  }, [])

  const { isEmpty, exerciseRecord, wordRecord, wpmRecord, accuracyRecord, wrongTimeRecord } = useWordStats(
    dayjs().subtract(1, 'year').unix(),
    dayjs().unix(),
  )

  const totalMemory = reviewSummary ? reviewSummary.toStrengthenCount + reviewSummary.learningCount + reviewSummary.masteredCount : 0
  const pctStrengthen = totalMemory > 0 && reviewSummary ? (reviewSummary.toStrengthenCount / totalMemory) * 100 : 0
  const pctLearning = totalMemory > 0 && reviewSummary ? (reviewSummary.learningCount / totalMemory) * 100 : 0
  const pctMastered = totalMemory > 0 && reviewSummary ? (reviewSummary.masteredCount / totalMemory) * 100 : 0

  const handleDownloadShare = () => {
    if (!hasPro) {
      navigate('/go-premium')
      return
    }
    downloadStatsCardPng({
      streakDays: reviewSummary?.streakDays ?? 0,
      totalPracticed: reviewSummary?.totalPracticed ?? 0,
      masteredCount: reviewSummary?.masteredCount ?? 0,
      toStrengthenCount: reviewSummary?.toStrengthenCount ?? 0,
      sentenceCount: sentenceStats?.totalCount ?? 0,
      articleCount: articleStats?.completedCount ?? 0,
    })
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">数据统计</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">记忆状态分布、句子与文章进度、练习热力图与错键分析</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadShare}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <IconShare className="h-3.5 w-3.5" />
            生成分享图
            {!hasPro && <ProBadge />}
          </button>
          <NavLink to="/year-review" className="my-btn-primary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold">
            <IconCalendarStats className="h-3.5 w-3.5" />
            2026 年度回顾
            {!hasPro && <ProBadge className="bg-white/20 text-white dark:bg-zinc-950/20 dark:text-zinc-950" />}
          </NavLink>
        </div>
      </div>

      <ScrollArea.Root className="min-h-0 flex-1 overflow-y-auto">
        <ScrollArea.Viewport className="h-full w-full p-6 pb-16 [&>div]:!block">
          {/* Memory distribution & Sentence/Article summary */}
          <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/40">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">单词记忆分布</h2>
                <NavLink to="/review" className="text-xs font-medium text-orange-600 hover:underline dark:text-orange-400">
                  去每日复习 →
                </NavLink>
              </div>
              <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                {totalMemory > 0 ? (
                  <>
                    <div className="bg-orange-500" style={{ width: `${pctStrengthen}%` }} title="待巩固" />
                    <div className="bg-amber-400" style={{ width: `${pctLearning}%` }} title="在记" />
                    <div className="bg-emerald-500" style={{ width: `${pctMastered}%` }} title="记牢" />
                  </>
                ) : null}
              </div>
              <div className="mt-4 grid grid-cols-4 gap-3 text-center">
                <div>
                  <p className="font-mono text-lg font-bold tabular-nums text-orange-600 dark:text-orange-400">
                    {reviewSummary?.toStrengthenCount ?? 0}
                  </p>
                  <p className="text-[11px] text-zinc-500">待巩固</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">
                    {reviewSummary?.learningCount ?? 0}
                  </p>
                  <p className="text-[11px] text-zinc-500">在记</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {reviewSummary?.masteredCount ?? 0}
                  </p>
                  <p className="text-[11px] text-zinc-500">记牢</p>
                </div>
                <div>
                  <p className="font-mono text-lg font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                    {reviewSummary?.streakDays ?? 0}
                    <span className="ml-0.5 text-[10px] font-normal text-zinc-400">天</span>
                  </p>
                  <p className="text-[11px] text-zinc-500">连续打卡</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">句子练习</span>
                  <NavLink to="/sentence" className="text-[11px] text-orange-600 hover:underline dark:text-orange-400">
                    去练习
                  </NavLink>
                </div>
                <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                  {sentenceStats?.totalCount ?? 0}
                  <span className="ml-1 text-xs font-normal text-zinc-400">句</span>
                </p>
                <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  今日 {sentenceStats?.todayCount ?? 0} 句 · 正确率 {sentenceStats?.avgAccuracy ?? 100}%
                </p>
              </div>
              <div className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">文章练习</span>
                  <NavLink to="/article-gallery" className="text-[11px] text-orange-600 hover:underline dark:text-orange-400">
                    去阅读
                  </NavLink>
                </div>
                <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                  {articleStats?.completedCount ?? 0}
                  <span className="ml-1 text-xs font-normal text-zinc-400">篇</span>
                </p>
                <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  累计 {articleStats?.totalWords ?? 0} 词 · 均速 {articleStats?.avgWpm ?? 0} WPM
                </p>
              </div>
            </div>
          </div>

          {isEmpty ? (
            <div className="grid h-64 place-content-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">暂无单词练习图表数据</p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">完成至少一个章节练习后，这里将自动生成热力图与趋势图</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/40 xl:col-span-2">
                <HeatmapCharts title="过去一年练习次数热力图" data={exerciseRecord} />
              </div>
              <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/40 xl:col-span-2">
                <HeatmapCharts title="过去一年练习词数热力图" data={wordRecord} />
              </div>
              <div className="h-80 overflow-hidden rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/40">
                <LineCharts title="过去一年 WPM 趋势图" name="WPM" data={wpmRecord} />
              </div>
              <div className="h-80 overflow-hidden rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/40">
                <LineCharts title="过去一年正确率趋势图" name="正确率(%)" data={accuracyRecord} suffix="%" />
              </div>
              <div className="h-80 overflow-hidden rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/40 xl:col-span-2">
                <KeyboardWithBarCharts title="按键错误次数排行" name="错误次数" data={wrongTimeRecord} />
              </div>
            </div>
          )}
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className="flex touch-none select-none bg-transparent" orientation="vertical"></ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </div>
  )
}

export default Analysis
