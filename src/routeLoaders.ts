export const loadAboutPage = () => import('./pages/About')
export const loadAnalysisPage = () => import('./pages/Analysis')
export const loadPremiumPage = () => import('./pages/Premium')
export const loadSettingsPage = () => import('./pages/Settings')
export const loadProfilePage = () => import('./pages/Profile')
export const loadArticlePage = () => import('./pages/Article')
export const loadArticleGalleryPage = () => import('./pages/ArticleGallery')
export const loadDailyReviewPage = () => import('./pages/DailyReview')
export const loadWordBookPage = () => import('./pages/WordBook')
export const loadImportDictPage = () => import('./pages/ImportDict')
export const loadOwnDictPage = () => import('./pages/OwnDict')
export const loadSentencePage = () => import('./pages/Sentence')
export const loadSentenceGalleryPage = () => import('./pages/SentenceGallery')
export const loadYearReviewPage = () => import('./pages/YearReview')
export const loadAdminPage = () => import('./pages/Admin')

const routeLoaderEntries: Array<[string, () => Promise<unknown>]> = [
  ['/about', loadAboutPage],
  ['/article-gallery', loadArticleGalleryPage],
  ['/article', loadArticlePage],
  ['/sentence-gallery', loadSentenceGalleryPage],
  ['/sentence', loadSentencePage],
  ['/review', loadDailyReviewPage],
  ['/word-book', loadWordBookPage],
  ['/analysis', loadAnalysisPage],
  ['/year-review', loadYearReviewPage],
  ['/go-premium', loadPremiumPage],
  ['/profile', loadProfilePage],
  ['/settings', loadSettingsPage],
  ['/import-dict', loadImportDictPage],
  ['/own-dict', loadOwnDictPage],
  ['/admin', loadAdminPage],
]

const preloadedPrefixes = new Set<string>()

export function preloadRoute(pathname: string): void {
  const match = routeLoaderEntries.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  if (!match) {
    return
  }
  const [prefix, loader] = match
  if (preloadedPrefixes.has(prefix)) {
    return
  }
  preloadedPrefixes.add(prefix)
  void loader().catch(() => {
    preloadedPrefixes.delete(prefix)
  })
}
