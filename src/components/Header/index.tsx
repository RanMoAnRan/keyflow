import type { PropsWithChildren } from 'react'
import type React from 'react'

const Header: React.FC<PropsWithChildren> = ({ children }) => {
  return (
    <header className="z-20 flex h-14 w-full shrink-0 items-center justify-between border-b border-[var(--kf-border)] bg-[var(--kf-surface)] px-6 transition-colors duration-200">
      <nav className="flex w-full items-center justify-between gap-4">{children}</nav>
    </header>
  )
}

export default Header
