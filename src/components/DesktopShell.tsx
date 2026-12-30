import { LoadingUI } from '@/components/Loading'
import { ProBadge } from '@/components/ProGate'
import SettingsDialog from '@/components/SettingsDialog'
import { UserAvatar } from '@/components/UserAvatar'
import { preloadRoute } from '@/routeLoaders'
import { isOpenDarkModeAtom } from '@/store'
import { businessSessionAtom } from '@/store/businessAtom'
import { hasProAccess } from '@/utils/entitlements'
import { getSupabaseClient, isPremiumActive, isSupabaseConfigured, isSuperAdmin } from '@/utils/supabaseAuth'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { useAtom } from 'jotai'
import { type ComponentType, Suspense, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import IconArrowRight from '~icons/tabler/arrow-right'
import IconBook from '~icons/tabler/book'
import IconBook2 from '~icons/tabler/book-2'
import IconBookmark from '~icons/tabler/bookmark'
import IconBooks from '~icons/tabler/books'
import IconChartBar from '~icons/tabler/chart-bar'
import IconCircleX from '~icons/tabler/circle-x'
import IconCompass from '~icons/tabler/compass'
import IconCrown from '~icons/tabler/crown'
import IconHome from '~icons/tabler/home'
import IconList from '~icons/tabler/list'
import IconMoon from '~icons/tabler/moon'
import IconQuote from '~icons/tabler/quote'
import IconRepeat from '~icons/tabler/repeat'
import IconSettings from '~icons/tabler/settings'
import IconShieldCheck from '~icons/tabler/shield-check'
import IconSun from '~icons/tabler/sun'
import IconUser from '~icons/tabler/user'

type NavItem = {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
}

type NavGroup = {
  label: string
  items: NavItem[]
}

const navGroups: NavGroup[] = [
  {
    label: '训练',
    items: [
      { to: '/', label: '打字练习', icon: IconHome },
      { to: '/gallery', label: '词库', icon: IconBooks },
      { to: '/sentence', label: '句子练习', icon: IconQuote },
      { to: '/sentence-gallery', label: '句子库', icon: IconList },
      { to: '/article', label: '文章精读', icon: IconBook },
      { to: '/article-gallery', label: '文章库', icon: IconBook2 },
    ],
  },
  {
    label: '复盘',
    items: [
      { to: '/review', label: '每日复习', icon: IconRepeat },
      { to: '/error-book', label: '错题本', icon: IconCircleX },
      { to: '/word-book', label: '生词/熟词本', icon: IconBookmark },
      { to: '/analysis', label: '数据统计', icon: IconChartBar },
    ],
  },
  {
    label: '账户',
    items: [
      { to: '/go-premium', label: '会员中心', icon: IconCrown },
      { to: '/profile', label: '个人资料', icon: IconUser },
    ],
  },
]

export default function DesktopShell() {
  const LAST_ARTICLE_ID_KEY = 'keyflow:last-article-id'
  const { pathname } = useLocation()
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isOpenDarkMode, setIsOpenDarkMode] = useAtom(isOpenDarkModeAtom)
  const [session, setSession] = useAtom(businessSessionAtom)
  const isAdmin = isSuperAdmin(session)
  const hasPro = hasProAccess(session)
  const isProMember = isPremiumActive(session?.premiumExpiresAt)
  const avatarText = (session?.displayName?.trim()?.[0] || session?.email?.trim()?.[0] || '?').toUpperCase()

  const onLogout = async () => {
    try {
      if (isSupabaseConfigured()) {
        const supabase = getSupabaseClient()
        await supabase.auth.signOut()
      }
    } finally {
      setSession(null)
    }
  }

  const articleNavTo = useMemo(() => {
    const matchedId = pathname.match(/^\/article\/([^/]+)$/)?.[1]
    if (matchedId) {
      return `/article/${matchedId}`
    }
    const cachedId = window.localStorage.getItem(LAST_ARTICLE_ID_KEY)
    return cachedId ? `/article/${cachedId}` : '/article'
  }, [pathname])

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[var(--kf-canvas)] text-[var(--kf-text)] transition-colors duration-200">
      <aside className="flex w-[220px] shrink-0 flex-col border-r border-[var(--kf-border)] bg-[var(--kf-sidebar)] transition-colors duration-200">
        {/* Brand Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--kf-border)] px-4">
          <NavLink to="/" className="flex items-center gap-2.5 focus:outline-none">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-900 font-mono text-xs font-bold text-white shadow-[0_1px_0_rgba(9,9,11,0.2)] dark:border-zinc-700 dark:bg-zinc-50 dark:text-zinc-950">
              K
            </span>
            <span className="text-[15px] font-bold tracking-tight text-zinc-950 dark:text-zinc-50">KeyFlow</span>
          </NavLink>
          <button
            type="button"
            onClick={() => setIsOpenDarkMode((prev) => !prev)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            title={isOpenDarkMode ? '切换浅色模式' : '切换深色模式'}
            aria-label={isOpenDarkMode ? '切换浅色模式' : '切换深色模式'}
          >
            {isOpenDarkMode ? <IconSun className="h-4 w-4" /> : <IconMoon className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
          {navGroups.map((group) => (
            <div key={group.label} className="flex flex-col gap-0.5">
              <div className="mb-1 px-2.5 text-[11px] font-medium tracking-wider text-zinc-500 dark:text-zinc-400">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon
                const to = item.to === '/article' ? articleNavTo : item.to
                return (
                  <NavLink
                    key={item.to}
                    to={to}
                    end={to === '/'}
                    onMouseEnter={() => preloadRoute(item.to)}
                    onFocus={() => preloadRoute(item.to)}
                    className={({ isActive }) =>
                      `group relative flex h-9 items-center gap-2.5 rounded-lg border px-2.5 text-[13px] font-medium transition-all duration-150 ${
                        isActive
                          ? 'border-zinc-200/90 bg-white text-zinc-950 shadow-[0_1px_2px_rgba(9,9,11,0.04)] dark:border-zinc-700/80 dark:bg-zinc-800/90 dark:text-zinc-50'
                          : 'border-transparent text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span
                            aria-hidden
                            className="absolute bottom-2 left-0 top-2 w-[2.5px] rounded-full bg-orange-600 dark:bg-orange-500"
                          />
                        )}
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            isActive
                              ? 'text-orange-600 dark:text-orange-400'
                              : 'text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-200'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                        {!hasPro && (item.to === '/review' || item.to === '/word-book') && <ProBadge className="ml-auto" />}
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          ))}

          {isAdmin && (
            <div className="flex flex-col gap-0.5">
              <div className="mb-1 px-2.5 text-[11px] font-medium tracking-wider text-zinc-500 dark:text-zinc-400">运营</div>
              <NavLink
                to="/admin"
                onMouseEnter={() => preloadRoute('/admin')}
                onFocus={() => preloadRoute('/admin')}
                className={({ isActive }) =>
                  `group relative flex h-9 items-center gap-2.5 rounded-lg border px-2.5 text-[13px] font-medium transition-all duration-150 ${
                    isActive
                      ? 'border-zinc-200/90 bg-white text-zinc-950 shadow-[0_1px_2px_rgba(9,9,11,0.04)] dark:border-zinc-700/80 dark:bg-zinc-800/90 dark:text-zinc-50'
                      : 'border-transparent text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        aria-hidden
                        className="absolute bottom-2 left-0 top-2 w-[2.5px] rounded-full bg-orange-600 dark:bg-orange-500"
                      />
                    )}
                    <IconShieldCheck
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        isActive
                          ? 'text-orange-600 dark:text-orange-400'
                          : 'text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-200'
                      }`}
                    />
                    <span className="truncate">管理后台</span>
                  </>
                )}
              </NavLink>
            </div>
          )}

          <div className="mt-auto flex flex-col gap-0.5 pt-2">
            <NavLink
              to="/about"
              onMouseEnter={() => preloadRoute('/about')}
              onFocus={() => preloadRoute('/about')}
              className={({ isActive }) =>
                `group relative flex h-9 w-full items-center gap-2.5 rounded-lg border px-2.5 text-left text-[13px] font-medium transition-all duration-150 ${
                  isActive
                    ? 'border-zinc-200/90 bg-white text-zinc-950 shadow-[0_1px_2px_rgba(9,9,11,0.04)] dark:border-zinc-700/80 dark:bg-zinc-800/90 dark:text-zinc-50'
                    : 'border-transparent text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span aria-hidden className="absolute bottom-2 left-0 top-2 w-[2.5px] rounded-full bg-orange-600 dark:bg-orange-500" />
                  )}
                  <IconCompass
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isActive
                        ? 'text-orange-600 dark:text-orange-400'
                        : 'text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-200'
                    }`}
                  />
                  <span className="truncate">产品介绍</span>
                </>
              )}
            </NavLink>
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="打开设置对话框"
              className={`group relative flex h-9 w-full items-center gap-2.5 rounded-lg border px-2.5 text-left text-[13px] font-medium transition-all duration-150 ${
                isSettingsOpen
                  ? 'border-zinc-200/90 bg-white text-zinc-950 shadow-[0_1px_2px_rgba(9,9,11,0.04)] dark:border-zinc-700/80 dark:bg-zinc-800/90 dark:text-zinc-50'
                  : 'border-transparent text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100'
              }`}
            >
              <IconSettings
                className={`h-4 w-4 shrink-0 transition-colors ${
                  isSettingsOpen
                    ? 'text-orange-600 dark:text-orange-400'
                    : 'text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-200'
                }`}
              />
              <span className="truncate">偏好设置</span>
            </button>
          </div>
        </nav>

        {/* Bottom Account Footer */}
        <div className="border-t border-[var(--kf-border)] p-3">
          {session ? (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="flex w-full items-center gap-2.5 rounded-lg border border-zinc-200/80 bg-white px-2.5 py-2 text-left transition-colors hover:border-zinc-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                >
                  <UserAvatar
                    src={session.avatarUrl}
                    fallbackText={avatarText}
                    alt={session.displayName}
                    isPro={isProMember}
                    size="sm"
                    gapClassName="bg-white dark:bg-zinc-900"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{session.displayName}</p>
                      {isAdmin && (
                        <span className="shrink-0 rounded bg-zinc-900 px-1 py-px font-mono text-[9px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-950">
                          ADMIN
                        </span>
                      )}
                      {isProMember && (
                        <span className="shrink-0 rounded bg-orange-600/10 px-1 py-px font-mono text-[9px] font-bold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                          PRO
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{session.email}</p>
                  </div>
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  sideOffset={8}
                  align="start"
                  className="z-50 min-w-[180px] rounded-xl border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <DropdownMenu.Item asChild>
                    <NavLink
                      to="/profile"
                      onMouseEnter={() => preloadRoute('/profile')}
                      onFocus={() => preloadRoute('/profile')}
                      className="block cursor-pointer rounded-lg px-2.5 py-1.5 text-sm text-zinc-700 outline-none transition-colors hover:bg-zinc-100 focus:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus:bg-zinc-800"
                    >
                      个人资料
                    </NavLink>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item asChild>
                    <NavLink
                      to="/go-premium"
                      onMouseEnter={() => preloadRoute('/go-premium')}
                      onFocus={() => preloadRoute('/go-premium')}
                      className="block cursor-pointer rounded-lg px-2.5 py-1.5 text-sm text-zinc-700 outline-none transition-colors hover:bg-zinc-100 focus:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus:bg-zinc-800"
                    >
                      会员中心
                    </NavLink>
                  </DropdownMenu.Item>
                  {isAdmin && (
                    <DropdownMenu.Item asChild>
                      <NavLink
                        to="/admin"
                        onMouseEnter={() => preloadRoute('/admin')}
                        onFocus={() => preloadRoute('/admin')}
                        className="block cursor-pointer rounded-lg px-2.5 py-1.5 text-sm font-medium text-orange-600 outline-none transition-colors hover:bg-orange-50 focus:bg-orange-50 dark:text-orange-400 dark:hover:bg-orange-500/10 dark:focus:bg-orange-500/10"
                      >
                        管理后台
                      </NavLink>
                    </DropdownMenu.Item>
                  )}
                  <DropdownMenu.Separator className="my-1 h-px bg-zinc-200 dark:bg-zinc-800" />
                  <DropdownMenu.Item
                    className="cursor-pointer rounded-lg px-2.5 py-1.5 text-sm font-medium text-rose-600 outline-none transition-colors hover:bg-rose-50 focus:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10 dark:focus:bg-rose-500/10"
                    onClick={onLogout}
                  >
                    退出登录
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : (
            <NavLink
              to="/login"
              className={({ isActive }) =>
                `group relative flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 active:scale-[0.99] ${
                  isActive
                    ? 'border-orange-300/90 bg-white shadow-[0_2px_8px_-2px_rgba(234,88,12,0.14),0_1px_2px_rgba(9,9,11,0.05)] dark:border-orange-500/40 dark:bg-zinc-900 dark:shadow-[0_1px_2px_rgba(0,0,0,0.4)]'
                    : 'border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(9,9,11,0.04),0_4px_12px_-6px_rgba(9,9,11,0.08)] hover:border-orange-300/80 hover:shadow-[0_2px_10px_-3px_rgba(234,88,12,0.14),0_1px_2px_rgba(9,9,11,0.05)] dark:border-zinc-800 dark:bg-zinc-900/90 dark:shadow-[0_1px_2px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.04)] dark:hover:border-zinc-700 dark:hover:bg-zinc-800/90'
                }`
              }
            >
              <span className="border-orange-500/15 dark:group-hover:bg-orange-500/15 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-orange-50 text-orange-600 transition-colors duration-150 group-hover:border-orange-500/25 group-hover:bg-orange-100/80 dark:border-orange-500/20 dark:bg-orange-500/10 dark:text-orange-400 dark:group-hover:border-orange-500/30">
                <IconUser className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">登录 / 注册</p>
                <p className="mt-0.5 truncate text-[11px] leading-tight text-zinc-500 dark:text-zinc-400">云端同步会员与资料</p>
              </div>
              <IconArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-400 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-orange-600 dark:text-zinc-500 dark:group-hover:text-orange-400" />
            </NavLink>
          )}
        </div>
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--kf-surface)] transition-colors duration-200">
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center">
              <LoadingUI />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>

      <SettingsDialog isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
    </div>
  )
}
