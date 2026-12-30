import { atom } from 'jotai'

export type UserRole = 'user' | 'super_admin'

export type BusinessSession = {
  userId: string
  email: string
  displayName: string
  avatarUrl?: string | null
  premiumExpiresAt?: string
  role?: UserRole
}

export type AppFeatureFlags = {
  dictTieringEnabled: boolean
}

// Keep session, role, and membership expiration strictly in memory.
// All authorization state must be hydrated from Supabase on every page load.
export const businessSessionAtom = atom<BusinessSession | null>(null)
export const authHydratedAtom = atom<boolean>(false)
export const appFeatureFlagsAtom = atom<AppFeatureFlags>({
  dictTieringEnabled: true,
})
