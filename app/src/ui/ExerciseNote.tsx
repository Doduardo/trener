/** The note of one exercise ("grip at shoulder width"). It is read between sets, so it stands out from the grey labels. */
export function ExerciseNote({ text, className = '' }: { text: string; className?: string }) {
  return <p className={'whitespace-pre-wrap break-words text-base font-medium text-accent-text ' + className}>{text}</p>
}
