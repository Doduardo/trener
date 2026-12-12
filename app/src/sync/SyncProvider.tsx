import { liveQuery } from 'dexie'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getSetting } from '../data/core'
import { db } from '../data/db'
import { parseRole, ROLE_KEY, setRole } from '../lib/role'
import type { Role } from '../lib/role'
import { RoleChoice } from '../screens/RoleChoice'
import { Login } from '../screens/Login'
import { NewPassword } from '../screens/NewPassword'
import { ChooseSide, Splash } from '../screens/ChooseSide'
import { Pending } from '../screens/Pending'
import { cachedAccess, fetchAccess, rememberAccess, resetApproval } from './approval'
import type { Access } from './approval'
import { bootstrap, getSyncStatus, syncOnce, wipeData } from './engine'
import type { BootstrapResult } from './engine'
import { completeOAuthRedirect, returningFromOAuth, setRecovering, storedUser, supabase, useRecovering, supabaseRemote, supabaseSharedRemote, syncConfigured, SyncError } from './supabase'
import type { AppUser } from './supabase'
import { syncShared } from './shared'
import { t } from '../i18n'

export interface SyncApi {
  email: string
  syncing: boolean
  /** Something other than "no internet" went wrong. */
  error: string | null
  /** The server could not be reached; changes wait on the phone. */
  offline: boolean
  /** Resolves to true when the round went through. */
  syncNow: () => Promise<boolean>
  /** `wipe` also empties this phone, but only once everything is on the server. Resolves to false if it could not. */
  signOut: (wipe: boolean) => Promise<boolean>
}

const Ctx = createContext<SyncApi | null>(null)

/** The sync state, or null when this build has no server (the app then runs on the phone alone). */
export function useSync(): SyncApi | null {
  return useContext(Ctx)
}

const SYNC_EVERY_MS = 30_000
const AFTER_CHANGE_MS = 2_000

export function whyFailed(e: unknown): string {
  const m = e instanceof Error ? e.message : ''
  if (/jwt|token|not authenticated|401/i.test(m)) return t('Prihlásenie vypršalo. Odhlás sa a prihlás sa znova.')
  return t('Synchronizácia zlyhala. Skúsime to znova. ({reason})', { reason: m || t('neznáma chyba') })
}

/**
 * Puts a login in front of the app and keeps the phone and the server in step.
 * Without a server configured it does nothing and the app opens as before.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  if (!syncConfigured) return <>{children}</>
  return <Gate>{children}</Gate>
}

function Gate({ children }: { children: ReactNode }) {
  // The stored session decides, not the network: the app must open in a gym with no signal
  const [user, setUser] = useState(storedUser)
  // Coming back from Google: the code in the address is exchanged for a session before anything is shown
  const [returning, setReturning] = useState(returningFromOAuth)
  const [oauthProblem, setOauthProblem] = useState<string | null>(null)
  const recovering = useRecovering()
  useEffect(() => {
    if (!returning) return
    let live = true
    void completeOAuthRedirect().then((problem) => {
      if (!live) return
      setOauthProblem(problem)
      setReturning(false)
    })
    return () => {
      live = false
    }
  }, [returning])
  useEffect(() => {
    const { data } = supabase().auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true) // the link in the reset e-mail
      if (event === 'SIGNED_OUT') {
        setUser(null)
        setRecovering(false)
      }
      else if (session?.user) setUser((u) => (u?.id === session.user.id ? u : { id: session.user.id, email: session.user.email ?? '', role: parseRole(session.user.user_metadata?.role) }))
    })
    return () => data.subscription.unsubscribe()
  }, [])
  if (returning && !user) return <Splash text={t('Prihlasujem…')} />
  if (!user) return <Login problem={oauthProblem} />
  if (recovering) return <NewPassword />
  return (
    <Account key={user.id} user={user}>
      {children}
    </Account>
  )
}

type Phase = 'checking' | 'failed' | 'blocked' | BootstrapResult

function Account({ user, children }: { user: AppUser; children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('checking')
  const [failure, setFailure] = useState('')
  const [access, setAccess] = useState<Exclude<Access, 'approved'>>('pending')
  const ranFor = useRef<string | null>(null)

  const check = useCallback(async () => {
    setPhase('checking')
    try {
      // A new account waits for the admin. What was heard last is trusted, so the app opens with no signal,
      // and the server is asked again in the background.
      if (cachedAccess(user.id) !== 'approved') {
        const a = await fetchAccess(user.id)
        rememberAccess(user.id, a)
        if (a !== 'approved') {
          setAccess(a)
          setPhase('blocked')
          return
        }
      } else {
        void fetchAccess(user.id).then(
          (a) => {
            rememberAccess(user.id, a)
            if (a !== 'approved') {
              setAccess(a)
              setPhase('blocked')
            }
          },
          () => undefined,
        )
      }
      setPhase(await bootstrap(db, supabaseRemote(), user.id))
    } catch (e) {
      setFailure(e instanceof SyncError && e.offline ? t('Pri prvom prihlásení na tomto zariadení treba internet.') : whyFailed(e))
      setPhase('failed')
    }
  }, [user.id])

  // from the waiting screen: look again without flashing the loading screen
  const recheck = useCallback(async () => {
    try {
      const a = await fetchAccess(user.id)
      rememberAccess(user.id, a)
      if (a === 'approved') void check()
      else setAccess(a)
    } catch {
      /* no signal: the next look will do */
    }
  }, [check, user.id])

  useEffect(() => {
    if (ranFor.current === user.id) return // StrictMode runs effects twice
    ranFor.current = user.id
    void check()
  }, [check, user.id])

  if (phase === 'checking') return <Splash text={t('Pripájam sa k účtu…')} />
  if (phase === 'failed')
    return <Splash text={failure} retry={() => void check()} signOut={() => void supabase().auth.signOut({ scope: 'local' })} />
  if (phase === 'blocked')
    return <Pending access={access} email={user.email} recheck={() => void recheck()} signOut={() => { resetApproval(); void supabase().auth.signOut({ scope: 'local' }) }} />
  if (phase === 'conflict' || phase === 'foreign') return <ChooseSide kind={phase} userId={user.id} email={user.email} onDone={() => setPhase('ready')} />
  return <Syncing user={user}>{children}</Syncing>
}

function Syncing({ user, children }: { user: AppUser; children: ReactNode }) {
  const remote = useMemo(() => supabaseRemote(), [])
  const shared = useMemo(() => supabaseSharedRemote(), [])
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const busy = useRef(false)
  // Until this phone has synced once, the app must not start: it would invent its own "me" and starter exercises
  // before the server's arrive, and the two would sit side by side
  const [primed, setPrimed] = useState<boolean | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const syncNow = useCallback(async (): Promise<boolean> => {
    if (busy.current) return false
    busy.current = true
    setSyncing(true)
    let again = false
    let ok = false
    try {
      await syncOnce(db, remote)
      // the exercises shared between accounts: a bonus, so a failure there never makes the sync fail
      await syncShared(shared, user.id)
      ok = true
      setPrimed(true)
      setError(null)
      setOffline(false)
      // something was edited while we were sending
      again = (await getSyncStatus(db)).pending > 0
    } catch (e) {
      const off = e instanceof SyncError ? e.offline : !navigator.onLine
      setOffline(off)
      setError(off ? null : whyFailed(e))
    } finally {
      busy.current = false
      setSyncing(false)
    }
    if (again) timer.current = setTimeout(() => void syncNow(), 1500)
    return ok
  }, [remote])

  useEffect(() => {
    void getSyncStatus(db).then((s) => setPrimed(s.lastSyncAt != null))
  }, [])

  // when the app opens, when the connection or the screen comes back, now and then
  useEffect(() => {
    void syncNow()
    const wake = () => {
      if (document.visibilityState === 'visible') void syncNow()
    }
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    const every = setInterval(wake, SYNC_EVERY_MS)
    return () => {
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
      clearInterval(every)
      clearTimeout(timer.current)
    }
  }, [syncNow])

  // shortly after the person changes something
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    const sub = liveQuery(() => db.sync_queue.count()).subscribe({
      next: (n) => {
        if (n > 0) {
          clearTimeout(t)
          t = setTimeout(() => void syncNow(), AFTER_CHANGE_MS)
        }
      },
      error: () => undefined,
    })
    return () => {
      sub.unsubscribe()
      clearTimeout(t)
    }
  }, [syncNow])

  const signOut = useCallback(
    async (wipe: boolean) => {
      if (wipe) {
        // Never throw away what the server has not seen
        try {
          await syncOnce(db, remote)
        } catch {
          /* checked below */
        }
        if ((await getSyncStatus(db)).pending > 0) return false
      }
      await supabase().auth.signOut({ scope: 'local' })
      if (wipe) {
        await new Promise((r) => setTimeout(r, 150)) // let the screens close before their data goes
        await wipeData(db)
      }
      return true
    },
    [remote],
  )

  const api = useMemo<SyncApi>(() => ({ email: user.email, syncing, error, offline, syncNow, signOut }), [user.email, syncing, error, offline, syncNow, signOut])
  if (primed === null) return <Splash text={t('Načítavam…')} />
  if (!primed)
    return (
      <Splash
        text={error ?? (offline ? t('Bez internetu sa dáta zo servera načítať nedajú.') : t('Načítavam dáta zo servera…'))}
        retry={error || offline ? () => void syncNow() : undefined}
      />
    )
  return (
    <Ctx.Provider value={api}>
      <RoleGate metaRole={user.role}>{children}</RoleGate>
    </Ctx.Provider>
  )
}

/**
 * Makes sure the account has a role before the app opens. What the person chose when signing up is taken over;
 * an account that has data but no role (made before roles existed) stays a coach; a brand new one is asked.
 */
function RoleGate({ metaRole, children }: { metaRole?: Role; children: ReactNode }) {
  const state = useLiveQuery(async () => {
    if (parseRole(await getSetting(ROLE_KEY))) return 'chosen' as const
    if (metaRole) return 'adopt' as const
    const hasData = (await db.workouts.count()) > 0 || (await db.clients.toArray()).some((c) => !c.is_self)
    return hasData ? ('implicit' as const) : ('ask' as const)
  }, [metaRole])
  useEffect(() => {
    if (state === 'adopt' && metaRole) void setRole(metaRole)
  }, [state, metaRole])
  if (state === undefined || state === 'adopt') return <Splash text={t('Načítavam…')} />
  if (state === 'ask') return <RoleChoice />
  return <>{children}</>
}
