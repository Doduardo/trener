import { useRef, useState } from 'react'
import { CUSTOM_TYPES, ExerciseError } from '../data/exercises'
import type { ExerciseInput } from '../data/exercises'
import { EQUIPMENT, MUSCLES } from '../data/seed'
import { Button } from './Button'
import { Field, RadioList, SelectField } from './Inputs'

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
  const [error, setError] = useState<{ name?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)
  // Set at once, before the screen redraws, so two taps in the same instant save only once
  const latch = useRef(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || latch.current) return
    if (!name.trim()) {
      setError({ name: 'Zadaj názov cviku.' })
      return
    }
    setError({})
    latch.current = true
    setBusy(true)
    try {
      await onSubmit({ name, muscle_primary: muscle, equipment, type })
    } catch (err) {
      latch.current = false
      setBusy(false)
      if (err instanceof ExerciseError && err.code === 'duplicate') setError({ name: 'Cvik s týmto názvom už existuje.' })
      else setError({ form: 'Cvik sa nepodarilo uložiť. Skús to znova.' })
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Field label="Názov" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} error={error.name} autoComplete="off" />
      <SelectField label="Hlavná svalová skupina" value={muscle} onChange={(e) => setMuscle(e.target.value)} options={MUSCLES} />
      <SelectField label="Náradie" value={equipment} onChange={(e) => setEquipment(e.target.value)} options={EQUIPMENT} />
      <RadioList label="Čo sa v sérii zapisuje" value={type} onChange={setType} options={CUSTOM_TYPES} disabled={lockType} />
      {lockType && <p className="-mt-2 text-sm text-muted">Typ sa po vytvorení nedá zmeniť, aby sa nepomiešali staré série.</p>}
      {error.form && (
        <p role="alert" className="text-sm text-danger">
          {error.form}
        </p>
      )}
      <Button type="submit" size="lg" loading={busy}>
        {submitLabel}
      </Button>
      {onHide && (
        <>
          <Button type="button" variant="ghost" className="!text-danger" onClick={() => void onHide()}>
            Skryť cvik
          </Button>
          <p className="-mt-2 text-sm text-muted">Cvik zmizne z knižnice. V tréningoch, kde si ho použil, zostane.</p>
        </>
      )}
    </form>
  )
}
