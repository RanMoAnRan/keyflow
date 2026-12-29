import { TypingContext, TypingStateActionType } from '../../store'
import AnalysisButton from '../AnalysisButton'
import ErrorBookButton from '../ErrorBookButton'
import HandPositionIllustration from '../HandPositionIllustration'
import LoopWordSwitcher from '../LoopWordSwitcher'
import PhonicsSwitcher from '../PhonicsSwitcher'
import Setting from '../Setting'
import SoundSwitcher from '../SoundSwitcher'
import WordDictationSwitcher from '../WordDictationSwitcher'
import Tooltip from '@/components/Tooltip'
import { isOpenDarkModeAtom } from '@/store'
import { CTRL } from '@/utils'
import { useAtom } from 'jotai'
import { useContext } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import IconMoon from '~icons/heroicons/moon-solid'
import IconSun from '~icons/heroicons/sun-solid'
import IconLanguage from '~icons/tabler/language'
import IconLanguageOff from '~icons/tabler/language-off'

interface SwitcherProps {
  hideSidebarDuplicatedActions?: boolean
}

export default function Switcher({ hideSidebarDuplicatedActions = false }: SwitcherProps) {
  const [isOpenDarkMode, setIsOpenDarkMode] = useAtom(isOpenDarkModeAtom)
  const { state, dispatch } = useContext(TypingContext) ?? {}

  const changeDarkModeState = () => {
    setIsOpenDarkMode((old) => !old)
  }

  const changeTransVisibleState = () => {
    if (dispatch) {
      dispatch({ type: TypingStateActionType.TOGGLE_TRANS_VISIBLE })
    }
  }

  useHotkeys(
    'ctrl+shift+v',
    () => {
      changeTransVisibleState()
    },
    { enableOnFormTags: true, preventDefault: true },
    [],
  )

  return (
    <div className="flex items-center justify-center gap-1">
      <Tooltip content="音效设置" placement="bottom">
        <SoundSwitcher />
      </Tooltip>

      <Tooltip content="设置单个单词循环" placement="bottom">
        <LoopWordSwitcher />
      </Tooltip>

      <Tooltip content={`开关默写模式（${CTRL} + V）`} placement="bottom">
        <WordDictationSwitcher />
      </Tooltip>
      <Tooltip content="音节拆分与自然拼读" placement="bottom">
        <PhonicsSwitcher />
      </Tooltip>
      <Tooltip content={`开关释义显示（${CTRL} + Shift + V）`} placement="bottom">
        <button
          className={`flex h-8 w-8 items-center justify-center rounded-lg text-base transition-colors focus:outline-none ${
            state?.isTransVisible
              ? 'bg-orange-500/10 text-orange-600 hover:bg-orange-500/20 dark:text-orange-400'
              : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
          }`}
          type="button"
          onClick={(e) => {
            changeTransVisibleState()
            e.currentTarget.blur()
          }}
          aria-label={`开关释义显示（${CTRL} + Shift + V）`}
        >
          {state?.isTransVisible ? <IconLanguage className="h-4.5 w-4.5" /> : <IconLanguageOff className="h-4.5 w-4.5" />}
        </button>
      </Tooltip>

      {!hideSidebarDuplicatedActions && (
        <Tooltip content="错题本" placement="bottom">
          <ErrorBookButton />
        </Tooltip>
      )}

      {!hideSidebarDuplicatedActions && (
        <Tooltip content="查看数据统计" placement="bottom">
          <AnalysisButton />
        </Tooltip>
      )}

      <Tooltip content="开关深色模式" placement="bottom">
        <button
          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus:outline-none dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          type="button"
          onClick={(e) => {
            changeDarkModeState()
            e.currentTarget.blur()
          }}
          aria-label="开关深色模式"
        >
          {isOpenDarkMode ? <IconMoon className="h-4.5 w-4.5" /> : <IconSun className="h-4.5 w-4.5" />}
        </button>
      </Tooltip>
      <Tooltip content="指法图示" placement="bottom">
        <HandPositionIllustration />
      </Tooltip>
      {!hideSidebarDuplicatedActions && (
        <Tooltip content="设置" placement="bottom">
          <Setting />
        </Tooltip>
      )}
    </div>
  )
}
