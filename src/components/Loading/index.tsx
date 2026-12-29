import React from 'react'

export const LoadingUI: React.FC<{ className?: string }> = ({ className }) => {
  return (
    <div
      className={`inline-block h-6 w-6 animate-spin rounded-full border-2 border-zinc-200 border-t-orange-600 align-[-0.125em] dark:border-zinc-800 dark:border-t-orange-500 ${
        className ?? ''
      }`}
      role="status"
    />
  )
}

const Loading: React.FC = () => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--kf-canvas)]">
      <div className="flex flex-col items-center justify-center gap-3">
        <LoadingUI />
      </div>
    </div>
  )
}

export default React.memo(Loading)
