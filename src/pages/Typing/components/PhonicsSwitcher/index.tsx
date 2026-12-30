import { ProBadge } from '@/components/ProGate'
import { currentDictInfoAtom, phonicsConfigAtom } from '@/store'
import { useHasProAccess } from '@/utils/entitlements'
import { Popover, Switch, Transition } from '@headlessui/react'
import { useAtom, useAtomValue } from 'jotai'
import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import IconTypography from '~icons/tabler/typography'

export default function PhonicsSwitcher() {
  const [phonicsConfig, setPhonicsConfig] = useAtom(phonicsConfigAtom)
  const hasPro = useHasProAccess()
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const isEnglish = currentDictInfo.language === 'en'
  const isActive = isEnglish && (phonicsConfig.showSyllable || (hasPro && phonicsConfig.showPhonics))

  const toggleSyllable = (checked: boolean) => {
    setPhonicsConfig((old) => ({ ...old, showSyllable: checked }))
  }

  const togglePhonics = (checked: boolean) => {
    if (!hasPro) return
    setPhonicsConfig((old) => ({ ...old, showPhonics: checked }))
  }

  return (
    <Popover className="relative">
      {({ open }) => (
        <>
          <Popover.Button
            className={`flex h-8 w-8 items-center justify-center rounded-lg outline-none transition-colors ${
              open
                ? 'bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800 dark:text-zinc-50'
                : isActive
                ? 'bg-orange-500/10 text-orange-600 hover:bg-orange-500/20 dark:text-orange-400'
                : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
            }`}
            type="button"
            aria-label="音节拆分与自然拼读"
          >
            <IconTypography className="h-4.5 w-4.5" />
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
              <div className="box-border flex w-64 select-none flex-col gap-3.5 rounded-xl border border-zinc-200 bg-white p-4 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
                {!isEnglish && (
                  <p className="rounded-lg bg-zinc-100 px-2.5 py-2 text-[11px] leading-relaxed text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                    当前词库非英语，音节拆分与自然拼读仅对英文词库生效。
                  </p>
                )}

                <div className="flex w-full items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">单词音节拆分</span>
                      <span className="rounded bg-emerald-500/10 px-1.5 py-px text-[9px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                        免费
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">音标下方彩色分段展示，默写自动隐藏字母</p>
                  </div>
                  <Switch checked={phonicsConfig.showSyllable} onChange={toggleSyllable} className="switch-root mt-0.5 shrink-0">
                    <span aria-hidden="true" className="switch-thumb" />
                  </Switch>
                </div>

                <div className="h-px w-full bg-zinc-100 dark:bg-zinc-800" />

                <div className="flex w-full flex-col gap-2">
                  <div className="flex w-full items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">自然拼读拆解</span>
                        <ProBadge />
                      </div>
                      <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">字母组合与音标对照，悬浮看拼读口诀</p>
                    </div>
                    <Switch
                      checked={hasPro && phonicsConfig.showPhonics}
                      onChange={togglePhonics}
                      disabled={!hasPro}
                      className={`switch-root mt-0.5 shrink-0 ${!hasPro ? 'cursor-not-allowed opacity-50' : ''}`}
                    >
                      <span aria-hidden="true" className="switch-thumb" />
                    </Switch>
                  </div>

                  {!hasPro && (
                    <Link
                      to="/go-premium"
                      className="inline-flex items-center justify-center rounded-lg border border-orange-200/80 bg-orange-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-orange-700 transition-colors hover:bg-orange-100/80 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300 dark:hover:bg-orange-500/20"
                    >
                      开通 PRO 解锁自然拼读 →
                    </Link>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[10px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-orange-500" />
                    元音/组合
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-sky-500" />
                    辅音组合
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-violet-500" />
                    后缀/静音
                  </span>
                </div>
              </div>
            </Popover.Panel>
          </Transition>
        </>
      )}
    </Popover>
  )
}
