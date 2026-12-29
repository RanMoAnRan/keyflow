import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/ui/password-input'
import { businessSessionAtom } from '@/store/businessAtom'
import {
  fetchLatestPremiumExpiresAt,
  formatAuthErrorMessage,
  getSupabaseClient,
  isSupabaseConfigured,
  isValidEmail,
  resolveSafeRedirectPath,
  toBusinessSession,
} from '@/utils/supabaseAuth'
import { useAtom } from 'jotai'
import { type FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import IconMailCheck from '~icons/tabler/mail-check'

export default function SignUpPage() {
  const [session, setSession] = useAtom(businessSessionAtom)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isSubmittedAwaitingConfirm, setIsSubmittedAwaitingConfirm] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const redirectPath = resolveSafeRedirectPath(searchParams.get('redirect'), '/go-premium')
  const loginPath = `/login?redirect=${encodeURIComponent(redirectPath)}`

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

  const onResendEmail = async () => {
    const normalizedEmail = email.trim()
    if (!isValidEmail(normalizedEmail) || resendCooldown > 0 || isResending) {
      return
    }
    if (!isSupabaseConfigured()) {
      setError('Supabase 环境变量未配置，无法发送验证邮件。')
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
      setMessage('验证邮件已重新发送，请查收收件箱或垃圾邮件文件夹。')
      setResendCooldown(60)
    } catch (err) {
      setError(formatAuthErrorMessage(err, '重新发送失败，请稍后重试。'))
    } finally {
      setIsResending(false)
    }
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedEmail = email.trim()
    const normalizedPassword = password.trim()
    const normalizedConfirmPassword = confirmPassword.trim()

    if (!normalizedEmail || !normalizedPassword || !normalizedConfirmPassword) {
      setError('请完整填写邮箱和密码。')
      return
    }
    if (!isValidEmail(normalizedEmail)) {
      setError('请输入有效的邮箱地址。')
      return
    }
    if (normalizedPassword.length < 6) {
      setError('密码长度至少 6 位。')
      return
    }
    if (normalizedPassword !== normalizedConfirmPassword) {
      setError('两次输入的密码不一致。')
      return
    }
    if (!isSupabaseConfigured()) {
      setError('Supabase 环境变量未配置，无法完成注册。')
      return
    }

    try {
      setError('')
      setMessage('')
      setIsSubmitting(true)
      const supabase = getSupabaseClient()
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: normalizedPassword,
        options: {
          emailRedirectTo: `${window.location.origin}/login?redirect=${encodeURIComponent(redirectPath)}`,
        },
      })
      if (signUpError) {
        throw signUpError
      }
      const user = data.user
      if (!user) {
        throw new Error('注册成功但未获取到用户信息，请稍后重试。')
      }

      if (!data.session) {
        // Supabase 开启邮箱枚举防护时，已注册邮箱会返回空 identities 数组
        if (Array.isArray(user.identities) && user.identities.length === 0) {
          setError('该邮箱可能已注册，请直接登录或通过忘记密码找回。')
          return
        }
        setIsSubmittedAwaitingConfirm(true)
        setResendCooldown(60)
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
      navigate(redirectPath, { replace: true })
    } catch (err) {
      setError(formatAuthErrorMessage(err, '注册失败，请检查邮箱和密码后重试。'))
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

        {isSubmittedAwaitingConfirm ? (
          <div className="space-y-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <IconMailCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">验证邮件已发送</h1>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                我们已向 <strong className="font-medium text-zinc-900 dark:text-zinc-100">{email.trim()}</strong>{' '}
                发送了验证链接。请点击邮件中的链接激活账号后登录。
              </p>
            </div>

            {error ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </p>
            ) : null}
            {message ? (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                {message}
              </p>
            ) : null}

            <div className="flex flex-col gap-2.5 pt-2">
              <Button asChild className="w-full">
                <Link to={loginPath}>前往登录</Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={onResendEmail}
                disabled={resendCooldown > 0 || isResending}
              >
                {isResending ? '发送中...' : resendCooldown > 0 ? `重新发送（${resendCooldown}s）` : '重新发送验证邮件'}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">注册账号</h1>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">使用邮箱与密码创建 KeyFlow 账户</p>

            <form className="mt-6 flex flex-col gap-4" onSubmit={onSubmit} noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">邮箱</span>
                <input
                  className="kf-input"
                  placeholder="name@example.com"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">设置密码</span>
                <PasswordInput
                  placeholder="至少 6 位字符"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">确认密码</span>
                <PasswordInput
                  placeholder="再次输入密码"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </label>

              {error ? (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  {error}
                </p>
              ) : null}

              <Button type="submit" className="mt-1 w-full" disabled={isSubmitting}>
                {isSubmitting ? '注册中...' : '完成注册'}
              </Button>
            </form>

            <div className="mt-6 flex items-center justify-between border-t border-zinc-200 pt-4 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <span>
                已有账号？
                <Link className="ml-1 font-medium text-orange-600 hover:underline dark:text-orange-400" to={loginPath}>
                  去登录
                </Link>
              </span>
              <Link className="hover:text-zinc-900 dark:hover:text-zinc-100" to="/">
                返回首页
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
