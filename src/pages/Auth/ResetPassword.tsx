import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/ui/password-input'
import { businessSessionAtom } from '@/store/businessAtom'
import {
  fetchLatestPremiumExpiresAt,
  formatAuthErrorMessage,
  getSupabaseClient,
  isSupabaseConfigured,
  toBusinessSession,
} from '@/utils/supabaseAuth'
import { useSetAtom } from 'jotai'
import { type FormEvent, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import IconAlertCircle from '~icons/tabler/alert-circle'
import IconCheck from '~icons/tabler/check'

type RecoveryState = 'checking' | 'ready' | 'invalid' | 'done'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const setSession = useSetAtom(businessSessionAtom)
  const [recoveryState, setRecoveryState] = useState<RecoveryState>('checking')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setError('Supabase 环境变量未配置，无法完成密码重置。')
      setRecoveryState('invalid')
      return
    }

    let isMounted = true
    const supabase = getSupabaseClient()

    const { data: authListener } = supabase.auth.onAuthStateChange((event, authSession) => {
      if (!isMounted) {
        return
      }
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && authSession?.user) {
        setRecoveryState((prev) => (prev === 'done' ? 'done' : 'ready'))
      }
    })

    const verifyRecoverySession = async () => {
      try {
        const code = searchParams.get('code')
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
          if (exchangeError) {
            throw exchangeError
          }
          if (isMounted) {
            setRecoveryState('ready')
          }
          return
        }

        const { data } = await supabase.auth.getSession()
        if (data.session?.user) {
          if (isMounted) {
            setRecoveryState('ready')
          }
          return
        }

        // Hash fragment token parsing may settle asynchronously right after mount
        await new Promise((resolve) => window.setTimeout(resolve, 400))
        const { data: retryData } = await supabase.auth.getSession()
        if (isMounted) {
          setRecoveryState(retryData.session?.user ? 'ready' : 'invalid')
        }
      } catch (err) {
        if (isMounted) {
          setError(formatAuthErrorMessage(err, '重置链接无效或已过期，请重新获取。'))
          setRecoveryState('invalid')
        }
      }
    }

    void verifyRecoverySession()

    return () => {
      isMounted = false
      authListener.subscription.unsubscribe()
    }
  }, [searchParams])

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedNewPassword = newPassword.trim()
    const normalizedConfirmPassword = confirmPassword.trim()

    if (!normalizedNewPassword || !normalizedConfirmPassword) {
      setError('请完整填写新密码和确认密码。')
      return
    }
    if (normalizedNewPassword.length < 6) {
      setError('新密码长度至少 6 位。')
      return
    }
    if (normalizedNewPassword !== normalizedConfirmPassword) {
      setError('两次输入的密码不一致。')
      return
    }

    try {
      setError('')
      setIsSubmitting(true)
      const supabase = getSupabaseClient()
      const { data, error: updateError } = await supabase.auth.updateUser({
        password: normalizedNewPassword,
      })
      if (updateError) {
        throw updateError
      }
      if (data.user) {
        const premiumExpiresAt = await fetchLatestPremiumExpiresAt(data.user.id)
        setSession((previous) => {
          const next = toBusinessSession(data.user, previous)
          return {
            ...next,
            premiumExpiresAt: premiumExpiresAt ?? next.premiumExpiresAt,
          }
        })
      }
      setRecoveryState('done')
    } catch (err) {
      setError(formatAuthErrorMessage(err, '重置密码失败，请重新发起找回流程。'))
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

        {recoveryState === 'checking' ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-200 border-t-orange-600 dark:border-zinc-800 dark:border-t-orange-500" />
            <p className="text-xs text-zinc-500 dark:text-zinc-400">正在校验重置链接...</p>
          </div>
        ) : recoveryState === 'invalid' ? (
          <div className="space-y-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <IconAlertCircle className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">重置链接已失效</h1>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {error || '该密码重置链接无效、已被使用或已过期，请重新申请发送重置邮件。'}
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-2">
              <Button asChild className="w-full">
                <Link to="/forgot-password">重新发送重置邮件</Link>
              </Button>
              <Button asChild variant="outline" className="w-full">
                <Link to="/login">返回登录</Link>
              </Button>
            </div>
          </div>
        ) : recoveryState === 'done' ? (
          <div className="space-y-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <IconCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">密码已重置</h1>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                你的登录密码已更新成功，现在可以直接开始练习。
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-2">
              <Button asChild className="w-full">
                <Link to="/">进入 KeyFlow</Link>
              </Button>
              <Button asChild variant="outline" className="w-full">
                <Link to="/profile">前往个人资料</Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">设置新密码</h1>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">请输入至少 6 位字符的新密码</p>

            <form className="mt-6 flex flex-col gap-4" onSubmit={onSubmit} noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">新密码</span>
                <PasswordInput
                  placeholder="至少 6 位字符"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">确认新密码</span>
                <PasswordInput
                  placeholder="再次输入新密码"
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
                {isSubmitting ? '提交中...' : '确认重置密码'}
              </Button>
            </form>
          </>
        )}
      </div>
    </main>
  )
}
