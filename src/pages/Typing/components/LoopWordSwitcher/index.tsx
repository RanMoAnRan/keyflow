import { loopWordConfigAtom } from '@/store'
import type { LoopWordTimesOption } from '@/typings'
import { Popover, Transition } from '@headlessui/react'
import * as RadioGroup from '@radix-ui/react-radio-group'
import { useAtom } from 'jotai'
import { Fragment, useCallback, useState } from 'react'
import IconRepeat from '~icons/tabler/repeat'
import IconRepeatOff from '~icons/tabler/repeat-off'

const loopOptions: LoopWordTimesOption[] = [1, 3, 5, 8, Number.MAX_SAFE_INTEGER]
export default function LoopWordSwitcher() {
  const [{ times: loopTimes }, setLoopWordConfig] = useAtom(loopWordConfigAtom)
  const [isOpen, setIsOpen] = useState(false)

  const onChangeLoopTimes = useCallback(
    (value: number) => {
      setLoopWordConfig((old) => ({
        ...old,
        times: value,
      }))
    },
    [setLoopWordConfig],
  )

  return (
    <>
      <Popover className="relative">
        <Popover.Button
          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus:outline-none ${
            loopTimes === 1
              ? 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
              : 'bg-orange-500/10 text-orange-600 hover:bg-orange-500/20 dark:text-orange-400'
          }`}
          type="button"
          onClick={(e) => {
            setIsOpen(!isOpen)
            e.currentTarget.blur()
          }}
          aria-label="选择单词的循环次数"
        >
          <div className="relative flex items-center justify-center">
            {loopTimes === 1 ? (
              <IconRepeatOff className="h-4.5 w-4.5" />
            ) : (
              <>
                <IconRepeat className="h-4.5 w-4.5" />
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 scale-[0.65] transform font-mono text-[10px] font-bold">
                  {loopTimes === Number.MAX_SAFE_INTEGER ? '' : loopTimes}
                </span>
              </>
            )}
          </div>
        </Popover.Button>
        <Transition
          as={Fragment}
          enter="transition ease-out duration-200"
          enterFrom="opacity-0 translate-y-1"
          enterTo="opacity-100 translate-y-0"
          leave="transition ease-in duration-150"
          leaveFrom="opacity-100 translate-y-0"
          leaveTo="opacity-0 translate-y-1"
        >
          <Popover.Panel className="absolute right-0 z-30 mt-2 flex max-w-max">
            <div className="box-border flex w-52 select-none flex-col items-center justify-center gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex w-full flex-col items-start gap-2.5">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">选择单词的循环次数</span>
                <div className="flex w-full flex-row items-center justify-between">
                  <RadioGroup.Root
                    className="flex w-full flex-col gap-2"
                    defaultValue={loopTimes.toString()}
                    aria-label="选择单词的循环次数"
                  >
                    {loopOptions.map((value, index) => (
                      <div className="flex w-full items-center" key={value}>
                        <RadioGroup.Item
                          className="h-4 w-4 cursor-pointer rounded-full border border-zinc-300 bg-white outline-none transition-colors hover:border-orange-500 data-[state=checked]:border-orange-600 dark:border-zinc-600 dark:bg-zinc-900 dark:data-[state=checked]:border-orange-500"
                          value={value.toString()}
                          onClick={() => onChangeLoopTimes(value)}
                          id={`r${index}`}
                        >
                          <RadioGroup.Indicator className="relative flex h-full w-full items-center justify-center after:block after:h-2 after:w-2 after:rounded-full after:bg-orange-600 after:content-[''] dark:after:bg-orange-500" />
                        </RadioGroup.Item>
                        <label
                          className="flex-1 cursor-pointer pl-2.5 text-sm leading-none text-zinc-700 dark:text-zinc-200"
                          htmlFor={`r${index}`}
                          onClick={() => onChangeLoopTimes(value)}
                        >
                          {value === Number.MAX_SAFE_INTEGER ? '无限' : `${value} 次`}
                        </label>
                      </div>
                    ))}
                  </RadioGroup.Root>
                </div>
              </div>
            </div>
          </Popover.Panel>
        </Transition>
      </Popover>
    </>
  )
}
