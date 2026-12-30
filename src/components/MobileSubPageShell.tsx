import { isOpenDarkModeAtom } from '@/store'
import { useAtom } from 'jotai'
import type { ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import IconArrowLeft from '~icons/tabler/arrow-left'
import IconMoon from '~icons/tabler/moon'
import IconSun from '~icons/tabler/sun'

export interface MobileSubPageShellProps {
  title: string
  backTo?: string
  children: ReactNode
}

export default function MobileSubPageShell({ title, backTo = '/mobile?tab=more', children }: MobileSubPageShellProps) {
  const navigate = useNavigate()
  const [darkMode, setDarkMode] = useAtom(isOpenDarkModeAtom)

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--kf-canvas)] text-[var(--kf-text)]">
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--kf-border)] bg-[var(--kf-sidebar)] px-3">
        <button
          type="button"
          onClick={() => navigate(backTo)}
          aria-label="返回"
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200/70 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <IconArrowLeft className="h-4 w-4" />
          <span>返回</span>
        </button>

        <span className="min-w-0 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">{title}</span>

        <div className="flex shrink-0 items-center gap-0.5">
          <NavLink
            to="/mobile?tab=word"
            aria-label="返回练习"
            className="inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-orange-600 transition-colors hover:bg-orange-500/10 dark:text-orange-400"
          >
            练习
          </NavLink>
          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            aria-label="切换深色模式"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            {darkMode ? <IconSun className="h-4 w-4" /> : <IconMoon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--kf-surface)]">{children}</div>
    </div>
  )
}
