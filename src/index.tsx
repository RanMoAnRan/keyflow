import DesktopShell from './components/DesktopShell'
import Loading from './components/Loading'
import './index.css'
import { ErrorBook } from './pages/ErrorBook'
import GalleryPage from './pages/Gallery-N'
import MobilePage from './pages/Mobile'
import TypingPage from './pages/Typing'
import {
  loadAnalysisPage,
  loadArticleGalleryPage,
  loadArticlePage,
  loadDailyReviewPage,
  loadImportDictPage,
  loadOwnDictPage,
  loadPremiumPage,
  loadProfilePage,
  loadSentencePage,
  loadSettingsPage,
  loadWordBookPage,
  loadYearReviewPage,
} from './routeLoaders'
import { isOpenDarkModeAtom } from '@/store'
import { businessSessionAtom } from '@/store/businessAtom'
import { fetchLatestPremiumExpiresAt, getSupabaseClient, isSupabaseConfigured, toBusinessSession } from '@/utils/supabaseAuth'
import 'animate.css'
import { useAtomValue, useSetAtom } from 'jotai'
import React, { Suspense, lazy, useEffect, useState } from 'react'
import 'react-app-polyfill/stable'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

const AnalysisPage = lazy(loadAnalysisPage)
const LoginPage = lazy(() => import('./pages/Auth/Login'))
const SignUpPage = lazy(() => import('./pages/Auth/SignUp'))
const ForgotPasswordPage = lazy(() => import('./pages/Auth/ForgotPassword'))
const ResetPasswordPage = lazy(() => import('./pages/Auth/ResetPassword'))
const PremiumPage = lazy(loadPremiumPage)
const PaymentPage = lazy(() => import('./pages/Payment'))
const PaymentResultPage = lazy(() => import('./pages/Payment/Result'))
const ShareLandingPage = lazy(() => import('./pages/Share/Landing'))
const SettingsPage = lazy(loadSettingsPage)
const ProfilePage = lazy(loadProfilePage)
const ArticlePage = lazy(loadArticlePage)
const ArticleGalleryPage = lazy(loadArticleGalleryPage)
const DailyReviewPage = lazy(loadDailyReviewPage)
const WordBookPage = lazy(loadWordBookPage)
const ImportDictPage = lazy(loadImportDictPage)
const OwnDictPage = lazy(loadOwnDictPage)
const SentencePage = lazy(loadSentencePage)
const YearReviewPage = lazy(loadYearReviewPage)

function Root() {
  const darkMode = useAtomValue(isOpenDarkModeAtom)
  const setSession = useSetAtom(businessSessionAtom)

  useEffect(() => {
    darkMode ? document.documentElement.classList.add('dark') : document.documentElement.classList.remove('dark')
  }, [darkMode])

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      return
    }

    const supabase = getSupabaseClient()

    const syncSession = async (user: Awaited<ReturnType<typeof supabase.auth.getUser>>['data']['user']) => {
      if (!user) {
        setSession(null)
        return
      }
      const premiumExpiresAt = await fetchLatestPremiumExpiresAt(user.id)
      setSession((previous) => {
        const next = toBusinessSession(user, previous)
        return {
          ...next,
          premiumExpiresAt: premiumExpiresAt ?? next.premiumExpiresAt,
        }
      })
    }

    supabase.auth.getUser().then(({ data }) => {
      void syncSession(data.user ?? null)
    })

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, authSession) => {
      void syncSession(authSession?.user ?? null)
    })

    return () => {
      authListener.subscription.unsubscribe()
    }
  }, [setSession])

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
            <Route path="/payment" element={<PaymentPage />} />
            <Route path="/payment/result" element={<PaymentResultPage />} />
            <Route path="/share/:resourceType/:token" element={<ShareLandingPage />} />
            <Route path="/mobile" element={<MobilePage />} />
            {isMobile ? (
              <>
                <Route path="/go-premium" element={<PremiumPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/*" element={<Navigate to="/mobile" />} />
              </>
            ) : (
              <Route element={<DesktopShell />}>
                <Route index element={<TypingPage />} />
                <Route path="/go-premium" element={<PremiumPage />} />
                <Route path="/gallery" element={<GalleryPage />} />
                <Route path="/sentence" element={<SentencePage />} />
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
