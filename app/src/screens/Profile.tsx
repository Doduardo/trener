import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Dumbbell, HardDriveDownload, SlidersHorizontal, Upload } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getBackupStatus } from '../data/backup'
import { useRestSeconds, useUnit } from '../hooks'
import { fmtAgo, fmtSetTime } from '../lib/format'
import { AccountSection } from '../ui/Account'

function Row({ to, icon, title, hint, warn }: { to: string; icon: ReactNode; title: string; hint: string; warn?: boolean }) {
  return (
    <li>
      <Link to={to} className="flex min-h-16 items-center gap-3 rounded-lg bg-surface p-3 shadow-card">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface-2 text-muted" aria-hidden>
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

/** S13: the account, and a short list of where each setting lives. */
export function Profile() {
  const unit = useUnit()
  const rest = useRestSeconds()
  const backup = useLiveQuery(() => getBackupStatus(), [])
  return (
    <main className="pt-4">
      <h1 className="mb-4 text-[34px] font-bold leading-10">Profil</h1>

      <AccountSection />

      <ul className="flex flex-col gap-2">
        <Row to="/profile/settings" icon={<SlidersHorizontal className="size-5" />} title="Jednotky a tréning" hint={unit + ' · oddych ' + fmtSetTime(rest)} />
        <Row to="/exercises" icon={<Dumbbell className="size-5" />} title="Cviky" hint="Knižnica a vlastné cviky" />
        <Row
          to="/profile/backup"
          icon={<HardDriveDownload className="size-5" />}
          title="Záloha a export"
          hint={backup == null ? ' ' : backup.lastBackupAt == null ? 'Zatiaľ nezálohované' : 'Naposledy ' + fmtAgo(backup.lastBackupAt)}
          warn={backup != null && backup.lastBackupAt == null}
        />
        <Row to="/profile/import" icon={<Upload className="size-5" />} title="Import" hint="Tréningy z CSV, viac klientov naraz" />
      </ul>
    </main>
  )
}
