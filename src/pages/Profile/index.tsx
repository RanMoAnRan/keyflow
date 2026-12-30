import { UserAvatar } from '@/components/UserAvatar'
import { Button } from '@/components/ui/button'
import { PasswordInput } from '@/components/ui/password-input'
import { authHydratedAtom, businessSessionAtom } from '@/store/businessAtom'
import {
  formatAuthErrorMessage,
  formatDate,
  getPremiumRemainingDays,
  getSupabaseClient,
  isPremiumActive,
  isSupabaseConfigured,
  toBusinessSession,
} from '@/utils/supabaseAuth'
import { useAtom, useAtomValue } from 'jotai'
import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import IconArrowRight from '~icons/tabler/arrow-right'
import IconCrown from '~icons/tabler/crown'
import IconId from '~icons/tabler/id'
import IconShieldLock from '~icons/tabler/shield-lock'
import IconUser from '~icons/tabler/user'

function isNoRowsError(error: unknown) {
  if (!error || typeof error !== 'object') {
    return false
  }
  const code = 'code' in error ? String((error as { code?: unknown }).code ?? '') : ''
  return code === 'PGRST116'
}

export default function ProfilePage() {
  const [session, setSession] = useAtom(businessSessionAtom)
  const authHydrated = useAtomValue(authHydratedAtom)
  const { pathname, search, hash } = useLocation()
  const [email, setEmail] = useState(session?.email ?? '')
  const [displayName, setDisplayName] = useState(session?.displayName ?? '')
  const [nickname, setNickname] = useState('')
  const [avatarUrl, setAvatarUrl] = useState(session?.avatarUrl ?? '')
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [profileError, setProfileError] = useState('')
  const [profileMessage, setProfileMessage] = useState('')
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [passwordMessage, setPasswordMessage] = useState('')
  const [isChangingPassword, setIsChangingPassword] = useState(false)

  const isLogin = Boolean(session?.userId)
  const isProMember = isPremiumActive(session?.premiumExpiresAt)
  const avatarFallbackText = (displayName.trim()?.[0] || nickname.trim()?.[0] || email.trim()?.[0] || '?').toUpperCase()
  const profileDefaultName = useMemo(() => {
    const trimmedEmail = email.trim()
    return trimmedEmail.includes('@') ? trimmedEmail.split('@')[0] : ''
  }, [email])
  const redirectPath = `${pathname}${search}${hash}` || '/profile'
  const loginPath = `/login?redirect=${encodeURIComponent(redirectPath)}`
  const signUpPath = `/sign-up?redirect=${encodeURIComponent(redirectPath)}`

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setLoadError('Supabase 环境变量未配置，无法加载个人资料。')
      setIsLoading(false)
      return
    }

    if (!isLogin) {
      setIsLoading(false)
      return
    }

    let isMounted = true

    const loadProfile = async () => {
      try {
        setLoadError('')
        setIsLoading(true)
        const supabase = getSupabaseClient()
        const { data: userData, error: userError } = await supabase.auth.getUser()

        if (userError || !userData.user) {
          throw userError || new Error('当前登录状态已失效，请重新登录。')
        }

        const user = userData.user
        const nextEmail = (user.email || session?.email || '').trim()
        const metadataDisplayName = typeof user.user_metadata?.display_name === 'string' ? user.user_metadata.display_name.trim() : ''
        const nextDisplayName = metadataDisplayName || session?.displayName || nextEmail.split('@')[0] || ''
        const metadataAvatarUrl = typeof user.user_metadata?.avatar_url === 'string' ? user.user_metadata.avatar_url.trim() : ''

        if (isMounted) {
          setEmail(nextEmail)
          setDisplayName(nextDisplayName)
          setAvatarUrl(metadataAvatarUrl)
        }

        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('nickname, avatar_url')
          .eq('id', user.id)
          .maybeSingle()

        if (profileError && !isNoRowsError(profileError)) {
          throw profileError
        }

        if (isMounted) {
          setNickname((profile?.nickname || nextDisplayName || '').trim())
          if (profile?.avatar_url) {
            setAvatarUrl(profile.avatar_url.trim())
          }
        }
      } catch (error) {
        if (isMounted) {
          const message = error instanceof Error ? error.message : '加载个人资料失败。'
          setLoadError(message)
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void loadProfile()

    return () => {
      isMounted = false
    }
  }, [isLogin, session?.displayName, session?.email])

  const onSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isLogin) {
      setProfileError('请先登录后再修改个人信息。')
      return
    }
    if (!isSupabaseConfigured()) {
      setProfileError('Supabase 环境变量未配置，无法保存个人资料。')
      return
    }

    const normalizedEmail = email.trim()
    const normalizedDisplayName = displayName.trim()
    const normalizedNickname = nickname.trim()
    const normalizedAvatarUrl = avatarUrl.trim()

    if (!normalizedDisplayName) {
      setProfileError('显示名称不能为空。')
      return
    }
    if (normalizedDisplayName.length > 40) {
      setProfileError('显示名称最多 40 个字符。')
      return
    }
    if (normalizedNickname.length > 40) {
      setProfileError('昵称最多 40 个字符。')
      return
    }
    if (normalizedAvatarUrl && !/^https?:\/\//i.test(normalizedAvatarUrl)) {
      setProfileError('头像地址需要以 http:// 或 https:// 开头。')
      return
    }

    try {
      setIsSavingProfile(true)
      setProfileError('')
      setProfileMessage('')

      const supabase = getSupabaseClient()
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError || !userData.user) {
        throw userError || new Error('当前登录状态已失效，请重新登录。')
      }

      const { data: updateUserData, error: updateUserError } = await supabase.auth.updateUser({
        data: {
          display_name: normalizedDisplayName,
          avatar_url: normalizedAvatarUrl || null,
        },
      })
      if (updateUserError) {
        throw updateUserError
      }

      const { error: profileUpsertError } = await supabase.from('profiles').upsert(
        {
          id: userData.user.id,
          email: normalizedEmail,
          nickname: normalizedNickname || normalizedDisplayName,
          avatar_url: normalizedAvatarUrl || null,
        },
        { onConflict: 'id' },
      )
      if (profileUpsertError) {
        throw profileUpsertError
      }

      const latestUser = updateUserData.user || userData.user
      setSession((previous) => toBusinessSession(latestUser, previous))
      setProfileMessage('个人信息已更新。')
    } catch (error) {
      setProfileError(formatAuthErrorMessage(error, '保存失败，请稍后重试。'))
    } finally {
      setIsSavingProfile(false)
    }
  }

  const onChangePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isLogin) {
      setPasswordError('请先登录后再修改密码。')
      return
    }
    if (!isSupabaseConfigured()) {
      setPasswordError('Supabase 环境变量未配置，无法修改密码。')
      return
    }

    const normalizedNewPassword = newPassword.trim()
    const normalizedConfirmPassword = confirmPassword.trim()

    if (!normalizedNewPassword || !normalizedConfirmPassword) {
      setPasswordError('请完整填写新密码和确认密码。')
      return
    }
    if (normalizedNewPassword.length < 6) {
      setPasswordError('新密码长度至少 6 位。')
      return
    }
    if (normalizedNewPassword !== normalizedConfirmPassword) {
      setPasswordError('两次输入的新密码不一致。')
      return
    }

    try {
      setIsChangingPassword(true)
      setPasswordError('')
      setPasswordMessage('')

      const supabase = getSupabaseClient()
      const { error } = await supabase.auth.updateUser({ password: normalizedNewPassword })
      if (error) {
        throw error
      }

      setNewPassword('')
      setConfirmPassword('')
      setPasswordMessage('密码修改成功。')
    } catch (error) {
      setPasswordError(formatAuthErrorMessage(error, '密码修改失败，请稍后重试。'))
    } finally {
      setIsChangingPassword(false)
    }
  }

  if (!authHydrated) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">个人资料</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">管理账号身份信息与登录安全</p>
          </div>
        </div>
        <main className="flex flex-1 items-center justify-center bg-zinc-50/50 p-6 dark:bg-zinc-950/30">
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-200 border-t-orange-600 dark:border-zinc-800 dark:border-t-orange-500" />
            <p className="text-xs text-zinc-500 dark:text-zinc-400">正在加载账号信息...</p>
          </div>
        </main>
      </div>
    )
  }

  if (!isLogin) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">个人资料</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">管理账号身份信息与登录安全</p>
          </div>
        </div>
        <main className="flex flex-1 items-center justify-center overflow-auto bg-zinc-50/50 p-6 dark:bg-zinc-950/30">
          <section className="w-full max-w-[480px] rounded-2xl border border-zinc-200/90 bg-white p-8 shadow-[0_1px_2px_rgba(9,9,11,0.04),0_12px_32px_-16px_rgba(9,9,11,0.1)] dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex justify-center">
              <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-white ring-4 ring-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 dark:ring-zinc-900">
                <IconUser className="h-5 w-5" />
                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-orange-500 ring-2 ring-white dark:ring-zinc-950" />
              </div>
            </div>

            <h2 className="mt-4 text-center text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">登录 KeyFlow 账号</h2>
            <p className="mt-1.5 text-center text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              统一管理你的个人资料、PRO 会员权益与账号安全
            </p>

            <div className="mt-6 divide-y divide-zinc-200/70 rounded-xl border border-zinc-200/80 bg-zinc-50/70 dark:divide-zinc-800/80 dark:border-zinc-800/80 dark:bg-zinc-900/40">
              <div className="flex items-center gap-3.5 px-4 py-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200/80 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                  <IconId className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">个性化身份资料</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">自定义显示名称、昵称与专属头像</p>
                </div>
              </div>
              <div className="flex items-center gap-3.5 px-4 py-3">
                <span className="dark:bg-orange-500/15 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-orange-500/20 bg-orange-500/10 text-orange-600 dark:text-orange-400">
                  <IconCrown className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">云端同步会员权益</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">实时同步 PRO 有效期与卡密兑换记录</p>
                </div>
              </div>
              <div className="flex items-center gap-3.5 px-4 py-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200/80 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                  <IconShieldLock className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">账号安全与密码管理</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">随时更新登录密码，保障账号安全</p>
                </div>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <Button asChild className="h-10 w-full gap-1.5">
                <Link to={loginPath}>
                  <span>去登录</span>
                  <IconArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-10 w-full">
                <Link to={signUpPath}>创建新账号</Link>
              </Button>
            </div>

            <p className="mt-4 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
              打字练习记录默认保存在本地，登录仅用于同步资料与会员权益
            </p>
          </section>
        </main>
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--kf-border)] px-6 py-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">个人资料</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">管理你的个人信息与登录密码</p>
        </div>
      </div>

      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex items-center gap-4">
              <UserAvatar
                src={avatarUrl.trim() || undefined}
                fallbackText={avatarFallbackText}
                alt={displayName || email}
                isPro={isProMember}
                size="lg"
                gapClassName="bg-white dark:bg-zinc-950"
              />
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">会员状态</h2>
                  {isProMember ? (
                    <span className="rounded-md bg-orange-600/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-orange-700 dark:bg-orange-500/20 dark:text-orange-300">
                      PRO 生效中 · 剩余 {getPremiumRemainingDays(session?.premiumExpiresAt)} 天
                    </span>
                  ) : (
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                      {session?.premiumExpiresAt ? '已过期' : '未开通'}
                    </span>
                  )}
                </div>
                <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">到期时间：{formatDate(session?.premiumExpiresAt)}</p>
              </div>
            </div>
            <Button asChild size="sm" variant={isProMember ? 'outline' : 'default'}>
              <Link to="/go-premium">{isProMember ? '续费 / 查看订单' : '开通会员'}</Link>
            </Button>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950/60">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">基本信息</h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">显示名称会同步到账号资料。</p>
            {loadError ? (
              <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {loadError}
              </p>
            ) : null}
            <form className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2" onSubmit={onSaveProfile}>
              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">邮箱（只读）</span>
                <input className="kf-input bg-zinc-50 text-zinc-500 dark:bg-zinc-900/80 dark:text-zinc-400" value={email} disabled />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">显示名称</span>
                <input
                  className="kf-input"
                  placeholder={profileDefaultName || '请输入显示名称'}
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  disabled={isLoading}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">昵称</span>
                <input
                  className="kf-input"
                  placeholder="请输入昵称"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  disabled={isLoading}
                />
              </label>
              <label className="flex flex-col gap-1.5 md:col-span-2">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">头像 URL（可选）</span>
                <input
                  className="kf-input"
                  placeholder="https://example.com/avatar.png"
                  value={avatarUrl}
                  onChange={(event) => setAvatarUrl(event.target.value)}
                  disabled={isLoading}
                />
              </label>
              {profileError ? (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 md:col-span-2">
                  {profileError}
                </p>
              ) : null}
              {profileMessage ? (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 md:col-span-2">
                  {profileMessage}
                </p>
              ) : null}
              <div className="pt-1 md:col-span-2">
                <Button type="submit" disabled={isLoading || isSavingProfile}>
                  {isSavingProfile ? '保存中...' : '保存个人信息'}
                </Button>
              </div>
            </form>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950/60">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">修改密码</h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">密码至少 6 位，修改后下次登录使用新密码。</p>
            <form className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2" onSubmit={onChangePassword}>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">新密码</span>
                <PasswordInput
                  placeholder="至少 6 位"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">确认新密码</span>
                <PasswordInput
                  placeholder="再次输入新密码"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </label>
              {passwordError ? (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 md:col-span-2">
                  {passwordError}
                </p>
              ) : null}
              {passwordMessage ? (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 md:col-span-2">
                  {passwordMessage}
                </p>
              ) : null}
              <div className="pt-1 md:col-span-2">
                <Button type="submit" disabled={isChangingPassword}>
                  {isChangingPassword ? '修改中...' : '修改密码'}
                </Button>
              </div>
            </form>
          </section>
        </div>
      </main>
    </div>
  )
}
