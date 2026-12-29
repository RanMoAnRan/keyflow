import TypingPracticePanel from './TypingPracticePanel'
import { ProBadge, ProGateCard, ProInlineNotice } from '@/components/ProGate'
import { findArticleById, getArticleCategoryLabel, getArticleLevelLabel } from '@/resources/articles'
import { getByline, libraryArticles } from '@/resources/libraryArticles'
import { useArticles } from '@/resources/useArticles'
import { pronunciationConfigAtom } from '@/store'
import { getCustomArticle, saveArticlePracticeRecord } from '@/utils/db/articles'
import { FREE_CURATED_ARTICLE_LIMIT, isArticleFree, useHasProAccess } from '@/utils/entitlements'
import { getSavedSentenceVoiceMode, speakParagraphsSequentially, speakSentence, stopSentenceSpeech } from '@/utils/sentenceVoice'
import { fetchJson } from '@/utils/wordListFetcher'
import { useAtomValue } from 'jotai'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import IconArrowNarrowRight from '~icons/tabler/arrow-narrow-right'
import IconKeyboard from '~icons/tabler/keyboard'
import IconPlayerStop from '~icons/tabler/player-stop'
import IconVolume from '~icons/tabler/volume'

type UnifiedArticle = {
  id: string
  title: string
  titleZh?: string
  levelLabel: string
  categoryLabel: string
  metaText: string
  tags: string[]
  paragraphs: string[]
  paragraphsZh?: string[]
}

const LIB_LEVEL_LABELS: Record<1 | 2 | 3, string> = { 1: '入门', 2: '进阶', 3: '高级' }
const LIB_KIND_LABELS: Record<string, string> = {
  fable: '寓言',
  life: '生活',
  classic: '经典',
  poem: '诗歌',
  speech: '演讲',
  tech: '技术',
  story: '故事',
  nonfiction: '非虚构',
  science: '科学',
}

export default function ArticlePage() {
  const LAST_ARTICLE_ID_KEY = 'keyflow:last-article-id'
  const { id } = useParams()
  const isLibArticle = Boolean(id?.startsWith('lib-'))
  const isCustomArticle = Boolean(id?.startsWith('custom-'))
  const rawId = id ? (isLibArticle ? id.slice(4) : isCustomArticle ? id.slice(7) : id) : undefined

  const pronunciationConfig = useAtomValue(pronunciationConfigAtom)
  const hasPro = useHasProAccess()
  const { articles, error: curatedError, isLoading: curatedLoading } = useArticles()
  const [isTypingPracticeOpen, setIsTypingPracticeOpen] = useState(true)
  const [externalArticle, setExternalArticle] = useState<UnifiedArticle | null>(null)
  const [externalLoading, setExternalLoading] = useState(false)
  const [externalError, setExternalError] = useState(false)
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null)
  const [isReadingAll, setIsReadingAll] = useState(false)
  const [showSpeechLockedTip, setShowSpeechLockedTip] = useState(false)

  useEffect(() => {
    if (!isLibArticle && !isCustomArticle) {
      setExternalArticle(null)
      setExternalError(false)
      setExternalLoading(false)
      return
    }
    let active = true
    setExternalLoading(true)
    setExternalError(false)

    if (isLibArticle && rawId) {
      const meta = libraryArticles.find((item) => item.id === rawId)
      if (!meta) {
        setExternalError(true)
        setExternalLoading(false)
        return
      }
      fetchJson<Array<Array<{ en: string; zh: string }>>>(`/article-texts/${encodeURIComponent(rawId)}.json`)
        .then((paras) => {
          if (!active) return
          setExternalArticle({
            id: `lib-${meta.id}`,
            title: meta.title,
            titleZh: meta.titleZh,
            levelLabel: LIB_LEVEL_LABELS[meta.level],
            categoryLabel: LIB_KIND_LABELS[meta.kind] || meta.kind,
            metaText: getByline(meta, false) || `${meta.wordCount} 词`,
            tags: [`${meta.wordCount} 词`, `${meta.lineCount} 句`],
            paragraphs: paras.map((group) => group.map((s) => s.en).join(' ')).filter(Boolean),
            paragraphsZh: paras.map((group) => group.map((s) => s.zh).join('')),
          })
        })
        .catch(() => {
          if (active) setExternalError(true)
        })
        .finally(() => {
          if (active) setExternalLoading(false)
        })
    } else if (isCustomArticle && rawId) {
      getCustomArticle(rawId)
        .then((row) => {
          if (!active) return
          if (!row) {
            setExternalError(true)
            return
          }
          setExternalArticle({
            id: `custom-${row.id}`,
            title: row.title,
            levelLabel: '自定义',
            categoryLabel: '我的文章',
            metaText: new Date(row.createdAt).toLocaleDateString('zh-CN'),
            tags: [`${row.wordCount} 词`, `${row.paragraphs.length} 段`],
            paragraphs: row.paragraphs,
          })
        })
        .catch(() => {
          if (active) setExternalError(true)
        })
        .finally(() => {
          if (active) setExternalLoading(false)
        })
    }

    return () => {
      active = false
    }
  }, [isCustomArticle, isLibArticle, rawId])

  const curatedArticle = useMemo<UnifiedArticle | null>(() => {
    if (isLibArticle || isCustomArticle) return null
    const found = findArticleById(articles, id)
    if (!found) return null
    return {
      id: found.id,
      title: found.title,
      titleZh: found.titleZh,
      levelLabel: getArticleLevelLabel(found.level),
      categoryLabel: getArticleCategoryLabel(found.category),
      metaText: found.updatedAt,
      tags: found.tags,
      paragraphs: found.paragraphs,
      paragraphsZh: found.paragraphsZh,
    }
  }, [articles, id, isCustomArticle, isLibArticle])

  const currentArticle = isLibArticle || isCustomArticle ? externalArticle : curatedArticle
  const isLoading = isLibArticle || isCustomArticle ? externalLoading : curatedLoading
  const error = isLibArticle || isCustomArticle ? externalError : Boolean(curatedError)

  const accent = pronunciationConfig.type === 'uk' ? 'uk' : 'us'

  const stopAllSpeech = useCallback(() => {
    stopSentenceSpeech()
    setSpeakingIndex(null)
    setIsReadingAll(false)
  }, [])

  useEffect(() => {
    if (currentArticle?.id) {
      window.localStorage.setItem(LAST_ARTICLE_ID_KEY, currentArticle.id)
    }
    stopAllSpeech()
  }, [currentArticle?.id, stopAllSpeech])

  useEffect(() => {
    return () => {
      stopSentenceSpeech()
    }
  }, [])

  const handleToggleReadAll = useCallback(() => {
    if (!hasPro) {
      setShowSpeechLockedTip(true)
      return
    }
    if (!currentArticle || currentArticle.paragraphs.length === 0) return
    if (isReadingAll) {
      stopAllSpeech()
      return
    }
    setIsReadingAll(true)
    speakParagraphsSequentially(currentArticle.paragraphs, {
      startIndex: 0,
      mode: getSavedSentenceVoiceMode(),
      accent,
      volume: pronunciationConfig.volume,
      rate: pronunciationConfig.rate,
      onParagraphChange: (index) => setSpeakingIndex(index),
      onFinish: () => {
        setSpeakingIndex(null)
        setIsReadingAll(false)
      },
    })
  }, [accent, currentArticle, hasPro, isReadingAll, pronunciationConfig.rate, pronunciationConfig.volume, stopAllSpeech])

  const handleSpeakParagraph = useCallback(
    (index: number) => {
      if (!hasPro) {
        setShowSpeechLockedTip(true)
        return
      }
      if (!currentArticle) return
      const text = currentArticle.paragraphs[index]
      if (!text) return
      setIsReadingAll(false)
      setSpeakingIndex(index)
      speakSentence(text, {
        mode: getSavedSentenceVoiceMode(),
        accent,
        volume: pronunciationConfig.volume,
        rate: pronunciationConfig.rate,
        onEnd: () => {
          setSpeakingIndex((prev) => (prev === index ? null : prev))
        },
      })
    },
    [accent, currentArticle, hasPro, pronunciationConfig.rate, pronunciationConfig.volume],
  )

  const handleToggleParagraphSpeech = useCallback(
    (index: number) => {
      if (speakingIndex === index && !isReadingAll) {
        stopAllSpeech()
      } else {
        handleSpeakParagraph(index)
      }
    },
    [handleSpeakParagraph, isReadingAll, speakingIndex, stopAllSpeech],
  )

  const handleFinishArticle = useCallback(
    (stats: { time: number; wpm: number; accuracy: number; wordCount: number }) => {
      if (!currentArticle) return
      void saveArticlePracticeRecord({
        articleId: currentArticle.id,
        title: currentArticle.title,
        time: stats.time,
        wpm: stats.wpm,
        accuracy: stats.accuracy,
        wordCount: stats.wordCount,
      })
    },
    [currentArticle],
  )

  if (error) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden p-8">
        <div className="grid h-64 place-content-center rounded-xl border border-rose-200 bg-rose-50/70 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          文章数据加载失败，请返回文章库重试
        </div>
      </div>
    )
  }

  if (isLoading || !currentArticle) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden p-8">
        <div className="grid h-64 place-content-center rounded-xl border border-zinc-200 bg-zinc-50/70 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
          正在加载文章内容...
        </div>
      </div>
    )
  }

  if (!hasPro && !isArticleFree(currentArticle.id, articles)) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--kf-border)] px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">文章精读</h1>
            <span className="text-zinc-300 dark:text-zinc-700">/</span>
            <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">{currentArticle.title}</span>
          </div>
          <Link
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            to="/article-gallery"
          >
            返回文章库
            <IconArrowNarrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <ProGateCard
          title="解锁全部 314 篇双语文章与自定义精读"
          description={`免费版已开放精选精读前 ${FREE_CURATED_ARTICLE_LIMIT} 篇文章。开通 PRO 即可畅读全部公版双语名篇、粘贴自建英文文章并开启全文语音朗读。`}
          features={['314 篇双语公版文库无限精读', '自定义粘贴英文文章自动排版练习', '全文连读 / 逐段朗读 / 跟打自动发音']}
          backTo="/article-gallery"
          backLabel="浏览免费精选文章"
        />
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--kf-border)] px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">文章精读</h1>
          <span className="text-zinc-300 dark:text-zinc-700">/</span>
          <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">{currentArticle.title}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors focus:outline-none ${
              isReadingAll
                ? 'border-orange-500/60 bg-orange-500/10 text-orange-700 hover:bg-orange-500/20 dark:border-orange-500/50 dark:text-orange-300'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
            }`}
            onClick={handleToggleReadAll}
            type="button"
          >
            {isReadingAll ? <IconPlayerStop className="h-3.5 w-3.5" /> : <IconVolume className="h-3.5 w-3.5" />}
            {isReadingAll ? '停止朗读' : '朗读全文'}
            {!hasPro && <ProBadge />}
          </button>
          <button
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors focus:outline-none ${
              isTypingPracticeOpen
                ? 'border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800'
            }`}
            onClick={() => setIsTypingPracticeOpen((prev) => !prev)}
            type="button"
          >
            <IconKeyboard className="h-3.5 w-3.5" />
            {isTypingPracticeOpen ? '切换阅读模式' : '进入打字练习'}
          </button>
          <Link
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            to="/article-gallery"
          >
            文章库
            <IconArrowNarrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-8">
        <article className="mx-auto max-w-4xl">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-orange-500/10 px-2 py-0.5 text-[11px] font-medium text-orange-700 dark:text-orange-300">
              {currentArticle.levelLabel}
            </span>
            <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {currentArticle.categoryLabel}
            </span>
            <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">{currentArticle.metaText}</span>
          </div>

          <h2 className="text-2xl font-bold leading-tight tracking-tight text-zinc-950 dark:text-zinc-50 md:text-3xl">
            {currentArticle.title}
          </h2>
          {currentArticle.titleZh && (
            <p className="mt-2 text-base font-medium text-zinc-600 dark:text-zinc-300">{currentArticle.titleZh}</p>
          )}

          <div className="mt-4 flex flex-wrap gap-1.5 border-b border-[var(--kf-border)] pb-6">
            {currentArticle.tags.map((tag) => (
              <span
                className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-500 dark:bg-zinc-800/80 dark:text-zinc-400"
                key={tag}
              >
                {tag.startsWith('#') ? tag : `#${tag}`}
              </span>
            ))}
          </div>

          {!hasPro && showSpeechLockedTip && (
            <div className="mt-5">
              <ProInlineNotice title="文章语音朗读为 PRO 会员专享" description="开通 PRO 后支持全文连读、逐段精听与打字自动跟读。" />
            </div>
          )}

          {isTypingPracticeOpen ? (
            <TypingPracticePanel
              articleId={currentArticle.id}
              paragraphs={currentArticle.paragraphs}
              paragraphsZh={currentArticle.paragraphsZh}
              onFinishArticle={handleFinishArticle}
              speakingIndex={speakingIndex}
              onToggleParagraphSpeech={handleToggleParagraphSpeech}
              onSpeakParagraph={handleSpeakParagraph}
              canUseSpeech={hasPro}
              onSpeechLocked={() => setShowSpeechLockedTip(true)}
            />
          ) : (
            <div className="mt-8 space-y-5 text-[17px] leading-8 text-zinc-800 dark:text-zinc-200">
              {currentArticle.paragraphs.map((paragraph, index) => {
                const isSpeaking = speakingIndex === index
                return (
                  <div
                    key={`${currentArticle.id}-paragraph-${index}`}
                    className={`group relative rounded-xl border p-5 pr-24 transition-colors ${
                      isSpeaking
                        ? 'border-orange-500/60 bg-orange-50/40 shadow-[0_0_0_3px_rgba(234,88,12,0.08)] dark:border-orange-500/50 dark:bg-orange-500/10'
                        : 'border-zinc-200/70 bg-white hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/30 dark:hover:border-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleParagraphSpeech(index)}
                      aria-label={isSpeaking ? '停止朗读本段' : '朗读本段'}
                      className={`absolute right-4 top-4 inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                        isSpeaking
                          ? 'border-orange-500/50 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-500 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100'
                      }`}
                    >
                      {isSpeaking ? <IconPlayerStop className="h-3 w-3" /> : <IconVolume className="h-3 w-3" />}
                      <span>{isSpeaking ? '停止' : '朗读'}</span>
                    </button>
                    <p>{paragraph}</p>
                    {currentArticle.paragraphsZh?.[index] && (
                      <p className="mt-2.5 text-sm leading-7 text-zinc-500 dark:text-zinc-400">{currentArticle.paragraphsZh[index]}</p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </article>
      </div>
    </div>
  )
}
