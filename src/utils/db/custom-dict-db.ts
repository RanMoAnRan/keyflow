import type { LanguageCategoryType, LanguageType } from '@/typings'
import type { Table } from 'dexie'
import Dexie from 'dexie'

export const INDEX_KEY = 'customDictionaries'
export const CUSTOM_DICT_PREFIX = 'custom-'

export function isCustomDictId(id: string | undefined | null): id is string {
  return typeof id === 'string' && id.startsWith(CUSTOM_DICT_PREFIX)
}

export interface ICustomDict {
  id: string
  name: string
  description: string
  language: LanguageType
  languageCategory: LanguageCategoryType
  chapterNames?: Record<number, string>
  createdAt: number
  updatedAt: number
  deletedAt?: number
}

export interface ICustomWord {
  id: string
  dict: string
  chapter: number
  order: number
  name: string
  trans: string[]
  usphone: string
  ukphone: string
  notation?: string
  deleted?: boolean
  oldNames?: string[]
  updatedAt: number
}

class CustomDictDB extends Dexie {
  dicts!: Table<ICustomDict, string>
  words!: Table<ICustomWord, string>

  constructor() {
    super('CustomDictDB')
    this.version(1).stores({
      dicts: 'id,updatedAt',
      words: 'id,dict,[dict+chapter]',
    })
  }
}

export const customDictDB = new CustomDictDB()

export function createCustomId(prefix = CUSTOM_DICT_PREFIX): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `${prefix}${Date.now().toString(36)}-${rand}`
}

export function getLanguageCategory(language: LanguageType): LanguageCategoryType {
  switch (language) {
    case 'ja':
    case 'romaji':
      return 'ja'
    case 'de':
      return 'de'
    case 'code':
      return 'code'
    case 'id':
      return 'id'
    case 'kk':
    case 'hapin':
      return 'kk'
    default:
      return 'en'
  }
}
