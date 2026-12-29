import { EXPLICIT_SPACE } from '@/constants'
import { fontSizeConfigAtom } from '@/store'
import { useAtomValue } from 'jotai'
import React from 'react'

export type LetterState = 'normal' | 'correct' | 'wrong'

const stateClassNameMap: Record<string, Record<LetterState, string>> = {
  true: {
    normal: 'text-zinc-300 dark:text-zinc-700',
    correct: 'text-green-600 dark:text-emerald-400',
    wrong: 'text-rose-600 dark:text-rose-400',
  },
  false: {
    normal: 'text-zinc-400 dark:text-zinc-500',
    correct: 'text-green-600 dark:text-emerald-400',
    wrong: 'text-rose-600 dark:text-rose-400',
  },
}

export type LetterProps = {
  letter: string
  state?: LetterState
  visible?: boolean
  isActive?: boolean
}

const Letter: React.FC<LetterProps> = ({ letter, state = 'normal', visible = true, isActive = false }) => {
  const fontSizeConfig = useAtomValue(fontSizeConfigAtom)
  return (
    <span
      className={`relative m-0 p-0 font-mono font-medium tracking-tight ${
        stateClassNameMap[(letter === EXPLICIT_SPACE) as unknown as string][state]
      } pr-0.8 duration-0 ${
        isActive
          ? 'after:absolute after:-bottom-0.5 after:left-0.5 after:right-0.5 after:h-[2.5px] after:rounded-full after:bg-orange-600 dark:after:bg-orange-500'
          : ''
      }`}
      style={{ fontSize: fontSizeConfig.foreignFont.toString() + 'px' }}
    >
      {visible ? letter : '_'}
    </span>
  )
}

export default React.memo(Letter)
