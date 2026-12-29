import { Button } from '@/components/ui/button'
import { formatAuthErrorMessage, getSupabaseClient, isSupabaseConfigured, isValidEmail } from '@/utils/supabaseAuth'
import { type FormEvent, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import IconMailCheck from '~icons/tabler/mail-check'

export default function ForgotPasswordPage() {
  const [searchParams] = useSearchParams()
  const [email, setEmail] = useState(searchParams.get('email') ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSent, setIsSent] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (cooldown <= 0) {
      return
    }
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const sendResetEmail = async () => {
    const normalizedEmail = email.trim()
    if (!normalizedEmail) {
      setError('请输入注册邮箱。')
      return
    }
    if (!isValidEmail(normalizedEmail)) {
      setError('请输入有效的邮箱地址。')
      return
    }
    if (!isSupabaseConfigured()) {
      setError('Supabase 环境变量未配置，无法发送重置邮件。')
      return
    }
    if (cooldown > 0 || isSubmitting) {
      return
    }

    try {
      setError('')
      setMessage('')
      setIsSubmitting(true)
      const supabase = getSupabaseClient()
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (resetError) {
        throw resetError
      }
      setIsSent(true)
      setCooldown(60)
      setMessage('重置邮件已发送，请查收收件箱或垃圾邮件文件夹。')
    } catch (err) {
      setError(formatAuthErrorMessage(err, '发送重置邮件失败，请稍后重试。'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await sendResetEmail()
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

        {isSent ? (
          <div className="space-y-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <IconMailCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">查收重置邮件</h1>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                如果 <strong className="font-medium text-zinc-900 dark:text-zinc-100">{email.trim()}</strong>{' '}
                已注册，你将收到一封包含重置密码链接的邮件。点击链接即可设置新密码。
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
              <Button type="button" variant="outline" className="w-full" onClick={sendResetEmail} disabled={cooldown > 0 || isSubmitting}>
                {isSubmitting ? '发送中...' : cooldown > 0 ? `重新发送（${cooldown}s）` : '重新发送邮件'}
              </Button>
              <Button asChild className="w-full">
                <Link to="/login">返回登录</Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">忘记密码</h1>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">输入你的注册邮箱，我们将发送密码重置链接</p>

            <form className="mt-6 flex flex-col gap-4" onSubmit={onSubmit} noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">注册邮箱</span>
                <input
                  className="kf-input"
                  placeholder="name@example.com"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>

              {error ? (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  {error}
                </p>
              ) : null}

              <Button type="submit" className="mt-1 w-full" disabled={isSubmitting}>
                {isSubmitting ? '发送中...' : '发送重置邮件'}
              </Button>
            </form>

            <div className="mt-6 flex items-center justify-between border-t border-zinc-200 pt-4 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <Link className="font-medium text-orange-600 hover:underline dark:text-orange-400" to="/login">
                返回登录
              </Link>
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
