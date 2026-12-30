import DesktopShell from './components/DesktopShell'
import Loading from './components/Loading'
import MobileSubPageShell from './components/MobileSubPageShell'
import './index.css'
import { ErrorBook } from './pages/ErrorBook'
import GalleryPage from './pages/Gallery-N'
import MobilePage from './pages/Mobile'
import TypingPage from './pages/Typing'
import {
  loadAboutPage,
  loadAdminPage,
  loadAnalysisPage,
  loadArticleGalleryPage,
  loadArticlePage,
  loadDailyReviewPage,
  loadImportDictPage,
  loadOwnDictPage,
  loadPremiumPage,
  loadProfilePage,
  loadSentenceGalleryPage,
  loadSentencePage,
  loadSettingsPage,
  loadWordBookPage,
  loadYearReviewPage,
} from './routeLoaders'
import { isOpenDarkModeAtom } from '@/store'
import { appFeatureFlagsAtom, authHydratedAtom, businessSessionAtom } from '@/store/businessAtom'
import { fetchAppFeatureFlags, getSupabaseClient, hydrateBusinessSession, isSupabaseConfigured } from '@/utils/supabaseAuth'
import 'animate.css'
import { useAtomValue, useSetAtom } from 'jotai'
import React, { Suspense, lazy, useEffect, useRef, useState } from 'react'
import 'react-app-polyfill/stable'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

const AboutPage = lazy(loadAboutPage)
const AnalysisPage = lazy(loadAnalysisPage)
const LoginPage = lazy(() => import('./pages/Auth/Login'))
const SignUpPage = lazy(() => import('./pages/Auth/SignUp'))
const ForgotPasswordPage = lazy(() => import('./pages/Auth/ForgotPassword'))
const ResetPasswordPage = lazy(() => import('./pages/Auth/ResetPassword'))
const PremiumPage = lazy(loadPremiumPage)
const SettingsPage = lazy(loadSettingsPage)
const ProfilePage = lazy(loadProfilePage)
const ArticlePage = lazy(loadArticlePage)
const ArticleGalleryPage = lazy(loadArticleGalleryPage)
const DailyReviewPage = lazy(loadDailyReviewPage)
const WordBookPage = lazy(loadWordBookPage)
const ImportDictPage = lazy(loadImportDictPage)
const OwnDictPage = lazy(loadOwnDictPage)
const SentencePage = lazy(loadSentencePage)
const SentenceGalleryPage = lazy(loadSentenceGalleryPage)
const YearReviewPage = lazy(loadYearReviewPage)
const AdminPage = lazy(loadAdminPage)

function Root() {
  const darkMode = useAtomValue(isOpenDarkModeAtom)
  const setSession = useSetAtom(businessSessionAtom)
  const setAuthHydrated = useSetAtom(authHydratedAtom)
  const setFeatureFlags = useSetAtom(appFeatureFlagsAtom)
  const lastSyncRef = useRef<number>(0)

  useEffect(() => {
    darkMode ? document.documentElement.classList.add('dark') : document.documentElement.classList.remove('dark')
  }, [darkMode])

  useEffect(() => {
    try {
      window.localStorage.removeItem('businessSession')
    } catch {
      // Ignore storage access errors
    }

    if (!isSupabaseConfigured()) {
      setAuthHydrated(true)
      return
    }

    const supabase = getSupabaseClient()
    let active = true

    const syncSession = async (user: Awaited<ReturnType<typeof supabase.auth.getUser>>['data']['user']) => {
      if (!user) {
        if (active) {
          setSession(null)
        }
        return
      }
      lastSyncRef.current = Date.now()
      const hydrated = await hydrateBusinessSession(user)
      if (!active) {
        return
      }
      setSession((previous) => {
        if (
          previous?.userId === user.id &&
          hydrated.premiumExpiresAt === previous.premiumExpiresAt &&
          hydrated.role === previous.role &&
          hydrated.displayName === previous.displayName &&
          hydrated.avatarUrl === previous.avatarUrl
        ) {
          return previous
        }
        return hydrated
      })
    }

    const refreshFromServer = () => {
      void fetchAppFeatureFlags().then((flags) => {
        if (active) {
          setFeatureFlags(flags)
        }
      })
      void supabase.auth
        .getUser()
        .then(({ data }) => syncSession(data.user ?? null))
        .finally(() => {
          if (active) {
            setAuthHydrated(true)
          }
        })
    }

    refreshFromServer()

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, authSession) => {
      void syncSession(authSession?.user ?? null)
    })

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') {
        return
      }
      if (Date.now() - lastSyncRef.current < 30_000) {
        return
      }
      refreshFromServer()
    }

    window.addEventListener('focus', onVisibilityOrFocus)
    document.addEventListener('visibilitychange', onVisibilityOrFocus)

    return () => {
      active = false
      authListener.subscription.unsubscribe()
      window.removeEventListener('focus', onVisibilityOrFocus)
      document.removeEventListener('visibilitychange', onVisibilityOrFocus)
    }
  }, [setAuthHydrated, setFeatureFlags, setSession])

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 640)

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 640)
    }

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  return (
    <React.StrictMode>
      <BrowserRouter basename={REACT_APP_DEPLOY_ENV === 'pages' ? '/keyflow' : ''}>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/sign-up" element={<SignUpPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/payment" element={<Navigate to="/go-premium" replace />} />
            <Route path="/payment/*" element={<Navigate to="/go-premium" replace />} />
            <Route path="/share/*" element={<Navigate to="/go-premium" replace />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/mobile" element={<MobilePage />} />
            {isMobile ? (
              <>
                <Route
                  path="/review"
                  element={
                    <MobileSubPageShell title="每日复习">
                      <DailyReviewPage />
                    </MobileSubPageShell>
                  }
                />
                <Route
                  path="/word-book"
                  element={
                    <MobileSubPageShell title="生词 / 熟词本">
                      <WordBookPage />
                    </MobileSubPageShell>
                  }
                />
                <Route
                  path="/error-book"
                  element={
                    <MobileSubPageShell title="错题本">
                      <ErrorBook />
                    </MobileSubPageShell>
                  }
                />
                <Route
                  path="/analysis"
                  element={
                    <MobileSubPageShell title="数据统计">
                      <AnalysisPage />
                    </MobileSubPageShell>
                  }
                />
                <Route
                  path="/year-review"
                  element={
                    <MobileSubPageShell title="年度回顾" backTo="/analysis">
                      <YearReviewPage />
                    </MobileSubPageShell>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <MobileSubPageShell title="偏好设置">
                      <SettingsPage />
                    </MobileSubPageShell>
                  }
                />
                <Route
                  path="/go-premium"
                  element={
                    <MobileSubPageShell title="会员中心">
                      <PremiumPage />
                    </MobileSubPageShell>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <MobileSubPageShell title="个人资料">
                      <ProfilePage />
                    </MobileSubPageShell>
                  }
                />
                <Route path="/sentence" element={<Navigate to="/mobile?tab=sentence" replace />} />
                <Route path="/sentence-gallery" element={<Navigate to="/mobile?tab=sentence" replace />} />
                <Route path="/article" element={<Navigate to="/mobile?tab=article" replace />} />
                <Route path="/article/:id" element={<Navigate to="/mobile?tab=article" replace />} />
                <Route path="/article-gallery" element={<Navigate to="/mobile?tab=article" replace />} />
                <Route path="/*" element={<Navigate to="/mobile" replace />} />
              </>
            ) : (
              <Route element={<DesktopShell />}>
                <Route index element={<TypingPage />} />
                <Route path="/go-premium" element={<PremiumPage />} />
                <Route path="/gallery" element={<GalleryPage />} />
                <Route path="/sentence" element={<SentencePage />} />
                <Route path="/sentence-gallery" element={<SentenceGalleryPage />} />
                <Route path="/analysis" element={<AnalysisPage />} />
                <Route path="/year-review" element={<YearReviewPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/article" element={<ArticlePage />} />
                <Route path="/article/:id" element={<ArticlePage />} />
                <Route path="/article-gallery" element={<ArticleGalleryPage />} />
                <Route path="/review" element={<DailyReviewPage />} />
                <Route path="/word-book" element={<WordBookPage />} />
                <Route path="/import-dict" element={<ImportDictPage />} />
                <Route path="/own-dict/:id" element={<OwnDictPage />} />
                <Route path="/error-book" element={<ErrorBook />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="/*" element={<Navigate to="/" />} />
              </Route>
            )}
          </Routes>
        </Suspense>
      </BrowserRouter>
    </React.StrictMode>
  )
}

const container = document.getElementById('root')

container && createRoot(container).render(<Root />)
