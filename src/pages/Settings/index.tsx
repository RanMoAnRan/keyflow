import AdvancedSetting from '@/pages/Typing/components/Setting/AdvancedSetting'
import DataSetting from '@/pages/Typing/components/Setting/DataSetting'
import SoundSetting from '@/pages/Typing/components/Setting/SoundSetting'
import ViewSetting from '@/pages/Typing/components/Setting/ViewSetting'
import { Tab } from '@headlessui/react'
import classNames from 'classnames'
import IconAdjustmentsHorizontal from '~icons/tabler/adjustments-horizontal'
import IconDatabaseCog from '~icons/tabler/database-cog'
import IconEar from '~icons/tabler/ear'
import IconEye from '~icons/tabler/eye'

const tabs = [
  { label: '音效设置', shortLabel: '音效', icon: IconEar },
  { label: '高级设置', shortLabel: '高级', icon: IconAdjustmentsHorizontal },
  { label: '显示设置', shortLabel: '显示', icon: IconEye },
  { label: '数据设置', shortLabel: '数据', icon: IconDatabaseCog },
]

export default function SettingsPage() {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div className="hidden h-14 shrink-0 items-center justify-between border-b border-[var(--kf-border)] px-6 sm:flex">
        <div className="flex items-baseline gap-3">
          <h1 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">偏好设置</h1>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">声音、练习行为、显示与本地数据备份</span>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden p-3 sm:p-6">
        <div className="mx-auto flex h-full max-w-4xl overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          <Tab.Group>
            <div className="flex h-full min-h-0 w-full flex-col md:flex-row">
              <Tab.List className="grid shrink-0 grid-cols-4 gap-1 border-b border-zinc-200 bg-zinc-50/60 p-1.5 dark:border-zinc-800 dark:bg-zinc-900/50 md:flex md:w-52 md:flex-col md:border-b-0 md:border-r md:p-3">
                {tabs.map((tab) => {
                  const Icon = tab.icon
                  return (
                    <Tab
                      key={tab.label}
                      className={({ selected }) =>
                        classNames(
                          'flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[13px] font-medium transition-colors focus:outline-none md:w-full md:justify-start md:gap-2.5 md:px-3 md:text-left',
                          selected
                            ? 'bg-white text-zinc-950 shadow-sm ring-1 ring-zinc-200 dark:bg-zinc-800 dark:text-zinc-50 dark:ring-zinc-700'
                            : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100',
                        )
                      }
                    >
                      {({ selected }) => (
                        <>
                          <Icon
                            className={classNames('h-4 w-4 shrink-0', selected ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-400')}
                          />
                          <span className="md:hidden">{tab.shortLabel}</span>
                          <span className="hidden md:inline">{tab.label}</span>
                        </>
                      )}
                    </Tab>
                  )
                })}
              </Tab.List>

              <Tab.Panels className="min-h-0 flex-1 overflow-hidden">
                <Tab.Panel className="flex h-full min-h-0 focus:outline-none">
                  <SoundSetting />
                </Tab.Panel>
                <Tab.Panel className="flex h-full min-h-0 focus:outline-none">
                  <AdvancedSetting />
                </Tab.Panel>
                <Tab.Panel className="flex h-full min-h-0 focus:outline-none">
                  <ViewSetting />
                </Tab.Panel>
                <Tab.Panel className="flex h-full min-h-0 focus:outline-none">
                  <DataSetting />
                </Tab.Panel>
              </Tab.Panels>
            </div>
          </Tab.Group>
        </div>
      </div>
    </div>
  )
}
