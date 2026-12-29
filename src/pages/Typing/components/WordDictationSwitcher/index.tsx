import { isDictationPronounceAtom, wordDictationConfigAtom } from '@/store'
import type { WordDictationType } from '@/typings'
import { Listbox, Popover, Switch, Transition } from '@headlessui/react'
import { useAtom } from 'jotai'
import { Fragment, useLayoutEffect, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import IconEyeSlash from '~icons/heroicons/eye-slash-solid'
import IconEye from '~icons/heroicons/eye-solid'
import IconCheck from '~icons/tabler/check'
import IconChevronDown from '~icons/tabler/chevron-down'

const wordDictationTypeList: { name: string; type: WordDictationType }[] = [
  {
    name: '全部隐藏',
    type: 'hideAll',
  },
  {
    name: '隐藏元音',
    type: 'hideVowel',
  },
  {
    name: '隐藏辅音',
    type: 'hideConsonant',
  },
  {
    name: '随机隐藏',
    type: 'randomHide',
  },
]

export default function WordDictationSwitcher() {
  const [wordDictationConfig, setWordDictationConfig] = useAtom(wordDictationConfigAtom)
  const [isDictationPronounce, setIsDictationPronounce] = useAtom(isDictationPronounceAtom)
  const [currentType, setCurrentType] = useState(wordDictationTypeList[0])

  const onToggleWordDictation = () => {
    setWordDictationConfig((old) => {
      if (!old.isOpen) {
        return { ...old, isOpen: !old.isOpen, openBy: 'user' }
      } else {
        return { ...old, isOpen: !old.isOpen }
      }
    })
  }

  const onChangeWordDictationType = (value: WordDictationType) => {
    setWordDictationConfig((old) => {
      return { ...old, type: value }
    })
  }

  useLayoutEffect(() => {
    setCurrentType(wordDictationTypeList.find((item) => item.type === wordDictationConfig.type) || wordDictationTypeList[0])
  }, [wordDictationConfig.type])

  useHotkeys(
    'ctrl+v',
    () => {
      onToggleWordDictation()
    },
    { enableOnFormTags: true, preventDefault: true },
    [],
  )

  return (
    <Popover className="relative">
      {({ open }) => (
        <>
          <Popover.Button
            className={`flex h-8 w-8 items-center justify-center rounded-lg outline-none transition-colors ${
              open
                ? 'bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800 dark:text-zinc-50'
                : wordDictationConfig.isOpen
                ? 'bg-orange-500/10 text-orange-600 hover:bg-orange-500/20 dark:text-orange-400'
                : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
            }`}
            type="button"
            aria-label="开关默写模式"
          >
            {wordDictationConfig.isOpen ? <IconEye className="h-4 w-4" /> : <IconEyeSlash className="h-4 w-4" />}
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
              <div className="box-border flex w-56 select-none flex-col items-center justify-center gap-4 rounded-xl border border-zinc-200 bg-white p-4 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex w-full flex-col items-start gap-2 py-0">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">开关默写模式</span>
                  <div className="flex w-full flex-row items-center justify-between">
                    <Switch checked={wordDictationConfig.isOpen} onChange={onToggleWordDictation} className="switch-root">
                      <span aria-hidden="true" className="switch-thumb" />
                    </Switch>
                    <span className="text-right text-xs text-zinc-500 dark:text-zinc-400">{`默写已${
                      wordDictationConfig.isOpen ? '开启' : '关闭'
                    }`}</span>
                  </div>
                </div>

                <Transition
                  show={wordDictationConfig.isOpen}
                  className="flex w-full flex-col items-center justify-center gap-4"
                  enter="transition-all duration-300 ease-in"
                  enterFrom="max-h-0 opacity-0"
                  enterTo="max-h-[300px] opacity-100"
                  leave="transition-all duration-300 ease-out"
                  leaveFrom="max-h-[300px] opacity-100"
                  leaveTo="max-h-0 opacity-0"
                >
                  <div className="flex w-full flex-col items-start gap-2 py-0">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">默写模式</span>
                    <div className="flex w-full flex-row items-center justify-between">
                      <Listbox value={currentType.type} onChange={onChangeWordDictationType}>
                        <div className="relative w-full">
                          <Listbox.Button className="listbox-button w-full">
                            <span>{currentType.name}</span>
                            <span>
                              <IconChevronDown className="h-4 w-4 focus:outline-none" />
                            </span>
                          </Listbox.Button>
                          <Transition as={Fragment} leave="transition ease-in duration-100" leaveFrom="opacity-100" leaveTo="opacity-0">
                            <Listbox.Options className="listbox-options z-40">
                              {wordDictationTypeList.map((item) => (
                                <Listbox.Option key={item.name} value={item.type}>
                                  {({ selected }) => (
                                    <>
                                      <span>{item.name}</span>
                                      {selected ? (
                                        <span className="listbox-options-icon">
                                          <IconCheck className="h-3.5 w-3.5 focus:outline-none" />
                                        </span>
                                      ) : null}
                                    </>
                                  )}
                                </Listbox.Option>
                              ))}
                            </Listbox.Options>
                          </Transition>
                        </div>
                      </Listbox>
                    </div>
                  </div>
                  <div className="flex w-full flex-col items-start gap-2 py-0">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">默写时自动朗读</span>
                    <div className="flex w-full flex-row items-center justify-between">
                      <Switch checked={isDictationPronounce} onChange={setIsDictationPronounce} className="switch-root">
                        <span aria-hidden="true" className="switch-thumb" />
                      </Switch>
                      <span className="text-right text-xs text-zinc-500 dark:text-zinc-400">
                        {isDictationPronounce ? '已开启' : '已关闭'}
                      </span>
                    </div>
                  </div>
                </Transition>
              </div>
            </Popover.Panel>
          </Transition>
        </>
      )}
    </Popover>
  )
}
