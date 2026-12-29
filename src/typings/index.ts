export * from './resource'

export type PronunciationType = 'us' | 'uk' | 'romaji' | 'zh' | 'ja' | 'de' | 'hapin' | 'kk' | 'id'
export type PhoneticType = 'us' | 'uk' | 'romaji' | 'zh' | 'ja' | 'de' | 'hapin' | 'kk' | 'id'
export type LanguageType = 'en' | 'romaji' | 'zh' | 'ja' | 'code' | 'de' | 'kk' | 'hapin' | 'id'
export type LanguageCategoryType = 'en' | 'ja' | 'de' | 'code' | 'kk' | 'id'

type Pronunciation2PhoneticMap = Record<PronunciationType, PhoneticType>

export const PRONUNCIATION_PHONETIC_MAP: Pronunciation2PhoneticMap = {
  us: 'us',
  uk: 'uk',
  romaji: 'romaji',
  zh: 'zh',
  ja: 'ja',
  de: 'de',
  hapin: 'hapin',
  kk: 'kk',
  id: 'id',
}

export type Word = {
  name: string
  trans: string[]
  usphone: string
  ukphone: string
  notation?: string
  /** Only in a dictionary of the user, whose chapters keep their words when others come or go. */
  chapter?: number
}

export type WordExample = {
  en: string
  /** Japanese sentence for Japanese dictionaries (when set, `en` is empty). */
  ja?: string
  /** Non-English or code example text (when set, `en` is empty). */
  text?: string
  /** Language tag for `text` (e.g. 'de', 'id', 'kk', 'code'). */
  lang?: string
  zh: string
  /** How the word or phrase is written in the sentence (lowercase), or ordered parts when split. */
  form?: string | string[]
  /** Where the sentence comes from. Without it, the sentence is written by AI. */
  tatoeba?: {
    id: number
    author: string
    zhId: number
    zhAuthor: string
    /** Whether the sentence or its translation was changed here. */
    edited?: boolean
  }
}

/** Category of a memory/usage tip, chosen in priority order: spell > diff > split > use. */
export type WordNoteKind = 'spell' | 'diff' | 'split' | 'use'

/** AI-generated collocations and concise memory/usage tip for a word, loaded lazily from /notes/. */
export type WordNote = {
  /** High-frequency collocations: [expression, chinese]. */
  c?: [string, string][]
  /** Concise Chinese memory, etymology, or usage note. */
  m?: string
  /** What kind of help the note is: spelling and sound, a word that looks or means the same, the parts of the word, or its use. */
  k?: WordNoteKind
}

/** The examples of a dictionary by word. */
export type WordExamples = Record<string, WordExample | undefined>

/** The AI collocations & memory notes of a dictionary by word. */
export type WordNotes = Record<string, WordNote | undefined>

export type WordWithIndex = Word & {
  // 在 chapter 中的原始索引
  index: number
  // 混合练习队列（每日复习 / 生词本）时的原词典 ID
  dict?: string
}

export type LoopWordTimesOption = 1 | 3 | 5 | 8 | typeof Number.MAX_SAFE_INTEGER

export type WordDictationType = 'hideAll' | 'hideVowel' | 'hideConsonant' | 'randomHide'
/**
 * 标记用户是手动打开默写模式，还是通过点击 resultScreen 中的默写本章按钮打开的
 *
 * 预期行为是，在进入下一章节时，如果是手动打开的默写模式，则保持设定
 * 如果是通过点击 resultScreen 中的默写本章按钮打开的，则关闭默写模式
 */
export type WordDictationOpenBy = 'user' | 'auto'
