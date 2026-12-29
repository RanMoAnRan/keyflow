import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/ui/password-input'
import { businessSessionAtom } from '@/store/businessAtom'
import {
  fetchLatestPremiumExpiresAt,
  formatAuthErrorMessage,
  getSupabaseClient,
  isEmailNotConfirmedError,
  isSupabaseConfigured,
  isValidEmail,
  resolveSafeRedirectPath,
  toBusinessSession,
} from '@/utils/supabaseAuth'
import { useAtom } from 'jotai'
import { type FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

export default function LoginPage() {
  const [session, setSession] = useAtom(businessSessionAtom)
  const [email, setEmail] = useState(session?.email ?? '')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const redirectPath = resolveSafeRedirectPath(searchParams.get('redirect'), '/')
  const signUpPath = `/sign-up?redirect=${encodeURIComponent(redirectPath)}`
  const forgotPasswordPath = `/forgot-password${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ''}`

  useEffect(() => {
    if (session?.userId) {
      navigate(redirectPath, { replace: true })
    }
  }, [navigate, redirectPath, session?.userId])

  useEffect(() => {
    if (resendCooldown <= 0) {
      return
    }
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendCooldown])

  const onResendVerification = async () => {
    const normalizedEmail = email.trim()
    if (!isValidEmail(normalizedEmail)) {
      setError('请输入有效的邮箱地址。')
      return
    }
    if (!isSupabaseConfigured()) {
      setError('Supabase 环境变量未配置，无法发送验证邮件。')
      return
    }
    if (resendCooldown > 0 || isResending) {
      return
    }

    try {
      setIsResending(true)
      setError('')
      setMessage('')
      const supabase = getSupabaseClient()
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: normalizedEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/login?redirect=${encodeURIComponent(redirectPath)}`,
        },
      })
      if (resendError) {
        throw resendError
      }
      setMessage('验证邮件已重新发送，请前往邮箱查收（注意检查垃圾邮件文件夹）。')
      setResendCooldown(60)
    } catch (err) {
      setError(formatAuthErrorMessage(err, '发送验证邮件失败，请稍后重试。'))
    } finally {
      setIsResending(false)
    }
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedEmail = email.trim()
    const normalizedPassword = password.trim()
    if (!normalizedEmail || !normalizedPassword) {
      setError('请输入邮箱和密码。')
      return
    }
    if (!isValidEmail(normalizedEmail)) {
      setError('请输入有效的邮箱地址。')
      return
    }
    if (!isSupabaseConfigured()) {
      setError('Supabase 环境变量未配置，无法完成登录。')
      return
    }

    try {
      setError('')
      setMessage('')
      setNeedsEmailConfirm(false)
      setIsSubmitting(true)
      const supabase = getSupabaseClient()
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: normalizedPassword,
      })
      if (signInError) {
        throw signInError
      }
      const user = data.user
      if (!user) {
        throw new Error('登录成功但未获取到用户信息，请稍后重试。')
      }
      const premiumExpiresAt = await fetchLatestPremiumExpiresAt(user.id)
      setSession((previous) => {
        const next = toBusinessSession(user, previous)
        return {
          ...next,
          premiumExpiresAt: premiumExpiresAt ?? next.premiumExpiresAt,
        }
      })
      navigate(redirectPath, { replace: true })
    } catch (err) {
      if (isEmailNotConfirmedError(err)) {
        setNeedsEmailConfirm(true)
      }
      setError(formatAuthErrorMessage(err, '登录失败，请检查邮箱和密码。'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[var(--kf-canvas)] px-4 py-12 text-[var(--kf-text)]">
      <div className="w-full max-w-[400px] rounded-xl border border-zinc-200 bg-white p-7 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <Link to="/" className="mb-6 inline-flex items-center gap-2.5 focus:outline-none">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 font-mono text-xs font-bold text-white dark:bg-zinc-50 dark:text-zinc-950">
            K
          </span>
          <span className="text-[15px] font-bold tracking-tight text-zinc-950 dark:text-zinc-50">KeyFlow</span>
        </Link>

        <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">登录账号</h1>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">使用邮箱与密码登录以同步会员状态与资料</p>

        <form className="mt-6 flex flex-col gap-4" onSubmit={onSubmit} noValidate>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">邮箱</span>
            <input
              className="kf-input"
              placeholder="name@example.com"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setNeedsEmailConfirm(false)
              }}
            />
          </label>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                密码
              </label>
              <Link className="text-xs font-medium text-orange-600 hover:underline dark:text-orange-400" to={forgotPasswordPath}>
                忘记密码？
              </Link>
            </div>
            <PasswordInput
              id="login-password"
              placeholder="输入登录密码"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>

          {error ? (
            <div className="space-y-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              <p>{error}</p>
              {needsEmailConfirm ? (
                <button
                  type="button"
                  onClick={onResendVerification}
                  disabled={resendCooldown > 0 || isResending}
                  className="font-semibold underline underline-offset-2 disabled:opacity-60"
                >
                  {isResending ? '发送中...' : resendCooldown > 0 ? `重新发送（${resendCooldown}s）` : '重新发送验证邮件'}
                </button>
              ) : null}
            </div>
          ) : null}

          {message ? (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              {message}
            </p>
          ) : null}

          <Button type="submit" className="mt-1 w-full" disabled={isSubmitting}>
            {isSubmitting ? '登录中...' : '登录'}
          </Button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-zinc-200 pt-4 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          <span>
            没有账号？
            <Link className="ml-1 font-medium text-orange-600 hover:underline dark:text-orange-400" to={signUpPath}>
              去注册
            </Link>
          </span>
          <Link className="hover:text-zinc-900 dark:hover:text-zinc-100" to="/">
            返回首页
          </Link>
        </div>
      </div>
    </main>
  )
}
