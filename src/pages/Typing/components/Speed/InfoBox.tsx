import React from 'react'

const InfoBox: React.FC<InfoBoxProps> = ({ info, description }) => {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-3">
      <span className="font-mono text-lg font-semibold tabular-nums text-zinc-900 transition-colors duration-200 dark:text-zinc-100">
        {info}
      </span>
      <span className="mt-0.5 text-[11px] font-medium text-zinc-500 transition-colors duration-200 dark:text-zinc-400">{description}</span>
    </div>
  )
}

export default React.memo(InfoBox)

export type InfoBoxProps = {
  info: string
  description: string
}
