import { ChevronLeft, ChevronRight, HardDriveDownload, Moon, Smartphone, Sun, Upload, UserCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { getSetting, setSetting } from '../data/core'
import type { Unit } from '../data/core'
import { useKeepScreenOn, useRestSeconds, useUnit } from '../hooks'
import { fmtSetTime, parseRest } from '../lib/format'
import { readLogo } from '../lib/logo'
import { setLang, t, useLang } from '../i18n'
import type { Lang } from '../i18n'
import { BackupSection } from '../ui/Backup'
import { Field, SegmentedControl, SelectField } from '../ui/Inputs'
import { MAX_WEEKLY_GOAL, weeklyGoal } from '../data/week'
import { BulkClientsSection } from '../ui/BulkClients'
import { WorkoutImportSection } from '../ui/WorkoutImport'
import { disableRestPush, enableRestPush, restPushState, testRestPush } from '../lib/restPush'
import type { PushState } from '../lib/restPush'
import { Button } from '../ui/Button'
import { Toast } from '../ui/Chrome'
import { setTheme, useTheme } from '../lib/theme'
import { setRole, useIsCoach, useRole } from '../lib/role'
import type { Role } from '../lib/role'
import type { Theme } from '../lib/theme'
import { decideAccount, refreshApproval, setRequireApproval, useApproval } from '../sync/approval'
import type { AccountRow } from '../sync/approval'
import { fmtAgo, plural } from '../lib/format'
import { useKeptQuery } from '../lib/kept'
import { getBackupStatus } from '../data/backup'
import { useSync } from '../sync/SyncProvider'
import { AccountActions, AccountSection } from '../ui/Account'

function RestField({ seconds, onSaved }: { seconds: number; onSaved: () => void }) {
  const [text, setText] = useState<string | null>(null)
  const shown = text ?? fmtSetTime(seconds)
  const invalid = text != null && parseRest(text) == null
  return (
    <Field
      label={t('Oddych medzi sériami')}
      value={shown}
      inputMode="numeric"
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const v = e.target.value.replace(/[^\d:]/g, '')
        setText(v)
        const s = parseRest(v)
        if (s != null) void setSetting('default_rest_seconds', String(s)).then(onSaved)
      }}
      onBlur={() => setText(null)}
      error={invalid ? t('Zadaj čas od 0:10 do 10:00, napríklad 1:30 alebo 90.') : undefined}
      helper={t('Po odškrtnutí série sa spustí odpočet. Čas môžeš zadať ako 1:30 alebo 90 sekúnd.')}
    />
  )
}

function GoalField({ onSaved }: { onSaved: () => void }) {
  const goal = useLiveQuery(() => weeklyGoal(), [])
  if (goal === undefined) return null
  return (
    <div>
      <SelectField
        label={t('Cieľ tréningov za týždeň')}
        value={String(goal)}
        onChange={(e) => void setSetting('weekly_goal', e.target.value).then(onSaved)}
        options={Array.from({ length: MAX_WEEKLY_GOAL }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
      />
      <p className="mt-1 text-sm text-muted">{t('V profile sa ukáže, koľko tréningov je tento týždeň hotových a koľko týždňov po sebe bol cieľ splnený.')}</p>
    </div>
  )
}

function CoachField({ onSaved }: { onSaved: () => void }) {
  const saved = useLiveQuery(async () => (await getSetting('coach_name')) ?? '', [], '')
  const [text, setText] = useState<string | null>(null)
  return (
    <Field
      label={t('Tvoje meno na reportoch')}
      value={text ?? saved}
      maxLength={60}
      autoComplete="off"
      onChange={(e) => {
        setText(e.target.value)
        void setSetting('coach_name', e.target.value.trim()).then(onSaved)
      }}
      onBlur={() => setText(null)}
      helper={t('Nepovinné. Zobrazí sa v pätičke výkazu klienta.')}
    />
  )
}

function GymField({ setting, label, helper, autoComplete, onSaved }: { setting: string; label: string; helper: string; autoComplete: string; onSaved: () => void }) {
  const saved = useLiveQuery(async () => (await getSetting(setting)) ?? '', [setting], '')
  const [text, setText] = useState<string | null>(null)
  return (
    <Field
      label={label}
      value={text ?? saved}
      maxLength={200}
      autoComplete={autoComplete}
      onChange={(e) => {
        setText(e.target.value)
        void setSetting(setting, e.target.value.trim()).then(onSaved)
      }}
      onBlur={() => setText(null)}
      helper={helper}
    />
  )
}

/** The gym's logo for the printed report. Kept as data, never in the app's own files. */
function LogoField({ onSaved }: { onSaved: () => void }) {
  const logo = useLiveQuery(async () => (await getSetting('report_logo')) ?? '', [], '')
  const picker = useRef<HTMLInputElement>(null)
  const [failed, setFailed] = useState(false)

  async function pick(file: File | undefined) {
    if (!file) return
    setFailed(false)
    try {
      await setSetting('report_logo', await readLogo(file))
      onSaved()
    } catch {
      setFailed(true)
    }
  }

  return (
    <div>
      <p className="mb-1 text-sm font-medium">{t('Logo na výkaze')}</p>
      {logo && (
        <div className="mb-2 flex h-24 items-center justify-center rounded-md bg-white p-3">
          <img src={logo} alt={t('Logo fitka')} className="max-h-full max-w-full object-contain" />
        </div>
      )}
      <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" aria-label={t('Vybrať obrázok loga')} tabIndex={-1} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={() => picker.current?.click()}>
          <Upload className="size-4" aria-hidden />{' '}{logo ? t('Zmeniť logo') : t('Nahrať logo')}</Button>
        {logo && <Button variant="ghost" onClick={() => void setSetting('report_logo', '').then(onSaved)}>{t('Odstrániť logo')}</Button>}
      </div>
      {failed && <p role="alert" className="mt-1 text-sm text-danger-text">{t('Tento obrázok sa nepodarilo načítať. Skús PNG alebo JPG.')}</p>}
      <p className="mt-1 text-sm text-muted">{t('Nepovinné. Vytlačí sa na bielom papieri, najlepšie je tmavé logo na priehľadnom pozadí. Bez loga sa vypíše názov fitka.')}</p>
    </div>
  )
}

/** `up` is where the page belongs: settings to the profile, everything else to settings. */
function SubPage({ title, up = 'settings', actions, children }: { title: string; up?: 'profile' | 'settings'; actions?: ReactNode; children: ReactNode }) {
  return (
    <main className="pt-2">
      <Link to={up === 'profile' ? '/profile' : '/profile/settings'} className="inline-flex min-h-11 items-center gap-1 text-accent-text">
        <ChevronLeft className="size-4" aria-hidden />{' '}{up === 'profile' ? t('Profil') : t('Nastavenia')}</Link>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="page-title">{title}</h1>
        {actions}
      </div>
      {children}
    </main>
  )
}

/** The notification for when the rest is over, for a locked phone. Offered only where it can work. */
function RestPushField() {
  const [state, setState] = useState<PushState>(restPushState)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  if (state === 'unavailable') return null

  async function run(job: () => Promise<unknown>, failed: string, done?: string) {
    setBusy(true)
    setNote(null)
    try {
      await job()
      if (done) setNote(done)
    } catch {
      setNote(failed)
    } finally {
      setState(restPushState())
      setBusy(false)
    }
  }

  return (
    <section className="mt-6" aria-labelledby="push-title">
      <h2 id="push-title" className="meta slash mb-2">{t('Upozornenie po prestávke')}</h2>
      <div className="border-t border-border pt-4">
        {state === 'needs-install' && <p className="text-sm">{t('Na iPhone najprv pridaj appku na plochu (Zdieľať, Pridať na plochu) a otvor ju odtiaľ. Potom sa tu dá upozornenie zapnúť.')}</p>}
        {state === 'denied' && <p className="text-sm">{t('Upozornenia sú v nastaveniach telefónu pre túto appku zakázané. Povoľ ich tam a vráť sa sem.')}</p>}
        {state === 'off' && (
          <>
            <p className="mb-3 text-sm text-muted">{t('Keď skončí prestávka, telefón ťa upozorní, aj keď je zamknutý alebo appka nie je otvorená.')} {t('Pripomenie ti aj tréning, ktorý ostal spustený.')}</p>
            <Button variant="secondary" className="w-full" loading={busy} onClick={() => void run(enableRestPush, t('Upozornenie sa nepodarilo zapnúť. Skús to znova.'))}>{t('Zapnúť upozornenie')}</Button>
          </>
        )}
        {state === 'on' && (
          <>
            <p className="mb-3 text-sm">{t('Zapnuté na tomto telefóne.')}</p>
            <div className="flex flex-col gap-2">
              <Button variant="secondary" loading={busy} onClick={() => void run(testRestPush, t('Skúšku sa nepodarilo poslať.'), t('Zamkni telefón. Upozornenie príde asi o 8 sekúnd.'))}>{t('Vyskúšať')}</Button>
              <Button variant="ghost" loading={busy} onClick={() => void run(disableRestPush, t('Vypnutie sa nepodarilo.'))}>{t('Vypnúť')}</Button>
            </div>
          </>
        )}
        {note && <p role="status" className="mt-3 text-sm">{note}</p>}
      </div>
    </section>
  )
}

function Row({ to, icon, title, hint, warn }: { to: string; icon: ReactNode; title: string; hint: string; warn?: boolean }) {
  return (
    <li>
      <Link to={to} className="flex min-h-16 items-center gap-4 row-link py-3">
        <span className="flex size-6 shrink-0 items-center justify-center text-accent-text" aria-hidden>
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{title}</span>
          <span className={['block truncate text-sm', warn ? 'font-medium text-warning' : 'text-muted'].join(' ')}>{hint}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  )
}

/** What has a screen of its own: backup, who may sign up, import. */
function MorePages() {
  const backup = useKeptQuery('backup-status', () => getBackupStatus(), [])
  const synced = useSync() != null
  const coach = useIsCoach()
  const ap = useApproval()
  return (
    <ul className="mb-8 ledger">
      <Row
        to="/profile/backup"
        icon={<HardDriveDownload className="size-5" />}
        title={t('Záloha a export')}
        hint={backup == null ? ' ' : backup.lastBackupAt == null ? t('Zatiaľ nezálohované') : t('Naposledy {when}', { when: fmtAgo(backup.lastBackupAt) })}
        warn={!synced && backup != null && backup.lastBackupAt == null}
      />
      {ap.admin && (
        <Row
          to="/profile/approval"
          icon={<UserCheck className="size-5" />}
          title={t('Schvaľovanie registrácií')}
          hint={ap.pending > 0 ? ap.pending + ' ' + plural(ap.pending, 'čaká na schválenie', 'čakajú na schválenie', 'čaká na schválenie') : ap.requireApproval ? t('Nikto nečaká') : t('Schvaľovanie je vypnuté')}
          warn={ap.pending > 0}
        />
      )}
      <Row to="/profile/import" icon={<Upload className="size-5" />} title={t('Import')} hint={coach ? t('Tréningy z CSV, viac klientov naraz') : t('Tréningy z CSV')} />
    </ul>
  )
}

/** The account, the pages that belong under settings, and every setting: look, units, the default rest, the name on reports. */
export function ProfileSettings() {
  const unit = useUnit()
  const rest = useRestSeconds()
  const keepScreenOn = useKeepScreenOn()
  const lang = useLang()
  const theme = useTheme()
  const role = useRole()
  // Everything here is saved the moment it changes; this says so, so nobody hunts for a Save button.
  const [savedAt, setSavedAt] = useState(0)
  const saved = () => setSavedAt(Date.now())
  useEffect(() => {
    if (!savedAt) return
    const id = setTimeout(() => setSavedAt(0), 2000)
    return () => clearTimeout(id)
  }, [savedAt])
  return (
    <SubPage title={t('Nastavenia')} up="profile" actions={<AccountActions />}>
      <AccountSection />
      <MorePages />
      <p className="mb-4 text-sm text-muted">{t('Zmeny sa ukladajú hneď, tlačidlo Uložiť netreba.')}</p>
      <section className="mb-6" aria-labelledby="theme-title">
        <h2 id="theme-title" className="meta slash mb-2">{t('Vzhľad')}</h2>
        <div className="border-t border-border pt-4">
          <SegmentedControl<Theme>
            label={t('Vzhľad aplikácie')}
            value={theme}
            onChange={(v) => {
              setTheme(v)
              saved()
            }}
            options={[
              { value: 'dark', label: t('Tmavý'), short: <Moon className="size-5" aria-hidden /> },
              { value: 'light', label: t('Svetlý'), short: <Sun className="size-5" aria-hidden /> },
              { value: 'system', label: t('Podľa telefónu'), short: <Smartphone className="size-5" aria-hidden /> },
            ]}
          />
        </div>
      </section>

      <section className="mb-6" aria-labelledby="role-title">
        <h2 id="role-title" className="meta slash mb-2">{t('Typ účtu')}</h2>
        <div className="border-t border-border pt-4">
          <SegmentedControl<Role>
            label={t('Typ účtu')}
            value={role ?? 'coach'}
            onChange={(r) => void setRole(r).then(saved)}
            options={[
              { value: 'coach', label: t('Tréner') },
              { value: 'self', label: t('Trénujem sám') },
            ]}
          />
          <p className="mt-2 text-sm text-muted">
            {role === 'self'
              ? t('Appka ukazuje len tvoje tréningy. Ak sa vrátiš k trénerovi, klienti a plány, ktoré si už mal, sa znova objavia.')
              : t('Klienti, plány a platby. Keď prepneš na „Trénujem sám“, skryjú sa, ale nezmažú.')}
          </p>
        </div>
      </section>

      <section className="mb-6" aria-labelledby="lang-title">
        <h2 id="lang-title" className="meta slash mb-2">{t('Jazyk')}</h2>
        <div className="border-t border-border pt-4">
          <SegmentedControl<Lang>
            label={t('Jazyk aplikácie')}
            value={lang}
            onChange={(l) => {
              setLang(l)
              saved()
            }}
            options={[
              { value: 'sk', label: 'Slovensky', short: 'SK' },
              { value: 'en', label: 'English', short: 'EN' },
            ]}
          />
          <p className="mt-2 text-sm text-muted">{t('Mení sa jazyk rozhrania, dátumov a názvov základných cvikov. Tvoje vlastné cviky, klienti a rutiny ostanú tak, ako si ich pomenoval.')}</p>
        </div>
      </section>

      <section className="mb-6" aria-labelledby="units-title">
        <h2 id="units-title" className="meta slash mb-2">{t('Jednotky')}</h2>
        <div className="border-t border-border pt-4">
          <p className="mb-2 text-sm font-medium">{t('Váha')}</p>
          <SegmentedControl<Unit>
            label={t('Jednotka váhy')}
            value={unit}
            onChange={(u) => void setSetting('unit', u).then(saved)}
            options={[
              { value: 'kg', label: t('Kilogramy (kg)') },
              { value: 'lb', label: t('Libry (lb)') },
            ]}
          />
          <p className="mt-2 text-sm text-muted">{t('Váhy sa ukladajú v kilogramoch, takže prepnutie nič nepokazí. Mení sa len zobrazenie.')}</p>
        </div>
      </section>

      <section aria-labelledby="rest-title">
        <h2 id="rest-title" className="meta slash mb-2">{t('Tréning')}</h2>
        <div className="flex flex-col gap-4 border-t border-border pt-4">
          <RestField seconds={rest} onSaved={saved} />
          <GoalField onSaved={saved} />
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-5"
              checked={keepScreenOn}
              onChange={(e) => void setSetting('keep_screen_on', e.target.checked ? '1' : '0').then(saved)}
            />
            <span>
              <span className="block font-medium">{t('Nechať displej zobudený počas tréningu')}</span>
              <span className="block text-sm text-muted">{t('Keď to vypneš, displej zhasne podľa nastavení telefónu aj počas tréningu.')}</span>
            </span>
          </label>
          <div className="flex flex-col gap-4">
            <CoachField onSaved={saved} />
            <GymField onSaved={saved} setting="gym_name" label={t('Názov fitka')} autoComplete="off" helper={t('Nepovinné, napríklad ZAUKO GYM. Zobrazí sa na výkaze a v Google Kalendári pred adresou.')} />
            <GymField onSaved={saved} setting="gym_address" label={t('Adresa fitka')} autoComplete="street-address" helper={t('Nepovinné. Názov a adresa spolu tvoria miesto udalosti v Google Kalendári.')} />
            <LogoField onSaved={saved} />
          </div>
        </div>
      </section>
      <RestPushField />
      <Toast message={savedAt ? t('Uložené') : null} done />
    </SubPage>
  )
}

export function ProfileBackup() {
  return (
    <SubPage title={t('Záloha a export')}>
      <BackupSection />
    </SubPage>
  )
}

export function ProfileImport() {
  const coach = useIsCoach()
  return (
    <SubPage title={t('Import')}>
      <div className="flex flex-col gap-8">
        <WorkoutImportSection />
        {coach && <BulkClientsSection />}
      </div>
    </SubPage>
  )
}

function AccountLine({ a, children }: { a: AccountRow; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="min-w-0">
        <p className="break-all font-semibold">{a.email || t('Bez e-mailu')}</p>
        <p className="text-sm text-muted">{t('Registrácia {when}', { when: fmtAgo(Date.parse(a.created_at)) })}</p>
      </div>
      <div className="flex gap-2">{children}</div>
    </li>
  )
}

/** For the main admin: who waits for approval, who has access, and whether approval is needed at all. */
export function ProfileApproval() {
  const ap = useApproval()
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState(false)
  // the switch moves at once; the server's answer confirms it (or it jumps back)
  const [wish, setWish] = useState<boolean | null>(null)
  useEffect(() => {
    void refreshApproval()
  }, [])
  if (ap.admin === false) {
    return (
      <SubPage title={t('Schvaľovanie registrácií')}>
        <p className="py-2 text-muted">{t('Túto stránku vidí len hlavný administrátor.')}</p>
      </SubPage>
    )
  }
  const pending = ap.accounts.filter((a) => a.status === 'pending')
  const approved = ap.accounts.filter((a) => a.status === 'approved')
  const rejected = ap.accounts.filter((a) => a.status === 'rejected')
  async function act(id: string, job: () => Promise<boolean>) {
    setBusy(id)
    setProblem(false)
    setProblem(!(await job()))
    setBusy(null)
  }
  return (
    <SubPage title={t('Schvaľovanie registrácií')}>
      <section className="mb-6 border-t border-border pt-4">
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-[var(--accent)]"
            checked={wish ?? ap.requireApproval}
            disabled={ap.admin == null}
            onChange={(e) => {
              setWish(e.target.checked)
              void act('require', () => setRequireApproval(e.target.checked)).then(() => setWish(null))
            }}
          />
          <span className="font-medium">{t('Vyžadovať schválenie nových účtov')}</span>
        </label>
        <p className="mt-1 text-sm text-muted">
          {(wish ?? ap.requireApproval)
            ? t('Nový účet sa po registrácii nedostane do appky, kým ho neschváliš. Už existujúce účty to nemení.')
            : t('Každý, kto sa zaregistruje, sa dostane do appky hneď.')}
        </p>
        <p className="mt-2 text-sm text-muted">
          {t('Aby ti upozornenie prišlo aj so zatvorenou appkou, zapni ho v ')}
          <Link to="/profile/settings" className="text-accent-text underline">{t('Nastaveniach')}</Link>
          {t(' (Upozornenie po prestávke) a nastav v Supabase odosielanie podľa návodu v README.')}
        </p>
      </section>

      {problem && <p role="alert" className="mb-3 text-sm text-danger-text">{t('Nepodarilo sa. Skontroluj pripojenie a skús to znova.')}</p>}

      <h2 className="meta slash mb-2">{t('Čakajú na schválenie')} ({pending.length})</h2>
      {pending.length === 0 ? (
        <p className="mb-6 py-2 text-muted">{ap.admin == null ? t('Načítavam…') : t('Nikto nečaká.')}</p>
      ) : (
        <ul className="mb-6 ledger flex flex-col">
          {pending.map((a) => (
            <AccountLine key={a.user_id} a={a}>
              <Button className="flex-1" loading={busy === a.user_id} aria-label={t('Schváliť ') + a.email} onClick={() => void act(a.user_id, () => decideAccount(a.user_id, 'approved'))}>{t('Schváliť')}</Button>
              <Button variant="secondary" className="flex-1" disabled={busy === a.user_id} aria-label={t('Zamietnuť ') + a.email} onClick={() => void act(a.user_id, () => decideAccount(a.user_id, 'rejected'))}>{t('Zamietnuť')}</Button>
            </AccountLine>
          ))}
        </ul>
      )}

      {approved.length > 0 && (
        <>
          <h2 className="meta slash mb-2">{t('Majú prístup')} ({approved.length})</h2>
          <ul className="mb-6 ledger flex flex-col">
            {approved.map((a) => (
              <AccountLine key={a.user_id} a={a}>
                {a.user_id === ap.me ? (
                  <p className="min-h-11 content-center text-sm font-semibold text-muted">{t('Ty, hlavný administrátor')}</p>
                ) : (
                  <Button variant="ghost" className="!text-danger-text" loading={busy === a.user_id} aria-label={t('Odobrať prístup ') + a.email} onClick={() => void act(a.user_id, () => decideAccount(a.user_id, 'rejected'))}>{t('Odobrať prístup')}</Button>
                )}
              </AccountLine>
            ))}
          </ul>
        </>
      )}

      {rejected.length > 0 && (
        <>
          <h2 className="meta slash mb-2">{t('Zamietnuté')} ({rejected.length})</h2>
          <ul className="mb-6 ledger flex flex-col">
            {rejected.map((a) => (
              <AccountLine key={a.user_id} a={a}>
                <Button variant="secondary" loading={busy === a.user_id} aria-label={t('Schváliť ') + a.email} onClick={() => void act(a.user_id, () => decideAccount(a.user_id, 'approved'))}>{t('Schváliť')}</Button>
              </AccountLine>
            ))}
          </ul>
        </>
      )}
    </SubPage>
  )
}
