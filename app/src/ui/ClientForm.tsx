import { useRef, useState } from 'react'
import { cleanEmail, ClientError, parseMoney } from '../data/clients'
import { moneyToInput } from '../lib/format'
import { Button } from './Button'
import { Field, TextArea } from './Inputs'
import { t } from '../i18n'

export interface ClientFormValues {
  name: string
  notes: string
  email: string
  session_price_cents: number | null
}

/** Name, email for calendar invitations, price of one session and private notes. The price is optional: empty means "not charged". */
export function ClientForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: ClientFormValues
  submitLabel: string
  onSubmit: (v: ClientFormValues) => Promise<void>
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [price, setPrice] = useState(moneyToInput(initial?.session_price_cents ?? null))
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [email, setEmail] = useState(initial?.email ?? '')
  const [errors, setErrors] = useState<{ name?: string; price?: string; email?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)
  // Set at once, before the screen redraws, so two taps in the same instant save only once
  const latch = useRef(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || latch.current) return
    const next: typeof errors = {}
    if (!name.trim()) next.name = t('Zadaj meno klienta.')
    const cents = price.trim() === '' ? null : parseMoney(price)
    if (price.trim() !== '' && cents == null) next.price = t('Zadaj cenu v eurách, napríklad 25 alebo 22,50.')
    try {
      cleanEmail(email)
    } catch {
      next.email = t('Zadaj e-mail v tvare meno@domena.sk, alebo nechaj prázdne.')
    }
    setErrors(next)
    if (next.name || next.price || next.email) return
    latch.current = true
    setBusy(true)
    try {
      await onSubmit({ name, notes, email, session_price_cents: cents })
    } catch (err) {
      latch.current = false
      setBusy(false)
      setErrors({ form: err instanceof ClientError ? t('Skontroluj vyplnené údaje.') : t('Nepodarilo sa uložiť. Skús to znova.') })
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Field label={t('Meno')} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} error={errors.name} autoComplete="off" />
      <Field
        label={t('E-mail')}
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        maxLength={120}
        error={errors.email}
        autoComplete="off"
        inputMode="email"
        helper={t('Nepovinné. Predvyplní sa ako pozvaný hosť, keď tréning pridáš do Google Kalendára.')}
      />
      <Field
        label={t('Cena za 1 tréning (€)')}
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        inputMode="decimal"
        placeholder={t('napr. 25')}
        error={errors.price}
        helper={t('Pri dokončení tréningu sa táto suma odpočíta z kreditu. Nechaj prázdne, ak klienta neúčtuješ.')}
      />
      <TextArea label={t('Súkromné poznámky')} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} helper={t('Vidíš ich len ty.')} />
      {errors.form && (
        <p role="alert" className="text-sm text-danger-text">
          {errors.form}
        </p>
      )}
      <Button type="submit" size="lg" loading={busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
