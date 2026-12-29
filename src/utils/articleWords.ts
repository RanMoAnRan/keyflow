import type { LibraryArticle } from '@/resources/libraryArticles'
import { libraryArticles } from '@/resources/libraryArticles'
import { readPracticedWords } from '@/utils/review'
import { fetchJson } from '@/utils/wordListFetcher'
import { useEffect, useState } from 'react'

type ArticleWordEntry = [string] | [string, string]
type ArticleWordsMap = Record<string, ArticleWordEntry[]>

let cachedPromise: Promise<ArticleWordsMap> | null = null

export function loadArticleWordsMap(): Promise<ArticleWordsMap> {
  if (typeof ARTICLE_WORDS_VERSION === 'undefined') {
    return Promise.resolve({})
  }
  if (!cachedPromise) {
    cachedPromise = fetchJson<ArticleWordsMap>(`/article-words/all.${ARTICLE_WORDS_VERSION}.json`).catch(() => ({}))
  }
  return cachedPromise
}

export type RecommendedArticle = {
  article: LibraryArticle
  matchedWords: string[]
  matchCount: number
}

export function useArticleRecommendations(limit = 4) {
  const [recommendations, setRecommendations] = useState<RecommendedArticle[]>([])
  const [hasPracticed, setHasPracticed] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([readPracticedWords('en'), loadArticleWordsMap()])
      .then(([practiced, wordsMap]) => {
        if (!active) return
        setHasPracticed(practiced.size > 0)
        if (practiced.size === 0) {
          setRecommendations([])
          return
        }
        const scored: RecommendedArticle[] = []
        for (const article of libraryArticles) {
          const entries = wordsMap[article.id]
          if (!entries || entries.length === 0) continue
          const matched: string[] = []
          for (const entry of entries) {
            const baseWord = entry.length > 1 ? entry[1] : entry[0]
            if (practiced.has(baseWord) || practiced.has(entry[0])) {
              matched.push(baseWord)
            }
          }
          if (matched.length >= 2) {
            scored.push({
              article,
              matchedWords: matched.slice(0, 6),
              matchCount: matched.length,
            })
          }
        }
        scored.sort((a, b) => b.matchCount - a.matchCount || a.article.level - b.article.level)
        setRecommendations(scored.slice(0, limit))
      })
      .catch(() => {
        if (active) setRecommendations([])
      })
    return () => {
      active = false
    }
  }, [limit])

  return { recommendations, hasPracticed }
}
