import { ProGateCard } from '@/components/ProGate'
import { idDictionaryMap } from '@/resources/dictionary'
import { practiceQueueAtom } from '@/store'
import type { LanguageType } from '@/typings'
import { useKnownWordsVersion } from '@/utils/db/known-words'
import { useHasProAccess } from '@/utils/entitlements'
import type { ReviewSummary } from '@/utils/review'
import { DAILY_REVIEW_LENGTH, getReviewSummary, loadDueReviewWords } from '@/utils/review'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { useSetAtom } from 'jotai'
import { useCallback, useEffect, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import IconFlame from '~icons/tabler/flame'
import IconPlayerPlay from '~icons/tabler/player-play'
import IconRefresh from '~icons/tabler/refresh'
import IconRepeat from '~icons/tabler/repeat'

const LANGUAGE_LABELS: Partial<Record<LanguageType, string>> = {
  en: '英语',
  ja: '日语',
  romaji: '日语（罗马音）',
  de: '德语',
  code: '编程',
  id: '印尼语',
  kk: '哈萨克语',
  hapin: '哈萨克语',
  zh: '中文',
}

export default function DailyReviewPage() {
  const hasPro = useHasProAccess()
  const navigate = useNavigate()
  const setPracticeQueue = useSetAtom(practiceQueueAtom)
  const knownVersion = useKnownWordsVersion()
  const [selectedLang, setSelectedLang] = useState<LanguageType | undefined>(undefined)
  const [summary, setSummary] = useState<ReviewSummary | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isStarting, setIsStarting] = useState(false)

  const refreshSummary = useCallback(async () => {
    setIsLoading(true)
    try {
      const data = await getReviewSummary(selectedLang)
      setSummary(data)
    } finally {
      setIsLoading(false)
    }
  }, [selectedLang])

  useEffect(() => {
    if (!hasPro) return
    void refreshSummary()
  }, [hasPro, refreshSummary, knownVersion])

  const handleStartReview = async () => {
    if (!summary || summary.dueCount === 0 || isStarting) return
    setIsStarting(true)
    try {
      const words = await loadDueReviewWords(selectedLang, DAILY_REVIEW_LENGTH)
      if (words.length === 0) return
      setPracticeQueue({
        mode: 'daily-review',
        title: `每日复习（${words.length} 词）`,
        words,
      })
      navigate('/')
    } finally {
      setIsStarting(false)
    }
  }

  if (!hasPro) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--kf-border)] px-6 py-4">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">每日复习</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">按艾宾浩斯遗忘曲线自动安排到期单词复习</p>
          </div>
        </div>
        <ProGateCard
          title="解锁每日间隔重复复习"
          description="系统会根据你的每次练习自动按 1 / 2 / 4 / 7 / 15 / 30 天间隔安排到期单词，帮你把短期记忆变成长期肌肉记忆。"
          features={['自动计算每日到期复习词条', '智能跳过已标熟单词', '连续打卡与记忆分布追踪']}
          backTo="/"
          backLabel="返回打字练习"
        />
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">每日复习</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">按 1 / 2 / 4 / 7 / 15 / 30 天间隔自动安排到期单词，跳过已标熟词条</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshSummary()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <IconRefresh className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            刷新
          </button>
          <button
            type="button"
            disabled={!summary || summary.dueCount === 0 || isStarting}
            onClick={() => void handleStartReview()}
            className="my-btn-primary inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold disabled:opacity-40"
          >
            <IconPlayerPlay className="h-3.5 w-3.5" />
            {isStarting
              ? '准备词条中...'
              : `开始今日复习${summary && summary.dueCount > 0 ? ` (${Math.min(summary.dueCount, DAILY_REVIEW_LENGTH)})` : ''}`}
          </button>
        </div>
      </div>

      <ScrollArea.Root className="min-h-0 flex-1 overflow-y-auto">
        <ScrollArea.Viewport className="h-full w-full px-6 py-6 [&>div]:!block">
          {/* KPI cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">今日待复习</p>
              <p
                className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
                  summary && summary.dueCount > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-900 dark:text-zinc-50'
                }`}
              >
                {summary ? summary.dueCount : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
              <p className="flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                <IconFlame className="h-3.5 w-3.5 text-orange-500" />
                连续练习
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {summary ? `${summary.streakDays}` : '—'}
                <span className="ml-1 text-xs font-normal text-zinc-400">天</span>
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">在记词数</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {summary ? summary.learningCount : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">已记牢</p>
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {summary ? summary.masteredCount : '—'}
              </p>
            </div>
          </div>

          {/* Language filter pills */}
          {summary && summary.availableLanguages.length > 1 && (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedLang(undefined)}
                className={`rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                  selectedLang === undefined
                    ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                }`}
              >
                全部语种
              </button>
              {summary.availableLanguages.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setSelectedLang(lang)}
                  className={`rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                    selectedLang === lang
                      ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {LANGUAGE_LABELS[lang] || lang}
                </button>
              ))}
            </div>
          )}

          {/* Due words list */}
          <div className="mt-6">
            {isLoading && !summary ? (
              <div className="grid h-48 place-content-center text-xs text-zinc-500">正在计算复习计划...</div>
            ) : !summary || summary.totalPracticed === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 px-6 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
                <IconRepeat className="mb-3 h-7 w-7 text-zinc-400" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">还没有复习计划</p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">先完成至少一个章节练习，系统会自动按艾宾浩斯间隔排期</p>
                <NavLink to="/" className="my-btn-primary mt-5 inline-flex h-9 items-center px-4 text-xs font-semibold">
                  去打字练习
                </NavLink>
              </div>
            ) : summary.dueCount === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50/40 px-6 py-14 text-center dark:border-emerald-500/20 dark:bg-emerald-500/5">
                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">今日到期单词已全部完成</p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">继续保持连续打卡，明天系统会自动推送下一批需要巩固的词条</p>
                <NavLink
                  to="/gallery"
                  className="mt-5 inline-flex h-9 items-center rounded-lg border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  去词库学新词
                </NavLink>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                    待复习队列预览（前 {Math.min(summary.dueItems.length, 60)} 词）
                  </span>
                  <span className="font-mono text-[11px] text-zinc-400">单次最多练习 {DAILY_REVIEW_LENGTH} 词</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-zinc-100 bg-zinc-50/70 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
                        <th className="px-4 py-2.5">单词</th>
                        <th className="px-4 py-2.5">来源词库</th>
                        <th className="px-4 py-2.5">当前阶段</th>
                        <th className="px-4 py-2.5 text-right">历史错误</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {summary.dueItems.slice(0, 60).map((item) => (
                        <tr key={`${item.language}-${item.word}`} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40">
                          <td className="px-4 py-2.5 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">{item.word}</td>
                          <td className="px-4 py-2.5 text-zinc-500 dark:text-zinc-400">{idDictionaryMap[item.dict]?.name || item.dict}</td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                                item.hasFailed
                                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                  : 'border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                              }`}
                            >
                              {item.hasFailed ? '上次有误' : `第 ${item.step + 1} 轮`}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                            {item.mistakeCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className="flex touch-none select-none bg-transparent" orientation="vertical"></ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </div>
  )
}
