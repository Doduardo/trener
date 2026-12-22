import type { Page } from '@playwright/test'
import { expect, expectAccessible, test } from './fixtures'

// These run against the build that has the server address in it (like the phone's),
// with the server itself replaced by a small fake that keeps rows in memory.

const PASSWORD = 'správne-heslo-123'
const SERVER = '**/aaqsdrqutythtowkfggg.supabase.co/**'

interface Row {
  tbl: string
  id: string
  data: Record<string, unknown>
  updated_at: number
  deleted: boolean
  synced_at: string
}

function newServer() {
  return { rows: [] as Row[], down: false, clock: Date.parse('2031-01-01T00:00:00Z'), logins: 0, googleRefuses: false, googleSeen: '', role: 'coach' as string | undefined, googleRole: 'coach' as string | undefined, signup: 'open' as 'open' | 'confirm' | 'off', signups: [] as Record<string, unknown>[], password: PASSWORD, resets: [] as string[], verifies: [] as Record<string, unknown>[], shared: [] as Record<string, string>[], subs: [] as Record<string, string>[], alarms: [] as Record<string, string>[], pushCalls: [] as Record<string, string>[], access: 'approved' as 'approved' | 'pending' | 'rejected', admin: false, requireApproval: true, accounts: [] as { user_id: string; email: string; status: string; created_at: string; decided_at: string | null }[] }
}

async function attach(page: Page, server: ReturnType<typeof newServer>) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
  await page.route(SERVER, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (server.down) return route.abort('failed')
    const json = (status: number, body: unknown) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname === '/auth/v1/authorize') {
      // Google's page, skipped: straight back with a code, or refused like a project that does not allow new accounts
      const back = new URL(url.searchParams.get('redirect_to') ?? '')
      if (server.googleRefuses) {
        back.searchParams.set('error', 'access_denied')
        back.searchParams.set('error_description', 'Signups not allowed for this provider')
      } else back.searchParams.set('code', 'fake-google-code')
      server.googleSeen = url.searchParams.get('provider') + ':' + Boolean(url.searchParams.get('code_challenge'))
      return route.fulfill({ status: 302, headers: { location: back.toString() } })
    }
    if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
      const body = req.postDataJSON() as { auth_code?: string; code_verifier?: string }
      if (body.auth_code !== 'fake-google-code' || !body.code_verifier) return json(400, { code: 'bad_code', error_code: 'bad_code', msg: 'bad code' })
      server.logins++
      const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'tester@example.com', app_metadata: { provider: 'google' }, user_metadata: server.googleRole ? { role: server.googleRole } : {}, created_at: '2031-01-01T00:00:00Z' }
      return json(200, { access_token: 'fake.access.token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'fake-refresh', user })
    }
    if (url.pathname === '/auth/v1/token') {
      const body = req.postDataJSON() as { password?: string }
      if (body.password !== server.password) return json(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials', error: 'invalid_grant', error_description: 'Invalid login credentials' })
      server.logins++
      const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'tester@example.com', app_metadata: {}, user_metadata: server.role ? { role: server.role } : {}, created_at: '2031-01-01T00:00:00Z' }
      return json(200, { access_token: 'fake.access.token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'fake-refresh', user })
    }
    if (url.pathname === '/auth/v1/signup') {
      const body = req.postDataJSON() as { email?: string; password?: string; data?: { role?: string } }
      server.signups.push(body)
      if (server.signup === 'off') return json(422, { code: 'signup_disabled', error_code: 'signup_disabled', msg: 'Signups not allowed for this provider' })
      const user = { id: '22222222-2222-4222-8222-222222222222', aud: 'authenticated', role: 'authenticated', email: body.email, app_metadata: {}, user_metadata: body.data ?? {}, identities: [{ id: 'x' }], created_at: '2031-01-01T00:00:00Z' }
      if (server.signup === 'confirm') return json(200, user)
      server.logins++
      return json(200, { access_token: 'fake.access.token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'fake-refresh', user })
    }
    if (url.pathname === '/auth/v1/recover') {
      server.resets.push((req.postDataJSON() as { email: string }).email)
      return json(200, {})
    }
    if (url.pathname === '/auth/v1/verify') {
      const body = req.postDataJSON() as { email?: string; token?: string; type?: string }
      server.verifies.push(body)
      if (body.token !== '123456' || body.type !== 'recovery') return json(403, { code: 'otp_expired', error_code: 'otp_expired', msg: 'Token has expired or is invalid' })
      server.logins++
      const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: body.email, app_metadata: {}, user_metadata: server.role ? { role: server.role } : {}, created_at: '2031-01-01T00:00:00Z' }
      return json(200, { access_token: 'fake.access.token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'fake-refresh', user })
    }
    if (url.pathname === '/auth/v1/user' && req.method() === 'PUT') {
      const body = req.postDataJSON() as { password?: string }
      if (body.password === server.password) return json(422, { code: 'same_password', error_code: 'same_password', msg: 'New password should be different from the old password.' })
      server.password = body.password ?? server.password
      return json(200, { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'tester@example.com', app_metadata: {}, user_metadata: {}, created_at: '2031-01-01T00:00:00Z' })
    }
    if (url.pathname === '/rest/v1/account_status') return json(200, [{ status: server.access }])
    if (url.pathname === '/rest/v1/admins') return json(200, server.admin ? [{ user_id: '11111111-1111-4111-8111-111111111111' }] : [])
    if (url.pathname === '/rest/v1/rpc/admin_overview') return json(200, { require_approval: server.requireApproval, accounts: server.accounts })
    if (url.pathname === '/rest/v1/rpc/admin_decide') {
      const b = req.postDataJSON() as { p_user: string; p_status: string }
      const a = server.accounts.find((x) => x.user_id === b.p_user)
      if (a) a.status = b.p_status
      return route.fulfill({ status: 204, headers: cors })
    }
    if (url.pathname === '/rest/v1/rpc/admin_require_approval') {
      server.requireApproval = (req.postDataJSON() as { p_on: boolean }).p_on
      return route.fulfill({ status: 204, headers: cors })
    }
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors })
    if (url.pathname === '/rest/v1/push_subscriptions' && req.method() === 'POST') {
      server.subs.push(req.postDataJSON() as Record<string, string>)
      return route.fulfill({ status: 201, headers: cors, body: '' })
    }
    if (url.pathname === '/rest/v1/rest_alarms') {
      if (req.method() === 'POST') {
        const a = req.postDataJSON() as Record<string, string>
        server.alarms = server.alarms.filter((x) => x.id !== a.id).concat(a)
        return route.fulfill({ status: 201, headers: cors, body: '' })
      }
      if (req.method() === 'DELETE') {
        const id = url.searchParams.get('id')?.replace(/^eq\./, '')
        server.alarms = server.alarms.filter((x) => x.id !== id)
        return route.fulfill({ status: 204, headers: cors })
      }
    }
    if (url.pathname === '/functions/v1/rest-push' && req.method() === 'POST') {
      server.pushCalls.push(req.postDataJSON() as Record<string, string>)
      return json(202, { ok: true })
    }
    if (url.pathname === '/rest/v1/shared_exercises') {
      if (req.method() === 'GET') {
        const since = url.searchParams.get('updated_at')?.replace(/^gt\./, '')
        return json(200, server.shared.filter((r) => !since || r.updated_at > since))
      }
      if (req.method() === 'POST') {
        for (const r of req.postDataJSON() as Record<string, string>[]) {
          const row = { ...r, owner_id: '11111111-1111-4111-8111-111111111111', updated_at: '2031-02-01T00:00:' + String(server.clock++ % 60).padStart(2, '0') + 'Z' }
          const i = server.shared.findIndex((x) => x.id === r.id)
          if (i >= 0) server.shared[i] = row
          else server.shared.push(row)
        }
        return route.fulfill({ status: 201, headers: cors, body: '' })
      }
    }
    if (url.pathname === '/rest/v1/records') {
      if (req.method() === 'GET') {
        const since = url.searchParams.get('synced_at')?.replace(/^gt\./, '')
        const limit = Number(url.searchParams.get('limit') ?? 1000)
        const out = server.rows.filter((r) => !since || Date.parse(r.synced_at) > Date.parse(since)).slice(0, limit)
        return json(200, out)
      }
      if (req.method() === 'POST') {
        const sent = req.postDataJSON() as Omit<Row, 'synced_at'>[]
        for (const r of sent) {
          const old = server.rows.find((x) => x.tbl === r.tbl && x.id === r.id)
          if (old && r.updated_at < old.updated_at) continue
          const row = { ...r, synced_at: new Date(server.clock++).toISOString() }
          if (old) Object.assign(old, row)
          else server.rows.push(row)
        }
        return route.fulfill({ status: 201, headers: cors, body: '' })
      }
    }
    return json(404, { message: 'not in the fake' })
  })
}

async function signIn(page: Page, password = PASSWORD) {
  await page.getByLabel('E-mail').fill('tester@example.com')
  await page.getByLabel('Heslo').fill(password)
  await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
}

async function addClient(page: Page, name: string) {
  await page.goto('/#/clients')
  await page.getByRole('button', { name: 'Pridať', exact: true }).click()
  await page.getByLabel('Meno').fill(name)
  await page.getByRole('dialog').getByRole('button', { name: 'Pridať klienta' }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}

const clientNames = (server: ReturnType<typeof newServer>) => server.rows.filter((r) => r.tbl === 'clients' && !r.deleted).map((r) => String(r.data.name))

test('the app asks for a login first, and a wrong password is refused with a sentence', async ({ page, problems }) => {
  await attach(page, newServer())
  await page.goto('/')
  await expect(page.getByText('Prihlás sa do svojho účtu.')).toBeVisible()
  await expectAccessible(page)
  await signIn(page, 'zle-heslo')
  await expect(page.getByText('E-mail alebo heslo nesedí.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1, exact: true })).toHaveCount(0)
  problems.length = 0 // the browser logs the refused request itself
})

test('signed in: the app opens, changes reach the server, and it works without a connection', async ({ page, context, problems }) => {
  const server = newServer()
  await attach(page, server)
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })

  await addClient(page, 'Sync Anna')
  await expect.poll(() => clientNames(server)).toContain('Sync Anna')
  // the phone's own "me" and the starter exercises went up too, once
  expect(server.rows.filter((r) => r.tbl === 'clients' && r.data.is_self === true)).toHaveLength(1)

  await page.goto('/#/profile/settings')
  await expect(page.getByText('tester@example.com')).toBeVisible()
  await expect(page.getByText(/Všetko je na serveri/)).toBeVisible()
  await expectAccessible(page)

  // no connection at all: still opens, still saves, says what is waiting
  server.down = true
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Nastavenia', level: 1 })).toBeVisible()
  await addClient(page, 'Offline Boris')
  await page.goto('/#/profile/settings')
  await expect(page.getByText(/Bez internetu/)).toBeVisible({ timeout: 15_000 })
  expect(clientNames(server)).not.toContain('Offline Boris')

  // back online: it goes out by itself
  server.down = false
  await context.setOffline(false)
  await page.getByRole('button', { name: 'Synchronizovať' }).click()
  await expect.poll(() => clientNames(server)).toContain('Offline Boris')
  await expect(page.getByText(/Všetko je na serveri/)).toBeVisible()
  // the browser logs every request that failed while the connection was cut; that is the point of the test
  problems.splice(0, problems.length, ...problems.filter((p) => !/net::ERR_/.test(p)))
})

test('signing out with "delete from this device" empties the phone, signing in brings the data back', async ({ page }) => {
  const server = newServer()
  await attach(page, server)
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  await addClient(page, 'Návrat Cyril')
  await expect.poll(() => clientNames(server)).toContain('Návrat Cyril')

  await page.goto('/#/profile/settings')
  await page.getByRole('button', { name: 'Odhlásiť sa' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('checkbox', { name: /Zmazať dáta z tohto zariadenia/ })).toBeChecked()
  await sheet.getByRole('button', { name: 'Odhlásiť sa' }).click()
  await expect(page.getByText('Prihlás sa do svojho účtu.')).toBeVisible()

  // the phone really is empty now (the wipe follows the sign-out by a moment)
  const count = () => page.evaluate(async () => {
    const open = indexedDB.open('coach-log')
    const db = await new Promise<IDBDatabase>((res, rej) => {
      open.onsuccess = () => res(open.result)
      open.onerror = () => rej(open.error)
    })
    const n = await new Promise<number>((res) => {
      const r = db.transaction('clients').objectStore('clients').count()
      r.onsuccess = () => res(r.result)
    })
    db.close()
    return n
  })
  await expect.poll(count).toBe(0)

  await signIn(page)
  await page.goto('/#/')
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  await page.goto('/#/clients')
  await expect(page.getByText('Návrat Cyril')).toBeVisible()
  // and nothing was duplicated on the way back
  expect(server.rows.filter((r) => r.tbl === 'clients' && r.data.is_self === true)).toHaveLength(1)
  expect(clientNames(server).filter((n) => n === 'Návrat Cyril')).toHaveLength(1)
})

test('Google: the button goes to Google and back, the session is made from the code, and the address is cleaned', async ({ page }) => {
  const server = newServer()
  await attach(page, server)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Pokračovať cez Google' })).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Pokračovať cez Google' }).click()
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  expect(server.googleSeen).toBe('google:true')
  expect(page.url()).not.toContain('code=')
  // stays signed in after a reload, with no new login
  const logins = server.logins
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  expect(server.logins).toBe(logins)
})

test('Google: an account the project does not allow gets a sentence, not a broken page', async ({ page, problems }) => {
  const server = newServer()
  server.googleRefuses = true
  await attach(page, server)
  await page.goto('/')
  await page.getByRole('button', { name: 'Pokračovať cez Google' }).click()
  await expect(page.getByText('Pre tento Google účet nie je vytvorený prístup.')).toBeVisible()
  expect(page.url()).not.toContain('error')
  await expectAccessible(page)
  problems.length = 0
})

test('shared exercises: another account\'s exercise shows up, and a new one can be shared', async ({ page }) => {
  const server = newServer()
  server.shared.push({ id: 'other-1', owner_id: '22222222-2222-4222-8222-222222222222', name: 'Cudzí cvik na lopatky', muscle_primary: 'Chrbát', equipment: 'Kladka', type: 'weight_reps', updated_at: '2031-01-15T00:00:00Z' })
  await attach(page, server)
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()

  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('cudzí cvik')
  await expect(page.getByText('Cudzí cvik na lopatky')).toBeVisible()
  await expect(page.getByText(/Chrbát · Kladka · zdieľaný/)).toBeVisible()

  // a new exercise is offered to the others by default, and can be kept private
  await page.getByRole('button', { name: 'Vlastný' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Názov', { exact: true }).fill('Môj spoločný cvik')
  await expect(form.getByRole('checkbox', { name: /Zdieľať s ostatnými účtami/ })).toBeChecked()
  await expectAccessible(page)
  await form.getByRole('button', { name: 'Vytvoriť cvik' }).click()
  await expect.poll(() => server.shared.map((r) => r.name)).toContain('Môj spoločný cvik')

  await page.getByRole('button', { name: 'Vlastný' }).click()
  await form.getByLabel('Názov', { exact: true }).fill('Môj súkromný cvik')
  await form.getByRole('checkbox', { name: /Zdieľať s ostatnými účtami/ }).uncheck()
  await form.getByRole('button', { name: 'Vytvoriť cvik' }).click()
  await expect(page.getByText('Môj súkromný cvik')).toBeVisible()
  await page.waitForTimeout(1500)
  expect(server.shared.map((r) => r.name)).not.toContain('Môj súkromný cvik')
})

test('rest notification for a locked phone: turned on in settings, scheduled when a rest starts, cancelled when it is skipped', async ({ page }) => {
  const server = newServer()
  await attach(page, server)
  // The browser's own push service does not exist in a test: stand in for it
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' })
    Notification.requestPermission = async () => 'granted'
    const sub = {
      endpoint: 'https://push.example.test/send/abc123',
      toJSON: () => ({ endpoint: 'https://push.example.test/send/abc123', keys: { p256dh: 'p256dh-key', auth: 'auth-key' } }),
      unsubscribe: async () => true,
    }
    PushManager.prototype.getSubscription = async () => null
    PushManager.prototype.subscribe = async () => sub as unknown as PushSubscription
  })
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })

  await page.goto('/#/profile/settings')
  await expect(page.getByRole('heading', { name: 'Upozornenie po prestávke' })).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Zapnúť upozornenie' }).click()
  await expect(page.getByText('Zapnuté na tomto telefóne.')).toBeVisible()
  expect(server.subs).toEqual([{ endpoint: 'https://push.example.test/send/abc123', p256dh: 'p256dh-key', auth: 'auth-key' }])

  // the test button sends an alarm a few seconds ahead
  await page.getByRole('button', { name: 'Vyskúšať' }).click()
  await expect.poll(() => server.pushCalls.map((c) => c.alarm_id)).toContain('test')

  // a workout: ticking a set starts the rest and schedules the notification
  await page.goto('/#/training')
  await page.getByRole('button', { name: 'Začať prázdny tréning' }).click()
  await expect(page.getByRole('timer', { name: 'Uplynutý čas' })).toBeVisible()
  await page.goto('/#/exercises')
  await page.getByLabel('Hľadať cvik').fill('drep s činkou')
  await page.getByRole('checkbox', { name: /Drep s činkou/ }).first().check()
  await page.getByRole('button', { name: /^Pridať \(1\)/ }).click()
  await page.getByRole('textbox', { name: /^Váha, Séria 1/ }).first().fill('60')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 1/ }).first().fill('8')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 1/ }).first().click()
  await expect.poll(() => server.alarms.filter((a) => a.id !== 'test')).toHaveLength(1)
  const alarm = server.alarms.find((a) => a.id !== 'test')!
  const ahead = Date.parse(alarm.fire_at) - Date.now()
  expect(ahead).toBeGreaterThan(85_000) // the default 1:30 rest, plus a few seconds of grace
  expect(ahead).toBeLessThan(97_000)
  // the alarm row and the call that schedules it are two requests: wait for the second too
  await expect.poll(() => server.pushCalls.some((c) => c.alarm_id === alarm.id)).toBe(true)
  const call = server.pushCalls.find((c) => c.alarm_id === alarm.id)!
  expect(call.fire_at).toBe(alarm.fire_at)
  expect(call.body).toBe('Oddych skončil. Môžeš ísť na ďalšiu sériu.')

  // skipping the rest takes the alarm back
  await page.getByRole('button', { name: 'Preskočiť oddych' }).click()
  await expect.poll(() => server.alarms.filter((a) => a.id !== 'test')).toHaveLength(0)

  // a new rest, then the workout is thrown away: the alarm must go with it, or the phone would still buzz
  await page.getByRole('button', { name: 'Pridať sériu' }).first().click()
  await page.getByRole('textbox', { name: /^Váha, Séria 2/ }).first().fill('60')
  await page.getByRole('textbox', { name: /^Opakovania, Séria 2/ }).first().fill('8')
  await page.getByRole('checkbox', { name: /^Hotovo, Séria 2/ }).first().click()
  await expect.poll(() => server.alarms.filter((a) => a.id !== 'test')).toHaveLength(1)
  await page.getByRole('button', { name: 'Zahodiť tréning' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Zahodiť tréning' }).click()
  await expect.poll(() => server.alarms.filter((a) => a.id !== 'test')).toHaveLength(0)
})

test('with an account the backup page says the data is on the server, not that it is only on the phone', async ({ page }) => {
  await attach(page, newServer())
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  await page.goto('/#/profile/backup')
  await expect(page.getByText(/Údaje sa ukladajú aj na server/)).toBeVisible()
  await expect(page.getByText(/Všetko je len v tomto telefóne/)).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test.describe('accounts and what they are used for', () => {
  async function openSignUp(page: Page) {
    await page.goto('/')
    await page.getByRole('button', { name: 'Vytvoriť účet' }).click()
    await page.getByLabel('E-mail').fill('new@example.com')
    await page.getByLabel('Heslo').fill('dlhe-heslo-123')
  }

  test('signing up as someone who trains alone: no client features, only their own workouts', async ({ page }) => {
    const server = newServer()
    await attach(page, server)
    await openSignUp(page)
    // the type has to be chosen before the account is made
    await page.getByRole('button', { name: 'Vytvoriť účet' }).last().click()
    await expect(page.getByText('Vyber, ako budeš appku používať.')).toBeVisible()
    await page.getByRole('radio', { name: /Trénujem sám/ }).click()
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Vytvoriť účet' }).last().click()
    await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
    expect(server.signups[0]).toMatchObject({ email: 'new@example.com', data: { role: 'self' } })

    // no Klienti tab, and the address does not open it either
    await expect(page.getByRole('button', { name: 'Klienti' })).toHaveCount(0)
    await page.goto('/#/clients')
    await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
    await page.goto('/#/profile')
    await expect(page.getByRole('heading', { name: 'Čísla' })).toHaveCount(0)
    await expect(page.getByText(/Klientov tréningy/)).toHaveCount(0)
    await page.goto('/#/profile/import')
    await expect(page.getByRole('heading', { name: 'Import', level: 1 })).toBeVisible()
    await expect(page.getByText('Pridať viac klientov naraz')).toHaveCount(0)

    // the choice can be changed in settings; the client features come back
    await page.goto('/#/profile/settings')
    await expect(page.getByRole('radio', { name: 'Trénujem sám' })).toBeChecked()
    await page.getByRole('radio', { name: 'Tréner' }).click()
    await expect(page.getByRole('button', { name: 'Klienti' })).toBeVisible()
    await page.waitForTimeout(300)
    await expectAccessible(page)
  })

  test('a coach who switches to training alone in settings loses the client features, on this phone and after a reload', async ({ page }) => {
    const server = newServer()
    await attach(page, server)
    await page.goto('/')
    await page.getByLabel('E-mail').fill('tester@example.com')
    await page.getByLabel('Heslo').fill(PASSWORD)
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page.getByRole('button', { name: 'Klienti' })).toBeVisible()
    await page.goto('/#/profile/settings')
    await page.getByRole('radio', { name: 'Trénujem sám' }).click()
    await expect(page.getByRole('button', { name: 'Klienti' })).toHaveCount(0)
    await expect.poll(() => JSON.stringify(server.rows.find((r) => r.tbl === 'settings' && r.id === 'account_role')?.data)).toContain('self')
    await page.reload()
    await expect(page.getByRole('radio', { name: 'Trénujem sám' })).toBeChecked()
    await expect(page.getByRole('button', { name: 'Klienti' })).toHaveCount(0)
  })

  test('an account type changed on the server (by the owner, in the database) reaches an open phone', async ({ page }) => {
    const server = newServer()
    await attach(page, server)
    await page.goto('/')
    await page.getByLabel('E-mail').fill('tester@example.com')
    await page.getByLabel('Heslo').fill(PASSWORD)
    await page.getByRole('button', { name: 'Prihlásiť sa' }).click()
    await expect(page.getByRole('button', { name: 'Klienti' })).toBeVisible()
    await expect.poll(() => server.rows.some((r) => r.tbl === 'settings' && r.id === 'account_role')).toBe(true)

    // what the owner's SQL does: a newer value, a newer server stamp
    const row = server.rows.find((r) => r.tbl === 'settings' && r.id === 'account_role')!
    row.data = { key: 'account_role', value: 'self' }
    row.updated_at = Date.now() + 1000
    row.synced_at = new Date(server.clock++).toISOString()
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(page.getByRole('button', { name: 'Klienti' })).toHaveCount(0)
  })

  test('sign-up that needs an e-mail confirmation says so; a project with sign-up switched off says that', async ({ page }) => {
    const server = newServer()
    server.signup = 'confirm'
    await attach(page, server)
    await openSignUp(page)
    await page.getByRole('radio', { name: /Som tréner/ }).click()
    await page.getByRole('button', { name: 'Vytvoriť účet' }).last().click()
    await expect(page.getByRole('heading', { name: 'Skontroluj e-mail' })).toBeVisible()
    await expect(page.getByText(/new@example.com/)).toBeVisible()
    expect(server.signups[0]).toMatchObject({ data: { role: 'coach' } })

    const off = newServer()
    off.signup = 'off'
    const page2 = await page.context().newPage()
    await attach(page2, off)
    await openSignUp(page2)
    await page2.getByRole('radio', { name: /Som tréner/ }).click()
    await page2.getByRole('button', { name: 'Vytvoriť účet' }).last().click()
    await expect(page2.getByText('Registrácia je vypnutá. Požiadaj správcu o účet.')).toBeVisible()
  })

  test('a new account with no chosen type (for example from Google) is asked once, then the app opens', async ({ page }) => {
    const server = newServer()
    server.googleRole = undefined
    await attach(page, server)
    await page.goto('/')
    await page.getByRole('button', { name: 'Pokračovať cez Google' }).click()
    await expect(page.getByRole('heading', { name: 'Ako budeš appku používať?' })).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('radio', { name: /Som tréner/ }).click()
    await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Klienti' })).toBeVisible()
    // asked once: the answer is on the server for every other phone
    await expect.poll(() => server.rows.some((r) => r.tbl === 'settings' && r.id === 'account_role')).toBe(true)
  })
})

test('forgotten password: a code from the e-mail, then a new password, then the app opens; the new password works next time', async ({ page, problems }) => {
  const server = newServer()
  await attach(page, server)
  await page.goto('/')
  await page.getByRole('button', { name: 'Zabudnuté heslo?' }).click()
  await page.getByLabel('E-mail').fill('tester@example.com')
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Poslať kód' }).click()
  await expect(page.getByText(/poslali sme tam e-mail s kódom/)).toBeVisible()
  expect(server.resets).toEqual(['tester@example.com'])

  // a wrong code says so and stays on the screen
  await page.getByLabel('Kód z e-mailu').fill('000000')
  await page.getByRole('button', { name: 'Overiť kód' }).click()
  await expect(page.getByText('Kód nesedí alebo mu vypršala platnosť. Pošli si nový.')).toBeVisible()

  await page.getByLabel('Kód z e-mailu').fill('123456')
  await page.getByRole('button', { name: 'Overiť kód' }).click()
  // signed in by the code, but the app waits for the new password
  await expect(page.getByRole('heading', { name: 'Nové heslo' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toHaveCount(0)
  await expectAccessible(page)

  await page.getByLabel('Nové heslo').fill('krátke')
  await page.getByRole('button', { name: 'Uložiť heslo' }).click()
  await expect(page.getByText('Heslo je príliš slabé. Použi aspoň 8 znakov.')).toBeVisible()
  await page.getByLabel('Nové heslo').fill(PASSWORD)
  await page.getByRole('button', { name: 'Uložiť heslo' }).click()
  await expect(page.getByText('Nové heslo musí byť iné ako to staré.')).toBeVisible()

  await page.getByLabel('Nové heslo').fill('uplne-nove-heslo-9')
  await page.getByRole('button', { name: 'Uložiť heslo' }).click()
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  expect(server.password).toBe('uplne-nove-heslo-9')
  problems.length = 0 // the browser logs the two refused requests (wrong code, same password) itself
})

test.describe('approval of new accounts', () => {
  test('a new account waits for the admin; when approved, the app opens by itself', async ({ page }) => {
    const server = newServer()
    server.access = 'pending'
    await attach(page, server)
    await page.goto('/')
    await signIn(page)
    await expect(page.getByRole('heading', { name: 'Čaká sa na schválenie' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toHaveCount(0)
    await expectAccessible(page)
    server.access = 'approved'
    await page.getByRole('button', { name: 'Skontrolovať teraz' }).click()
    await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
    // an approved account opens later with no signal too, because the phone remembers
    expect(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('forge-access-')))).toBe(true)
  })

  test('a declined account is told so and cannot get in', async ({ page }) => {
    const server = newServer()
    server.access = 'rejected'
    await attach(page, server)
    await page.goto('/')
    await signIn(page)
    await expect(page.getByRole('heading', { name: 'Registrácia zamietnutá' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Skontrolovať teraz' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Odhlásiť sa' }).click()
    await expect(page.getByText('Prihlás sa do svojho účtu.')).toBeVisible()
  })

  test('the admin sees who waits, approves one, declines one, and can switch approval off', async ({ page }) => {
    const server = newServer()
    server.admin = true
    server.accounts = [
      { user_id: 'a1', email: 'nova@example.com', status: 'pending', created_at: '2031-01-01T00:00:00Z', decided_at: null },
      { user_id: 'a2', email: 'druha@example.com', status: 'pending', created_at: '2031-01-01T00:00:00Z', decided_at: null },
      { user_id: 'a3', email: 'stara@example.com', status: 'approved', created_at: '2030-01-01T00:00:00Z', decided_at: null },
      { user_id: '11111111-1111-4111-8111-111111111111', email: 'tester@example.com', status: 'approved', created_at: '2029-01-01T00:00:00Z', decided_at: null },
    ]
    await attach(page, server)
    await page.goto('/')
    await signIn(page)
    await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
    // a dot on Profil says that someone waits
    await expect(page.getByRole('img', { name: 'Čaká na schválenie: 2' })).toBeVisible()
    await page.getByRole('button', { name: 'Profil' }).click()
    await page.getByRole('link', { name: 'Nastavenia, Čaká na schválenie: 2' }).click()
    await page.getByRole('link', { name: /Schvaľovanie registrácií/ }).click()
    await expect(page.getByText('nova@example.com')).toBeVisible()
    // the admin cannot take away their own access
    await expect(page.getByText('Ty, hlavný administrátor')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Odobrať prístup tester@example.com' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Odobrať prístup stara@example.com' })).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Schváliť nova@example.com' }).click()
    await expect.poll(() => server.accounts.find((a) => a.user_id === 'a1')?.status).toBe('approved')
    await page.getByRole('button', { name: 'Zamietnuť druha@example.com' }).click()
    await expect.poll(() => server.accounts.find((a) => a.user_id === 'a2')?.status).toBe('rejected')
    await expect(page.getByText('Nikto nečaká.')).toBeVisible()
    await expect(page.getByRole('img', { name: /Čaká na schválenie/ })).toHaveCount(0)
    await page.getByRole('checkbox', { name: 'Vyžadovať schválenie nových účtov' }).uncheck()
    await expect.poll(() => server.requireApproval).toBe(false)
  })

  test('an ordinary account has no approval page', async ({ page }) => {
    await attach(page, newServer())
    await page.goto('/')
    await signIn(page)
    await page.goto('/#/profile/settings')
    await expect(page.getByRole('heading', { name: 'Nastavenia', level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: /Schvaľovanie registrácií/ })).toHaveCount(0)
  })
})

test('with an account, pulling the history down from the top syncs now, with the figure doing pull-ups meanwhile', async ({ page }) => {
  await attach(page, newServer())
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Prehľad', level: 1 })).toBeVisible()
  await page.goto('/#/history')
  await expect(page.getByRole('heading', { name: 'História', level: 1 })).toBeVisible()
  // a finger pulls the list down from its top and lets go
  await page.evaluate(async () => {
    const el = document.querySelector('main')!.firstElementChild!
    const at = (y: number) => [new Touch({ identifier: 1, target: el, clientX: 180, clientY: y })]
    const fire = (type: string, y: number) =>
      el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : at(y), changedTouches: at(y) }))
    fire('touchstart', 200)
    for (let y = 210; y <= 500; y += 30) {
      fire('touchmove', y)
      await new Promise((r) => requestAnimationFrame(r))
    }
    fire('touchend', 500)
  })
  const status = page.getByRole('status').filter({ hasText: /Synchronizujem|Hotovo/ })
  await expect(status).toHaveText(/Synchronizujem…|Hotovo/)
  await expect(page.getByRole('status').filter({ hasText: /Synchronizujem|Hotovo/ })).toHaveCount(0, { timeout: 5000 }) // the room closes again
})
