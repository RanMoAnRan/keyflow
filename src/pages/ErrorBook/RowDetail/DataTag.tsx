import type React from 'react'

interface DataTagProps {
  icon: React.ElementType
  name: string
  data: number | string
}

const DataTag: React.FC<DataTagProps> = ({ icon, name, data }) => {
  const IconComponent = icon

  return (
    <div className="flex h-11 flex-1 select-none items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center gap-1.5">
        <IconComponent className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
        <span className="break-keep text-xs font-medium text-zinc-500 dark:text-zinc-400">{name}</span>
      </div>
      <span className="font-mono text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{data}</span>
    </div>
  )
}

export default DataTag
