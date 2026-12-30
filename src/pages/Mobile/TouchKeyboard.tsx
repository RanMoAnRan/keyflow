import { useState } from 'react'
import IconArrowUp from '~icons/tabler/arrow-up'
import IconBackspace from '~icons/tabler/backspace'
import IconPlayerSkipForward from '~icons/tabler/player-skip-forward'
import IconVolume from '~icons/tabler/volume'

const ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
]

export default function TouchKeyboard({
  onKey,
  onBackspace,
  onSpeak,
  onSkip,
  showSpace = true,
  punctuations = false,
  extraKeys = [],
}: {
  onKey: (key: string) => void
  onBackspace?: () => void
  onSpeak?: () => void
  onSkip?: () => void
  showSpace?: boolean
  punctuations?: boolean
  extraKeys?: string[]
}) {
  const [shifted, setShifted] = useState(false)

  const handlePress = (raw: string) => {
    const output = shifted ? raw.toUpperCase() : raw
    onKey(output)
    if (shifted) setShifted(false)
  }

  return (
    <div className="w-full shrink-0 select-none border-t border-[var(--kf-border)] bg-zinc-100/90 px-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 dark:bg-zinc-950/95">
      <div className="mx-auto flex max-w-lg flex-col gap-1.5">
        {ROWS.map((row, rowIdx) => (
          <div key={rowIdx} className={`flex w-full items-center justify-center gap-1 ${rowIdx === 1 ? 'px-3' : ''}`}>
            {rowIdx === 2 && (
              <button
                type="button"
                onClick={() => setShifted((prev) => !prev)}
                aria-label="Shift"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-xs font-medium shadow-[0_1px_0_rgba(0,0,0,0.08)] active:scale-95 ${
                  shifted
                    ? 'border-orange-500 bg-orange-600 text-white'
                    : 'border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-200'
                }`}
              >
                <IconArrowUp className="h-4 w-4" />
              </button>
            )}
            {row.map((letter) => (
              <button
                key={letter}
                type="button"
                onClick={() => handlePress(letter)}
                className="flex h-10 min-w-0 flex-1 items-center justify-center rounded-lg border border-zinc-200 bg-white font-mono text-sm font-medium text-zinc-900 shadow-[0_1px_0_rgba(0,0,0,0.08)] transition-transform active:scale-95 active:bg-orange-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:active:bg-orange-500/20"
              >
                {shifted ? letter.toUpperCase() : letter}
              </button>
            ))}
            {rowIdx === 2 && (
              <button
                type="button"
                onClick={() => onBackspace?.()}
                aria-label="退格"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 shadow-[0_1px_0_rgba(0,0,0,0.08)] active:scale-95 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <IconBackspace className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}

        <div className="flex w-full items-center gap-1">
          <button
            type="button"
            onClick={() => onSpeak?.()}
            aria-label="朗读"
            className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 shadow-[0_1px_0_rgba(0,0,0,0.08)] active:scale-95 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
          >
            <IconVolume className="h-4 w-4 text-orange-500" />
          </button>
          {punctuations && (
            <button
              type="button"
              onClick={() => onKey(',')}
              className="flex h-10 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white font-mono text-sm text-zinc-700 active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              ,
            </button>
          )}
          {showSpace && (
            <button
              type="button"
              onClick={() => onKey(' ')}
              className="flex h-10 flex-1 items-center justify-center rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-500 shadow-[0_1px_0_rgba(0,0,0,0.08)] active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            >
              空格
            </button>
          )}
          {extraKeys.map((symbol) => (
            <button
              key={symbol}
              type="button"
              onClick={() => onKey(symbol)}
              className="flex h-10 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white font-mono text-sm font-medium text-zinc-700 shadow-[0_1px_0_rgba(0,0,0,0.08)] active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              {symbol}
            </button>
          ))}
          {punctuations && (
            <button
              type="button"
              onClick={() => onKey('.')}
              className="flex h-10 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white font-mono text-sm text-zinc-700 active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              .
            </button>
          )}
          {punctuations && (
            <button
              type="button"
              onClick={() => onKey("'")}
              className="flex h-10 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white font-mono text-sm text-zinc-700 active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              &apos;
            </button>
          )}
          <button
            type="button"
            onClick={() => onSkip?.()}
            className="flex h-10 w-14 shrink-0 items-center justify-center gap-0.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 shadow-[0_1px_0_rgba(0,0,0,0.08)] active:scale-95 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
          >
            <span>跳过</span>
            <IconPlayerSkipForward className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
