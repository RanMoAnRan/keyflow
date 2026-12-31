import MobileArticleTab from './MobileArticleTab'
import MobileMoreTab from './MobileMoreTab'
import MobileSentenceTab from './MobileSentenceTab'
import MobileWordTab from './MobileWordTab'
import { UserAvatar } from '@/components/UserAvatar'
import { isOpenDarkModeAtom, practiceQueueAtom } from '@/store'
import { businessSessionAtom } from '@/store/businessAtom'
import { isPremiumActive } from '@/utils/supabaseAuth'
import { useAtom, useAtomValue } from 'jotai'
import { useEffect, useState } from 'react'
import { NavLink, useSearchParams } from 'react-router-dom'
import IconBook from '~icons/tabler/book'
import IconKeyboard from '~icons/tabler/keyboard'
import IconMenu2 from '~icons/tabler/menu-2'
import IconMoon from '~icons/tabler/moon'
import IconQuote from '~icons/tabler/quote'
import IconSun from '~icons/tabler/sun'

type MobileTab = 'word' | 'sentence' | 'article' | 'more'

const VALID_TABS = new Set<MobileTab>(['word', 'sentence', 'article', 'more'])

function resolveTabParam(raw: string | null): MobileTab {
  if (raw && VALID_TABS.has(raw as MobileTab)) {
    return raw as MobileTab
  }
  return 'word'
}

export default function MobilePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [tab, setTab] = useState<MobileTab>(() => resolveTabParam(searchParams.get('tab')))
  const [darkMode, setDarkMode] = useAtom(isOpenDarkModeAtom)
  const practiceQueue = useAtomValue(practiceQueueAtom)
  const session = useAtomValue(businessSessionAtom)
  const isProMember = isPremiumActive(session?.premiumExpiresAt)
  const avatarText = (session?.displayName?.trim()?.[0] || session?.email?.trim()?.[0] || '?').toUpperCase()

  const paramTab = searchParams.get('tab')
  useEffect(() => {
    if (paramTab && VALID_TABS.has(paramTab as MobileTab) && paramTab !== tab) {
      setTab(paramTab as MobileTab)
    }
  }, [paramTab, tab])

  useEffect(() => {
    if (practiceQueue && tab !== 'word') {
      setTab('word')
      setSearchParams({ tab: 'word' }, { replace: true })
    }
  }, [practiceQueue, setSearchParams, tab])

  const handleSelectTab = (nextTab: MobileTab) => {
    setTab(nextTab)
    setSearchParams({ tab: nextTab }, { replace: true })
  }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--kf-canvas)] text-[var(--kf-text)]">
      {/* Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--kf-border)] bg-[var(--kf-sidebar)] px-4">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-zinc-900 font-mono text-[11px] font-bold text-white dark:bg-zinc-50 dark:text-zinc-950">
            K
          </span>
          <span className="text-sm font-bold tracking-tight text-zinc-950 dark:text-zinc-50">KeyFlow</span>
        </div>
        <div className="flex items-center gap-2">
          {session && (
            <NavLink to="/profile" aria-label="个人资料" className="inline-flex items-center">
              <UserAvatar
                src={session.avatarUrl}
                fallbackText={avatarText}
                alt={session.displayName}
                isPro={isProMember}
                size="sm"
                gapClassName="bg-[var(--kf-sidebar)]"
              />
            </NavLink>
          )}
          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            aria-label="切换深色模式"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            {darkMode ? <IconSun className="h-4 w-4" /> : <IconMoon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Active View */}
      {tab === 'word' && <MobileWordTab />}
      {tab === 'sentence' && <MobileSentenceTab />}
      {tab === 'article' && <MobileArticleTab />}
      {tab === 'more' && <MobileMoreTab />}

      {/* Bottom 4-tab bar */}
      <nav className="grid min-h-[3.5rem] shrink-0 grid-cols-4 border-t border-[var(--kf-border)] bg-[var(--kf-sidebar)] pb-[env(safe-area-inset-bottom)]">
        {(
          [
            { id: 'word', label: '单词', icon: IconKeyboard },
            { id: 'sentence', label: '句子', icon: IconQuote },
            { id: 'article', label: '文章', icon: IconBook },
            { id: 'more', label: '更多', icon: IconMenu2 },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = tab === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelectTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors ${
                active ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span>{label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
