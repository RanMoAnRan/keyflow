import classNames from 'classnames'
import type { FC } from 'react'
import { useCallback } from 'react'
import DownIcon from '~icons/fa/sort-down'
import UPIcon from '~icons/fa/sort-up'

type IHeadWrongNumberProps = {
  className?: string
  sortType: ISortType
  setSortType: (sortType: ISortType) => void
}

export type ISortType = 'asc' | 'desc' | 'none'

const HeadWrongNumber: FC<IHeadWrongNumberProps> = ({ className, sortType, setSortType }) => {
  const onClick = useCallback(() => {
    const sortTypes: Record<ISortType, ISortType> = {
      asc: 'desc',
      desc: 'none',
      none: 'asc',
    }
    setSortType(sortTypes[sortType])
  }, [setSortType, sortType])

  return (
    <span className={`inline-flex cursor-pointer select-none items-center gap-1.5 ${className ?? ''}`} onClick={onClick}>
      <span>错误次数</span>
      <span className="inline-flex flex-col items-center justify-center text-[10px] leading-none">
        <UPIcon
          className={classNames('-mb-[7px]', {
            'text-orange-600 dark:text-orange-400': sortType === 'asc',
            'text-zinc-400 dark:text-zinc-600': sortType !== 'asc',
          })}
        />
        <DownIcon
          className={classNames({
            'text-orange-600 dark:text-orange-400': sortType === 'desc',
            'text-zinc-400 dark:text-zinc-600': sortType !== 'desc',
          })}
        />
      </span>
    </span>
  )
}

export default HeadWrongNumber
