import clamp from '@/utils/clamp'
import classNames from 'classnames'
import { useMemo } from 'react'

export type RemarkRingProps = {
  remark: string
  caption: string
  /**
   * `null` if the percentage is not appliable.
   * Otherwise, this is an integer between 0 and 100.
   */
  percentage?: number | null
  /**
   * Default to 7 rem.
   */
  size?: number
}

const rootFontSize = parseInt(window.getComputedStyle(document.documentElement).getPropertyValue('font-size'))

export default function RemarkRing({ remark, caption, percentage = null, size = 7 }: RemarkRingProps) {
  const clipPath = useMemo((): string | undefined => {
    if (percentage === null) {
      return undefined
    }
    const clamped = clamp(percentage, 0, 100)
    if (clamped === 100) {
      return undefined
    }
    const alpha = Math.PI * 2 * (clamped / 100)
    const r = (rootFontSize * size) / 2
    const path = `M ${r},0 A ${r},${r} 0 ${clamped > 50 ? 1 : 0},1 ${r + Math.sin(alpha) * r},${r + -Math.cos(alpha) * r} L ${r},${r} Z`
    return `path("${path}")`
  }, [percentage, size])
  return (
    <div
      className={classNames(
        'relative flex flex-shrink-0 flex-col items-center justify-center rounded-full border-[6px] border-zinc-200 bg-transparent dark:border-zinc-800',
      )}
      style={{
        width: `${size}rem`,
        height: `${size}rem`,
      }}
    >
      {percentage !== null && (
        <div
          className="absolute -inset-[6px] rounded-full border-[6px] border-orange-600 bg-transparent dark:border-orange-500"
          style={{ clipPath }}
          aria-hidden
        />
      )}
      <span className="font-mono text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{remark}</span>
      <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">{caption}</span>
    </div>
  )
}
