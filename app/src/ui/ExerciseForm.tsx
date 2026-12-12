import { useRef, useState } from 'react'
import { CUSTOM_TYPES, ExerciseError } from '../data/exercises'
import type { ExerciseInput } from '../data/exercises'
import { EQUIPMENT, MUSCLES } from '../data/seed'
import { Button } from './Button'
import { Field, RadioList, SelectField } from './Inputs'
import { t } from '../i18n'
import { muscleLabel, equipLabel } from '../i18n/exercises'
import { syncConfigured } from '../sync/supabase'

/** Name, muscle group, equipment and what a set records. The type is fixed after creation. */
export function ExerciseForm({
  initial,
  lockType,
  submitLabel,
  onSubmit,
  onHide,
}: {
  initial?: Partial<ExerciseInput>
  lockType?: boolean
  submitLabel: string
  onSubmit: (v: ExerciseInput) => Promise<void>
  onHide?: () => Promise<void>
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [muscle, setMuscle] = useState(initial?.muscle_primary ?? MUSCLES[0])
  const [equipment, setEquipment] = useState(initial?.equipment ?? EQUIPMENT[0])
  const [type, setType] = useState<ExerciseInput['type']>(initial?.type ?? 'weight_reps')
  const [share, setShare] = useState(true)
  const [error, setError] = useState<{ name?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)
  // Set at once, before the screen redraws, so two taps in the same instant save only once
  const latch = useRef(false)

  // Only when making a new exercise on a phone that has an account: it can be offered to the other accounts
  const shareable = syncConfigured && !lockType

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || latch.current) return
    if (!name.trim()) {
      setError({ name: t('Zadaj názov cviku.') })
      return
    }
    setError({})
    latch.current = true
    setBusy(true)
    try {
      await onSubmit({ name, muscle_primary: muscle, equipment, type, share: shareable && share })
    } catch (err) {
      latch.current = false
      setBusy(false)
      if (err instanceof ExerciseError && err.code === 'duplicate') setError({ name: t('Cvik s týmto názvom už existuje.') })
      else setError({ form: t('Cvik sa nepodarilo uložiť. Skús to znova.') })
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Field label={t('Názov')} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} error={error.name} autoComplete="off" />
      <SelectField label={t('Hlavná svalová skupina')} value={muscle} onChange={(e) => setMuscle(e.target.value)} options={MUSCLES.map((m) => ({ value: m, label: muscleLabel(m) }))} />
      <SelectField label={t('Náradie')} value={equipment} onChange={(e) => setEquipment(e.target.value)} options={EQUIPMENT.map((q) => ({ value: q, label: equipLabel(q) }))} />
      <RadioList label={t('Čo sa v sérii zapisuje')} value={type} onChange={setType} options={CUSTOM_TYPES.map((o) => ({ ...o, label: t(o.label), hint: t(o.hint) }))} disabled={lockType} />
      {shareable && (
        <label className="flex items-start gap-3 rounded-md bg-surface-2 p-3">
          <input type="checkbox" className="mt-1 size-5" checked={share} onChange={(e) => setShare(e.target.checked)} />
          <span>
            <span className="block font-semibold">{t('Zdieľať s ostatnými účtami')}</span>
            <span className="block text-sm text-muted">{t('Názov cviku uvidia a budú ho môcť použiť aj ostatné účty. Tvoji klienti a tréningy ostanú súkromné.')}</span>
          </span>
        </label>
      )}
      {lockType && <p className="-mt-2 text-sm text-muted">{t('Typ sa po vytvorení nedá zmeniť, aby sa nepomiešali staré série.')}</p>}
      {error.form && (
        <p role="alert" className="text-sm text-danger-text">
          {error.form}
        </p>
      )}
      <Button type="submit" size="lg" loading={busy}>
        {submitLabel}
      </Button>
      {onHide && (
        <>
          <Button type="button" variant="ghost" className="!text-danger-text" onClick={() => void onHide()}>{t('Skryť cvik')}</Button>
          <p className="-mt-2 text-sm text-muted">{t('Cvik zmizne z knižnice. V tréningoch, kde si ho použil, zostane.')}</p>
        </>
      )}
    </form>
  )
}
