import { isTextSelectableAtom, phoneticConfigAtom } from '@/store'
import type { Word, WordWithIndex } from '@/typings'
import { useAtomValue } from 'jotai'

export type PhoneticProps = {
  word: WordWithIndex | Word
}

function Phonetic({ word }: PhoneticProps) {
  const phoneticConfig = useAtomValue(phoneticConfigAtom)
  const isTextSelectable = useAtomValue(isTextSelectableAtom)

  return (
    <div
      className={`mt-2 space-x-4 text-center font-mono text-xs font-medium tracking-wide text-zinc-500 transition-colors duration-200 dark:text-zinc-400 ${
        isTextSelectable ? 'select-text' : ''
      }`}
    >
      {phoneticConfig.type === 'us' && word.usphone && word.usphone.length > 1 && <span>{`AmE /${word.usphone}/`}</span>}
      {phoneticConfig.type === 'uk' && word.ukphone && word.ukphone.length > 1 && <span>{`BrE /${word.ukphone}/`}</span>}
    </div>
  )
}

export default Phonetic
