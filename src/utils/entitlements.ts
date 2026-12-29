import { type BusinessSession, appFeatureFlagsAtom, businessSessionAtom } from '@/store/businessAtom'
import { isPremiumActive, isSuperAdmin } from '@/utils/supabaseAuth'
import { useAtomValue } from 'jotai'

export const FREE_CURATED_ARTICLE_LIMIT = 10
export const FREE_DAILY_SENTENCE_LIMIT = 5
export const FREE_DICT_TRIAL_CHAPTERS = 1

export const FREE_FULL_DICT_IDS = new Set<string>([
  'cet4',
  'cet4-outline',
  'cet4-common',
  'cet4-sub',
  'cet6',
  'cet6-outline',
  'cet6-common',
  'cet6-sub',
  'gaokao3500',
  'zhongkaohexin',
  'nce1',
  'nce2',
  'coder',
  'japanese-hiragana',
  'japanese-katakana',
])

const FREE_SENTENCE_USAGE_KEY = 'keyflow:free-sentence-usage'

export function isProDictionary(dictId: string): boolean {
  if (!dictId) return false
  return !FREE_FULL_DICT_IDS.has(dictId)
}

export function isChapterLockedForUser(dictId: string, chapterIndex: number, hasPro: boolean, dictTieringEnabled = true): boolean {
  if (!dictTieringEnabled) return false
  if (hasPro) return false
  if (!isProDictionary(dictId)) return false
  return chapterIndex >= FREE_DICT_TRIAL_CHAPTERS
}

export function useDictTieringEnabled(): boolean {
  return useAtomValue(appFeatureFlagsAtom).dictTieringEnabled
}

export function hasProAccess(session?: BusinessSession | null): boolean {
  if (!session) return false
  return isPremiumActive(session.premiumExpiresAt) || isSuperAdmin(session)
}

export function useHasProAccess(): boolean {
  const session = useAtomValue(businessSessionAtom)
  return hasProAccess(session)
}

export function isArticleFree(articleId: string, curatedArticles: Array<{ id: string }>): boolean {
  if (!articleId || articleId.startsWith('lib-') || articleId.startsWith('custom-')) {
    return false
  }
  const index = curatedArticles.findIndex((item) => item.id === articleId)
  return index >= 0 && index < FREE_CURATED_ARTICLE_LIMIT
}

function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getTodayFreeSentenceCount(): number {
  try {
    const raw = window.localStorage.getItem(FREE_SENTENCE_USAGE_KEY)
    if (!raw) return 0
    const parsed = JSON.parse(raw) as { date?: string; count?: number }
    if (parsed.date !== getLocalDateKey()) return 0
    const count = Number(parsed.count)
    return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
  } catch {
    return 0
  }
}

export function incrementTodayFreeSentenceCount(): number {
  const next = getTodayFreeSentenceCount() + 1
  try {
    window.localStorage.setItem(
      FREE_SENTENCE_USAGE_KEY,
      JSON.stringify({
        date: getLocalDateKey(),
        count: next,
      }),
    )
  } catch {
    // ignore storage errors
  }
  return next
}
