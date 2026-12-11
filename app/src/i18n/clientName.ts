import { t } from './index'

/** The name to show for a client. The built-in "me" client is stored as "Ja", and shown as "Me" in English. */
export const clientName = (c: { name: string; is_self?: boolean }) => (c.is_self && c.name === 'Ja' ? t('Ja') : c.name)
