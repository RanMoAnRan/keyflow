import AdvancedSetting from '@/pages/Typing/components/Setting/AdvancedSetting'
import DataSetting from '@/pages/Typing/components/Setting/DataSetting'
import SoundSetting from '@/pages/Typing/components/Setting/SoundSetting'
import ViewSetting from '@/pages/Typing/components/Setting/ViewSetting'
import { Dialog, Tab, Transition } from '@headlessui/react'
import classNames from 'classnames'
import { Fragment } from 'react'
import IconAdjustmentsHorizontal from '~icons/tabler/adjustments-horizontal'
import IconDatabaseCog from '~icons/tabler/database-cog'
import IconEar from '~icons/tabler/ear'
import IconEye from '~icons/tabler/eye'
import IconX from '~icons/tabler/x'

interface SettingsDialogProps {
  isOpen: boolean
  onClose: () => void
}

const tabs = [
  { label: '音效设置', icon: IconEar },
  { label: '高级设置', icon: IconAdjustmentsHorizontal },
  { label: '显示设置', icon: IconEye },
  { label: '数据设置', icon: IconDatabaseCog },
]

export default function SettingsDialog({ isOpen, onClose }: SettingsDialogProps) {
  return (
    <Transition appear show={isOpen} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-200"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-150"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-zinc-950/50 backdrop-blur-[2px]" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-200"
              enterFrom="opacity-0 scale-[0.98]"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-150"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-[0.98]"
            >
              <Dialog.Panel className="flex w-[780px] max-w-[92vw] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
                <div className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 bg-zinc-50/70 px-5 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <div>
                    <Dialog.Title className="text-base font-semibold text-zinc-900 dark:text-zinc-50">偏好设置</Dialog.Title>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    title="关闭对话框"
                    aria-label="关闭对话框"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 focus:outline-none dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <IconX className="h-4 w-4" />
                  </button>
                </div>

                <Tab.Group vertical>
                  <div className="flex h-[540px] max-h-[75vh] w-full">
                    <Tab.List className="flex h-full w-48 shrink-0 flex-col gap-1 border-r border-zinc-200 bg-zinc-50/50 p-3 dark:border-zinc-800 dark:bg-zinc-900/40">
                      {tabs.map((tab) => {
                        const Icon = tab.icon
                        return (
                          <Tab
                            key={tab.label}
                            className={({ selected }) =>
                              classNames(
                                'flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-[13px] font-medium transition-colors focus:outline-none',
                                selected
                                  ? 'bg-white text-zinc-950 shadow-sm ring-1 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-50 dark:ring-zinc-700'
                                  : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100',
                              )
                            }
                          >
                            {({ selected }) => (
                              <>
                                <Icon
                                  className={classNames(
                                    'h-4 w-4 shrink-0',
                                    selected ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-400',
                                  )}
                                />
                                <span>{tab.label}</span>
                              </>
                            )}
                          </Tab>
                        )
                      })}
                    </Tab.List>

                    <Tab.Panels className="h-full min-h-0 flex-1 overflow-hidden bg-white dark:bg-zinc-950">
                      <Tab.Panel className="flex h-full w-full focus:outline-none">
                        <SoundSetting />
                      </Tab.Panel>
                      <Tab.Panel className="flex h-full w-full focus:outline-none">
                        <AdvancedSetting />
                      </Tab.Panel>
                      <Tab.Panel className="flex h-full w-full focus:outline-none">
                        <ViewSetting />
                      </Tab.Panel>
                      <Tab.Panel className="flex h-full w-full focus:outline-none">
                        <DataSetting />
                      </Tab.Panel>
                    </Tab.Panels>
                  </div>
                </Tab.Group>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  )
}
