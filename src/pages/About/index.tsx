import HeroTypingDeck from './HeroTypingDeck'
import { FREE_BOUNDARY_ITEMS, LEARNING_STAGES, PRO_BOUNDARY_ITEMS, type ShowcaseDictItem, getDictionaryShowcase } from './data'
import styles from './index.module.css'
import { currentChapterAtom, currentDictIdAtom, isOpenDarkModeAtom } from '@/store'
import { useAtom, useSetAtom } from 'jotai'
import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import IconArrowDown from '~icons/tabler/arrow-down'
import IconArrowRight from '~icons/tabler/arrow-right'
import IconBook2 from '~icons/tabler/book-2'
import IconCheck from '~icons/tabler/check'
import IconMoon from '~icons/tabler/moon'
import IconSun from '~icons/tabler/sun'
import IconUpload from '~icons/tabler/upload'

export default function AboutPage() {
  const navigate = useNavigate()
  const [isOpenDarkMode, setIsOpenDarkMode] = useAtom(isOpenDarkModeAtom)
  const setCurrentDictId = useSetAtom(currentDictIdAtom)
  const setCurrentChapter = useSetAtom(currentChapterAtom)

  const showcase = useMemo(() => getDictionaryShowcase(), [])
  const [activeStageIndex, setActiveStageIndex] = useState(0)
  const [activeCategoryKey, setActiveCategoryKey] = useState(showcase.tabs[0]?.key ?? 'china-exam')

  const activeStage = LEARNING_STAGES[activeStageIndex] ?? LEARNING_STAGES[0]
  const activeCategory = showcase.tabs.find((tab) => tab.key === activeCategoryKey) ?? showcase.tabs[0]

  const startPractice = useCallback(() => {
    navigate('/')
  }, [navigate])

  const scrollToSection = useCallback((id: string) => {
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  const handleOpenDict = useCallback(
    (dict: ShowcaseDictItem) => {
      if (!dict.isPro) {
        setCurrentDictId(dict.id)
        setCurrentChapter(0)
        navigate('/')
        return
      }
      navigate('/gallery')
    },
    [navigate, setCurrentChapter, setCurrentDictId],
  )

  return (
    <div className="min-h-[100dvh] w-full select-text overflow-x-clip bg-[var(--kf-canvas)] text-[var(--kf-text)] transition-colors duration-200">
      {/* Sticky Single-Line Navigation */}
      <header className="bg-[var(--kf-canvas)]/90 sticky top-0 z-30 h-16 border-b border-[var(--kf-border)] backdrop-blur-sm transition-colors duration-200">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link to="/" className="flex shrink-0 items-center gap-2.5 focus:outline-none">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-900 font-mono text-xs font-bold text-white shadow-[0_1px_0_rgba(9,9,11,0.2)] dark:border-zinc-700 dark:bg-zinc-50 dark:text-zinc-950">
              K
            </span>
            <span className="text-[15px] font-bold tracking-tight text-zinc-950 dark:text-zinc-50">KeyFlow</span>
          </Link>

          <nav aria-label="页面导航" className="hidden items-center gap-7 md:flex">
            <button
              type="button"
              onClick={() => scrollToSection('loop')}
              className="whitespace-nowrap text-[13px] font-medium text-zinc-600 transition-colors hover:text-zinc-950 focus:outline-none dark:text-zinc-400 dark:hover:text-zinc-50"
            >
              学习闭环
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('library')}
              className="whitespace-nowrap text-[13px] font-medium text-zinc-600 transition-colors hover:text-zinc-950 focus:outline-none dark:text-zinc-400 dark:hover:text-zinc-50"
            >
              词库与文章
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('plans')}
              className="whitespace-nowrap text-[13px] font-medium text-zinc-600 transition-colors hover:text-zinc-950 focus:outline-none dark:text-zinc-400 dark:hover:text-zinc-50"
            >
              免费与 PRO
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsOpenDarkMode((prev) => !prev)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-zinc-500 transition-colors hover:border-[var(--kf-border)] hover:bg-[var(--kf-surface)] hover:text-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:text-zinc-400 dark:hover:text-zinc-100"
              title={isOpenDarkMode ? '切换浅色模式' : '切换深色模式'}
              aria-label={isOpenDarkMode ? '切换浅色模式' : '切换深色模式'}
            >
              {isOpenDarkMode ? <IconSun className="h-4 w-4" /> : <IconMoon className="h-4 w-4" />}
            </button>
            <Link
              to="/"
              className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-lg bg-zinc-900 px-3.5 text-xs font-semibold text-white transition-all hover:bg-zinc-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 active:scale-[0.98] dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              立刻开练
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Section 1: Asymmetric Hero + Live Interactive Typing Deck */}
        <section className="mx-auto max-w-6xl px-5 pb-16 pt-10 sm:px-8 md:pb-24 md:pt-14">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col items-start lg:col-span-5">
              <h1 className="text-4xl font-bold leading-[1.15] tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-5xl">
                用敲键盘的肌肉记忆
                <br />
                把英语练进手指里
              </h1>
              <p className="mt-5 max-w-[38ch] text-base leading-relaxed text-[var(--kf-text-secondary)]">
                专为键盘工作者设计的英语训练工具。打字背词、音节拼读、精读文章与间隔复习连成一条安静流畅的动线。
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to="/"
                  className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-zinc-900 px-5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 active:scale-[0.98] dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <span>立刻开练</span>
                  <IconArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => scrollToSection('loop')}
                  className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap px-1 text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950 focus:outline-none dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <span>看看怎么练</span>
                  <IconArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <HeroTypingDeck onStartPractice={startPractice} />
            </div>
          </div>
        </section>

        {/* Section 2: Learning Loop Connected Rail */}
        <section id="loop" className="scroll-mt-16 border-t border-[var(--kf-border)] py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-3xl">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-3xl">
                不止背单词，是一整套输入到复盘的训练流
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--kf-text-secondary)] sm:text-base">
                从敲下第一个字母开始，拼读拆解、语境阅读、错题沉淀和复习节奏都在同一个安静的工作台里完成。
              </p>
            </div>

            {/* Horizontal Step Rail */}
            <div
              role="tablist"
              aria-label="学习闭环四个阶段"
              className="mt-10 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[var(--kf-border)] bg-[var(--kf-border)] sm:grid-cols-2 lg:grid-cols-4"
            >
              {LEARNING_STAGES.map((stage, idx) => {
                const isActive = idx === activeStageIndex
                return (
                  <button
                    key={stage.step}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    onClick={() => setActiveStageIndex(idx)}
                    className={`relative flex flex-col items-start px-5 py-5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500/40 ${
                      isActive
                        ? 'bg-[var(--kf-surface)] text-zinc-950 dark:text-zinc-50'
                        : 'bg-[var(--kf-surface-subtle)]/60 hover:bg-[var(--kf-surface)]/80 text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`absolute left-0 right-0 top-0 h-[2px] transition-opacity ${
                        isActive ? 'bg-orange-600 opacity-100 dark:bg-orange-500' : 'opacity-0'
                      }`}
                    />
                    <span
                      className={`font-mono text-xs font-semibold ${
                        isActive ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      {stage.step}
                    </span>
                    <span className="mt-2 text-[15px] font-semibold tracking-tight">{stage.title}</span>
                    <span className="mt-1.5 text-xs leading-relaxed text-[var(--kf-text-muted)]">{stage.summary}</span>
                  </button>
                )
              })}
            </div>

            {/* Active Stage Detail Panel */}
            <div className="mt-5 grid grid-cols-1 gap-8 rounded-xl border border-[var(--kf-border)] bg-[var(--kf-surface)] p-6 sm:p-8 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-orange-600 dark:text-orange-400">STEP {activeStage.step}</span>
                  <span className="text-xs text-[var(--kf-text-muted)]">{activeStage.shortTitle}</span>
                </div>
                <h3 className="mt-2 text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">{activeStage.title}</h3>
                <p className="mt-2.5 max-w-[58ch] text-sm leading-relaxed text-[var(--kf-text-secondary)]">{activeStage.detail}</p>
                <ul className="mt-5 space-y-2.5">
                  {activeStage.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5 text-sm text-zinc-700 dark:text-zinc-300">
                      <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col justify-between gap-6 border-t border-[var(--kf-border)] pt-6 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                <div>
                  <p className="text-xs font-medium text-[var(--kf-text-muted)]">高频操作手势</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {activeStage.shortcutKeys.map((keyLabel, idx) =>
                      keyLabel === '+' || keyLabel === '·' ? (
                        <span key={`${keyLabel}-${idx}`} aria-hidden className="px-0.5 font-mono text-xs text-[var(--kf-text-muted)]">
                          {keyLabel}
                        </span>
                      ) : (
                        <kbd key={`${keyLabel}-${idx}`} className="kf-kbd px-2.5 py-1.5 text-xs">
                          {keyLabel}
                        </kbd>
                      ),
                    )}
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--kf-text-secondary)]">{activeStage.shortcutHint}</p>
                </div>

                <Link
                  to={activeStage.route}
                  className="bg-[var(--kf-surface-subtle)]/70 inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--kf-border)] px-3.5 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:border-zinc-300 hover:bg-zinc-200/60 dark:text-zinc-100 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
                >
                  <span>{activeStage.routeLabel}</span>
                  <IconArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Dictionary & Article Library Specimen Showcase */}
        <section id="library" className="scroll-mt-16 border-t border-[var(--kf-border)] py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-3xl">
                {showcase.totalDicts} 本词库与 {showcase.totalArticles} 篇精读，打开即练
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--kf-text-secondary)] sm:text-base">
                覆盖国内考试、留学语言、编程语言与多语种学习。点击免费词库可直接载入并进入练习。
              </p>
            </div>

            {/* Category Filter Bar */}
            <div className="mt-8 flex items-center gap-2 overflow-x-auto pb-1">
              {showcase.tabs.map((tab) => {
                const active = tab.key === activeCategory?.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveCategoryKey(tab.key)}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                      active
                        ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                        : 'border-[var(--kf-border)] bg-[var(--kf-surface)] text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-zinc-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className={`font-mono text-[11px] ${active ? 'opacity-75' : 'text-[var(--kf-text-muted)]'}`}>
                      {tab.totalCount}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Architectural Hairline Grid */}
            {activeCategory && (
              <div className="mt-4 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[var(--kf-border)] bg-[var(--kf-border)] sm:grid-cols-2 lg:grid-cols-3">
                {activeCategory.items.map((dict) => (
                  <button
                    key={dict.id}
                    type="button"
                    onClick={() => handleOpenDict(dict)}
                    className="hover:bg-[var(--kf-surface-subtle)]/70 group flex flex-col justify-between bg-[var(--kf-surface)] p-5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500/40"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-zinc-950 group-hover:text-orange-600 dark:text-zinc-50 dark:group-hover:text-orange-400">
                          {dict.name}
                        </span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            dict.isPro
                              ? 'bg-orange-500/10 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300'
                              : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                          }`}
                        >
                          {dict.isPro ? 'PRO' : '免费'}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--kf-text-secondary)]">{dict.description}</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-[11px]">
                      <span className="font-mono text-[var(--kf-text-muted)]">{dict.length.toLocaleString()} 词</span>
                      <span className="font-medium text-zinc-500 transition-colors group-hover:text-zinc-900 dark:text-zinc-400 dark:group-hover:text-zinc-100">
                        {dict.isPro ? '去词库试练第 1 章' : '直接载入练习'} →
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Companion Strip */}
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <Link
                to="/article-gallery"
                className="group flex items-start gap-4 rounded-xl border border-[var(--kf-border)] bg-[var(--kf-surface)] p-5 transition-colors hover:border-[var(--kf-border-strong)]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--kf-border)] bg-[var(--kf-surface-subtle)] text-zinc-700 dark:text-zinc-200">
                  <IconBook2 className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{showcase.totalArticles} 篇双语文章精读</h3>
                    <IconArrowRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-orange-600 dark:group-hover:text-orange-400" />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--kf-text-secondary)]">
                    寓言、演讲、科普与科技短文逐句跟打，支持中英对照与全文语音朗读。
                  </p>
                </div>
              </Link>

              <Link
                to="/import-dict"
                className="group flex items-start gap-4 rounded-xl border border-[var(--kf-border)] bg-[var(--kf-surface)] p-5 transition-colors hover:border-[var(--kf-border-strong)]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--kf-border)] bg-[var(--kf-surface-subtle)] text-zinc-700 dark:text-zinc-200">
                  <IconUpload className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">导入你自己的词表</h3>
                    <IconArrowRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-orange-600 dark:group-hover:text-orange-400" />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--kf-text-secondary)]">
                    支持表格与纯文本批量导入专业术语或个人生词表，数据保存在本地浏览器中。
                  </p>
                </div>
              </Link>
            </div>
          </div>
        </section>

        {/* Section 4: Transparent Free vs PRO Boundary */}
        <section id="plans" className="scroll-mt-16 border-t border-[var(--kf-border)] py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-3xl">
                免费版已经够好用，PRO 解锁完整深度
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--kf-text-secondary)] sm:text-base">
                所有权益边界透明列出，不用先注册也可以直接打开首页体验核心打字背词流程。
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="flex flex-col justify-between rounded-xl border border-[var(--kf-border)] bg-[var(--kf-surface)] p-6 sm:p-7">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">免费版</h3>
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      打开即用
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--kf-text-muted)]">满足日常高频词背诵与打字手感养成</p>
                  <ul className="mt-6 space-y-3 border-t border-[var(--kf-border)] pt-5">
                    {FREE_BOUNDARY_ITEMS.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm leading-snug text-zinc-700 dark:text-zinc-300">
                        <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-7 pt-2">
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-zinc-50"
                  >
                    <span>直接进入练习</span>
                    <IconArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-zinc-900 bg-[var(--kf-surface)] p-6 dark:border-zinc-200 sm:p-7">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">PRO 会员</h3>
                    <span className="rounded-md bg-orange-600/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                      深度与长期训练
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--kf-text-muted)]">适合备考冲刺、全文精读与长期积累学习资产</p>
                  <ul className="mt-6 space-y-3 border-t border-[var(--kf-border)] pt-5">
                    {PRO_BOUNDARY_ITEMS.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm leading-snug text-zinc-800 dark:text-zinc-200">
                        <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-7 pt-2">
                  <Link
                    to="/go-premium"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 transition-colors hover:text-orange-700 dark:text-orange-400 dark:hover:text-orange-300"
                  >
                    <span>查看套餐与兑换码</span>
                    <IconArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Tactile Keycap Finale */}
        <section className="border-t border-[var(--kf-border)] py-20 md:py-28">
          <div className="mx-auto flex max-w-3xl flex-col items-center px-5 text-center sm:px-8">
            <h2 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-4xl">
              少一点刷题焦虑，多一点敲击心流。
            </h2>
            <p className="mt-3 text-sm text-[var(--kf-text-secondary)]">无需先注册，点下去就能敲第一组词。</p>
            <Link
              to="/"
              className={`${styles.tactileKeycap} mt-9 inline-flex h-14 select-none items-center justify-center gap-3 whitespace-nowrap rounded-xl border border-zinc-900 bg-zinc-900 px-10 text-base font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kf-canvas)] dark:border-zinc-100 dark:bg-zinc-50 dark:text-zinc-950`}
            >
              <span className="font-mono text-lg leading-none text-orange-400 dark:text-orange-600" aria-hidden>
                ↵
              </span>
              <span>立刻开练</span>
            </Link>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[var(--kf-border)] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-5 sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-center gap-2.5 text-xs text-[var(--kf-text-muted)]">
            <span className="flex h-5 w-5 items-center justify-center rounded border border-zinc-300 bg-zinc-900 font-mono text-[10px] font-bold text-white dark:border-zinc-700 dark:bg-zinc-50 dark:text-zinc-950">
              K
            </span>
            <span className="font-medium text-zinc-700 dark:text-zinc-300">KeyFlow</span>
            <span>为键盘工作者设计的英语训练工具</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--kf-text-muted)]">
            <Link to="/" className="transition-colors hover:text-zinc-950 dark:hover:text-zinc-100">
              打字练习
            </Link>
            <Link to="/gallery" className="transition-colors hover:text-zinc-950 dark:hover:text-zinc-100">
              词库
            </Link>
            <Link to="/article-gallery" className="transition-colors hover:text-zinc-950 dark:hover:text-zinc-100">
              文章库
            </Link>
            <Link to="/go-premium" className="transition-colors hover:text-zinc-950 dark:hover:text-zinc-100">
              会员中心
            </Link>
            <Link to="/login" className="transition-colors hover:text-zinc-950 dark:hover:text-zinc-100">
              登录
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
